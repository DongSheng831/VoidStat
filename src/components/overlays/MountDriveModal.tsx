import type React from 'react';
import { FolderOpen, FolderPlus, X } from 'lucide-react';
import type { SimulatedDriveType } from '../../types';

interface MountDriveModalProps {
  open: boolean;
  unusedLetters: string[];
  mountLetter: string;
  mountType: SimulatedDriveType;
  mountCapacity: number;
  realScanStatus: string | null;
  dirInputRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onChangeMountLetter: (letter: string) => void;
  onChangeMountType: (type: SimulatedDriveType) => void;
  onChangeMountCapacity: (capacity: number) => void;
  onAddSimulatedDrive: () => void;
}

export function MountDriveModal({
  open,
  unusedLetters,
  mountLetter,
  mountType,
  mountCapacity,
  realScanStatus,
  dirInputRef,
  onClose,
  onChangeMountLetter,
  onChangeMountType,
  onChangeMountCapacity,
  onAddSimulatedDrive,
}: MountDriveModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#08080C] border border-white/[0.14] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold text-white">挂载盘符 / 扫描真实本地目录</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/[0.08] text-zinc-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Capability A: Real Local Folder Scanner */}
          <div className="bg-[#0E0E14] border border-emerald-500/30 rounded-xl p-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-emerald-300">
                方式一：扫描你电脑上的真实目录 / 盘符
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
                REAL
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              纯浏览器本地读取文件大小与目录层级（不上传任何数据），扫描完成后直接作为独立卷挂载进套娃矩形树图。
            </p>
            <button
              onClick={() => dirInputRef.current && dirInputRef.current.click()}
              className="mt-3 w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{realScanStatus || '选择本地文件夹或盘符根目录开始扫描'}</span>
            </button>
          </div>

          {/* Capability B: Quick-Add Simulated Drive Letter */}
          <div className="bg-[#0E0E14] border border-white/[0.08] rounded-xl p-4">
            <div className="text-xs font-semibold text-white mb-3">
              方式二：快速挂载自定义盘符 (A:\ ~ Z:\)
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono text-zinc-500 mb-1">盘符</label>
                <select
                  value={mountLetter}
                  onChange={(e) => onChangeMountLetter(e.target.value)}
                  className="w-full bg-[#050507] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                >
                  {unusedLetters.map((l) => (
                    <option key={l} value={l}>
                      {l}:\
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono text-zinc-500 mb-1">存储介质</label>
                <select
                  value={mountType}
                  onChange={(e) => onChangeMountType(e.target.value as SimulatedDriveType)}
                  className="w-full bg-[#050507] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                >
                  <option value="NVMe">NVMe SSD</option>
                  <option value="SATA SSD">SATA SSD</option>
                  <option value="HDD">SATA HDD</option>
                  <option value="USB">USB 移动盘</option>
                  <option value="NAS">SMB NAS</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono text-zinc-500 mb-1">容量</label>
                <select
                  value={mountCapacity}
                  onChange={(e) => onChangeMountCapacity(Number(e.target.value))}
                  className="w-full bg-[#050507] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                >
                  <option value={512}>512 GB</option>
                  <option value={1000}>1 TB</option>
                  <option value={2000}>2 TB</option>
                  <option value={4000}>4 TB</option>
                  <option value={8000}>8 TB</option>
                  <option value={16000}>16 TB</option>
                </select>
              </div>
            </div>
            <button
              onClick={onAddSimulatedDrive}
              disabled={!unusedLetters.length}
              className="mt-3.5 w-full py-2 px-4 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.12] text-white font-medium text-xs transition-colors disabled:opacity-40"
            >
              立即挂载 {mountLetter}:\ 卷
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
