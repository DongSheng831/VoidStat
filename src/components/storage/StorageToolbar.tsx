import React from 'react';
import { ChevronLeft, ChevronRight, Layers, Search, X } from 'lucide-react';
import { CATEGORY_META } from '../../constants/palette';
import type { CategoryKey, DepthSetting, FileNode, VizMode } from '../../types';

interface StorageToolbarProps {
  breadcrumbs: FileNode[];
  vizMode: VizMode;
  depthSetting: DepthSetting;
  searchQuery: string;
  categoryFilter: CategoryKey | 'all';
  onNavigateUp: () => void;
  onDrillDown: (node: FileNode) => void;
  onChangeDepth: (depth: DepthSetting) => void;
  onChangeSearch: (query: string) => void;
  onChangeCategory: (category: CategoryKey | 'all') => void;
}

const DEPTH_OPTIONS: { id: DepthSetting; label: string }[] = [
  { id: '1', label: '1层' },
  { id: '2', label: '2层' },
  { id: '3', label: '3层' },
  { id: '4', label: '4层' },
  { id: 'auto', label: '自动' },
];

export function StorageToolbar({
  breadcrumbs,
  vizMode,
  depthSetting,
  searchQuery,
  categoryFilter,
  onNavigateUp,
  onDrillDown,
  onChangeDepth,
  onChangeSearch,
  onChangeCategory,
}: StorageToolbarProps) {
  return (
    <>
      {/* Breadcrumb + Nesting Depth */}
      <div className="bg-[#09090B] border border-white/[0.08] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            onClick={onNavigateUp}
            disabled={breadcrumbs.length <= 1}
            className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none text-zinc-200 transition-colors shrink-0"
            title="返回上级 (Esc)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1 text-xs font-mono">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                {idx > 0 && <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0" />}
                <button
                  onClick={() => onDrillDown(crumb)}
                  className={`px-2 py-1 rounded transition-colors whitespace-nowrap ${
                    idx === breadcrumbs.length - 1
                      ? 'bg-white/[0.1] text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        {vizMode === 'treemap' && (
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 text-[11px] text-zinc-400">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>套娃层级</span>
            </div>
            <div className="flex items-center bg-[#040406] p-0.5 rounded-lg border border-white/[0.08]">
              {DEPTH_OPTIONS.map((d) => (
                <button
                  key={d.id}
                  onClick={() => onChangeDepth(d.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-mono transition-all ${
                    depthSetting === d.id
                      ? 'bg-cyan-400/20 text-cyan-300 font-semibold'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-[#09090B] border border-white/[0.08] rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="搜索文件名、路径或扩展名 (.gguf, .pak)..."
            className="w-full bg-[#040406] border border-white/[0.08] focus:border-cyan-400/50 rounded-lg pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => onChangeSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            onClick={() => onChangeCategory('all')}
            className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
              categoryFilter === 'all'
                ? 'bg-white/[0.1] border-white/25 text-white'
                : 'border-white/[0.06] text-zinc-500 hover:text-zinc-300'
            }`}
          >
            全部分类
          </button>
          {(Object.entries(CATEGORY_META) as [CategoryKey, (typeof CATEGORY_META)[CategoryKey]][]).map(
            ([key, meta]) => (
              <button
                key={key}
                onClick={() => onChangeCategory(categoryFilter === key ? 'all' : key)}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border transition-colors ${
                  categoryFilter === key
                    ? 'bg-white/[0.1] border-white/30 text-white'
                    : 'border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                <span>{meta.label}</span>
              </button>
            )
          )}
        </div>
      </div>
    </>
  );
}
