import type { RamHistoryPoint } from '../../types';

interface MemoryWaveformProps {
  history: RamHistoryPoint[];
}

export function MemoryWaveform({ history }: MemoryWaveformProps) {
  const w = 640;
  const h = 150;
  const totalPoints = history.map(
    (pt, i) =>
      `${((i / Math.max(history.length - 1, 1)) * w).toFixed(1)},${(
        h -
        (pt.totalPct / 100) * h
      ).toFixed(1)}`
  );
  const standbyPoints = history.map(
    (pt, i) =>
      `${((i / Math.max(history.length - 1, 1)) * w).toFixed(1)},${(
        h -
        (pt.standbyPct / 100) * h
      ).toFixed(1)}`
  );

  return (
    <div className="relative w-full h-[156px] select-none">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-full">
        <defs>
          <linearGradient id="ramAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((pct) => (
          <line
            key={pct}
            x1={0}
            y1={h - (pct / 100) * h}
            x2={w}
            y2={h - (pct / 100) * h}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 4"
          />
        ))}
        <polygon points={`0,${h} ${totalPoints.join(' ')} ${w},${h}`} fill="url(#ramAreaGrad)" />
        <polyline fill="none" stroke="#22D3EE" strokeWidth="1.8" points={totalPoints.join(' ')} />
        <polyline
          fill="none"
          stroke="#F59E0B"
          strokeWidth="1.3"
          strokeDasharray="4 3"
          points={standbyPoints.join(' ')}
        />
      </svg>
      <div className="absolute top-1 right-2 font-mono text-[10px] text-zinc-500">100%</div>
      <div className="absolute top-1/2 -translate-y-1/2 right-2 font-mono text-[10px] text-zinc-600">
        50%
      </div>
      <div className="absolute bottom-1 right-2 font-mono text-[10px] text-zinc-600">0%</div>
    </div>
  );
}
