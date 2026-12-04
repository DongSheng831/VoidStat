use std::collections::HashMap;

use super::models::DiskNode;

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;
pub const OTHER_SMALL_FILES_NAME: &str = "其他小文件";

#[derive(Debug, Clone)]
pub struct TreeBuildConfig {
    /// Maximum children kept per directory (top-40) before tail entries fold into `其他小文件`.
    pub max_children_per_dir: usize,
    /// When a folder has more than `soft_fold_after` children, tail items smaller than
    /// `parent_bytes * min_child_ratio` are folded into `其他小文件`.
    pub soft_fold_after: usize,
    pub min_child_ratio: f64,
    /// Maximum tree depth retained in the serialized payload (deeper subtrees fold into parent).
    pub max_depth: usize,
    /// Hard upper bound on total serialized nodes across the entire volume tree (<= 2500).
    pub max_total_nodes: usize,
}

impl Default for TreeBuildConfig {
    fn default() -> Self {
        Self {
            max_children_per_dir: 40,
            soft_fold_after: 25,
            min_child_ratio: 0.002,
            max_depth: 6,
            max_total_nodes: 2000,
        }
    }
}

/// Streaming directory accumulator that keeps at most `max_children_per_dir` (40) largest files
/// in memory during scanning, folding all smaller files into `other_small_bytes` immediately
/// with zero heap/String allocations.
#[derive(Debug, Default)]
pub struct DirAccumulator {
    pub top_files: Vec<(String, u64)>,
    pub subdirs: HashMap<String, DirAccumulator>,
    pub other_small_bytes: u64,
}

impl DirAccumulator {
    /// Zero-allocation fast path for inserting a file directly into this directory's
    /// Top-K list. `make_name` is ONLY invoked if the file actually enters `top_files`.
    pub fn insert_direct_file_lazy<F>(&mut self, size_bytes: u64, max_streaming_files: usize, make_name: F)
    where
        F: FnOnce() -> String,
    {
        if size_bytes == 0 {
            return;
        }
        let cap = max_streaming_files.max(1);
        if self.top_files.len() < cap {
            self.top_files.push((make_name(), size_bytes));
        } else if let Some((min_idx, &(_, min_bytes))) = self
            .top_files
            .iter()
            .enumerate()
            .min_by_key(|(_, (_, sz))| *sz)
        {
            if size_bytes <= min_bytes {
                self.other_small_bytes = self.other_small_bytes.saturating_add(size_bytes);
            } else {
                let evicted_bytes = self.top_files[min_idx].1;
                self.other_small_bytes = self.other_small_bytes.saturating_add(evicted_bytes);
                self.top_files[min_idx] = (make_name(), size_bytes);
            }
        }
    }

    pub fn insert_file(
        &mut self,
        components: &[&str],
        size_bytes: u64,
        max_depth: usize,
        max_streaming_files: usize,
    ) {
        if components.is_empty() || size_bytes == 0 {
            return;
        }
        self.insert_recursive(components, size_bytes, 0, max_depth, max_streaming_files.max(1));
    }

    fn insert_recursive(
        &mut self,
        components: &[&str],
        size_bytes: u64,
        current_depth: usize,
        max_depth: usize,
        max_streaming_files: usize,
    ) {
        if components.len() == 1 {
            if self.top_files.len() < max_streaming_files {
                self.top_files.push((components[0].to_string(), size_bytes));
            } else if let Some((min_idx, &(_, min_bytes))) = self
                .top_files
                .iter()
                .enumerate()
                .min_by_key(|(_, (_, sz))| *sz)
            {
                if size_bytes <= min_bytes {
                    // Zero-allocation fast path for small files
                    self.other_small_bytes = self.other_small_bytes.saturating_add(size_bytes);
                } else {
                    let evicted_bytes = self.top_files[min_idx].1;
                    self.other_small_bytes = self.other_small_bytes.saturating_add(evicted_bytes);
                    self.top_files[min_idx] = (components[0].to_string(), size_bytes);
                }
            }
            return;
        }

        if current_depth >= max_depth {
            self.other_small_bytes = self.other_small_bytes.saturating_add(size_bytes);
            return;
        }

        let dir_name = components[0];
        let child_dir = if let Some(existing) = self.subdirs.get_mut(dir_name) {
            existing
        } else {
            self.subdirs.entry(dir_name.to_string()).or_default()
        };
        child_dir.insert_recursive(
            &components[1..],
            size_bytes,
            current_depth + 1,
            max_depth,
            max_streaming_files,
        );
    }

    pub fn finalize(
        self,
        root_id: &str,
        root_name: &str,
        config: &TreeBuildConfig,
    ) -> DiskNode {
        let (mut node, _) = finalize_dir(self, root_id, root_name, config);
        enforce_total_node_budget(&mut node, config.max_total_nodes);
        node
    }
}

pub fn bytes_to_gb(bytes: u64) -> f64 {
    (bytes as f64) / BYTES_PER_GB
}

pub fn infer_category(name: &str, size_gb: f64) -> &'static str {
    let lower = name.to_ascii_lowercase();
    if size_gb >= 18.0 {
        return "system";
    }
    if has_any_ext(
        &lower,
        &[
            ".safetensors",
            ".gguf",
            ".ckpt",
            ".pt",
            ".pth",
            ".mp4",
            ".mkv",
            ".mov",
            ".raw",
            ".arw",
            ".cr3",
            ".png",
            ".jpg",
            ".webp",
            ".psd",
            ".prproj",
        ],
    ) {
        return "ai";
    }
    if lower.contains("node_modules")
        || lower == "target"
        || lower.contains(".venv")
        || lower.contains("cache")
        || lower.contains("temp")
        || lower.ends_with(".tmp")
        || lower.contains("shadercache")
        || lower.ends_with(".vhdx")
        || lower.ends_with(".log")
    {
        return "cache";
    }
    if has_any_ext(
        &lower,
        &[
            ".pak", ".ucas", ".archive", ".bdt", ".exe", ".dll", ".msi", ".app",
        ],
    ) {
        return "game";
    }
    "code"
}

fn has_any_ext(lower: &str, exts: &[&str]) -> bool {
    exts.iter().any(|ext| lower.ends_with(ext))
}

fn detect_blackhole(name: &str, size_bytes: u64) -> Option<(&'static str, &'static str)> {
    if size_bytes < 64 * 1024 * 1024 {
        return None;
    }
    let lower = name.to_ascii_lowercase();
    if lower == "node_modules" {
        return Some(("dev", "前端依赖目录，可随时通过包管理器重新安装"));
    }
    if lower == ".venv" || lower == "venv" {
        return Some(("dev", "Python 虚拟环境及冗余依赖缓存"));
    }
    if lower == "target" {
        return Some(("dev", "构建产物缓存目录，可重新编译生成"));
    }
    if lower.ends_with(".vhdx") {
        return Some(("dev", "WSL2 / Docker 虚拟磁盘映像，建议定期压缩清理"));
    }
    if lower.contains("shadercache") {
        return Some(("game", "游戏预编译着色器缓存，清理后可自动重建"));
    }
    if lower.contains("media cache") || lower.contains("render cache") || lower.ends_with(".lrdata")
    {
        return Some(("ai", "媒体编辑与渲染预览中间缓存"));
    }
    if lower == "temp" || lower == "tmp" {
        return Some(("system", "系统或应用临时解压与安装残留"));
    }
    if lower == "hiberfil.sys" {
        return Some(("system", "Windows 休眠内存快照文件"));
    }
    None
}

fn finalize_dir(
    acc: DirAccumulator,
    node_id: &str,
    name: &str,
    config: &TreeBuildConfig,
) -> (DiskNode, u64) {
    let mut entries: Vec<(DiskNode, u64)> =
        Vec::with_capacity(acc.subdirs.len() + acc.top_files.len());
    let mut folded_bytes = acc.other_small_bytes;

    for (sub_name, sub_acc) in acc.subdirs {
        let child_id = format!("{}/d:{}", node_id, sub_name);
        let (child_node, child_bytes) = finalize_dir(sub_acc, &child_id, &sub_name, config);
        if child_bytes > 0 {
            entries.push((child_node, child_bytes));
        }
    }

    for (idx, (file_name, file_bytes)) in acc.top_files.into_iter().enumerate() {
        if file_bytes == 0 {
            continue;
        }
        let size_gb = bytes_to_gb(file_bytes);
        let category = infer_category(&file_name, size_gb).to_string();
        let bh = detect_blackhole(&file_name, file_bytes);
        let child_node = DiskNode {
            id: format!("{}/f:{}:{}", node_id, idx, file_name),
            name: file_name,
            node_type: "file".to_string(),
            category,
            size_gb: Some(size_gb),
            cleanable: bh.map(|_| true),
            blackhole_group: bh.map(|(g, _)| g.to_string()),
            clean_reason: bh.map(|(_, r)| r.to_string()),
            children: None,
        };
        entries.push((child_node, file_bytes));
    }

    entries.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.name.cmp(&b.0.name)));

    let total_bytes: u64 = entries
        .iter()
        .map(|(_, b)| *b)
        .fold(folded_bytes, u64::saturating_add);

    let max_keep = config.max_children_per_dir.max(2);
    let mut kept_children: Vec<DiskNode> = Vec::new();
    let ratio_cutoff = ((total_bytes as f64) * config.min_child_ratio) as u64;

    for (idx, (child_node, child_bytes)) in entries.into_iter().enumerate() {
        let exceeds_hard_cap = idx >= max_keep.saturating_sub(1);
        let exceeds_soft_ratio = idx >= config.soft_fold_after && child_bytes < ratio_cutoff;
        if exceeds_hard_cap || exceeds_soft_ratio {
            folded_bytes = folded_bytes.saturating_add(child_bytes);
        } else {
            kept_children.push(child_node);
        }
    }

    if folded_bytes > 0 {
        kept_children.push(DiskNode {
            id: format!("{}/__other_small__", node_id),
            name: OTHER_SMALL_FILES_NAME.to_string(),
            node_type: "file".to_string(),
            category: "code".to_string(),
            size_gb: Some(bytes_to_gb(folded_bytes)),
            cleanable: None,
            blackhole_group: None,
            clean_reason: None,
            children: None,
        });
    }

    let folder_category = if let Some(bh) = detect_blackhole(name, total_bytes) {
        if bh.0 == "ai" {
            "ai".to_string()
        } else {
            "cache".to_string()
        }
    } else if let Some(first) = kept_children.first() {
        first.category.clone()
    } else {
        infer_category(name, bytes_to_gb(total_bytes)).to_string()
    };

    let bh = detect_blackhole(name, total_bytes);

    let node = DiskNode {
        id: node_id.to_string(),
        name: name.to_string(),
        node_type: "folder".to_string(),
        category: folder_category,
        size_gb: None,
        cleanable: bh.map(|_| true),
        blackhole_group: bh.map(|(g, _)| g.to_string()),
        clean_reason: bh.map(|(_, r)| r.to_string()),
        children: Some(kept_children),
    };

    (node, total_bytes)
}

pub fn count_nodes(node: &DiskNode) -> usize {
    let child_sum: usize = node
        .children
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .map(count_nodes)
        .sum();
    1 + child_sum
}

fn node_total_gb(node: &DiskNode) -> f64 {
    if node.node_type == "file" {
        return node.size_gb.unwrap_or(0.0);
    }
    node.children
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .map(node_total_gb)
        .sum()
}

fn collapse_folder_in_place(node: &mut DiskNode) {
    let total_gb = node_total_gb(node);
    node.node_type = "file".to_string();
    node.size_gb = Some(total_gb);
    node.children = None;
}

/// Enforces a hard upper bound on total nodes in the serialized tree by collapsing
/// the smallest/deepest folders into single leaf nodes while strictly conserving 100% of volume size.
pub fn enforce_total_node_budget(root: &mut DiskNode, max_total_nodes: usize) {
    let budget = max_total_nodes.max(1);
    let current = count_nodes(root);
    if current <= budget || root.node_type != "folder" {
        return;
    }

    fn collect_folders(
        node: &DiskNode,
        path: &mut Vec<usize>,
        out: &mut Vec<(Vec<usize>, usize, f64)>,
    ) {
        if let Some(children) = &node.children {
            for (idx, child) in children.iter().enumerate() {
                if child.node_type == "folder" && child.children.as_ref().is_some_and(|c| !c.is_empty())
                {
                    path.push(idx);
                    collect_folders(child, path, out);
                    let descendant_count = count_nodes(child).saturating_sub(1);
                    out.push((path.clone(), descendant_count, node_total_gb(child)));
                    path.pop();
                }
            }
        }
    }

    fn get_mut_by_path<'a>(mut node: &'a mut DiskNode, path: &[usize]) -> Option<&'a mut DiskNode> {
        for &idx in path {
            node = node.children.as_mut()?.get_mut(idx)?;
        }
        Some(node)
    }

    let mut folders: Vec<(Vec<usize>, usize, f64)> = Vec::new();
    let mut path_buf = Vec::new();
    collect_folders(root, &mut path_buf, &mut folders);
    folders.sort_by(|a, b| {
        a.2.partial_cmp(&b.2)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.0.len().cmp(&a.0.len()))
    });

    let mut remaining_to_cut = current.saturating_sub(budget);
    let mut collapsed_prefixes: Vec<Vec<usize>> = Vec::new();

    for (folder_path, _desc_count, _) in folders {
        if remaining_to_cut == 0 {
            break;
        }
        if collapsed_prefixes
            .iter()
            .any(|p| folder_path.len() >= p.len() && folder_path[..p.len()] == p[..])
        {
            continue;
        }
        if let Some(target) = get_mut_by_path(root, &folder_path) {
            let actual_saved = count_nodes(target).saturating_sub(1);
            if actual_saved > 0 {
                collapse_folder_in_place(target);
                remaining_to_cut = remaining_to_cut.saturating_sub(actual_saved);
                collapsed_prefixes.push(folder_path);
            }
        }
    }

    if count_nodes(root) > budget {
        if let Some(children) = root.children.as_mut() {
            let keep = budget.saturating_sub(2);
            if children.len() > keep {
                let tail: Vec<DiskNode> = children.drain(keep..).collect();
                let folded_gb: f64 = tail.iter().map(node_total_gb).sum();
                if folded_gb > 0.0 {
                    children.push(DiskNode {
                        id: format!("{}/__other_small__", root.id),
                        name: OTHER_SMALL_FILES_NAME.to_string(),
                        node_type: "file".to_string(),
                        category: "code".to_string(),
                        size_gb: Some(folded_gb),
                        cleanable: None,
                        blackhole_group: None,
                        clean_reason: None,
                        children: None,
                    });
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sum_node_gb(node: &DiskNode) -> f64 {
        if node.node_type == "file" {
            return node.size_gb.unwrap_or(0.0);
        }
        node.children
            .as_deref()
            .unwrap_or(&[])
            .iter()
            .map(sum_node_gb)
            .sum()
    }

    #[test]
    fn aggregates_sizes_and_sorts_descending() {
        let mut root = DirAccumulator::default();
        root.insert_file(&["small.txt"], 100 * 1024 * 1024, 6, 40);
        root.insert_file(&["Games", "pak0.pak"], 3 * 1024 * 1024 * 1024, 6, 40);
        root.insert_file(&["Games", "pak1.ucas"], 1024 * 1024 * 1024, 6, 40);
        root.insert_file(&["AI", "model.gguf"], 2 * 1024 * 1024 * 1024, 6, 40);

        let tree = root.finalize("d-root", "D:\\", &TreeBuildConfig::default());
        let children = tree.children.as_ref().expect("root should have children");

        assert_eq!(children.len(), 3);
        assert_eq!(children[0].name, "Games");
        assert_eq!(children[1].name, "AI");
        assert_eq!(children[2].name, "small.txt");

        let games_children = children[0].children.as_ref().unwrap();
        assert_eq!(games_children[0].name, "pak0.pak");
        assert_eq!(games_children[1].name, "pak1.ucas");

        let total_gb = sum_node_gb(&tree);
        let expected_gb = (3.0 + 1.0 + 2.0) + (100.0 / 1024.0);
        assert!((total_gb - expected_gb).abs() < 1e-6);
    }

    #[test]
    fn streaming_insert_caps_in_memory_files_to_top_40_and_conserves_bytes() {
        let mut root = DirAccumulator::default();
        let mut expected_bytes: u64 = 0;

        for i in 0..10_000_u64 {
            let sz = (i + 1) * 1024;
            expected_bytes += sz;
            root.insert_file(&[&format!("file_{:05}.bin", i)], sz, 6, 40);
        }

        // Before finalize(), memory usage inside DirAccumulator is strictly capped at 40 entries
        assert_eq!(root.top_files.len(), 40);
        assert!(root.other_small_bytes > 0);

        let tree = root.finalize("e-root", "E:\\", &TreeBuildConfig::default());
        let children = tree.children.as_ref().unwrap();
        assert!(children.len() <= 40);

        // Largest file (file_09999.bin) must be retained at index 0
        assert_eq!(children[0].name, "file_09999.bin");
        assert!(children.iter().any(|c| c.name == OTHER_SMALL_FILES_NAME));

        let expected_gb = bytes_to_gb(expected_bytes);
        assert!((sum_node_gb(&tree) - expected_gb).abs() < 1e-6);
    }

    #[test]
    fn caps_depth_and_conserves_deep_file_bytes() {
        let mut root = DirAccumulator::default();
        let sz = 512 * 1024 * 1024;
        root.insert_file(&["a", "b", "c", "d", "deep.bin"], sz, 2, 40);

        let tree = root.finalize("c-root", "C:\\", &TreeBuildConfig::default());
        assert!((sum_node_gb(&tree) - 0.5).abs() < 1e-6);

        let a = &tree.children.as_ref().unwrap()[0];
        let b = &a.children.as_ref().unwrap()[0];
        let leaf = &b.children.as_ref().unwrap()[0];
        assert_eq!(leaf.name, OTHER_SMALL_FILES_NAME);
    }

    #[test]
    fn tags_blackhole_candidates_and_categories() {
        let mut root = DirAccumulator::default();
        root.insert_file(&["project", "node_modules", "pkg.js"], 256 * 1024 * 1024, 6, 40);
        root.insert_file(&["models", "flux.safetensors"], 5 * 1024 * 1024 * 1024, 6, 40);

        let tree = root.finalize("d-root", "D:\\", &TreeBuildConfig::default());
        let children = tree.children.as_ref().unwrap();
        assert_eq!(children[0].name, "models");
        assert_eq!(children[0].category, "ai");

        let project = &children[1];
        let nm = &project.children.as_ref().unwrap()[0];
        assert_eq!(nm.name, "node_modules");
        assert_eq!(nm.cleanable, Some(true));
        assert_eq!(nm.blackhole_group.as_deref(), Some("dev"));
    }

    #[test]
    fn enforces_global_total_node_budget_and_conserves_bytes() {
        let mut root = DirAccumulator::default();
        let mut expected_bytes: u64 = 0;

        for dir_idx in 0..45_u64 {
            for file_idx in 0..30_u64 {
                let sz = (dir_idx + 1) * 1024 * 1024 + file_idx * 64 * 1024;
                expected_bytes += sz;
                root.insert_file(
                    &[
                        &format!("dir_{:02}", dir_idx),
                        &format!("file_{:02}.dat", file_idx),
                    ],
                    sz,
                    6,
                    40,
                );
            }
        }

        let cfg = TreeBuildConfig {
            max_children_per_dir: 40,
            soft_fold_after: 25,
            min_child_ratio: 0.002,
            max_depth: 6,
            max_total_nodes: 120,
        };

        let tree = root.finalize("c-root", "C:\\", &cfg);
        let total_nodes = count_nodes(&tree);
        assert!(
            total_nodes <= cfg.max_total_nodes,
            "expected total_nodes ({}) <= {}",
            total_nodes,
            cfg.max_total_nodes
        );

        let expected_gb = bytes_to_gb(expected_bytes);
        assert!(
            (sum_node_gb(&tree) - expected_gb).abs() < 1e-5,
            "expected conserved size {}, got {}",
            expected_gb,
            sum_node_gb(&tree)
        );
    }
}
