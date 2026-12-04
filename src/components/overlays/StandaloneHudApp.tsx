import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  ExternalLink,
  Flame,
  HardDrive,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import { TOTAL_RAM_GB } from '../../constants/palette';
import {
  focusMainDriveFromHud,
  hideNativeMiniHud,
  subscribeHudRefresh,
  systemApi,
} from '../../services/systemApi';
import type { ComputedDriveVolume, MemorySnapshotResponse } from '../../types';
import { formatSize } from '../../utils/format';
import { computeTree } from '../../utils/tree';

const BYTES_PER_GB = 1024 * 1024 * 1024;

export function StandaloneHudApp() {
  const [computedDrives, setComputedDrives] = useState<ComputedDriveVolume[]>([]);
  const [mem, setMem] = useState<MemorySnapshotResponse | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTrimming, setIsTrimming] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    };
  }, []);

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [vols, snap] = await Promise.all([
        systemApi.listDrives(),
        systemApi.getLiveMemorySnapshot(true),
      ]);
      setComputedDrives(
        vols.map((d) => ({
          ...d,
          root: {
            ...computeTree(d.root, d.id),
            isDriveRoot: true,
            driveTitle: d.name,
            driveType: d.driveType,
          },
        }))
      );
      if (snap) setMem(snap);
    } catch {
      // ignore transient errors while hidden
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void refreshAll();
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void systemApi.getLiveMemorySnapshot(true).then((snap) => {
        if (active && snap) setMem(snap);
      });
    }, 2500);

    const onVisibility = () => {
      if (!document.hidden) {
        void refreshAll();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let unlisten: (() => void) | null = null;
    void subscribeHudRefresh(() => {
      if (active) void refreshAll();
    }).then((fn) => {
      if (!active) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void hideNativeMiniHud();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      unlisten?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [refreshAll]);

  const handleTrim = async () => {
    if (isTrimming) return;
    setIsTrimming(true);
    try {
      const res = await systemApi.trimWorkingSet(
        mem?.processes ?? [],
        mem?.compressedGB ?? 3.1
      );
      if (res.snapshot) {
        setMem(res.snapshot);
      } else if (mem) {
        const nextProcesses = [...res.processes].sort((a, b) => b.activeGB - a.activeGB);
        const nextActive = nextProcesses.reduce((s, p) => s + p.activeGB, 0);
        const nextStandby = nextProcesses.reduce((s, p) => s + p.standbyGB, 0);
        const nextCompressed = res.nextCompressedGB;
        const nextUsed = nextActive + mem.wiredGB + nextCompressed;
        const nextFree = Math.max(0, mem.totalRamGB - nextUsed - nextStandby);
        setMem({
          ...mem,
          processes: nextProcesses,
          activeGB: nextActive,
          standbyGB: nextStandby,
          compressedGB: nextCompressed,
          usedGB: nextUsed,
          freeGB: nextFree,
          usedPct: mem.totalRamGB > 0 ? (nextUsed / mem.totalRamGB) * 100 : 0,
          standbyPct: mem.totalRamGB > 0 ? (nextStandby / mem.totalRamGB) * 100 : 0,
        });
      }
      const freedText =
        res.freedBytes !== undefined
          ? formatSize(res.freedBytes / BYTES_PER_GB)
          : `${res.freedGB.toFixed(2)} GB`;
      setFeedback(`已释放 ${freedText}（整理 ${res.trimmedProcesses ?? 0} 个进程，0 个软件被关闭）`);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 4000);
    } finally {
      setIsTrimming(false);
    }
  };

  const topProcesses = useMemo(
    () => (mem?.processes ? mem.processes.slice(0, 5) : []),
    [mem]
  );

  const lowSpaceDrive = useMemo(() => {
    return computedDrives.find((d) => {
      if (!Number.isFinite(d.capacityGB) || d.capacityGB <= 0) return false;
      const freeGB = Math.max(0, d.capacityGB - d.root.computedSize);
      const usedPct = (d.root.computedSize / d.capacityGB) * 100;
      return usedPct >= 88 || freeGB < 15;
    });
  }, [computedDrives]);

  const totalRamGB = mem?.totalRamGB ?? TOTAL_RAM_GB;
  const usedGB = mem?.usedGB ?? 0;
  const freeGB = Math.max(0, totalRamGB - usedGB);
  const usedPct = totalRamGB > 0 ? Math.min(100, Math.max(0, (usedGB / totalRamGB) * 100)) : 0;

  const activeGB = mem?.activeGB ?? 0;
  const wiredGB = mem?.wiredGB ?? 0;
  const compressedGB = mem?.compressedGB ?? 0;
  const standbyGB = mem?.standbyGB ?? 0;

  const activePct = totalRamGB > 0 ? Math.min(100, (activeGB / totalRamGB) * 100) : 0;
  const wiredPct = totalRamGB > 0 ? Math.min(100 - activePct, (wiredGB / totalRamGB) * 100) : 0;
  const compPct =
    totalRamGB > 0 ? Math.min(100 - activePct - wiredPct, (compressedGB / totalRamGB) * 100) : 0;
  const standbyPct =
    totalRamGB > 0
      ? Math.min(100 - activePct - wiredPct - compPct, (standbyGB / totalRamGB) * 100)
      : 0;

  const ramBadgeClass =
    usedPct >= 88
      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
      : usedPct >= 75
        ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
        : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300';

  return (
    <div className="w-screen h-screen bg-[#050507] text-zinc-100 border border-white/[0.15] rounded-2xl flex flex-col overflow-hidden select-none font-sans">
      {/* Top Drag Header */}
      <div
        data-tauri-drag-region
        className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 cursor-move shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
          <span className="text-xs font-mono font-semibold text-white tracking-tight">
            VOIDSTAT HUD
          </span>
          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border tabular-nums ${ramBadgeClass}`}>
            RAM {Math.round(usedPct)}%
          </span>
          {lowSpaceDrive && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300 truncate">
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              {lowSpaceDrive.label} 空间紧张
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => void refreshAll()}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-cyan-300 transition-colors"
            title="立即刷新数据"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
          </button>
          <button
            onClick={() => void focusMainDriveFromHud('ALL')}
            className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] text-zinc-300 hover:text-white flex items-center gap-1 transition-colors"
            title="打开 VoidStat 主窗口"
          >
            <ExternalLink className="w-3 h-3 text-cyan-400" />
            <span>主窗口</span>
          </button>
          <button
            onClick={() => void hideNativeMiniHud()}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
            title="隐藏 Mini HUD (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-3 flex-1 flex flex-col gap-2.5 overflow-hidden">
        {/* Live Memory Card */}
        <div className="bg-[#0B0B10] border border-white/[0.08] rounded-xl p-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-base font-semibold text-white">
                  {usedGB.toFixed(1)}{' '}
                  <span className="text-xs text-zinc-500 font-normal">
                    / {totalRamGB.toFixed(1)} GB
                  </span>
                </span>
                <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                  可用 {freeGB.toFixed(1)} GB
                </span>
              </div>
              <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-zinc-400 tabular-nums">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                  活跃 {activeGB.toFixed(1)}G
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                  内核 {wiredGB.toFixed(1)}G
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  压缩 {compressedGB.toFixed(1)}G
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                  待机 {standbyGB.toFixed(1)}G
                </span>
              </div>
            </div>

            <button
              onClick={() => void handleTrim()}
              disabled={isTrimming}
              className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-cyan-300 disabled:opacity-60 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isTrimming ? '整理中...' : '一键瘦身'}</span>
            </button>
          </div>

          {/* Segmented Memory Bar */}
          <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden flex mt-2.5">
            <div className="h-full bg-cyan-400 transition-all duration-300" style={{ width: `${activePct}%` }} />
            <div className="h-full bg-purple-400 transition-all duration-300" style={{ width: `${wiredPct}%` }} />
            <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${compPct}%` }} />
            <div className="h-full bg-zinc-500/70 transition-all duration-300" style={{ width: `${standbyPct}%` }} />
          </div>

          {feedback && (
            <div className="text-[10px] font-mono text-emerald-400 mt-1.5 truncate">
              ✓ {feedback}
            </div>
          )}
        </div>

        {/* Split Dual Columns: Top 5 RAM Processes + Live Disk Volumes */}
        <div className="grid grid-cols-12 gap-2.5 flex-1 min-h-0">
          {/* Left: Top 5 Memory Consumers */}
          <div className="col-span-6 bg-[#0B0B10] border border-white/[0.08] rounded-xl p-2.5 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <span className="text-[10px] font-mono text-zinc-400 flex items-center gap-1">
                <Cpu className="w-3 h-3 text-amber-400" />
                内存占用 TOP 5
              </span>
              <button
                onClick={() => void focusMainDriveFromHud('TAB:memory')}
                className="text-[10px] text-cyan-400 hover:text-cyan-300"
              >
                全部 →
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {topProcesses.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[11px] text-zinc-500">
                  正在采集进程...
                </div>
              ) : (
                topProcesses.map((proc, idx) => {
                  const sharePct =
                    totalRamGB > 0 ? Math.min(100, (proc.activeGB / totalRamGB) * 100) : 0;
                  return (
                    <button
                      key={proc.id}
                      onClick={() => void focusMainDriveFromHud('TAB:memory')}
                      className="w-full text-left px-2 py-1.5 rounded-lg bg-black/40 hover:bg-white/[0.06] border border-white/[0.05] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[9px] font-mono text-zinc-500 w-3 shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-zinc-100 font-medium truncate">{proc.name}</span>
                          {proc.count > 1 && (
                            <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                              ×{proc.count}
                            </span>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-300 shrink-0">
                          {proc.activeGB >= 1
                            ? `${proc.activeGB.toFixed(2)}G`
                            : `${Math.round(proc.activeGB * 1024)}M`}
                        </span>
                      </div>
                      <div className="h-1 bg-white/[0.05] rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-amber-400/80"
                          style={{ width: `${Math.max(4, sharePct * 2.5)}%` }}
                        />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Disk Capacity Overview */}
          <div className="col-span-6 bg-[#0B0B10] border border-white/[0.08] rounded-xl p-2.5 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <span className="text-[10px] font-mono text-zinc-400 flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-cyan-400" />
                磁盘余量 ({computedDrives.length})
              </span>
              <span className="text-[9px] text-zinc-500">点击直达树图</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {computedDrives.map((d) => {
                const cap = Number.isFinite(d.capacityGB) && d.capacityGB > 0 ? d.capacityGB : 0;
                const used = d.root.computedSize;
                const free = Math.max(0, cap - used);
                const pct = cap > 0 ? Math.min(100, Math.max(0, Math.round((used / cap) * 100))) : 0;
                const isHigh = pct >= 85 || (cap > 0 && free < 15);
                return (
                  <button
                    key={d.id}
                    onClick={() => void focusMainDriveFromHud(d.id)}
                    className="w-full text-left px-2 py-1.5 rounded-lg bg-black/40 hover:bg-white/[0.06] border border-white/[0.05] hover:border-cyan-400/35 transition-all"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-mono">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-white font-semibold shrink-0">{d.label}</span>
                        <span className="text-[10px] text-zinc-500 truncate">{d.name}</span>
                      </div>
                      <span
                        className={`tabular-nums text-[10px] font-semibold shrink-0 ${
                          isHigh ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        余 {formatSize(free)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="h-1 flex-1 bg-white/[0.06] rounded-full overflow-hidden">
                        <div
                          className={`h-full ${isHigh ? 'bg-rose-500' : 'bg-cyan-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-mono text-zinc-500 tabular-nums shrink-0">
                        {pct}% · {formatSize(cap)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Quick-Jump Action Bar */}
      <div className="px-3 py-2 border-t border-white/[0.08] bg-[#07070A] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => void focusMainDriveFromHud('TAB:storage')}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] text-zinc-200 flex items-center gap-1 transition-colors"
          >
            <HardDrive className="w-3 h-3 text-cyan-400" />
            <span>磁盘透镜</span>
          </button>
          <button
            onClick={() => void focusMainDriveFromHud('TAB:blackholes')}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] text-zinc-200 flex items-center gap-1 transition-colors"
          >
            <Flame className="w-3 h-3 text-amber-400" />
            <span>空间黑洞</span>
          </button>
          <button
            onClick={() => void focusMainDriveFromHud('TAB:memory')}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] text-zinc-200 flex items-center gap-1 transition-colors"
          >
            <Cpu className="w-3 h-3 text-purple-400" />
            <span>内存指挥台</span>
          </button>
        </div>
        <span className="text-[9px] font-mono text-zinc-500">ALT+SHIFT+V / ESC 隐藏</span>
      </div>
    </div>
  );
}
