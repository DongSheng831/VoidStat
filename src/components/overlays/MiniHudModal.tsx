import { Zap } from 'lucide-react';
import type { ComputedDriveVolume, ProcessGroup, RamStats } from '../../types';
import { formatSize } from '../../utils/format';

interface MiniHudModalProps {
  open: boolean;
  totalRamGB: number;
  computedDrives: ComputedDriveVolume[];
  ramStats: RamStats;
  topRamProcess: ProcessGroup | undefined;
  isTrimming: boolean;
  onClose: () => void;
  onSelectDrive: (driveId: string) => void;
  onSmartTrim: () => void;
}

export function MiniHudModal({
  open,
  totalRamGB,
  computedDrives,
  ramStats,
  topRamProcess,
  isTrimming,
  onClose,
  onSelectDrive,
  onSmartTrim,
}: MiniHudModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center pt-20 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#050507] border border-white/[0.15] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-xs font-mono font-semibold text-white">
              VOIDSTAT MINI HUD · {computedDrives.length} VOLUMES ONLINE
            </span>
          </div>
          <span className="text-[10px] font-mono text-zinc-500 border border-white/[0.08] px-1.5 py-0.5 rounded">
            ESC 关闭
          </span>
        </div>
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
            {computedDrives.map((d) => {
              const pct =
                Number.isFinite(d.capacityGB) && d.capacityGB > 0
                  ? Math.min(100, Math.max(0, Math.round((d.root.computedSize / d.capacityGB) * 100)))
                  : 0;
              return (
                <button
                  key={d.id}
                  onClick={() => {
                    onSelectDrive(d.id);
                    onClose();
                  }}
                  className="bg-[#0B0B10] hover:bg-white/[0.06] border border-white/[0.08] hover:border-cyan-400/40 rounded-xl p-2.5 text-left transition-all"
                >
                  <div className="flex items-center justify-between text-xs font-mono mb-1">
                    <span className="text-white font-semibold">{d.label}</span>
                    <span className="text-zinc-400 tabular-nums">{pct}%</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate mb-1.5">{d.name}</div>
                  <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${pct > 85 ? 'bg-rose-500' : 'bg-cyan-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400 mt-1.5 tabular-nums">
                    余 {formatSize(Math.max(0, d.capacityGB - d.root.computedSize))}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="bg-[#0B0B10] border border-white/[0.07] rounded-xl p-3.5 flex items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-mono text-zinc-500">PHYSICAL MEMORY (DDR5)</div>
              <div className="font-mono tabular-nums text-lg font-semibold text-white mt-0.5">
                {ramStats.used.toFixed(2)}{' '}
                <span className="text-xs text-zinc-500 font-normal">/ {totalRamGB.toFixed(1)} GB</span>
              </div>
              {topRamProcess && (
                <div className="text-[11px] text-zinc-400 mt-1">
                  最高占用：<span className="text-amber-400">{topRamProcess.name}</span> (
                  {topRamProcess.activeGB.toFixed(2)} GB)
                </div>
              )}
            </div>
            <button
              onClick={onSmartTrim}
              disabled={isTrimming}
              className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-cyan-300 font-semibold text-xs flex items-center gap-1.5 shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>立即瘦身</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
