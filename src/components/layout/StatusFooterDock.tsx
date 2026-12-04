import type React from 'react';
import { RotateCcw, Trash2, Zap } from 'lucide-react';
import { TOTAL_RAM_GB } from '../../constants/palette';
import type { RamStats, StagedItem } from '../../types';
import { formatSize } from '../../utils/format';

interface StatusFooterDockProps {
  totalRamGB: number;
  ramStats: RamStats;
  isTrimming: boolean;
  isScanning: boolean;
  stagedItems: StagedItem[];
  totalStagedGB: number;
  isDragOverDock: boolean;
  onOpenMemoryTab: () => void;
  onSmartTrim: () => void;
  onResetMockData: () => void;
  onTogglePurgeDrawer: () => void;
  onDragOverDock: (e: React.DragEvent) => void;
  onDragLeaveDock: () => void;
  onDropOnDock: (e: React.DragEvent) => void;
}

export function StatusFooterDock({
  totalRamGB,
  ramStats,
  isTrimming,
  isScanning,
  stagedItems,
  totalStagedGB,
  isDragOverDock,
  onOpenMemoryTab,
  onSmartTrim,
  onResetMockData,
  onTogglePurgeDrawer,
  onDragOverDock,
  onDragLeaveDock,
  onDropOnDock,
}: StatusFooterDockProps) {
  const bytesPerGb = 1024 * 1024 * 1024;
  const totalGB =
    ramStats.totalBytes && ramStats.totalBytes > 0
      ? ramStats.totalBytes / bytesPerGb
      : totalRamGB > 0
        ? totalRamGB
        : TOTAL_RAM_GB;
  const usedGB =
    ramStats.usedBytes !== undefined && ramStats.usedBytes >= 0
      ? ramStats.usedBytes / bytesPerGb
      : ramStats.used;
  const usedPct = totalGB > 0 ? Math.min(100, Math.max(0, (usedGB / totalGB) * 100)) : 0;
  const standbyPct =
    totalGB > 0 ? Math.min(100 - usedPct, Math.max(0, (ramStats.standby / totalGB) * 100)) : 0;

  return (
    <footer className="fixed bottom-0 inset-x-0 h-14 bg-[#07070A]/95 backdrop-blur-md border-t border-white/[0.08] px-4 lg:px-5 flex items-center justify-between gap-4 z-30">
      <div className="flex items-center gap-3">
        <button onClick={onOpenMemoryTab} className="flex items-center gap-2.5 group">
          <span className="text-[11px] font-mono text-zinc-500">RAM</span>
          <span className="font-mono tabular-nums text-xs font-semibold text-white group-hover:text-cyan-300 transition-colors">
            {usedGB.toFixed(1)} / {totalGB.toFixed(1)} GB
          </span>
          <div className="hidden sm:flex w-28 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${usedPct}%` }}
            />
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${standbyPct}%` }}
            />
          </div>
        </button>
        <button
          onClick={onSmartTrim}
          disabled={isTrimming}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-cyan-400/20 border border-white/[0.08] hover:border-cyan-400/40 text-xs text-zinc-200 hover:text-cyan-200 transition-all"
        >
          <Zap className="w-3 h-3 text-cyan-400" />
          <span>一键瘦身</span>
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          onClick={onResetMockData}
          disabled={isScanning}
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded text-[11px] text-zinc-500 hover:text-zinc-300 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>重置数据</span>
        </button>

        <div
          onDragOver={onDragOverDock}
          onDragLeave={onDragLeaveDock}
          onDrop={onDropOnDock}
          onClick={onTogglePurgeDrawer}
          className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg border cursor-pointer transition-all select-none ${
            isDragOverDock
              ? 'bg-rose-500/25 border-rose-400 scale-105 shadow-[0_0_20px_rgba(244,63,94,0.35)]'
              : stagedItems.length > 0
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                : 'bg-[#101015] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
          }`}
        >
          <Trash2 className={`w-3.5 h-3.5 ${stagedItems.length > 0 ? 'text-rose-400' : ''}`} />
          <span className="text-xs font-medium">
            {isDragOverDock ? '松手加入暂存舱' : '暂存清理舱'}
          </span>
          <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded bg-black/50 text-white">
            {stagedItems.length > 0 ? `${stagedItems.length} 项 · ${formatSize(totalStagedGB)}` : '0 B'}
          </span>
        </div>
      </div>
    </footer>
  );
}
