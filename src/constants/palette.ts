import type { CategoryKey, CategoryMeta, DriveType, DriveTypeBadge } from '../types';

export const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  ai: {
    label: 'AI 模型与媒体',
    en: 'AI & Media',
    color: '#22D3EE', // Cyan
    bgTint: 'rgba(34, 211, 238, 0.10)',
    borderTint: 'rgba(34, 211, 238, 0.34)',
    text: 'text-cyan-400',
    dot: 'bg-cyan-400',
  },
  cache: {
    label: '开发与缓存',
    en: 'Dev & Cache',
    color: '#F59E0B', // Amber
    bgTint: 'rgba(245, 158, 11, 0.10)',
    borderTint: 'rgba(245, 158, 11, 0.34)',
    text: 'text-amber-400',
    dot: 'bg-amber-400',
  },
  game: {
    label: '游戏与应用',
    en: 'Games & Apps',
    color: '#A855F7', // Violet
    bgTint: 'rgba(168, 85, 247, 0.10)',
    borderTint: 'rgba(168, 85, 247, 0.34)',
    text: 'text-purple-400',
    dot: 'bg-purple-400',
  },
  code: {
    label: '归档与文档',
    en: 'Archive & Docs',
    color: '#10B981', // Emerald
    bgTint: 'rgba(16, 185, 129, 0.10)',
    borderTint: 'rgba(16, 185, 129, 0.34)',
    text: 'text-emerald-400',
    dot: 'bg-emerald-400',
  },
  system: {
    label: '系统与超大文件',
    en: 'System & Oversized',
    color: '#F43F5E', // Crimson / Rose
    bgTint: 'rgba(244, 63, 94, 0.11)',
    borderTint: 'rgba(244, 63, 94, 0.38)',
    text: 'text-rose-400',
    dot: 'bg-rose-500',
  },
};

// Progressive OLED surface elevation by nesting depth
export const DEPTH_SURFACES: readonly string[] = [
  '#070709', // Depth 0 / Root
  '#0E0E13', // Depth 1
  '#15151C', // Depth 2
  '#1D1D26', // Depth 3
  '#252531', // Depth 4+
];

export const DRIVE_TYPE_BADGE: Record<DriveType, DriveTypeBadge> = {
  NVMe: { label: 'NVMe', cls: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25' },
  'SATA SSD': { label: 'SSD', cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25' },
  HDD: { label: 'HDD', cls: 'text-amber-300 bg-amber-500/10 border-amber-500/25' },
  USB: { label: 'USB', cls: 'text-purple-300 bg-purple-500/10 border-purple-500/25' },
  NAS: { label: 'NAS', cls: 'text-rose-300 bg-rose-500/10 border-rose-500/25' },
  REAL: { label: 'REAL', cls: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/50' },
};

export const TOTAL_RAM_GB = 64.0;
