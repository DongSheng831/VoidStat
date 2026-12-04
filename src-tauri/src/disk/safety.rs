use std::path::{Component, Path, PathBuf};

/// Critical Windows subtrees that are protected in their entirety
/// (neither the directory itself nor any descendant may be purged).
const PROTECTED_SUBTREES: &[&str] = &[
    "windows\\system32",
    "windows\\syswow64",
    "windows\\winsxs",
    "windows\\boot",
    "windows\\fonts",
    "windows\\installer",
    "windows\\servicing",
    "windows\\systemapps",
    "windows\\security",
    "windows\\inf",
    "windows\\drivers",
    "windows\\system",
    "boot",
    "efi",
    "programdata\\microsoft\\windows",
    "programdata\\microsoft\\windows defender",
    "programdata\\microsoft\\crypto",
    "programdata\\microsoft\\protect",
    "programdata\\package cache",
    "$recycle.bin",
    "system volume information",
    "recovery",
];

/// Top-level Windows directories whose directory itself is protected,
/// though specific user/app items inside them may still be cleaned.
const PROTECTED_EXACT_DIRS: &[&str] = &[
    "windows",
    "windows\\temp",
    "program files",
    "program files (x86)",
    "programdata",
    "programdata\\microsoft",
    "users",
    "perflogs",
    "msocache",
];

/// Critical system/boot/paging files directly at drive root (e.g., `C:\pagefile.sys`, `C:\bootmgr`).
const PROTECTED_ROOT_FILES: &[&str] = &[
    "bootmgr",
    "bootnxt",
    "bootsect.bak",
    "pagefile.sys",
    "hiberfil.sys",
    "swapfile.sys",
    "dumpstack.log.tmp",
    "ntldr",
    "io.sys",
    "msdos.sys",
];

/// Core user-profile root folders & registry hives (`Users\<name>\<item>`) that must never
/// be wiped as a whole (nested cache/temp folders inside `AppData\Local\Temp` remain allowed).
const PROTECTED_USER_EXACT_ITEMS: &[&str] = &[
    "appdata",
    "appdata\\local",
    "appdata\\roaming",
    "appdata\\locallow",
    "desktop",
    "documents",
    "pictures",
    "videos",
    "music",
    "favorites",
    "contacts",
    "saved games",
    "searches",
    "links",
    "onedrive",
    "ntuser.dat",
    "ntuser.dat.log1",
    "ntuser.dat.log2",
    "usrclass.dat",
];

/// Subdirectories inside `Windows\` where concrete child items (not the folder itself)
/// are permitted to be purged (e.g., Space Black Hole temporary files).
const ALLOWED_WINDOWS_CHILD_ROOTS: &[&str] = &["windows\\temp\\"];

/// Normalizes a user-supplied Windows/POSIX path and rejects malformed or unsafe syntax
/// (empty, relative, parent traversal `..`, or raw Windows device namespaces).
pub fn normalize_and_check_syntax(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("清理路径不能为空".to_string());
    }

    // Reject Windows device namespaces and GLOBALROOT tricks
    let lower_raw = trimmed.to_ascii_lowercase();
    if lower_raw.starts_with("\\\\.\\") || lower_raw.starts_with("\\\\?\\globalroot") {
        return Err(format!("禁止操作设备或内核命名空间路径: {}", raw));
    }

    // Strip standard verbatim prefix `\\?\` when pointing to a drive letter
    let stripped = if let Some(rest) = trimmed.strip_prefix("\\\\?\\") {
        if rest.len() >= 2 && rest.as_bytes()[1] == b':' {
            rest
        } else {
            return Err(format!("不支持的扩展路径格式: {}", raw));
        }
    } else {
        trimmed
    };

    // Convert forward slashes to backslashes for consistent Windows comparison
    let unified = stripped.replace('/', "\\");

    // Check for explicit `..` traversal components before touching the OS
    for seg in unified.split('\\') {
        if seg == ".." {
            return Err(format!("禁止包含上级目录跳转 (..): {}", raw));
        }
    }

    // Must be an absolute Windows drive path (`X:\...`) or UNC (`\\server\share\...`)
    let is_drive_abs = unified.len() >= 3
        && unified.as_bytes()[0].is_ascii_alphabetic()
        && unified.as_bytes()[1] == b':'
        && unified.as_bytes()[2] == b'\\';
    let is_bare_drive = unified.len() == 2
        && unified.as_bytes()[0].is_ascii_alphabetic()
        && unified.as_bytes()[1] == b':';
    let is_unc = unified.starts_with("\\\\") && unified.len() > 2;

    if is_bare_drive {
        return Err(format!("禁止清理磁盘根目录: {}", raw));
    }
    if !is_drive_abs && !is_unc {
        return Err(format!("仅允许清理绝对路径: {}", raw));
    }

    // Collapse repeated backslashes (preserving leading `\\` for UNC)
    let mut cleaned = String::with_capacity(unified.len());
    let chars: Vec<char> = unified.chars().collect();
    let start = if is_unc {
        cleaned.push_str("\\\\");
        2
    } else {
        0
    };
    let mut prev_slash = false;
    for &ch in &chars[start..] {
        if ch == '\\' {
            if !prev_slash {
                cleaned.push(ch);
                prev_slash = true;
            }
        } else {
            cleaned.push(ch);
            prev_slash = false;
        }
    }

    // Strip trailing backslash except for bare drive root like `C:\`
    while cleaned.len() > 3 && cleaned.ends_with('\\') {
        cleaned.pop();
    }

    Ok(cleaned)
}

/// Validates that a path is safe to purge (send to Recycle Bin or delete).
/// Enforces AGENTS.md §4: strictly blocks drive roots and critical Windows system directories.
pub fn validate_purge_path(raw: &str) -> Result<PathBuf, String> {
    let normalized = normalize_and_check_syntax(raw)?;
    let lower = normalized.to_ascii_lowercase();

    // 1. Block bare drive roots like `C:\`, `D:\`, `Z:\`
    if lower.len() == 3 && lower.ends_with(":\\") {
        return Err(format!("禁止清理磁盘根目录: {}", normalized));
    }

    // 2. Block UNC share root like `\\server\share`
    if lower.starts_with("\\\\") {
        let parts: Vec<&str> = lower[2..].split('\\').filter(|s| !s.is_empty()).collect();
        if parts.len() <= 2 {
            return Err(format!("禁止清理网络共享根目录: {}", normalized));
        }
        return Ok(PathBuf::from(normalized));
    }

    // Extract path relative to drive root (e.g. `c:\windows\system32` -> `windows\system32`)
    let rel = lower
        .get(3..)
        .unwrap_or("")
        .trim_end_matches('\\');

    if rel.is_empty() {
        return Err(format!("禁止清理磁盘根目录: {}", normalized));
    }

    // 3. Block virtual aggregation placeholder node (`其他小文件`)
    if rel.ends_with("\\其他小文件") || rel == "其他小文件" {
        return Err("「其他小文件」为统计聚合节点，请下钻进入目录后单独选择具体文件".to_string());
    }

    // 4. Block exact protected top-level directories & root boot/paging files
    if PROTECTED_EXACT_DIRS.iter().any(|&p| rel == p) {
        return Err(format!("受保护的系统关键目录禁止清理: {}", normalized));
    }
    if PROTECTED_ROOT_FILES.iter().any(|&f| rel == f) {
        return Err(format!("受保护的系统启动/虚拟内存文件禁止清理: {}", normalized));
    }

    // 5. Block protected subtrees in their entirety
    for &subtree in PROTECTED_SUBTREES {
        if rel == subtree || rel.starts_with(&format!("{}\\", subtree)) {
            return Err(format!("受保护的系统核心路径禁止清理: {}", normalized));
        }
    }

    // 6. Any path under `Windows\` is blocked UNLESS it is a concrete item inside an allowed temp root
    if rel.starts_with("windows\\") {
        let allowed = ALLOWED_WINDOWS_CHILD_ROOTS
            .iter()
            .any(|&prefix| rel.starts_with(prefix) && rel.len() > prefix.len());
        if !allowed {
            return Err(format!("受保护的 Windows 系统路径禁止清理: {}", normalized));
        }
    }

    // 7. Protect individual user profile root directory (`C:\Users\Admin`) and core profile roots
    //    (`AppData`, `AppData\Local`, `Desktop`, `Documents`, `NTUSER.DAT`, etc.) while allowing nested caches
    if let Some(after_users) = rel.strip_prefix("users\\") {
        if !after_users.contains('\\') {
            return Err(format!("禁止清理用户主目录根路径: {}", normalized));
        }
        if let Some((_, sub_rel)) = after_users.split_once('\\') {
            if PROTECTED_USER_EXACT_ITEMS.iter().any(|&item| sub_rel == item) {
                return Err(format!(
                    "受保护的用户核心目录/注册表文件禁止整目录清理: {}",
                    normalized
                ));
            }
        }
    }

    Ok(PathBuf::from(normalized))
}

fn normalized_components(path: &Path) -> Vec<String> {
    path.components()
        .filter_map(|c| match c {
            Component::Prefix(p) => Some(p.as_os_str().to_string_lossy().to_ascii_lowercase()),
            Component::RootDir => None,
            Component::Normal(s) => Some(s.to_string_lossy().to_ascii_lowercase()),
            _ => None,
        })
        .collect()
}

/// Removes duplicate or descendant paths when an ancestor directory is already scheduled for purge.
pub fn deduplicate_nested_paths(mut paths: Vec<PathBuf>) -> Vec<PathBuf> {
    paths.sort_by_key(|p| normalized_components(p).len());

    let mut kept: Vec<(PathBuf, Vec<String>)> = Vec::with_capacity(paths.len());
    for path in paths {
        let comps = normalized_components(&path);
        let covered_by_existing = kept.iter().any(|(_, parent_comps)| {
            parent_comps.len() <= comps.len() && comps[..parent_comps.len()] == parent_comps[..]
        });
        if !covered_by_existing {
            kept.push((path, comps));
        }
    }

    kept.into_iter().map(|(p, _)| p).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_drive_roots_and_verbatim_roots() {
        for bad in ["C:\\", "c:\\", "D:/", "Z:", "\\\\?\\C:\\", "   ", ""] {
            assert!(
                validate_purge_path(bad).is_err(),
                "expected '{}' to be rejected",
                bad
            );
        }
    }

    #[test]
    fn rejects_critical_windows_system_directories() {
        for bad in [
            "C:\\Windows",
            "c:\\windows\\",
            "C:\\Windows\\System32",
            "C:\\Windows\\System32\\kernel32.dll",
            "C:\\Windows\\SysWOW64\\ntdll.dll",
            "C:\\Windows\\WinSxS\\amd64_foo",
            "C:\\Windows\\Boot",
            "C:\\Windows\\Temp",
            "C:\\Windows\\explorer.exe",
            "C:\\Program Files",
            "C:\\Program Files (x86)",
            "C:\\ProgramData",
            "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform",
            "C:\\Users",
            "C:\\Users\\Admin",
            "C:\\Users\\Admin\\AppData",
            "C:\\Users\\Admin\\AppData\\Local",
            "C:\\Users\\Admin\\AppData\\Roaming",
            "C:\\Users\\Admin\\Desktop",
            "C:\\Users\\Admin\\Documents",
            "C:\\Users\\Admin\\NTUSER.DAT",
            "C:\\pagefile.sys",
            "C:\\hiberfil.sys",
            "C:\\swapfile.sys",
            "C:\\bootmgr",
            "C:\\EFI\\Microsoft\\Boot\\bootmgfw.efi",
            "D:\\$Recycle.Bin",
            "E:\\System Volume Information\\tracking.log",
            "D:\\Projects\\其他小文件",
        ] {
            assert!(
                validate_purge_path(bad).is_err(),
                "expected system path '{}' to be rejected",
                bad
            );
        }
    }

    #[test]
    fn rejects_relative_and_traversal_paths() {
        for bad in [
            "relative\\folder",
            ".\\temp",
            "C:\\Users\\Admin\\..\\..\\Windows\\System32",
            "\\\\.\\PhysicalDrive0",
            "\\\\?\\GLOBALROOT\\Device\\HarddiskVolume1",
            "\\\\nas\\share",
        ] {
            assert!(
                validate_purge_path(bad).is_err(),
                "expected unsafe path '{}' to be rejected",
                bad
            );
        }
    }

    #[test]
    fn allows_legitimate_user_caches_and_windows_temp_children() {
        for good in [
            "C:\\Windows\\Temp\\installer_cache.tmp",
            "C:\\Windows\\Temp\\old_extract_dir",
            "C:\\Users\\Admin\\AppData\\Local\\Temp\\foo",
            "D:\\Projects\\voidstat\\node_modules",
            "E:\\ComfyUI_Models\\LoRAs\\train_epoch_backups.safetensors",
            "\\\\nas\\media\\Movies\\old_clip.mkv",
        ] {
            assert!(
                validate_purge_path(good).is_ok(),
                "expected valid cache path '{}' to be allowed, got {:?}",
                good,
                validate_purge_path(good)
            );
        }
    }

    #[test]
    fn deduplicates_parent_and_child_paths() {
        let input = vec![
            PathBuf::from("D:\\Projects\\app\\node_modules\\react\\index.js"),
            PathBuf::from("D:\\Projects\\app\\node_modules"),
            PathBuf::from("D:\\Projects\\app\\node_modules\\vite"),
            PathBuf::from("E:\\Cache\\temp.bin"),
        ];
        let deduped = deduplicate_nested_paths(input);
        assert_eq!(deduped.len(), 2);
        assert!(deduped.contains(&PathBuf::from("D:\\Projects\\app\\node_modules")));
        assert!(deduped.contains(&PathBuf::from("E:\\Cache\\temp.bin")));
    }
}
