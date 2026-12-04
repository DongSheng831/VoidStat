import type React from 'react';
import { FolderOpen, HardDrive, Lock } from 'lucide-react';
import {
  CATEGORY_META,
  DEPTH_SURFACES,
  DRIVE_TYPE_BADGE,
} from '../../constants/palette';
import type { CategoryKey, FileNode } from '../../types';
import { formatSize, getFileExt } from '../../utils/format';
import { classifyPathSafety, isBlockedByShield } from '../../utils/safety';
import { subtreeMatchesFilters } from '../../utils/tree';

export interface LayoutTreeNode {
  node: FileNode;
  parentNode: FileNode;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  children: LayoutTreeNode[];
}

interface NestedTreemapNodeProps {
  layout: LayoutTreeNode;
  hoveredNodeId: string | null;
  hoveredAncestors: Set<string>;
  stagedIds: Set<string>;
  beginnerSafeMode: boolean;
  filterActive: boolean;
  queryLower: string;
  minSizeGB: number;
  categoryFilter: CategoryKey | 'all';
  onHoverNode: (node: FileNode, parentNode: FileNode, e: React.MouseEvent) => void;
  onDrillDown: (node: FileNode) => void;
  onStageItem: (node: FileNode) => void;
  onContextMenu: (e: React.MouseEvent, node: FileNode) => void;
}

export function NestedTreemapNode({
  layout,
  hoveredNodeId,
  hoveredAncestors,
  stagedIds,
  beginnerSafeMode,
  filterActive,
  queryLower,
  minSizeGB,
  categoryFilter,
  onHoverNode,
  onDrillDown,
  onStageItem,
  onContextMenu,
}: NestedTreemapNodeProps) {
  const { node, parentNode, x, y, w, h, depth, children } = layout;

  if (w < 4 || h < 4) return null;

  const isFolder = node.type === 'folder' && Boolean(node.children && node.children.length > 0);
  const isDriveContainer = Boolean(node.isDriveRoot);
  const meta = CATEGORY_META[node.category] || CATEGORY_META.code;
  const isStaged = stagedIds.has(node.id);
  const safety = classifyPathSafety(node.fullPath || node.name, node.name, isDriveContainer);
  const isProtected = isBlockedByShield(safety, beginnerSafeMode);
  const isDirectlyHovered = hoveredNodeId === node.id;
  const isInAncestorChain = hoveredAncestors.has(node.id);

  const matchesFilter =
    !filterActive || subtreeMatchesFilters(node, queryLower, minSizeGB, categoryFilter);

  const headerH = isDriveContainer ? 26 : depth <= 1 ? 22 : 20;
  const showHeader = isFolder && w >= 64 && h >= 34;
  const canSubdivide = isFolder && children.length > 0;

  const surfaceBg = DEPTH_SURFACES[Math.min(depth, DEPTH_SURFACES.length - 1)];

  let borderColor = isFolder
    ? isInAncestorChain
      ? meta.color
      : isDriveContainer
        ? 'rgba(255,255,255,0.20)'
        : 'rgba(255,255,255,0.11)'
    : isDirectlyHovered
      ? '#FFFFFF'
      : meta.borderTint;

  if (isStaged) borderColor = '#F43F5E';

  const boxShadow = isDirectlyHovered
    ? `0 0 0 1px ${meta.color}, 0 0 18px ${meta.color}40`
    : isInAncestorChain && isFolder
      ? `inset 0 0 0 1px ${meta.color}66`
      : 'none';

  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    if (isDriveContainer || isProtected) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', node.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  if (isFolder) {
    return (
      <div
        draggable={!isStaged && !isDriveContainer && !isProtected}
        onDragStart={handleDragStart}
        onMouseEnter={(e) => {
          e.stopPropagation();
          onHoverNode(node, parentNode, e);
        }}
        onMouseMove={(e) => {
          e.stopPropagation();
          onHoverNode(node, parentNode, e);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onDrillDown(node);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, node);
        }}
        style={{
          left: `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          height: `${h}px`,
          backgroundColor: isStaged ? 'rgba(244,63,94,0.08)' : surfaceBg,
          borderColor,
          boxShadow,
          opacity: matchesFilter ? 1 : 0.16,
          zIndex: isDirectlyHovered ? 20 : isInAncestorChain ? 10 : 1,
        }}
        className="absolute rounded-[5px] border transition-[border-color,box-shadow,opacity] duration-150 overflow-hidden select-none"
      >
        {showHeader && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onDrillDown(node);
            }}
            style={{
              height: `${headerH}px`,
              borderBottomColor: isInAncestorChain ? `${meta.color}44` : 'rgba(255,255,255,0.08)',
            }}
            className={`w-full px-1.5 flex items-center justify-between gap-1 border-b cursor-pointer transition-colors ${
              isDriveContainer
                ? 'bg-white/[0.05] hover:bg-white/[0.10]'
                : 'bg-black/35 hover:bg-white/[0.07]'
            }`}
            title={`点击下钻进入 ${node.name}`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }}
              />
              {isDriveContainer ? (
                <HardDrive className="w-3 h-3 shrink-0 text-cyan-400" />
              ) : (
                <FolderOpen className="w-3 h-3 shrink-0 text-zinc-400" />
              )}
              <span
                className={`truncate leading-none ${
                  isDriveContainer
                    ? 'text-xs font-semibold text-white'
                    : 'text-[11px] font-medium text-zinc-200'
                }`}
              >
                {isDriveContainer ? `${node.name} ${node.driveTitle || ''}` : node.name}
              </span>
              {isDriveContainer && node.driveType && w >= 170 && (
                <span
                  className={`text-[9px] font-mono px-1 py-0.5 rounded border leading-none shrink-0 ${
                    DRIVE_TYPE_BADGE[node.driveType]?.cls || ''
                  }`}
                >
                  {DRIVE_TYPE_BADGE[node.driveType]?.label || node.driveType}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {w >= 135 && isDirectlyHovered && !isStaged && !isDriveContainer && (
                isProtected ? (
                  <span
                    title={safety.reason}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9px] font-medium text-emerald-300 leading-none"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    保护
                  </span>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onStageItem(node);
                    }}
                    className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 border border-rose-500/40 text-[9px] font-medium text-rose-200 leading-none transition-colors"
                  >
                    + 暂存
                  </button>
                )
              )}
              <span className="font-mono tabular-nums text-[10px] text-zinc-400 leading-none">
                {formatSize(node.computedSize)}
              </span>
            </div>
          </div>
        )}

        {canSubdivide ? (
          children.map((childLayout) => (
            <NestedTreemapNode
              key={childLayout.node.id}
              layout={childLayout}
              hoveredNodeId={hoveredNodeId}
              hoveredAncestors={hoveredAncestors}
              stagedIds={stagedIds}
              beginnerSafeMode={beginnerSafeMode}
              filterActive={filterActive}
              queryLower={queryLower}
              minSizeGB={minSizeGB}
              categoryFilter={categoryFilter}
              onHoverNode={onHoverNode}
              onDrillDown={onDrillDown}
              onStageItem={onStageItem}
              onContextMenu={onContextMenu}
            />
          ))
        ) : (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onDrillDown(node);
            }}
            style={{
              top: showHeader ? `${headerH}px` : '0px',
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 3px, transparent 3px, transparent 7px)',
            }}
            className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-white/[0.04] transition-colors overflow-hidden"
          >
            {!showHeader && w >= 42 && h >= 22 && (
              <span className="text-[10px] font-medium text-zinc-300 truncate max-w-full px-1">
                {node.name}
              </span>
            )}
            {w >= 38 && h >= 18 && (
              <span className="font-mono tabular-nums text-[9px] text-zinc-500">
                +{node.itemCount} 项
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Leaf File Tile
  const ext = getFileExt(node.name);
  const showFullLabel = w >= 66 && h >= 34;
  const showCompactLabel = !showFullLabel && w >= 36 && h >= 18;

  return (
    <div
      draggable={!isStaged && !isProtected}
      onDragStart={handleDragStart}
      onMouseEnter={(e) => {
        e.stopPropagation();
        onHoverNode(node, parentNode, e);
      }}
      onMouseMove={(e) => {
        e.stopPropagation();
        onHoverNode(node, parentNode, e);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e, node);
      }}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${w}px`,
        height: `${h}px`,
        backgroundColor: isStaged ? 'rgba(244,63,94,0.22)' : meta.bgTint,
        borderColor,
        boxShadow,
        opacity: matchesFilter ? 1 : 0.14,
        zIndex: isDirectlyHovered ? 25 : 2,
      }}
      className="absolute rounded-[4px] border p-1.5 flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing transition-[border-color,box-shadow,opacity,filter] duration-150 hover:brightness-125 select-none"
    >
      <div
        className="absolute top-0 left-0 right-0 h-[1.5px] opacity-80"
        style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }}
      />

      {showFullLabel ? (
        <>
          <div className="flex items-start justify-between gap-1 min-w-0">
            <span className="text-[11px] font-medium text-zinc-100 truncate leading-tight">
              {node.name}
            </span>
            {isDirectlyHovered && !isStaged && w >= 100 ? (
              isProtected ? (
                <span
                  title={safety.reason}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[9px] text-emerald-200 shrink-0 leading-none"
                >
                  <Lock className="w-2.5 h-2.5" />
                  保护
                </span>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onStageItem(node);
                  }}
                  className="px-1.5 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/45 border border-rose-500/40 text-[9px] text-rose-100 shrink-0 leading-none"
                >
                  + 暂存
                </button>
              )
            ) : (
              ext &&
              w >= 88 && (
                <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-black/40 text-zinc-400 shrink-0 leading-none">
                  {ext}
                </span>
              )
            )}
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-auto">
            <span className="font-mono tabular-nums text-[11px] font-semibold text-white leading-none">
              {formatSize(node.computedSize)}
            </span>
            {isStaged && (
              <span className="text-[9px] font-mono text-rose-300 leading-none">已暂存</span>
            )}
          </div>
        </>
      ) : showCompactLabel ? (
        <div className="flex items-center justify-center h-full">
          <span className="font-mono tabular-nums text-[9px] text-zinc-200 truncate">
            {ext || formatSize(node.computedSize)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
