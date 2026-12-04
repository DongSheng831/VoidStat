import type React from 'react';
import { Layers, LogOut } from 'lucide-react';
import { DRIVE_TYPE_BADGE } from '../../constants/palette';
import type { ComputedDriveVolume } from '../../types';
import { formatSize } from '../../utils/format';

interface DriveSelectorStripProps {
  computedDrives: ComputedDriveVolume[];
  activeDriveId: string;
  allDrivesUsedGB: number;
  totalAllCapacityGB: number;
  onSelectDrive: (driveId: string) => void;
  onEjectDrive: (driveId: string, e: React.MouseEvent) => void;
}

export function DriveSelectorStrip({
  computedDrives,
  activeDriveId,
  allDrivesUsedGB,
  totalAllCapacityGB,
  onSelectDrive,
  onEjectDrive,
}: DriveSelectorStripProps) {
  return (
    <div className="shrink-0 bg-[#040406] border-b border-white/[0.08] px-4 py-2 overflow-x-auto select-none">
      <div className="max-w-[1600px] mx-auto flex items-center gap-2 min-w-max">
        {/* ALL VOLUMES META-BUTTON */}
        <button
          onClick={() => onSelectDrive('ALL')}
          className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border transition-all text-left ${
            activeDriveId === 'ALL'
              ? 'bg-cyan-400/15 border-cyan-400/45 text-white'
              : 'bg-[#0A0A0D] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
          }`}
        >
          <Layers
            className={`w-4 h-4 shrink-0 ${activeDriveId === 'ALL' ? 'text-cyan-400' : 'text-zinc-500'}`}
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold">全部磁盘</span>
              <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                {computedDrives.length} 卷
              </span>
            </div>
            <div className="font-mono tabular-nums text-[10px] text-zinc-500">
              {formatSize(allDrivesUsedGB)} / {formatSize(totalAllCapacityGB)}
            </div>
          </div>
        </button>

        <div className="w-px h-7 bg-white/[0.08] mx-0.5" />

        {/* INDIVIDUAL MOUNTED DRIVES */}
        {computedDrives.map((d) => {
          const pct =
            Number.isFinite(d.capacityGB) && d.capacityGB > 0
              ? Math.min(100, Math.max(0, Math.round((d.root.computedSize / d.capacityGB) * 100)))
              : 0;
          const active = activeDriveId === d.id;
          const badge = DRIVE_TYPE_BADGE[d.driveType] || DRIVE_TYPE_BADGE.NVMe;
          return (
            <div
              key={d.id}
              onClick={() => onSelectDrive(d.id)}
              className={`group relative flex items-center gap-2.5 px-3 py-1.5 rounded-lg border cursor-pointer transition-all min-w-[152px] ${
                active
                  ? 'bg-white/[0.09] border-white/30 text-white'
                  : 'bg-[#0A0A0D] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-xs font-semibold text-white">{d.label}</span>
                    <span className="text-[11px] truncate text-zinc-400 max-w-[68px]">
                      {d.name}
                    </span>
                  </div>
                  <span
                    className={`text-[9px] font-mono px-1 py-0.5 rounded border leading-none shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 h-1 bg-white/[0.08] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        pct > 85 ? 'bg-rose-500' : pct > 65 ? 'bg-amber-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${Math.max(3, pct)}%` }}
                    />
                  </div>
                  <span className="font-mono tabular-nums text-[10px] text-zinc-400 shrink-0">
                    {formatSize(d.root.computedSize)}
                  </span>
                </div>
              </div>

              {d.removable && (
                <button
                  onClick={(e) => onEjectDrive(d.id, e)}
                  title={`安全弹出 ${d.label}`}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-zinc-500 hover:text-rose-300 transition-all"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
