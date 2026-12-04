import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_META } from '../../constants/palette';
import type { CategoryKey, DepthSetting, FileNode } from '../../types';
import { formatSize } from '../../utils/format';
import { classifyPathSafety } from '../../utils/safety';
import { squarifyLayout } from '../../utils/treemap';
import { type LayoutTreeNode, NestedTreemapNode } from './NestedTreemapNode';

const MAX_TREEMAP_DOM_NODES = 600;
const MIN_SUBDIVIDE_W = 24;
const MIN_SUBDIVIDE_H = 18;
const MIN_TILE_W = 4;
const MIN_TILE_H = 4;

interface TooltipState {
  node: FileNode;
  parentNode: FileNode;
  x: number;
  y: number;
}

interface NestedTreemapViewportProps {
  rootNode: FileNode;
  viewTotalGB: number;
  driveTotalsMap: Record<string, number>;
  depthSetting: DepthSetting;
  hoveredNodeId: string | null;
  hoveredAncestors: Set<string>;
  stagedIds: Set<string>;
  beginnerSafeMode: boolean;
  searchQuery: string;
  minSizeGB: number;
  categoryFilter: CategoryKey | 'all';
  onHoverChange: (nodeId: string | null) => void;
  onDrillDown: (node: FileNode) => void;
  onStageItem: (node: FileNode) => void;
  onContextMenu: (e: React.MouseEvent, node: FileNode) => void;
}

/**
 * Computes a bounded Matryoshka treemap layout tree using size-prioritized BFS expansion:
 * - Stops subdividing any node smaller than 24x18 px
 * - Strictly caps total rendered nodes on screen to <= 600
 */
function buildBoundedTreemapLayout(
  rootNode: FileNode,
  width: number,
  height: number,
  maxDepth: number
): LayoutTreeNode[] {
  if (!rootNode.children || width < 20 || height < 20) return [];
  const pad = 6;
  const topRects = squarifyLayout(
    rootNode.children,
    pad,
    pad,
    width - pad * 2,
    height - pad * 2
  ).filter((r) => r.w >= MIN_TILE_W && r.h >= MIN_TILE_H);

  let remainingBudget = MAX_TREEMAP_DOM_NODES;
  const topLayouts: LayoutTreeNode[] = [];

  for (const rect of topRects) {
    if (remainingBudget <= 0) break;
    remainingBudget -= 1;
    topLayouts.push({
      node: rect.node,
      parentNode: rootNode,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      depth: 1,
      children: [],
    });
  }

  // Size-prioritized queue so the largest folders always expand first within the 600-node budget
  const queue: LayoutTreeNode[] = [...topLayouts];
  while (queue.length > 0 && remainingBudget > 0) {
    queue.sort((a, b) => b.node.computedSize - a.node.computedSize);
    const current = queue.shift();
    if (!current) break;

    const { node, w, h, depth } = current;
    const isFolder = node.type === 'folder' && Boolean(node.children && node.children.length > 0);
    if (!isFolder || depth >= maxDepth || w < MIN_SUBDIVIDE_W || h < MIN_SUBDIVIDE_H) {
      continue;
    }

    const isDriveContainer = Boolean(node.isDriveRoot);
    const headerH = isDriveContainer ? 26 : depth <= 1 ? 22 : 20;
    const showHeader = w >= 64 && h >= 34;
    const innerPad = isDriveContainer ? 5 : depth <= 1 ? 4 : 3;
    const innerX = innerPad;
    const innerY = showHeader ? headerH + 2 : innerPad;
    const innerW = w - innerPad * 2;
    const innerH = h - innerY - innerPad;

    if (innerW < MIN_SUBDIVIDE_W || innerH < MIN_SUBDIVIDE_H || !node.children) {
      continue;
    }

    const childRects = squarifyLayout(node.children, innerX, innerY, innerW, innerH).filter(
      (r) => r.w >= MIN_TILE_W && r.h >= MIN_TILE_H
    );
    if (childRects.length === 0) continue;

    for (const cr of childRects) {
      if (remainingBudget <= 0) break;
      remainingBudget -= 1;
      const childLayout: LayoutTreeNode = {
        node: cr.node,
        parentNode: node,
        x: cr.x,
        y: cr.y,
        w: cr.w,
        h: cr.h,
        depth: depth + 1,
        children: [],
      };
      current.children.push(childLayout);
      if (
        cr.node.type === 'folder' &&
        cr.node.children &&
        cr.node.children.length > 0 &&
        depth + 1 < maxDepth &&
        cr.w >= MIN_SUBDIVIDE_W &&
        cr.h >= MIN_SUBDIVIDE_H
      ) {
        queue.push(childLayout);
      }
    }
  }

  return topLayouts;
}

export function NestedTreemapViewport({
  rootNode,
  viewTotalGB,
  driveTotalsMap,
  depthSetting,
  hoveredNodeId,
  hoveredAncestors,
  stagedIds,
  beginnerSafeMode,
  searchQuery,
  minSizeGB,
  categoryFilter,
  onHoverChange,
  onDrillDown,
  onStageItem,
  onContextMenu,
}: NestedTreemapViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxDepth = depthSetting === 'auto' ? 5 : Number(depthSetting);
  const queryLower = searchQuery.trim().toLowerCase();
  const filterActive = Boolean(queryLower || minSizeGB > 0 || categoryFilter !== 'all');

  const topLayouts = useMemo(
    () => buildBoundedTreemapLayout(rootNode, size.width, size.height, maxDepth),
    [rootNode, size.width, size.height, maxDepth]
  );

  const handleHoverNode = useCallback(
    (node: FileNode, parentNode: FileNode, e: React.MouseEvent) => {
      onHoverChange(node.id);
      const tx = Math.min(e.clientX + 16, window.innerWidth - 315);
      const ty = Math.min(e.clientY + 16, window.innerHeight - 175);
      setTooltip({ node, parentNode, x: tx, y: ty });
    },
    [onHoverChange]
  );

  const handleMouseLeave = () => {
    onHoverChange(null);
    setTooltip(null);
  };

  const tooltipDriveTotal = tooltip?.node?.driveId
    ? driveTotalsMap[tooltip.node.driveId] || viewTotalGB
    : viewTotalGB;

  return (
    <div
      ref={containerRef}
      onMouseLeave={handleMouseLeave}
      className="relative w-full h-[530px] lg:h-[580px] bg-[#040406] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      {topLayouts.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs font-mono text-zinc-500">
          当前视图为空
        </div>
      ) : (
        topLayouts.map((layout) => (
          <NestedTreemapNode
            key={layout.node.id}
            layout={layout}
            hoveredNodeId={hoveredNodeId}
            hoveredAncestors={hoveredAncestors}
            stagedIds={stagedIds}
            beginnerSafeMode={beginnerSafeMode}
            filterActive={filterActive}
            queryLower={queryLower}
            minSizeGB={minSizeGB}
            categoryFilter={categoryFilter}
            onHoverNode={handleHoverNode}
            onDrillDown={onDrillDown}
            onStageItem={onStageItem}
            onContextMenu={onContextMenu}
          />
        ))
      )}

      {/* Cursor-Following HUD Tooltip */}
      {tooltip && (
        <div
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          className="fixed z-50 w-[300px] pointer-events-none bg-[#09090D]/95 backdrop-blur-md border border-white/[0.15] rounded-xl p-3 shadow-[0_16px_48px_rgba(0,0,0,0.88)]"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold text-white truncate">
              {tooltip.node.name}
            </span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0"
              style={{
                backgroundColor: CATEGORY_META[tooltip.node.category]?.bgTint,
                color: CATEGORY_META[tooltip.node.category]?.color,
              }}
            >
              {CATEGORY_META[tooltip.node.category]?.label}
            </span>
          </div>
          <div className="text-[10px] font-mono text-zinc-400 break-all leading-snug mb-2">
            {tooltip.node.fullPath}
          </div>
          {(() => {
            const safety = classifyPathSafety(
              tooltip.node.fullPath || tooltip.node.name,
              tooltip.node.name,
              tooltip.node.isDriveRoot
            );
            if (safety.level === 'safe') return null;
            return (
              <div
                className={`mb-2 px-2 py-1 rounded text-[10px] border leading-snug ${
                  safety.level === 'forbidden'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                {safety.level === 'forbidden' ? '🔒 ' : '⚠️ '}
                <strong>{safety.badge}</strong>：{safety.reason}
              </div>
            );
          })()}
          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.08] font-mono tabular-nums">
            <div>
              <div className="text-[9px] text-zinc-500">精确体积</div>
              <div className="text-[11px] font-semibold text-white">
                {formatSize(tooltip.node.computedSize)}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">占当前视图</div>
              <div className="text-[11px] text-cyan-300">
                {((tooltip.node.computedSize / (viewTotalGB || 1)) * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">占所在盘</div>
              <div className="text-[11px] text-zinc-300">
                {((tooltip.node.computedSize / (tooltipDriveTotal || 1)) * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">包含项数</div>
              <div className="text-[11px] text-zinc-300">{tooltip.node.itemCount}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
