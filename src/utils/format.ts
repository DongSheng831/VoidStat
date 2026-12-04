import type { CategoryKey } from '../types';

export function formatSize(gb: number): string {
  if (!gb || gb <= 0) return '0 B';
  if (gb >= 1024) return `${(gb / 1024).toFixed(2)} TB`;
  if (gb >= 100) return `${gb.toFixed(1)} GB`;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = gb * 1024;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = mb * 1024;
  if (kb >= 1) return `${Math.round(kb)} KB`;
  return `${Math.max(1, Math.round(kb * 1024))} B`;
}

export function getFileExt(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toUpperCase().slice(0, 6);
}

export function inferCategoryFromName(name: string, sizeGB = 0): CategoryKey {
  const lower = name.toLowerCase();
  if (sizeGB >= 18) return 'system';
  if (/\.(safetensors|gguf|ckpt|pt|pth|mp4|mkv|mov|raw|arw|cr3|png|jpg|webp|psd|prproj)$/.test(lower)) return 'ai';
  if (/(node_modules|target|\.venv|cache|temp|tmp|shadercache|vhdx|\.log)$/.test(lower)) return 'cache';
  if (/\.(pak|ucas|archive|bdt|exe|dll|msi|app)$/.test(lower)) return 'game';
  if (/\.(zip|7z|rar|tar|gz|iso|flac|mp3|pdf|md|ts|tsx|js|jsx|rs|py|json|docx)$/.test(lower)) return 'code';
  return 'code';
}
