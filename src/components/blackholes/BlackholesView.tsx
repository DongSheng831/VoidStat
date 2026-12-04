import { Sparkles } from 'lucide-react';
import type { BlackholeGroup, ComputedDriveVolume, FileNode } from '../../types';
import { formatSize } from '../../utils/format';

interface BlackholesViewProps {
  computedDrives: ComputedDriveVolume[];
  blackholeGroups: BlackholeGroup[];
  blackholeDriveFilter: string;
  stagedIds: Set<string>;
  onChangeDriveFilter: (driveId: string) => void;
  onStageItem: (node: FileNode) => void;
  onStageMultiple: (nodes: FileNode[]) => void;
}

export function BlackholesView({
  computedDrives,
  blackholeGroups,
  blackholeDriveFilter,
  stagedIds,
  onChangeDriveFilter,
  onStageItem,
  onStageMultiple,
}: BlackholesViewProps) {
  const totalReclaimableGB = blackholeGroups.reduce(
    (sum, g) => sum + g.items.reduce((s, i) => s + i.computedSize, 0),
    0
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>ALL-VOLUME BLACKHOLE SCANNER</span>
            </div>
            <h2 className="text-lg font-semibold text-white mt-1">跨全盘「空间黑洞」智能透视</h2>
            <p className="text-xs text-zinc-400 mt-1">
              自动横跨全部 {computedDrives.length}{' '}
              个挂载卷，精准识别构建缓存、WSL 虚拟磁盘、冗余 AI 权重与移动盘临时素材。
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] font-mono text-zinc-500">当前筛选可回收</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-amber-400">
                {formatSize(totalReclaimableGB)}
              </div>
            </div>
            <button
              onClick={() => onStageMultiple(blackholeGroups.flatMap((g) => g.items))}
              className="px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-semibold text-xs transition-colors shrink-0"
            >
              一键全部暂存
            </button>
          </div>
        </div>

        {/* Drive Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-3 border-t border-white/[0.06]">
          <button
            onClick={() => onChangeDriveFilter('ALL')}
            className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
              blackholeDriveFilter === 'ALL'
                ? 'bg-white/[0.12] border-white/30 text-white'
                : 'border-white/[0.08] text-zinc-500 hover:text-zinc-200'
            }`}
          >
            全部盘符
          </button>
          {computedDrives.map((d) => (
            <button
              key={d.id}
              onClick={() => onChangeDriveFilter(d.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                blackholeDriveFilter === d.id
                  ? 'bg-cyan-400/20 border-cyan-400/40 text-cyan-200'
                  : 'border-white/[0.08] text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {d.label} {d.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {blackholeGroups.map((group) => (
          <div
            key={group.id}
            className="bg-[#09090B] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between pb-3 border-b border-white/[0.06]">
                <div>
                  <h3 className="text-sm font-semibold text-white">{group.title}</h3>
                  <p className="text-[10px] font-mono text-zinc-500">{group.en}</p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-white">
                  {formatSize(group.items.reduce((s, i) => s + i.computedSize, 0))}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {group.items.map((item) => {
                  const isStaged = stagedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg bg-[#050507] border border-white/[0.05] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                            {item.driveId}:\
                          </span>
                          <span className="text-xs font-medium text-zinc-200 truncate">
                            {item.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-1 truncate">{item.cleanReason}</p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono tabular-nums text-xs font-semibold text-zinc-200">
                          {formatSize(item.computedSize)}
                        </span>
                        <button
                          onClick={() => onStageItem(item)}
                          disabled={isStaged}
                          className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                            isStaged
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                              : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/[0.08] text-zinc-300'
                          }`}
                        >
                          {isStaged ? '已暂存' : '+ 暂存'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
