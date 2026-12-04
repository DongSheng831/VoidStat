import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck, Trash2, X } from 'lucide-react';
import type { StagedItem } from '../../types';
import { formatSize } from '../../utils/format';
import { classifyPathSafety } from '../../utils/safety';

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
  const [cautionConfirmed, setCautionConfirmed] = useState(false);

  const assessedItems = stagedItems.map((item) => {
    const assessment =
      item.safetyLevel && item.safetyReason
        ? { level: item.safetyLevel, badge: item.safetyLevel === 'caution' ? '高危程序/配置' : '安全可清', reason: item.safetyReason }
        : classifyPathSafety(item.fullPath, item.name, false);
    return { item, assessment };
  });

  const cautionCount = assessedItems.filter((x) => x.assessment.level === 'caution').length;

  useEffect(() => {
    setCautionConfirmed(false);
  }, [open, stagedItems.length]);

  if (!open) return null;

  const canExecute =
    stagedItems.length > 0 && !isPurging && (cautionCount === 0 || cautionConfirmed);

  return (
    <div className="fixed inset-x-0 bottom-14 z-40 px-4 lg:px-6 pb-3 pointer-events-none">
      <div className="max-w-2xl ml-auto bg-[#0B0B10] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden pointer-events-auto">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span className="text-sm font-semibold text-white">跨盘暂存清理舱 (Purge Dock)</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              <ShieldCheck className="w-3 h-3" />
              默认移入回收站可还原
            </span>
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
            assessedItems.map(({ item, assessment }) => {
              const isCaution = assessment.level === 'caution';
              return (
                <div
                  key={item.id}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                    isCaution ? 'bg-amber-500/[0.05]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                        {item.driveId}:\
                      </span>
                      <span className="text-xs font-medium text-zinc-100 truncate">
                        {item.name}
                      </span>
                      {isCaution && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 shrink-0">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          {assessment.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                      {item.fullPath}
                    </div>
                    {isCaution && (
                      <div className="text-[10px] text-amber-300/85 mt-0.5">
                        {assessment.reason}
                      </div>
                    )}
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
              );
            })
          )}
        </div>

        {cautionCount > 0 && (
          <div className="px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/25">
            <label className="flex items-start gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cautionConfirmed}
                onChange={(e) => setCautionConfirmed(e.target.checked)}
                className="mt-0.5 accent-amber-400"
              />
              <span className="text-[11px] text-amber-200 leading-relaxed">
                清单中包含 <strong>{cautionCount}</strong> 项高危程序/应用数据目录，手动删除可能导致对应软件异常。我已核对路径并确认移入回收站。
              </span>
            </label>
          </div>
        )}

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
            disabled={!canExecute}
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
