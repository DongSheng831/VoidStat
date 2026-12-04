import { ArrowUpRight, Copy, Trash2 } from 'lucide-react';
import type { ContextMenuState, FileNode } from '../../types';

interface ContextMenuProps {
  contextMenu: ContextMenuState | null;
  onDrillDown: (node: FileNode) => void;
  onStageItem: (node: FileNode) => void;
  onCopyPath: (path: string) => void;
  onClose: () => void;
}

export function ContextMenu({
  contextMenu,
  onDrillDown,
  onStageItem,
  onCopyPath,
  onClose,
}: ContextMenuProps) {
  if (!contextMenu) return null;

  return (
    <div
      style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-44 bg-[#0B0B10] border border-white/[0.15] rounded-xl py-1.5 shadow-2xl text-xs"
    >
      <div className="px-3 py-1 text-[10px] font-mono text-zinc-500 truncate border-b border-white/[0.06] mb-1">
        {contextMenu.node.name}
      </div>
      {contextMenu.node.type === 'folder' && (
        <button
          onClick={() => onDrillDown(contextMenu.node)}
          className="w-full px-3 py-1.5 text-left text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2"
        >
          <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400" />
          <span>下钻查看</span>
        </button>
      )}
      {!contextMenu.node.isDriveRoot && (
        <button
          onClick={() => {
            onStageItem(contextMenu.node);
            onClose();
          }}
          className="w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15 flex items-center gap-2"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>加入暂存清理舱</span>
        </button>
      )}
      <button
        onClick={() => {
          onCopyPath(contextMenu.node.fullPath || contextMenu.node.name);
          onClose();
        }}
        className="w-full px-3 py-1.5 text-left text-zinc-300 hover:bg-white/[0.08] flex items-center gap-2"
      >
        <Copy className="w-3.5 h-3.5 text-amber-400" />
        <span>复制完整路径</span>
      </button>
    </div>
  );
}
