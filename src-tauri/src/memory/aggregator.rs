use std::collections::{HashMap, HashSet, VecDeque};

use super::models::{ProcessGroup, SubProcessInfo};

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;
pub const SPARKLINE_LEN: usize = 24;
const MAX_GROUPS: usize = 24;
const MAX_SUBS_PER_GROUP: usize = 12;

#[derive(Debug, Clone)]
pub struct RawProcessSample {
    pub pid: u32,
    pub raw_name: String,
    pub memory_bytes: u64,
    pub cpu_pct: f64,
}

fn round2(val: f64) -> f64 {
    (val * 100.0).round() / 100.0
}

fn round1(val: f64) -> f64 {
    (val * 10.0).round() / 10.0
}

/// Maps raw Windows process names to clean, user-friendly grouped application identifiers.
pub fn normalize_app_group(raw_name: &str) -> (String, String, &'static str) {
    let trimmed = raw_name.trim();
    let lower = trimmed.to_ascii_lowercase();
    let stem = lower.strip_suffix(".exe").unwrap_or(&lower);

    match stem {
        "chrome" => ("app-chrome".into(), "Google Chrome".into(), "game"),
        "msedge" | "msedgewebview2" => ("app-edge".into(), "Microsoft Edge / WebView2".into(), "game"),
        "firefox" => ("app-firefox".into(), "Mozilla Firefox".into(), "game"),
        "code" => ("app-vscode".into(), "VS Code".into(), "code"),
        "cursor" => ("app-cursor".into(), "Cursor".into(), "code"),
        "antigravity" => ("app-antigravity".into(), "Antigravity".into(), "code"),
        "rust-analyzer" | "cargo" | "rustc" | "node" => (
            format!("app-{}", stem),
            match stem {
                "rust-analyzer" => "rust-analyzer (LSP)".into(),
                "node" => "Node.js Runtime".into(),
                _ => stem.to_string(),
            },
            "code",
        ),
        "python" | "pythonw" | "ollama" | "ollama_llama_server" => (
            "app-python-ai".into(),
            "Python / Local AI".into(),
            "ai",
        ),
        "vmmem" | "vmmemwsl" | "com.docker.backend" | "docker desktop" | "dockerd" => (
            "app-docker-wsl".into(),
            "Docker Desktop (WSL)".into(),
            "cache",
        ),
        "steam" | "steamwebhelper" | "steamservice" => ("app-steam".into(), "Steam".into(), "game"),
        "wechat" | "wechatappex" | "weixin" => ("app-wechat".into(), "微信 (WeChat)".into(), "cache"),
        "qq" | "qqnt" => ("app-qq".into(), "QQ".into(), "cache"),
        "telegram" => ("app-telegram".into(), "Telegram".into(), "cache"),
        "discord" => ("app-discord".into(), "Discord".into(), "game"),
        "adobe premiere pro" | "afterfx" | "photoshop" => (
            format!("app-{}", stem.replace(' ', "-")),
            trimmed.strip_suffix(".exe").unwrap_or(trimmed).to_string(),
            "ai",
        ),
        "svchost" | "explorer" | "dwm" | "memory compression" | "system" | "searchindexer"
        | "msmpeng" => (
            format!("app-{}", stem.replace(' ', "-")),
            trimmed.to_string(),
            "system",
        ),
        _ => {
            let display = trimmed
                .strip_suffix(".exe")
                .or_else(|| trimmed.strip_suffix(".EXE"))
                .unwrap_or(trimmed);
            let display_str = if display.is_empty() {
                trimmed.to_string()
            } else {
                display.to_string()
            };
            let key = format!("app-{}", stem.replace(' ', "-"));
            let category = if stem.contains("gpu")
                || stem.contains("cuda")
                || stem.contains("ffmpeg")
                || stem.contains("obs")
                || stem.contains("davinci")
            {
                "ai"
            } else if stem.contains("game") || stem.contains("epic") || stem.contains("riot") {
                "game"
            } else if stem.contains("cache") || stem.contains("updater") || stem.contains("sync") {
                "cache"
            } else {
                "code"
            };
            (key, display_str, category)
        }
    }
}

struct GroupAcc {
    id: String,
    name: String,
    category: &'static str,
    total_bytes: u64,
    cpu_pct: f64,
    subs: Vec<(u32, String, u64)>,
}

/// Aggregates flat OS processes into application-level groups and updates rolling sparklines.
pub fn aggregate_processes(
    samples: &[RawProcessSample],
    sparklines: &mut HashMap<String, VecDeque<f64>>,
    standby_ratio: f64,
) -> Vec<ProcessGroup> {
    let mut grouped: HashMap<String, GroupAcc> = HashMap::new();

    for sample in samples {
        if sample.memory_bytes == 0 {
            continue;
        }
        let (group_id, display_name, category) = normalize_app_group(&sample.raw_name);
        let entry = grouped.entry(group_id.clone()).or_insert_with(|| GroupAcc {
            id: group_id,
            name: display_name,
            category,
            total_bytes: 0,
            cpu_pct: 0.0,
            subs: Vec::new(),
        });
        entry.total_bytes = entry.total_bytes.saturating_add(sample.memory_bytes);
        entry.cpu_pct += sample.cpu_pct;
        entry
            .subs
            .push((sample.pid, sample.raw_name.clone(), sample.memory_bytes));
    }

    let mut accs: Vec<GroupAcc> = grouped.into_values().collect();
    accs.sort_by(|a, b| b.total_bytes.cmp(&a.total_bytes).then_with(|| a.name.cmp(&b.name)));
    accs.truncate(MAX_GROUPS);

    let clamped_standby_ratio = standby_ratio.clamp(0.05, 0.35);
    let mut active_ids: HashSet<String> = HashSet::with_capacity(accs.len());

    let result: Vec<ProcessGroup> = accs
        .into_iter()
        .map(|mut acc| {
            active_ids.insert(acc.id.clone());
            let active_gb = round2((acc.total_bytes as f64) / BYTES_PER_GB);
            let standby_gb = round2(active_gb * clamped_standby_ratio);
            let cpu_pct = round1(acc.cpu_pct.min(100.0));
            let count = acc.subs.len();

            acc.subs.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.cmp(&b.0)));
            let subs: Vec<SubProcessInfo> = acc
                .subs
                .into_iter()
                .take(MAX_SUBS_PER_GROUP)
                .map(|(pid, name, bytes)| SubProcessInfo {
                    pid,
                    name,
                    mem_gb: round2((bytes as f64) / BYTES_PER_GB),
                })
                .collect();

            let hist = sparklines
                .entry(acc.id.clone())
                .or_insert_with(|| VecDeque::from(vec![active_gb; SPARKLINE_LEN]));
            hist.push_back(active_gb);
            while hist.len() > SPARKLINE_LEN {
                hist.pop_front();
            }
            let sparkline: Vec<f64> = hist.iter().copied().collect();

            ProcessGroup {
                id: acc.id,
                name: acc.name,
                count,
                active_gb,
                standby_gb,
                cpu_pct,
                category: acc.category.to_string(),
                sparkline,
                subs,
            }
        })
        .collect();

    // Evict exited processes so sparkline history never grows unbounded over long uptimes
    sparklines.retain(|id, _| active_ids.contains(id));
    if sparklines.capacity() > 128 {
        sparklines.shrink_to_fit();
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merges_same_app_processes_and_sorts_descending() {
        let gb = 1024_u64 * 1024 * 1024;
        let samples = vec![
            RawProcessSample {
                pid: 1001,
                raw_name: "chrome.exe".into(),
                memory_bytes: gb,
                cpu_pct: 2.5,
            },
            RawProcessSample {
                pid: 1002,
                raw_name: "chrome.exe".into(),
                memory_bytes: 2 * gb,
                cpu_pct: 1.5,
            },
            RawProcessSample {
                pid: 2001,
                raw_name: "Code.exe".into(),
                memory_bytes: gb / 2,
                cpu_pct: 1.0,
            },
            RawProcessSample {
                pid: 2002,
                raw_name: "Code.exe".into(),
                memory_bytes: gb,
                cpu_pct: 2.0,
            },
        ];

        let mut sparklines = HashMap::new();
        let groups = aggregate_processes(&samples, &mut sparklines, 0.2);

        assert_eq!(groups.len(), 2);
        assert_eq!(groups[0].name, "Google Chrome");
        assert_eq!(groups[0].count, 2);
        assert!((groups[0].active_gb - 3.0).abs() < 0.02);
        assert_eq!(groups[0].subs[0].pid, 1002);

        assert_eq!(groups[1].name, "VS Code");
        assert_eq!(groups[1].count, 2);
        assert!((groups[1].active_gb - 1.5).abs() < 0.02);
        assert_eq!(groups[1].subs[0].pid, 2002);
    }

    #[test]
    fn keeps_sparkline_bounded_to_24_points() {
        let mb = 1024_u64 * 1024;
        let mut sparklines = HashMap::new();
        for i in 1..=35_u64 {
            let sample = vec![RawProcessSample {
                pid: 42,
                raw_name: "chrome.exe".into(),
                memory_bytes: i * 100 * mb,
                cpu_pct: 1.0,
            }];
            let groups = aggregate_processes(&sample, &mut sparklines, 0.15);
            assert_eq!(groups[0].sparkline.len(), SPARKLINE_LEN);
        }
    }

    #[test]
    fn evicts_stale_sparkline_entries_for_exited_processes() {
        let mb = 1024_u64 * 1024;
        let mut sparklines = HashMap::new();

        let first = vec![
            RawProcessSample {
                pid: 1,
                raw_name: "chrome.exe".into(),
                memory_bytes: 200 * mb,
                cpu_pct: 1.0,
            },
            RawProcessSample {
                pid: 2,
                raw_name: "temp_tool.exe".into(),
                memory_bytes: 100 * mb,
                cpu_pct: 0.5,
            },
        ];
        aggregate_processes(&first, &mut sparklines, 0.15);
        assert_eq!(sparklines.len(), 2);

        // temp_tool.exe exited on next tick
        let second = vec![RawProcessSample {
            pid: 1,
            raw_name: "chrome.exe".into(),
            memory_bytes: 220 * mb,
            cpu_pct: 1.0,
        }];
        aggregate_processes(&second, &mut sparklines, 0.15);
        assert_eq!(sparklines.len(), 1);
        assert!(sparklines.contains_key("app-chrome"));
    }
}
