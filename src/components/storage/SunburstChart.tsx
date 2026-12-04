import { useMemo, useState } from 'react';
import { CATEGORY_META } from '../../constants/palette';
import type { FileNode } from '../../types';
import { formatSize } from '../../utils/format';

interface SunburstArc {
  node: FileNode;
  depth: number;
  startAngle: number;
  endAngle: number;
  rInner: number;
  rOuter: number;
  pct: number;
}

interface SunburstChartProps {
  rootNode: FileNode;
  onDrillDown: (node: FileNode) => void;
  onNavigateUp: () => void;
  canGoUp: boolean;
  stagedIds: Set<string>;
}

function polarToCartesian(cx: number, cy: number, r: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return { x: cx + r * Math.cos(angleInRadians), y: cy + r * Math.sin(angleInRadians) };
}

function describeArcPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = endAngle - startAngle >= 359.99 ? startAngle + 359.95 : endAngle;
  const startOuter = polarToCartesian(cx, cy, rOuter, safeEnd);
  const endOuter = polarToCartesian(cx, cy, rOuter, startAngle);
  const startInner = polarToCartesian(cx, cy, rInner, safeEnd);
  const endInner = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    startOuter.x,
    startOuter.y,
    'A',
    rOuter,
    rOuter,
    0,
    largeArcFlag,
    0,
    endOuter.x,
    endOuter.y,
    'L',
    endInner.x,
    endInner.y,
    'A',
    rInner,
    rInner,
    0,
    largeArcFlag,
    1,
    startInner.x,
    startInner.y,
    'Z',
  ].join(' ');
}

export function SunburstChart({
  rootNode,
  onDrillDown,
  onNavigateUp,
  canGoUp,
  stagedIds,
}: SunburstChartProps) {
  const [hovered, setHovered] = useState<SunburstArc | null>(null);
  const cx = 220;
  const cy = 220;
  const innerHole = 74;
  const ringWidth = 42;
  const gap = 2.5;

  const arcs = useMemo(() => {
    const result: SunburstArc[] = [];
    const total = rootNode.computedSize || 1;
    function traverse(node: FileNode, depth: number, startAngle: number, endAngle: number) {
      if (depth > 3 || !node.children?.length) return;
      let cursor = startAngle;
      for (const child of node.children) {
        const span = (endAngle - startAngle) * (child.computedSize / (node.computedSize || 1));
        if (span >= 1.2) {
          const pad = span > 4 ? 0.4 : 0.1;
          result.push({
            node: child,
            depth,
            startAngle: cursor + pad,
            endAngle: cursor + span - pad,
            rInner: innerHole + (depth - 1) * (ringWidth + gap),
            rOuter: innerHole + (depth - 1) * (ringWidth + gap) + ringWidth,
            pct: (child.computedSize / total) * 100,
          });
          if (child.type === 'folder' && child.children?.length) {
            traverse(child, depth + 1, cursor, cursor + span);
          }
        }
        cursor += span;
      }
    }
    traverse(rootNode, 1, 0, 360);
    return result;
  }, [rootNode]);

  const active = hovered || { node: rootNode, pct: 100 };
  const activeColor = CATEGORY_META[active.node.category]?.color || '#22D3EE';

  return (
    <div className="flex items-center justify-center w-full h-[530px] lg:h-[580px] bg-[#040406] border border-white/[0.08] rounded-xl select-none">
      <svg viewBox="0 0 440 440" className="w-full max-w-[440px] h-auto overflow-visible">
        {arcs.map((arc) => {
          const isH = hovered?.node.id === arc.node.id;
          const isStaged = stagedIds.has(arc.node.id);
          const meta = CATEGORY_META[arc.node.category] || CATEGORY_META.code;
          const opacity = arc.depth === 1 ? 0.85 : arc.depth === 2 ? 0.58 : 0.38;
          return (
            <path
              key={arc.node.id}
              d={describeArcPath(
                cx,
                cy,
                arc.rInner,
                isH ? arc.rOuter + 5 : arc.rOuter,
                arc.startAngle,
                arc.endAngle
              )}
              fill={isStaged ? '#F43F5E' : meta.color}
              fillOpacity={isH ? 1 : isStaged ? 0.35 : opacity}
              stroke="#000"
              strokeWidth={1.2}
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHovered(arc)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => arc.node.type === 'folder' && onDrillDown(arc.node)}
            />
          );
        })}
        <g onClick={() => canGoUp && onNavigateUp()} className={canGoUp ? 'cursor-pointer' : ''}>
          <circle
            cx={cx}
            cy={cy}
            r={innerHole - 4}
            fill="#07070A"
            stroke={hovered ? activeColor : 'rgba(255,255,255,0.12)'}
            strokeWidth={1.2}
          />
          <text
            x={cx}
            y={cy - 20}
            textAnchor="middle"
            className="fill-zinc-400 text-[9px] font-mono uppercase"
          >
            {hovered ? `${active.pct.toFixed(1)}% OF VIEW` : canGoUp ? 'CLICK TO GO UP' : 'CURRENT ROOT'}
          </text>
          <text
            x={cx}
            y={cy + 6}
            textAnchor="middle"
            className="fill-white text-[22px] font-mono font-semibold"
          >
            {formatSize(active.node.computedSize)}
          </text>
          <text x={cx} y={cy + 26} textAnchor="middle" className="fill-zinc-300 text-[11px]">
            {active.node.name.length > 18 ? `${active.node.name.slice(0, 17)}…` : active.node.name}
          </text>
        </g>
      </svg>
    </div>
  );
}
