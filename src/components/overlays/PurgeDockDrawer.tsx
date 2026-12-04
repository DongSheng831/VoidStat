import { Trash2, X } from 'lucide-react';
import type { StagedItem } from '../../types';
import { formatSize } from '../../utils/format';

interface PurgeDockDrawerProps {
  open: boolean;
  stagedItems: StagedItem[];
  totalStagedGB: number;
  isPurging: boolean;
  onClose: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onExecutePurge: () => void;
}

export function PurgeDockDrawer({
  open,
  stagedItems,
  totalStagedGB,
  isPurging,
  onClose,
  onRemoveItem,
  onClearAll,
  onExecutePurge,
}: PurgeDockDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-x-0 bottom-14 z-40 px-4 lg:px-6 pb-3 pointer-events-none">
      <div className="max-w-2xl ml-auto bg-[#0B0B10] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden pointer-events-auto">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span className="text-sm font-semibold text-white">跨盘暂存清理舱 (Purge Dock)</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/[0.08] text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.05]">
          {stagedItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              暂存舱为空 · 可直接从任意盘符的嵌套矩形树图拖拽色块至此
            </div>
          ) : (
            stagedItems.map((item) => (
              <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                      {item.driveId}:\
                    </span>
                    <span className="text-xs font-medium text-zinc-100 truncate">{item.name}</span>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                    {item.fullPath}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-xs font-semibold text-rose-300">
                    {formatSize(item.sizeGB)}
                  </span>
                  <button
                    onClick={() => onRemoveItem(item.id)}
                    className="p-1 rounded hover:bg-white/[0.08] text-zinc-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="px-4 py-3 bg-[#060609] border-t border-white/[0.08] flex items-center justify-between">
          <button
            onClick={onClearAll}
            disabled={!stagedItems.length}
            className="text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-30"
          >
            清空列表
          </button>
          <button
            onClick={onExecutePurge}
            disabled={!stagedItems.length || isPurging}
            className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-semibold text-xs flex items-center gap-2 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {isPurging
                ? '正在跨盘清理并重算树图...'
                : `执行清理 (释放 ${formatSize(totalStagedGB)})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
