import { RefreshCw } from 'lucide-react';
import type { DriveVolume } from '../../types';
import { formatSize } from '../../utils/format';

interface ScanProgressBannerProps {
  isScanning: boolean;
  scanProgress: number;
  scannedFiles?: number;
  scannedBytes?: number;
  completedVolumes?: number;
  totalVolumes?: number;
  drives: DriveVolume[];
}

const BYTES_PER_GB = 1024 * 1024 * 1024;

export function ScanProgressBanner({
  isScanning,
  scanProgress,
  scannedFiles = 0,
  scannedBytes = 0,
  completedVolumes = 0,
  totalVolumes,
  drives,
}: ScanProgressBannerProps) {
  if (!isScanning) return null;

  const volTotal = totalVolumes ?? drives.length;
  const hasTelemetry = scannedFiles > 0 || scannedBytes > 0;

  return (
    <div className="shrink-0 w-full bg-[#050507]/95 border-b border-cyan-400/30 px-4 lg:px-6 py-2 backdrop-blur-md">
      <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 text-xs min-w-0">
          <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
          <span className="text-white font-medium truncate">
            正在并行扫描全部 {volTotal} 个逻辑卷 ({drives.map((d) => d.label).join(' ')})...
          </span>
          {hasTelemetry && (
            <span className="hidden sm:inline font-mono tabular-nums text-[11px] text-zinc-400 shrink-0">
              {completedVolumes}/{volTotal} 卷 · {scannedFiles.toLocaleString()} 文件 ·{' '}
              {formatSize(scannedBytes / BYTES_PER_GB)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 w-56 shrink-0">
          <div className="flex-1 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-100"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
          <span className="font-mono tabular-nums text-xs text-cyan-400">{scanProgress}%</span>
        </div>
      </div>
    </div>
  );
}
