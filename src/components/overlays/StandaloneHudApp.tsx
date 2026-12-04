import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Zap } from 'lucide-react';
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
    try {
      const [vols, snap] = await Promise.all([
        systemApi.listDrives(),
        systemApi.getLiveMemorySnapshot(),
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
      const res = await systemApi.trimWorkingSet([], 0);
      if (res.snapshot) setMem(res.snapshot);
      const freedText =
        res.freedBytes !== undefined
          ? formatSize(res.freedBytes / BYTES_PER_GB)
          : `${res.freedGB.toFixed(2)} GB`;
      setFeedback(`已释放 ${freedText}（整理 ${res.trimmedProcesses ?? 0} 个进程）`);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 3500);
    } finally {
      setIsTrimming(false);
    }
  };

  const topProcess = useMemo(
    () => (mem?.processes?.length ? mem.processes[0] : undefined),
    [mem]
  );

  const totalRamGB = mem?.totalRamGB ?? TOTAL_RAM_GB;
  const usedGB = mem?.usedGB ?? 0;

  return (
    <div className="w-screen h-screen bg-[#050507] text-zinc-100 border border-white/[0.15] rounded-2xl flex flex-col overflow-hidden select-none font-sans">
      <div
        data-tauri-drag-region
        className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between cursor-move"
      >
        <div className="flex items-center gap-2 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-mono font-semibold text-white">
            VOIDSTAT MINI HUD · {computedDrives.length} VOLUMES ONLINE
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-zinc-500 border border-white/[0.08] px-1.5 py-0.5 rounded">
            ALT+SHIFT+V / ESC
          </span>
          <button
            onClick={() => void hideNativeMiniHud()}
            className="p-1 rounded hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
            title="隐藏 Mini HUD"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-4 overflow-hidden">
        <div className="grid grid-cols-3 gap-2.5 overflow-y-auto pr-1 flex-1">
          {computedDrives.map((d) => {
            const pct =
              Number.isFinite(d.capacityGB) && d.capacityGB > 0
                ? Math.min(100, Math.max(0, Math.round((d.root.computedSize / d.capacityGB) * 100)))
                : 0;
            return (
              <button
                key={d.id}
                onClick={() => void focusMainDriveFromHud(d.id)}
                className="bg-[#0B0B10] hover:bg-white/[0.06] border border-white/[0.08] hover:border-cyan-400/40 rounded-xl p-2.5 text-left transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-mono mb-1">
                    <span className="text-white font-semibold">{d.label}</span>
                    <span className="text-zinc-400 tabular-nums">{pct}%</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate mb-1.5">{d.name}</div>
                </div>
                <div>
                  <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${pct > 85 ? 'bg-rose-500' : 'bg-cyan-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400 mt-1.5 tabular-nums">
                    余 {formatSize(Math.max(0, d.capacityGB - d.root.computedSize))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="bg-[#0B0B10] border border-white/[0.07] rounded-xl p-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-mono text-zinc-500">PHYSICAL MEMORY (LIVE)</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-white mt-0.5">
              {usedGB.toFixed(2)}{' '}
              <span className="text-xs text-zinc-500 font-normal">
                / {totalRamGB.toFixed(1)} GB
              </span>
            </div>
            {feedback ? (
              <div className="text-[11px] font-mono text-emerald-400 mt-1 truncate">{feedback}</div>
            ) : (
              topProcess && (
                <div className="text-[11px] text-zinc-400 mt-1 truncate">
                  最高占用：<span className="text-amber-400">{topProcess.name}</span> (
                  {topProcess.activeGB.toFixed(2)} GB)
                </div>
              )
            )}
          </div>
          <button
            onClick={() => void handleTrim()}
            disabled={isTrimming}
            className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-cyan-300 disabled:opacity-60 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{isTrimming ? '整理中...' : '立即瘦身'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
