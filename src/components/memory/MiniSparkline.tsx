interface MiniSparklineProps {
  data: number[];
  color?: string;
}

export function MiniSparkline({ data, color = '#22D3EE' }: MiniSparklineProps) {
  const w = 72;
  const h = 22;
  const max = Math.max(...data, 0.5);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const points = data
    .map(
      (v, i) =>
        `${((i / Math.max(data.length - 1, 1)) * w).toFixed(1)},${(
          h -
          ((v - min) / range) * (h - 4) -
          2
        ).toFixed(1)}`
    )
    .join(' ');

  return (
    <svg width={w} height={h} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
