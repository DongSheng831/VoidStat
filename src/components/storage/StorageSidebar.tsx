import { LayoutGrid, PieChart } from 'lucide-react';
import { CATEGORY_META } from '../../constants/palette';
import type { ComputedDriveVolume, FileNode, VizMode } from '../../types';
import { formatSize } from '../../utils/format';

interface StorageSidebarProps {
  activeDriveObj: ComputedDriveVolume | null;
  computedDrivesCount: number;
  allDrivesUsedGB: number;
  totalAllCapacityGB: number;
  vizMode: VizMode;
  currentRoot: FileNode;
  hoveredAncestors: Set<string>;
  stagedIds: Set<string>;
  onChangeVizMode: (mode: VizMode) => void;
  onHoverNode: (nodeId: string | null) => void;
  onDrillDown: (node: FileNode) => void;
  onStageItem: (node: FileNode) => void;
}

export function StorageSidebar({
  activeDriveObj,
  computedDrivesCount,
  allDrivesUsedGB,
  totalAllCapacityGB,
  vizMode,
  currentRoot,
  hoveredAncestors,
  stagedIds,
  onChangeVizMode,
  onHoverNode,
  onDrillDown,
  onStageItem,
}: StorageSidebarProps) {
  const usedGB = activeDriveObj ? activeDriveObj.root.computedSize : allDrivesUsedGB;
  const capacityGB = activeDriveObj ? activeDriveObj.capacityGB : totalAllCapacityGB;
  const rawPct =
    Number.isFinite(capacityGB) && capacityGB > 0 ? (usedGB / capacityGB) * 100 : 0;
  const usagePct = Math.min(100, Math.max(0, Math.round(rawPct)));

  return (
    <aside className="lg:col-span-3 flex flex-col gap-3">
      <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-3.5">
        <div className="flex items-center justify-between mb-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-semibold text-white">
                {activeDriveObj ? activeDriveObj.label : 'ALL'}
              </span>
              <span className="text-xs text-zinc-400 truncate">
                {activeDriveObj ? activeDriveObj.name : `全部 ${computedDrivesCount} 个磁盘卷`}
              </span>
            </div>
            <div className="text-[10px] font-mono text-zinc-500 mt-0.5 truncate">
              {activeDriveObj ? activeDriveObj.hardware : 'NVMe · HDD · USB · NAS 全景汇总'}
            </div>
          </div>
          <div className="text-right font-mono tabular-nums shrink-0">
            <div className="text-base font-semibold text-white">{usagePct}%</div>
            <div className="text-[10px] text-emerald-400">{formatSize(usedGB)}</div>
          </div>
        </div>

        <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-purple-400 to-amber-400 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, rawPct))}%` }}
          />
        </div>

        {/* Viz Switch */}
        <div className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-1.5">
          <button
            onClick={() => onChangeVizMode('treemap')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              vizMode === 'treemap'
                ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                : 'bg-[#050507] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>嵌套树图</span>
          </button>
          <button
            onClick={() => onChangeVizMode('sunburst')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
              vizMode === 'sunburst'
                ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                : 'bg-[#050507] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>旭日图</span>
          </button>
        </div>
      </div>

      {/* Synced Directory / Volume Ranking */}
      <div className="bg-[#09090B] border border-white/[0.08] rounded-xl flex flex-col flex-1 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-200">
            {currentRoot.id === 'ALL-ROOT' ? '各盘符占用排行' : '当前目录排行'}
          </span>
          <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
            {(currentRoot.children || []).length} 项
          </span>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] max-h-[460px]">
          {(currentRoot.children || []).map((item) => {
            const meta = CATEGORY_META[item.category] || CATEGORY_META.code;
            const pct = (item.computedSize / (currentRoot.computedSize || 1)) * 100;
            const isSyncedHover = hoveredAncestors.has(item.id);
            const isStaged = stagedIds.has(item.id);

            return (
              <div
                key={item.id}
                draggable={!isStaged && !item.isDriveRoot}
                onDragStart={(e) => {
                  if (item.isDriveRoot) return;
                  e.dataTransfer.setData('text/plain', item.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onMouseEnter={() => onHoverNode(item.id)}
                onMouseLeave={() => onHoverNode(null)}
                onClick={() => item.type === 'folder' && onDrillDown(item)}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                  item.type === 'folder' ? 'cursor-pointer' : 'cursor-grab'
                } ${isSyncedHover ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }}
                    />
                    <span className="text-xs font-medium text-zinc-200 truncate">
                      {item.isDriveRoot ? `${item.name} ${item.driveTitle}` : item.name}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex-1 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, pct)}%`,
                          backgroundColor: isStaged ? '#F43F5E' : meta.color,
                        }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-[10px] text-zinc-500">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono tabular-nums text-xs font-semibold text-white">
                    {formatSize(item.computedSize)}
                  </div>
                  {!item.isDriveRoot &&
                    (!isStaged ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onStageItem(item);
                        }}
                        className="text-[10px] text-zinc-500 hover:text-rose-400 transition-colors"
                      >
                        + 暂存
                      </button>
                    ) : (
                      <span className="text-[10px] text-rose-400 font-mono">已暂存</span>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
