import type { LucideIcon } from 'lucide-react';
import {
  Command,
  Cpu,
  Flame,
  FolderPlus,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ActiveTab } from '../../types';

interface TitleBarProps {
  activeTab: ActiveTab;
  isScanning: boolean;
  beginnerSafeMode: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onRescanAll: () => void;
  onToggleBeginnerSafeMode: () => void;
  onOpenMountModal: () => void;
  onOpenMiniHud: () => void;
}

const TABS: { id: ActiveTab; label: string; icon: LucideIcon }[] = [
  { id: 'storage', label: '磁盘透镜', icon: HardDrive },
  { id: 'memory', label: '内存指挥台', icon: Cpu },
  { id: 'blackholes', label: '空间黑洞', icon: Flame },
];

export function TitleBar({
  activeTab,
  isScanning,
  beginnerSafeMode,
  onSelectTab,
  onRescanAll,
  onToggleBeginnerSafeMode,
  onOpenMountModal,
  onOpenMiniHud,
}: TitleBarProps) {
  return (
    <header
      data-tauri-drag-region
      className="h-12 shrink-0 bg-[#050507] border-b border-white/[0.08] px-4 flex items-center justify-between gap-3 select-none z-30"
    >
      <div className="flex items-center gap-3" data-tauri-drag-region>
        <div className="flex items-center gap-1.5 mr-1">
          <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-rose-500 transition-colors" />
          <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-amber-400 transition-colors" />
          <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-emerald-400 transition-colors" />
        </div>
        <div className="flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-white">
            <polygon
              points="12,2 21,7 21,17 12,22 3,17 3,7"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <circle cx="12" cy="12" r="3.5" stroke="#22D3EE" strokeWidth="1.6" />
          </svg>
          <span className="font-semibold tracking-tight text-sm text-white">VoidStat</span>
          <span className="hidden sm:inline text-[10px] font-mono text-zinc-500 border border-white/[0.08] px-1.5 py-0.5 rounded">
            ALL-VOLUME ENGINE
          </span>
        </div>
      </div>

      {/* Center Tabs */}
      <nav className="flex items-center bg-[#0B0B0F] p-1 rounded-lg border border-white/[0.08]">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                active ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-cyan-400' : 'text-zinc-500'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Global Actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleBeginnerSafeMode}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
            beginnerSafeMode
              ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
              : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/35 text-amber-300'
          }`}
          title={
            beginnerSafeMode
              ? '新手护盾已开启：自动锁定系统核心、已安装程序、AppData 配置与 C 盘运行文件，防止误删。点击可切换专家模式'
              : '专家模式：允许暂存已安装程序与 C 盘运行文件（系统禁区仍保持硬锁保护）。点击切回新手护盾'
          }
        >
          {beginnerSafeMode ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden xl:inline">
            {beginnerSafeMode ? '新手护盾: 开' : '专家模式'}
          </span>
        </button>

        <button
          onClick={onRescanAll}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-zinc-300 transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-cyan-400' : 'text-zinc-400'}`}
          />
          <span className="hidden md:inline">扫描全部盘符</span>
        </button>

        <button
          onClick={onOpenMountModal}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-xs text-emerald-300 font-medium transition-colors"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">＋ 挂载盘符 / 本地目录</span>
        </button>

        <button
          onClick={onOpenMiniHud}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/30 text-xs text-cyan-300 font-medium transition-colors"
          title="全局快捷键 Alt+Shift+V / 窗内 Ctrl+K"
        >
          <Command className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Mini HUD</span>
        </button>
      </div>
    </header>
  );
}
