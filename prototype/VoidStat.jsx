import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  HardDrive,
  Cpu,
  Flame,
  RefreshCw,
  Trash2,
  Zap,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  FolderOpen,
  ShieldCheck,
  Sparkles,
  X,
  Plus,
  Command,
  LayoutGrid,
  PieChart,
  RotateCcw,
  Activity,
  Search,
  Layers,
  ArrowUpRight,
  Copy,
  FolderPlus,
  Usb,
  Server,
  Disc,
  LogOut,
  Check
} from 'lucide-react';

// ============================================================================
// 1. 语义配色与 OLED 逐层抬升体系 (OLED Semantic Palette & Depth Surfaces)
// ============================================================================

const CATEGORY_META = {
  ai: {
    label: 'AI 模型与媒体',
    en: 'AI & Media',
    color: '#22D3EE', // Cyan
    bgTint: 'rgba(34, 211, 238, 0.10)',
    borderTint: 'rgba(34, 211, 238, 0.34)',
    text: 'text-cyan-400',
    dot: 'bg-cyan-400'
  },
  cache: {
    label: '开发与缓存',
    en: 'Dev & Cache',
    color: '#F59E0B', // Amber
    bgTint: 'rgba(245, 158, 11, 0.10)',
    borderTint: 'rgba(245, 158, 11, 0.34)',
    text: 'text-amber-400',
    dot: 'bg-amber-400'
  },
  game: {
    label: '游戏与应用',
    en: 'Games & Apps',
    color: '#A855F7', // Violet
    bgTint: 'rgba(168, 85, 247, 0.10)',
    borderTint: 'rgba(168, 85, 247, 0.34)',
    text: 'text-purple-400',
    dot: 'bg-purple-400'
  },
  code: {
    label: '归档与文档',
    en: 'Archive & Docs',
    color: '#10B981', // Emerald
    bgTint: 'rgba(16, 185, 129, 0.10)',
    borderTint: 'rgba(16, 185, 129, 0.34)',
    text: 'text-emerald-400',
    dot: 'bg-emerald-400'
  },
  system: {
    label: '系统与超大文件',
    en: 'System & Oversized',
    color: '#F43F5E', // Crimson / Rose
    bgTint: 'rgba(244, 63, 94, 0.11)',
    borderTint: 'rgba(244, 63, 94, 0.38)',
    text: 'text-rose-400',
    dot: 'bg-rose-500'
  }
};

// Progressive OLED surface elevation by nesting depth
const DEPTH_SURFACES = [
  '#070709', // Depth 0 / Root
  '#0E0E13', // Depth 1
  '#15151C', // Depth 2
  '#1D1D26', // Depth 3
  '#252531'  // Depth 4+
];

const DRIVE_TYPE_BADGE = {
  NVMe: { label: 'NVMe', cls: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/25' },
  'SATA SSD': { label: 'SSD', cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25' },
  HDD: { label: 'HDD', cls: 'text-amber-300 bg-amber-500/10 border-amber-500/25' },
  USB: { label: 'USB', cls: 'text-purple-300 bg-purple-500/10 border-purple-500/25' },
  NAS: { label: 'NAS', cls: 'text-rose-300 bg-rose-500/10 border-rose-500/25' },
  REAL: { label: 'REAL', cls: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/50' }
};

function formatSize(gb) {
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

function getFileExt(name) {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toUpperCase().slice(0, 6);
}

function inferCategoryFromName(name, sizeGB = 0) {
  const lower = name.toLowerCase();
  if (sizeGB >= 18) return 'system';
  if (/\.(safetensors|gguf|ckpt|pt|pth|mp4|mkv|mov|raw|arw|cr3|png|jpg|webp|psd|prproj)$/.test(lower)) return 'ai';
  if (/(node_modules|target|\.venv|cache|temp|tmp|shadercache|vhdx|\.log)$/.test(lower)) return 'cache';
  if (/\.(pak|ucas|archive|bdt|exe|dll|msi|app)$/.test(lower)) return 'game';
  if (/\.(zip|7z|rar|tar|gz|iso|flac|mp3|pdf|md|ts|tsx|js|jsx|rs|py|json|docx)$/.test(lower)) return 'code';
  return 'code';
}

// ============================================================================
// 2. 6 大工作站多盘符初始数据 (6-Volume Workstation Mock Environment)
// ============================================================================

const INITIAL_DRIVES = [
  {
    id: 'C',
    label: 'C:\\',
    name: '系统盘',
    hardware: 'NVMe Gen4 · NTFS',
    driveType: 'NVMe',
    capacityGB: 1000,
    removable: false,
    root: {
      id: 'c-root',
      name: 'C:\\',
      type: 'folder',
      category: 'system',
      children: [
        {
          id: 'c-windows',
          name: 'Windows',
          type: 'folder',
          category: 'system',
          children: [
            { id: 'c-winsxs', name: 'WinSxS', type: 'file', sizeGB: 36.4, category: 'system' },
            { id: 'c-sys32', name: 'System32', type: 'file', sizeGB: 24.8, category: 'system' },
            { id: 'c-installer', name: 'Installer', type: 'file', sizeGB: 19.2, category: 'system' },
            { id: 'c-wintemp', name: 'Temp', type: 'file', sizeGB: 15.6, category: 'cache', cleanable: true, blackholeGroup: 'system', cleanReason: 'Windows 系统临时更新与解压残留' }
          ]
        },
        {
          id: 'c-users',
          name: 'Users',
          type: 'folder',
          category: 'cache',
          children: [
            {
              id: 'c-admin',
              name: 'Admin',
              type: 'folder',
              category: 'cache',
              children: [
                {
                  id: 'c-appdata',
                  name: 'AppData',
                  type: 'folder',
                  category: 'cache',
                  children: [
                    { id: 'c-chrome', name: 'Local\\Google\\Chrome\\User Data', type: 'file', sizeGB: 34.2, category: 'cache', cleanable: true, blackholeGroup: 'system', cleanReason: 'Chrome 浏览器离线缓存与 GPU 着色器' },
                    { id: 'c-ltemp', name: 'Local\\Temp', type: 'file', sizeGB: 22.8, category: 'cache', cleanable: true, blackholeGroup: 'system', cleanReason: '用户级临时安装残留' },
                    { id: 'c-cursor', name: 'Roaming\\Cursor', type: 'file', sizeGB: 16.4, category: 'code' }
                  ]
                },
                { id: 'c-dl', name: 'Downloads\\Installers', type: 'file', sizeGB: 44.5, category: 'cache', cleanable: true, blackholeGroup: 'system', cleanReason: '已安装完成的 ISO 与驱动包' },
                { id: 'c-docs', name: 'Documents', type: 'file', sizeGB: 18.2, category: 'code' }
              ]
            }
          ]
        },
        {
          id: 'c-prog',
          name: 'Program Files',
          type: 'folder',
          category: 'game',
          children: [
            {
              id: 'c-adobe',
              name: 'Adobe',
              type: 'folder',
              category: 'game',
              children: [
                { id: 'c-pr', name: 'Premiere Pro 2026', type: 'file', sizeGB: 42.6, category: 'game' },
                { id: 'c-ae', name: 'After Effects 2026', type: 'file', sizeGB: 31.8, category: 'game' },
                { id: 'c-acache', name: 'Media Cache', type: 'file', sizeGB: 48.4, category: 'cache', cleanable: true, blackholeGroup: 'ai', cleanReason: 'Adobe 预览渲染与音频峰值缓存' }
              ]
            },
            { id: 'c-jb', name: 'JetBrains', type: 'file', sizeGB: 28.5, category: 'code' },
            { id: 'c-nv', name: 'NVIDIA Corporation', type: 'file', sizeGB: 19.6, category: 'system' }
          ]
        },
        {
          id: 'c-sysfiles',
          name: 'System_Root_Files',
          type: 'folder',
          category: 'system',
          children: [
            { id: 'c-hiber', name: 'hiberfil.sys', type: 'file', sizeGB: 32.0, category: 'system', cleanable: true, blackholeGroup: 'system', cleanReason: 'Windows 休眠内存快照文件 (powercfg -h off 可释放)' },
            { id: 'c-page', name: 'pagefile.sys', type: 'file', sizeGB: 16.0, category: 'system' }
          ]
        }
      ]
    }
  },
  {
    id: 'D',
    label: 'D:\\',
    name: '开发与游戏',
    hardware: 'NVMe Gen4 · NTFS',
    driveType: 'NVMe',
    capacityGB: 2000,
    removable: false,
    root: {
      id: 'd-root',
      name: 'D:\\',
      type: 'folder',
      category: 'game',
      children: [
        {
          id: 'd-steam',
          name: 'SteamLibrary',
          type: 'folder',
          category: 'game',
          children: [
            {
              id: 'd-common',
              name: 'steamapps\\common',
              type: 'folder',
              category: 'game',
              children: [
                {
                  id: 'd-wukong',
                  name: 'Black Myth Wukong',
                  type: 'folder',
                  category: 'game',
                  children: [
                    { id: 'd-wk-pak0', name: 'pakchunk0-Windows.pak', type: 'file', sizeGB: 82.4, category: 'system' },
                    { id: 'd-wk-pak1', name: 'pakchunk1-Textures.ucas', type: 'file', sizeGB: 41.2, category: 'game' }
                  ]
                },
                {
                  id: 'd-cp2077',
                  name: 'Cyberpunk 2077',
                  type: 'folder',
                  category: 'game',
                  children: [
                    { id: 'd-cp-base', name: 'basegame_4.archive', type: 'file', sizeGB: 68.5, category: 'system' },
                    { id: 'd-cp-ep1', name: 'ep1_phantom_liberty.archive', type: 'file', sizeGB: 38.4, category: 'game' }
                  ]
                },
                {
                  id: 'd-elden',
                  name: 'Elden Ring',
                  type: 'folder',
                  category: 'game',
                  children: [
                    { id: 'd-er-0', name: 'Data0.bdt', type: 'file', sizeGB: 49.2, category: 'game' },
                    { id: 'd-er-dlc', name: 'DLC_ShadowErdtree.bdt', type: 'file', sizeGB: 22.8, category: 'game' }
                  ]
                }
              ]
            },
            {
              id: 'd-shader',
              name: 'shadercache',
              type: 'folder',
              category: 'cache',
              cleanable: true,
              blackholeGroup: 'game',
              cleanReason: 'Steam 历史预编译 Vulkan/DX12 着色器缓存',
              children: [
                { id: 'd-sh-1', name: '1091500_dx12.foz', type: 'file', sizeGB: 21.4, category: 'cache' },
                { id: 'd-sh-2', name: '2358720_vk.foz', type: 'file', sizeGB: 17.8, category: 'cache' }
              ]
            }
          ]
        },
        {
          id: 'd-projects',
          name: 'Projects',
          type: 'folder',
          category: 'cache',
          children: [
            {
              id: 'd-p-void',
              name: 'voidstat-tauri',
              type: 'folder',
              category: 'code',
              children: [
                { id: 'd-void-target', name: 'src-tauri\\target\\debug', type: 'file', sizeGB: 62.4, category: 'cache', cleanable: true, blackholeGroup: 'dev', cleanReason: 'Rust Cargo 增量调试构建产物' },
                { id: 'd-void-nm', name: 'node_modules', type: 'file', sizeGB: 24.8, category: 'cache', cleanable: true, blackholeGroup: 'dev', cleanReason: '前端依赖目录，可随时 pnpm install 恢复' },
                { id: 'd-void-src', name: 'src', type: 'file', sizeGB: 4.2, category: 'code' }
              ]
            },
            {
              id: 'd-p-ml',
              name: 'llm-finetune-lab',
              type: 'folder',
              category: 'code',
              children: [
                { id: 'd-ml-venv', name: '.venv (PyTorch CUDA)', type: 'file', sizeGB: 34.6, category: 'cache', cleanable: true, blackholeGroup: 'dev', cleanReason: 'Python 虚拟环境及冗余 CUDA Wheel 缓存' },
                { id: 'd-ml-ds', name: 'datasets', type: 'file', sizeGB: 48.2, category: 'ai' }
              ]
            }
          ]
        },
        {
          id: 'd-wsl',
          name: 'Docker_WSL',
          type: 'folder',
          category: 'cache',
          children: [
            { id: 'd-wsl-vhdx', name: 'ext4.vhdx', type: 'file', sizeGB: 118.4, category: 'system', cleanable: true, blackholeGroup: 'dev', cleanReason: 'Docker Desktop WSL2 虚拟磁盘，建议 docker system prune 压缩' },
            { id: 'd-wsl-pg', name: 'pgdata_snapshots', type: 'file', sizeGB: 38.6, category: 'code' }
          ]
        },
        {
          id: 'd-tg',
          name: 'Telegram_Cache',
          type: 'folder',
          category: 'cache',
          cleanable: true,
          blackholeGroup: 'chat',
          cleanReason: 'Telegram 频道高清视频与媒体本地缓存',
          children: [
            { id: 'd-tg-1', name: 'tdata\\user_data\\media_cache', type: 'file', sizeGB: 56.8, category: 'cache' },
            { id: 'd-tg-2', name: 'Video_Downloads', type: 'file', sizeGB: 28.4, category: 'ai' }
          ]
        }
      ]
    }
  },
  {
    id: 'E',
    label: 'E:\\',
    name: 'AI与素材库',
    hardware: 'NVMe Gen5 · NTFS',
    driveType: 'NVMe',
    capacityGB: 4000,
    removable: false,
    root: {
      id: 'e-root',
      name: 'E:\\',
      type: 'folder',
      category: 'ai',
      children: [
        {
          id: 'e-comfy',
          name: 'ComfyUI_Models',
          type: 'folder',
          category: 'ai',
          children: [
            {
              id: 'e-ckpt',
              name: 'Checkpoints',
              type: 'folder',
              category: 'ai',
              children: [
                { id: 'e-flux-dev', name: 'flux1-dev-fp16.safetensors', type: 'file', sizeGB: 46.8, category: 'ai' },
                { id: 'e-wan-14b', name: 'wan2.2_i2v_14B_bf16.safetensors', type: 'file', sizeGB: 64.2, category: 'system' },
                { id: 'e-sdxl', name: 'sdxl_turbo_v1.safetensors', type: 'file', sizeGB: 28.4, category: 'ai' }
              ]
            },
            {
              id: 'e-lora',
              name: 'LoRAs',
              type: 'folder',
              category: 'ai',
              children: [
                { id: 'e-lora-prod', name: 'production_pack', type: 'file', sizeGB: 42.5, category: 'ai' },
                { id: 'e-lora-tmp', name: 'train_epoch_backups.safetensors', type: 'file', sizeGB: 86.4, category: 'cache', cleanable: true, blackholeGroup: 'ai', cleanReason: 'LoRA 训练中间过程冗余快照权重' }
              ]
            },
            { id: 'e-clip', name: 'CLIP_and_VAE', type: 'file', sizeGB: 38.6, category: 'ai' }
          ]
        },
        {
          id: 'e-ollama',
          name: 'Ollama_GGUF',
          type: 'folder',
          category: 'ai',
          children: [
            { id: 'e-ds-70b', name: 'deepseek-r1-70b-q4_k_m.gguf', type: 'file', sizeGB: 142.5, category: 'system' },
            { id: 'e-qwen-32b', name: 'qwen2.5-coder-32b-q8.gguf', type: 'file', sizeGB: 84.2, category: 'ai' },
            { id: 'e-old-gguf', name: 'llama3-70b-legacy-unused.gguf', type: 'file', sizeGB: 78.6, category: 'cache', cleanable: true, blackholeGroup: 'ai', cleanReason: '超过 120 天未加载的旧版大模型权重' }
          ]
        },
        {
          id: 'e-video',
          name: '4K_Video_Exports',
          type: 'folder',
          category: 'ai',
          children: [
            { id: 'e-prores', name: 'ProRes_422_Masters', type: 'file', sizeGB: 486.0, category: 'ai' },
            { id: 'e-davinci', name: 'DaVinci_Render_Cache', type: 'file', sizeGB: 214.5, category: 'cache', cleanable: true, blackholeGroup: 'ai', cleanReason: 'DaVinci Resolve 节点渲染中间缓存' }
          ]
        },
        {
          id: 'e-raw',
          name: 'RAW_Photos',
          type: 'folder',
          category: 'code',
          children: [
            { id: 'e-sony', name: 'Sony_A7RV_ARW', type: 'file', sizeGB: 368.4, category: 'code' },
            { id: 'e-lr', name: 'Lightroom_Previews.lrdata', type: 'file', sizeGB: 64.2, category: 'cache', cleanable: true, blackholeGroup: 'ai', cleanReason: 'Lightroom 1:1 智能预览缓存' }
          ]
        }
      ]
    }
  },
  {
    id: 'F',
    label: 'F:\\',
    name: '冷备与归档',
    hardware: 'SATA HDD · NTFS',
    driveType: 'HDD',
    capacityGB: 8000,
    removable: false,
    root: {
      id: 'f-root',
      name: 'F:\\',
      type: 'folder',
      category: 'code',
      children: [
        {
          id: 'f-movies',
          name: 'Movies_4K_Remux',
          type: 'folder',
          category: 'ai',
          children: [
            { id: 'f-m-scifi', name: 'Sci-Fi_Collection_2160p.mkv', type: 'file', sizeGB: 1420.0, category: 'ai' },
            { id: 'f-m-doc', name: 'BBC_Earth_HDR_Remux', type: 'file', sizeGB: 680.5, category: 'ai' },
            { id: 'f-m-anime', name: 'Anime_BDMV_Archive', type: 'file', sizeGB: 540.2, category: 'ai' }
          ]
        },
        {
          id: 'f-backups',
          name: 'Workstation_Backups',
          type: 'folder',
          category: 'code',
          children: [
            { id: 'f-bk-2026', name: '2026_Full_Image.tibx', type: 'file', sizeGB: 890.0, category: 'code' },
            { id: 'f-bk-2024', name: '2024_Old_Snapshot.tibx', type: 'file', sizeGB: 420.0, category: 'cache', cleanable: true, blackholeGroup: 'system', cleanReason: '两年前的旧版系统整盘冷备镜像' }
          ]
        },
        {
          id: 'f-iso',
          name: 'Disk_Images_ISO',
          type: 'folder',
          category: 'code',
          children: [
            { id: 'f-iso-os', name: 'OS_Distros_Archive.iso', type: 'file', sizeGB: 215.4, category: 'code' },
            { id: 'f-iso-ps', name: 'Retro_Console_ISOs', type: 'file', sizeGB: 340.8, category: 'game' }
          ]
        },
        {
          id: 'f-music',
          name: 'Music_FLAC_HiRes',
          type: 'folder',
          category: 'code',
          children: [
            { id: 'f-fl-1', name: 'Classical_24bit_96kHz', type: 'file', sizeGB: 312.6, category: 'code' },
            { id: 'f-fl-2', name: 'OST_Lossless', type: 'file', sizeGB: 198.4, category: 'code' }
          ]
        }
      ]
    }
  },
  {
    id: 'G',
    label: 'G:\\',
    name: '移动固态 SSD',
    hardware: 'USB 3.2 Gen2 · exFAT',
    driveType: 'USB',
    capacityGB: 2000,
    removable: true,
    root: {
      id: 'g-root',
      name: 'G:\\',
      type: 'folder',
      category: 'game',
      children: [
        {
          id: 'g-games',
          name: 'Portable_Games',
          type: 'folder',
          category: 'game',
          children: [
            { id: 'g-g1', name: 'SteamDeck_Library', type: 'file', sizeGB: 460.0, category: 'game' },
            { id: 'g-g2', name: 'Switch_NSP_Backup', type: 'file', sizeGB: 184.5, category: 'game' }
          ]
        },
        {
          id: 'g-cam',
          name: 'Camera_Footage',
          type: 'folder',
          category: 'ai',
          children: [
            { id: 'g-c1', name: 'DJI_Mavic3_Pro_DLog', type: 'file', sizeGB: 318.2, category: 'ai' },
            { id: 'g-c2', name: 'FX3_SLog3_Clips', type: 'file', sizeGB: 246.8, category: 'ai' }
          ]
        },
        {
          id: 'g-tmp',
          name: 'Transfer_Cache',
          type: 'folder',
          category: 'cache',
          cleanable: true,
          blackholeGroup: 'ai',
          cleanReason: '移动硬盘临时中转拷贝残留素材',
          children: [
            { id: 'g-t1', name: 'Temp_Footage_Copy', type: 'file', sizeGB: 128.4, category: 'cache' },
            { id: 'g-t2', name: 'Client_Delivery_Old.zip', type: 'file', sizeGB: 64.2, category: 'cache' }
          ]
        }
      ]
    }
  },
  {
    id: 'Z',
    label: 'Z:\\',
    name: '局域网 NAS',
    hardware: 'SMB 10GbE · Network',
    driveType: 'NAS',
    capacityGB: 16000,
    removable: true,
    root: {
      id: 'z-root',
      name: 'Z:\\',
      type: 'folder',
      category: 'code',
      children: [
        {
          id: 'z-plex',
          name: 'Media_Server_Plex',
          type: 'folder',
          category: 'ai',
          children: [
            { id: 'z-p-mov', name: 'Movies_HDR_Library', type: 'file', sizeGB: 4820.0, category: 'ai' },
            { id: 'z-p-tv', name: 'TV_Shows_Complete', type: 'file', sizeGB: 2940.0, category: 'ai' }
          ]
        },
        {
          id: 'z-photos',
          name: 'Family_Photos_Immich',
          type: 'folder',
          category: 'code',
          children: [
            { id: 'z-ph-1', name: '2018_2026_Originals', type: 'file', sizeGB: 1640.0, category: 'code' },
            { id: 'z-ph-2', name: 'Encoded_Videos', type: 'file', sizeGB: 520.0, category: 'ai' }
          ]
        },
        {
          id: 'z-tm',
          name: 'TimeMachine_Snapshots',
          type: 'folder',
          category: 'system',
          children: [
            { id: 'z-tm-mac', name: 'MacBookPro_M4.sparsebundle', type: 'file', sizeGB: 1280.0, category: 'system' },
            { id: 'z-tm-win', name: 'Win11_Workstation_VHD', type: 'file', sizeGB: 860.0, category: 'system' }
          ]
        }
      ]
    }
  }
];

// ============================================================================
// 3. 64 GB 内存指挥台初始数据 (64 GB Memory Core Initial Data)
// ============================================================================

const TOTAL_RAM_GB = 64.0;

function genSparkline(base, variance = 0.25) {
  return Array.from({ length: 24 }, () =>
    Math.max(0.1, Number((base + (Math.random() - 0.5) * variance).toFixed(2)))
  );
}

const INITIAL_PROCESSES = [
  {
    id: 'proc-comfy',
    name: 'ComfyUI / Local LLM (Python)',
    count: 5,
    activeGB: 12.45,
    standbyGB: 3.18,
    cpuPct: 14.2,
    category: 'ai',
    sparkline: genSparkline(12.4, 0.8),
    subs: [
      { pid: 6102, name: 'python.exe (Torch BF16 Inference)', memGB: 9.85 },
      { pid: 6188, name: 'ollama_llama_server.exe', memGB: 2.60 }
    ]
  },
  {
    id: 'proc-chrome',
    name: 'Google Chrome',
    count: 34,
    activeGB: 7.82,
    standbyGB: 2.64,
    cpuPct: 4.8,
    category: 'game',
    sparkline: genSparkline(7.8, 0.45),
    subs: [
      { pid: 14208, name: 'Renderer: Figma / Linear / GitHub', memGB: 2.42 },
      { pid: 18940, name: 'GPU Process (WebGPU)', memGB: 1.64 },
      { pid: 8821, name: 'Browser Main & Extensions (32)', memGB: 3.76 }
    ]
  },
  {
    id: 'proc-docker',
    name: 'Docker Desktop (VmmemWSL)',
    count: 11,
    activeGB: 6.24,
    standbyGB: 2.15,
    cpuPct: 2.4,
    category: 'cache',
    sparkline: genSparkline(6.2, 0.2),
    subs: [
      { pid: 4012, name: 'VmmemWSL Kernel', memGB: 5.10 },
      { pid: 4410, name: 'com.docker.backend (10)', memGB: 1.14 }
    ]
  },
  {
    id: 'proc-cursor',
    name: 'Cursor / VS Code',
    count: 18,
    activeGB: 4.18,
    standbyGB: 1.32,
    cpuPct: 3.5,
    category: 'code',
    sparkline: genSparkline(4.1, 0.25),
    subs: [
      { pid: 9412, name: 'rust-analyzer (LSP)', memGB: 2.12 },
      { pid: 9501, name: 'Extension Host (Node.js)', memGB: 1.24 },
      { pid: 9120, name: 'Electron Renderer (16)', memGB: 0.82 }
    ]
  },
  {
    id: 'proc-pr',
    name: 'Adobe Premiere Pro 2026',
    count: 6,
    activeGB: 3.64,
    standbyGB: 1.48,
    cpuPct: 1.9,
    category: 'ai',
    sparkline: genSparkline(3.6, 0.3),
    subs: [
      { pid: 19201, name: 'Adobe Premiere Pro.exe', memGB: 3.12 },
      { pid: 19244, name: 'DynamicLinkManager', memGB: 0.52 }
    ]
  },
  {
    id: 'proc-steam',
    name: 'Steam & WebHelper',
    count: 7,
    activeGB: 1.12,
    standbyGB: 0.64,
    cpuPct: 0.5,
    category: 'game',
    sparkline: genSparkline(1.1, 0.1),
    subs: [
      { pid: 11204, name: 'steamwebhelper.exe (6)', memGB: 0.84 },
      { pid: 11100, name: 'steam.exe', memGB: 0.28 }
    ]
  }
];

// ============================================================================
// 4. 树形计算与真实本地目录解析工具 (Tree & Real Folder Parser)
// ============================================================================

function computeTree(node, driveId, parentPath = []) {
  const currentPath = [...parentPath, node.name];
  const fullPath =
    currentPath.length === 1
      ? currentPath[0]
      : currentPath[0].endsWith('\\')
      ? `${currentPath[0]}${currentPath.slice(1).join('\\')}`
      : currentPath.join('\\');

  if (node.type === 'file' || !node.children) {
    return {
      ...node,
      driveId,
      fullPath,
      computedSize: node.sizeGB || 0,
      itemCount: 1
    };
  }
  const children = node.children
    .map((c) => computeTree(c, driveId, currentPath))
    .filter((c) => c.computedSize > 0)
    .sort((a, b) => b.computedSize - a.computedSize);

  const computedSize = children.reduce((acc, c) => acc + c.computedSize, 0);
  const itemCount = children.reduce((acc, c) => acc + c.itemCount, 0);

  return {
    ...node,
    driveId,
    fullPath,
    children,
    computedSize,
    itemCount
  };
}

function pruneTree(node, deletedIds) {
  if (deletedIds.has(node.id)) return null;
  if (!node.children) return node;
  return {
    ...node,
    children: node.children.map((c) => pruneTree(c, deletedIds)).filter(Boolean)
  };
}

function findNodeById(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  if (!node.children) return null;
  for (const child of node.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function getAncestorIds(root, targetId, trail = []) {
  if (!root || !targetId) return null;
  const nextTrail = [...trail, root.id];
  if (root.id === targetId) return nextTrail;
  if (!root.children) return null;
  for (const child of root.children) {
    const res = getAncestorIds(child, targetId, nextTrail);
    if (res) return res;
  }
  return null;
}

function getBreadcrumbPath(root, targetId, trail = []) {
  const nextTrail = [...trail, root];
  if (root.id === targetId) return nextTrail;
  if (!root.children) return null;
  for (const child of root.children) {
    const res = getBreadcrumbPath(child, targetId, nextTrail);
    if (res) return res;
  }
  return null;
}

function collectCleanableItems(node, acc = []) {
  if (node.cleanable && node.computedSize > 0) {
    acc.push(node);
    return acc;
  }
  if (node.children) {
    for (const c of node.children) {
      collectCleanableItems(c, acc);
    }
  }
  return acc;
}

function subtreeMatchesFilters(node, queryLower, minSizeGB, categoryFilter) {
  const selfNameMatch =
    !queryLower ||
    node.name.toLowerCase().includes(queryLower) ||
    (node.fullPath && node.fullPath.toLowerCase().includes(queryLower));
  const selfSizeMatch = node.computedSize >= minSizeGB;
  const selfCatMatch = categoryFilter === 'all' || node.category === categoryFilter;

  if (node.type === 'file' || !node.children || node.children.length === 0) {
    return selfNameMatch && selfSizeMatch && selfCatMatch;
  }
  if (selfNameMatch && selfSizeMatch && selfCatMatch && !queryLower && categoryFilter === 'all') {
    return true;
  }
  return node.children.some((c) => subtreeMatchesFilters(c, queryLower, minSizeGB, categoryFilter));
}

// Build a real VoidStat drive tree from browser FileList (webkitdirectory)
function buildTreeFromFileList(fileList, driveId) {
  const files = Array.from(fileList || []);
  const firstRel = files[0]?.webkitRelativePath || 'LocalFolder';
  const rootFolderName = firstRel.split('/')[0] || 'LocalFolder';

  const root = {
    id: `${driveId}-root`,
    name: `${rootFolderName}\\`,
    type: 'folder',
    category: 'code',
    children: []
  };

  let idSeq = 1;
  const maxFiles = Math.min(files.length, 4500); // guard against extreme DOM memory

  for (let i = 0; i < maxFiles; i++) {
    const file = files[i];
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split('/').filter(Boolean);
    const subParts = parts.length > 1 ? parts.slice(1) : parts;
    let current = root;

    for (let j = 0; j < subParts.length; j++) {
      const part = subParts[j];
      const isLeaf = j === subParts.length - 1;
      if (isLeaf) {
        const sizeGB = Math.max(file.size / (1024 * 1024 * 1024), 0.000001);
        current.children.push({
          id: `${driveId}-f-${idSeq++}`,
          name: part,
          type: 'file',
          sizeGB,
          category: inferCategoryFromName(part, sizeGB)
        });
      } else {
        let existing = current.children.find((c) => c.type === 'folder' && c.name === part);
        if (!existing) {
          existing = {
            id: `${driveId}-d-${idSeq++}`,
            name: part,
            type: 'folder',
            category: inferCategoryFromName(part, 0),
            children: []
          };
          current.children.push(existing);
        }
        current = existing;
      }
    }
  }

  return { root, rootFolderName, fileCount: files.length };
}

// Generate realistic simulated volume for custom drive letters (A:\ ~ Z:\)
function createSimulatedDrive(letter, driveType, capacityGB) {
  const id = letter.toUpperCase();
  const baseUsed = capacityGB * (0.48 + Math.random() * 0.32);
  const hardwareMap = {
    NVMe: 'NVMe Gen4 · NTFS',
    'SATA SSD': 'SATA III SSD · NTFS',
    HDD: 'SATA 7200RPM · NTFS',
    USB: 'USB 3.2 Gen2 · exFAT',
    NAS: 'SMB 10GbE · Network'
  };
  return {
    id,
    label: `${id}:\\`,
    name: `${driveType} 自定义卷`,
    hardware: hardwareMap[driveType] || 'NTFS',
    driveType,
    capacityGB,
    removable: true,
    root: {
      id: `${id.toLowerCase()}-root`,
      name: `${id}:\\`,
      type: 'folder',
      category: 'code',
      children: [
        {
          id: `${id.toLowerCase()}-media`,
          name: 'Media_Assets',
          type: 'folder',
          category: 'ai',
          children: [
            { id: `${id.toLowerCase()}-m1`, name: '4K_Projects_Master.mov', type: 'file', sizeGB: Number((baseUsed * 0.28).toFixed(2)), category: 'ai' },
            { id: `${id.toLowerCase()}-m2`, name: 'AI_Weights_Pack.safetensors', type: 'file', sizeGB: Number((baseUsed * 0.16).toFixed(2)), category: 'ai' }
          ]
        },
        {
          id: `${id.toLowerCase()}-apps`,
          name: 'Applications_Games',
          type: 'folder',
          category: 'game',
          children: [
            { id: `${id.toLowerCase()}-a1`, name: 'GameLibrary_Main.pak', type: 'file', sizeGB: Number((baseUsed * 0.24).toFixed(2)), category: 'game' },
            { id: `${id.toLowerCase()}-a2`, name: 'Sandbox_Tools', type: 'file', sizeGB: Number((baseUsed * 0.10).toFixed(2)), category: 'game' }
          ]
        },
        {
          id: `${id.toLowerCase()}-cache`,
          name: 'Temp_Build_Cache',
          type: 'folder',
          category: 'cache',
          cleanable: true,
          blackholeGroup: 'dev',
          cleanReason: `${id}:\\ 卷内的临时构建与缓存目录`,
          children: [
            { id: `${id.toLowerCase()}-c1`, name: 'build_artifacts.cache', type: 'file', sizeGB: Number((baseUsed * 0.12).toFixed(2)), category: 'cache' }
          ]
        },
        {
          id: `${id.toLowerCase()}-arch`,
          name: 'Archives_Backups',
          type: 'folder',
          category: 'code',
          children: [
            { id: `${id.toLowerCase()}-ar1`, name: 'Snapshot_2026.7z', type: 'file', sizeGB: Number((baseUsed * 0.10).toFixed(2)), category: 'code' }
          ]
        }
      ]
    }
  };
}

// ============================================================================
// 5. 真·Squarified Treemap 递归布局算法 (Bruls–Huizing–van Wijk)
// ============================================================================

function worstAspectRatio(rowAreas, shortSide) {
  if (!rowAreas.length || shortSide <= 0) return Infinity;
  const sum = rowAreas.reduce((a, b) => a + b, 0);
  if (sum <= 0) return Infinity;
  const maxA = Math.max(...rowAreas);
  const minA = Math.min(...rowAreas);
  const s2 = shortSide * shortSide;
  return Math.max((s2 * maxA) / (sum * sum), (sum * sum) / (s2 * minA));
}

function squarifyLayout(items, x, y, w, h) {
  const valid = items.filter((i) => i.computedSize > 0);
  if (!valid.length || w <= 0.5 || h <= 0.5) return [];

  const totalSize = valid.reduce((s, i) => s + i.computedSize, 0);
  const totalArea = w * h;
  const normalized = valid
    .map((node) => ({ node, area: (node.computedSize / totalSize) * totalArea }))
    .sort((a, b) => b.area - a.area);

  const results = [];
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;
  let remaining = [...normalized];

  while (remaining.length > 0 && rw > 0.5 && rh > 0.5) {
    const isWide = rw >= rh;
    const shortSide = isWide ? rh : rw;
    const row = [remaining[0]];
    const rowAreas = [remaining[0].area];
    let idx = 1;

    while (idx < remaining.length) {
      const candidateArea = remaining[idx].area;
      const currentWorst = worstAspectRatio(rowAreas, shortSide);
      const nextWorst = worstAspectRatio([...rowAreas, candidateArea], shortSide);
      if (nextWorst <= currentWorst) {
        row.push(remaining[idx]);
        rowAreas.push(candidateArea);
        idx++;
      } else {
        break;
      }
    }

    const rowSum = rowAreas.reduce((a, b) => a + b, 0);
    const thickness = shortSide > 0 ? rowSum / shortSide : 0;

    if (isWide) {
      let cy = ry;
      for (let i = 0; i < row.length; i++) {
        const itemH = thickness > 0 ? row[i].area / thickness : 0;
        results.push({ node: row[i].node, x: rx, y: cy, w: thickness, h: itemH });
        cy += itemH;
      }
      rx += thickness;
      rw = Math.max(0, rw - thickness);
    } else {
      let cx = rx;
      for (let i = 0; i < row.length; i++) {
        const itemW = thickness > 0 ? row[i].area / thickness : 0;
        results.push({ node: row[i].node, x: cx, y: ry, w: itemW, h: thickness });
        cx += itemW;
      }
      ry += thickness;
      rh = Math.max(0, rh - thickness);
    }

    remaining = remaining.slice(row.length);
  }

  return results;
}

// ============================================================================
// 6. 套娃式递归嵌套矩形树图组件 (Matryoshka Nested Treemap)
// ============================================================================

function NestedTreemapNode({
  node,
  parentNode,
  x,
  y,
  w,
  h,
  depth,
  maxDepth,
  hoveredNodeId,
  hoveredAncestors,
  stagedIds,
  filterActive,
  queryLower,
  minSizeGB,
  categoryFilter,
  onHoverNode,
  onDrillDown,
  onStageItem,
  onContextMenu
}) {
  const isFolder = node.type === 'folder' && node.children && node.children.length > 0;
  const isDriveContainer = Boolean(node.isDriveRoot);
  const meta = CATEGORY_META[node.category] || CATEGORY_META.code;
  const isStaged = stagedIds.has(node.id);
  const isDirectlyHovered = hoveredNodeId === node.id;
  const isInAncestorChain = hoveredAncestors.has(node.id);

  const matchesFilter = !filterActive || subtreeMatchesFilters(node, queryLower, minSizeGB, categoryFilter);

  if (w < 4 || h < 4) return null;

  const headerH = isDriveContainer ? 26 : depth <= 1 ? 22 : 20;
  const showHeader = isFolder && w >= 64 && h >= 34;
  const innerPad = isDriveContainer ? 5 : depth <= 1 ? 4 : 3;
  const innerX = innerPad;
  const innerY = showHeader ? headerH + 2 : innerPad;
  const innerW = w - innerPad * 2;
  const innerH = h - innerY - innerPad;

  const canSubdivide = isFolder && depth < maxDepth && innerW >= 28 && innerH >= 20;

  const childRects = useMemo(() => {
    if (!canSubdivide) return [];
    return squarifyLayout(node.children, innerX, innerY, innerW, innerH);
  }, [canSubdivide, node.children, innerX, innerY, innerW, innerH]);

  const surfaceBg = DEPTH_SURFACES[Math.min(depth, DEPTH_SURFACES.length - 1)];

  let borderColor = isFolder
    ? isInAncestorChain
      ? meta.color
      : isDriveContainer
      ? 'rgba(255,255,255,0.20)'
      : 'rgba(255,255,255,0.11)'
    : isDirectlyHovered
    ? '#FFFFFF'
    : meta.borderTint;

  if (isStaged) borderColor = '#F43F5E';

  const boxShadow = isDirectlyHovered
    ? `0 0 0 1px ${meta.color}, 0 0 18px ${meta.color}40`
    : isInAncestorChain && isFolder
    ? `inset 0 0 0 1px ${meta.color}66`
    : 'none';

  const handleDragStart = (e) => {
    e.stopPropagation();
    if (isDriveContainer) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', node.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  if (isFolder) {
    return (
      <div
        draggable={!isStaged && !isDriveContainer}
        onDragStart={handleDragStart}
        onMouseEnter={(e) => {
          e.stopPropagation();
          onHoverNode(node, parentNode, e);
        }}
        onMouseMove={(e) => {
          e.stopPropagation();
          onHoverNode(node, parentNode, e);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onDrillDown(node);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, node);
        }}
        style={{
          left: `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          height: `${h}px`,
          backgroundColor: isStaged ? 'rgba(244,63,94,0.08)' : surfaceBg,
          borderColor,
          boxShadow,
          opacity: matchesFilter ? 1 : 0.16,
          zIndex: isDirectlyHovered ? 20 : isInAncestorChain ? 10 : 1
        }}
        className="absolute rounded-[5px] border transition-[border-color,box-shadow,opacity] duration-150 overflow-hidden select-none"
      >
        {showHeader && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onDrillDown(node);
            }}
            style={{
              height: `${headerH}px`,
              borderBottomColor: isInAncestorChain ? `${meta.color}44` : 'rgba(255,255,255,0.08)'
            }}
            className={`w-full px-1.5 flex items-center justify-between gap-1 border-b cursor-pointer transition-colors ${
              isDriveContainer ? 'bg-white/[0.05] hover:bg-white/[0.10]' : 'bg-black/35 hover:bg-white/[0.07]'
            }`}
            title={`点击下钻进入 ${node.name}`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }}
              />
              {isDriveContainer ? (
                <HardDrive className="w-3 h-3 shrink-0 text-cyan-400" />
              ) : (
                <FolderOpen className="w-3 h-3 shrink-0 text-zinc-400" />
              )}
              <span className={`truncate leading-none ${isDriveContainer ? 'text-xs font-semibold text-white' : 'text-[11px] font-medium text-zinc-200'}`}>
                {isDriveContainer ? `${node.name} ${node.driveTitle || ''}` : node.name}
              </span>
              {isDriveContainer && node.driveType && w >= 170 && (
                <span className={`text-[9px] font-mono px-1 py-0.5 rounded border leading-none shrink-0 ${DRIVE_TYPE_BADGE[node.driveType]?.cls || ''}`}>
                  {DRIVE_TYPE_BADGE[node.driveType]?.label || node.driveType}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {w >= 135 && isDirectlyHovered && !isStaged && !isDriveContainer && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onStageItem(node);
                  }}
                  className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 border border-rose-500/40 text-[9px] font-medium text-rose-200 leading-none transition-colors"
                >
                  + 暂存
                </button>
              )}
              <span className="font-mono tabular-nums text-[10px] text-zinc-400 leading-none">
                {formatSize(node.computedSize)}
              </span>
            </div>
          </div>
        )}

        {canSubdivide ? (
          childRects.map((rect) => (
            <NestedTreemapNode
              key={rect.node.id}
              node={rect.node}
              parentNode={node}
              x={rect.x}
              y={rect.y}
              w={rect.w}
              h={rect.h}
              depth={depth + 1}
              maxDepth={maxDepth}
              hoveredNodeId={hoveredNodeId}
              hoveredAncestors={hoveredAncestors}
              stagedIds={stagedIds}
              filterActive={filterActive}
              queryLower={queryLower}
              minSizeGB={minSizeGB}
              categoryFilter={categoryFilter}
              onHoverNode={onHoverNode}
              onDrillDown={onDrillDown}
              onStageItem={onStageItem}
              onContextMenu={onContextMenu}
            />
          ))
        ) : (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onDrillDown(node);
            }}
            style={{
              top: showHeader ? `${headerH}px` : '0px',
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 3px, transparent 3px, transparent 7px)'
            }}
            className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center p-1 cursor-pointer hover:bg-white/[0.04] transition-colors overflow-hidden"
          >
            {!showHeader && w >= 42 && h >= 22 && (
              <span className="text-[10px] font-medium text-zinc-300 truncate max-w-full px-1">
                {node.name}
              </span>
            )}
            {w >= 38 && h >= 18 && (
              <span className="font-mono tabular-nums text-[9px] text-zinc-500">
                +{node.itemCount} 项
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Leaf File Tile
  const ext = getFileExt(node.name);
  const showFullLabel = w >= 66 && h >= 34;
  const showCompactLabel = !showFullLabel && w >= 36 && h >= 18;

  return (
    <div
      draggable={!isStaged}
      onDragStart={handleDragStart}
      onMouseEnter={(e) => {
        e.stopPropagation();
        onHoverNode(node, parentNode, e);
      }}
      onMouseMove={(e) => {
        e.stopPropagation();
        onHoverNode(node, parentNode, e);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e, node);
      }}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${w}px`,
        height: `${h}px`,
        backgroundColor: isStaged ? 'rgba(244,63,94,0.22)' : meta.bgTint,
        borderColor,
        boxShadow,
        opacity: matchesFilter ? 1 : 0.14,
        zIndex: isDirectlyHovered ? 25 : 2
      }}
      className="absolute rounded-[4px] border p-1.5 flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing transition-[border-color,box-shadow,opacity,filter] duration-150 hover:brightness-125 select-none"
    >
      <div
        className="absolute top-0 left-0 right-0 h-[1.5px] opacity-80"
        style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }}
      />

      {showFullLabel ? (
        <>
          <div className="flex items-start justify-between gap-1 min-w-0">
            <span className="text-[11px] font-medium text-zinc-100 truncate leading-tight">
              {node.name}
            </span>
            {isDirectlyHovered && !isStaged && w >= 100 ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onStageItem(node);
                }}
                className="px-1.5 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/45 border border-rose-500/40 text-[9px] text-rose-100 shrink-0 leading-none"
              >
                + 暂存
              </button>
            ) : (
              ext && w >= 88 && (
                <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-black/40 text-zinc-400 shrink-0 leading-none">
                  {ext}
                </span>
              )
            )}
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-auto">
            <span className="font-mono tabular-nums text-[11px] font-semibold text-white leading-none">
              {formatSize(node.computedSize)}
            </span>
            {isStaged && (
              <span className="text-[9px] font-mono text-rose-300 leading-none">已暂存</span>
            )}
          </div>
        </>
      ) : showCompactLabel ? (
        <div className="flex items-center justify-center h-full">
          <span className="font-mono tabular-nums text-[9px] text-zinc-200 truncate">
            {ext || formatSize(node.computedSize)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function NestedTreemapViewport({
  rootNode,
  viewTotalGB,
  driveTotalsMap,
  depthSetting,
  hoveredNodeId,
  hoveredAncestors,
  stagedIds,
  searchQuery,
  minSizeGB,
  categoryFilter,
  onHoverChange,
  onDrillDown,
  onStageItem,
  onContextMenu
}) {
  const containerRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxDepth = depthSetting === 'auto' ? 5 : Number(depthSetting);
  const queryLower = searchQuery.trim().toLowerCase();
  const filterActive = Boolean(queryLower || minSizeGB > 0 || categoryFilter !== 'all');

  const topRects = useMemo(() => {
    if (!rootNode.children || size.width < 20 || size.height < 20) return [];
    const pad = 6;
    return squarifyLayout(
      rootNode.children,
      pad,
      pad,
      size.width - pad * 2,
      size.height - pad * 2
    );
  }, [rootNode.children, size.width, size.height]);

  const handleHoverNode = useCallback(
    (node, parentNode, e) => {
      onHoverChange(node.id);
      const tx = Math.min(e.clientX + 16, window.innerWidth - 315);
      const ty = Math.min(e.clientY + 16, window.innerHeight - 175);
      setTooltip({ node, parentNode, x: tx, y: ty });
    },
    [onHoverChange]
  );

  const handleMouseLeave = () => {
    onHoverChange(null);
    setTooltip(null);
  };

  const tooltipDriveTotal = tooltip?.node?.driveId
    ? driveTotalsMap[tooltip.node.driveId] || viewTotalGB
    : viewTotalGB;

  return (
    <div
      ref={containerRef}
      onMouseLeave={handleMouseLeave}
      className="relative w-full h-[530px] lg:h-[580px] bg-[#040406] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      {topRects.length === 0 ? (
        <div className="flex items-center justify-center h-full text-xs font-mono text-zinc-500">
          当前视图为空
        </div>
      ) : (
        topRects.map((rect) => (
          <NestedTreemapNode
            key={rect.node.id}
            node={rect.node}
            parentNode={rootNode}
            x={rect.x}
            y={rect.y}
            w={rect.w}
            h={rect.h}
            depth={1}
            maxDepth={maxDepth}
            hoveredNodeId={hoveredNodeId}
            hoveredAncestors={hoveredAncestors}
            stagedIds={stagedIds}
            filterActive={filterActive}
            queryLower={queryLower}
            minSizeGB={minSizeGB}
            categoryFilter={categoryFilter}
            onHoverNode={handleHoverNode}
            onDrillDown={onDrillDown}
            onStageItem={onStageItem}
            onContextMenu={onContextMenu}
          />
        ))
      )}

      {/* Cursor-Following HUD Tooltip */}
      {tooltip && (
        <div
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
          className="fixed z-50 w-[300px] pointer-events-none bg-[#09090D]/95 backdrop-blur-md border border-white/[0.15] rounded-xl p-3 shadow-[0_16px_48px_rgba(0,0,0,0.88)]"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-semibold text-white truncate">
              {tooltip.node.name}
            </span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0"
              style={{
                backgroundColor: CATEGORY_META[tooltip.node.category]?.bgTint,
                color: CATEGORY_META[tooltip.node.category]?.color
              }}
            >
              {CATEGORY_META[tooltip.node.category]?.label}
            </span>
          </div>
          <div className="text-[10px] font-mono text-zinc-400 break-all leading-snug mb-2">
            {tooltip.node.fullPath}
          </div>
          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.08] font-mono tabular-nums">
            <div>
              <div className="text-[9px] text-zinc-500">精确体积</div>
              <div className="text-[11px] font-semibold text-white">
                {formatSize(tooltip.node.computedSize)}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">占当前视图</div>
              <div className="text-[11px] text-cyan-300">
                {((tooltip.node.computedSize / (viewTotalGB || 1)) * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">占所在盘</div>
              <div className="text-[11px] text-zinc-300">
                {((tooltip.node.computedSize / (tooltipDriveTotal || 1)) * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-zinc-500">包含项数</div>
              <div className="text-[11px] text-zinc-300">{tooltip.node.itemCount}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 7. 旭日图辅助视图 (Secondary Sunburst View)
// ============================================================================

function polarToCartesian(cx, cy, r, angleInDegrees) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return { x: cx + r * Math.cos(angleInRadians), y: cy + r * Math.sin(angleInRadians) };
}

function describeArcPath(cx, cy, rInner, rOuter, startAngle, endAngle) {
  const safeEnd = endAngle - startAngle >= 359.99 ? startAngle + 359.95 : endAngle;
  const startOuter = polarToCartesian(cx, cy, rOuter, safeEnd);
  const endOuter = polarToCartesian(cx, cy, rOuter, startAngle);
  const startInner = polarToCartesian(cx, cy, rInner, safeEnd);
  const endInner = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1';
  return [
    'M', startOuter.x, startOuter.y,
    'A', rOuter, rOuter, 0, largeArcFlag, 0, endOuter.x, endOuter.y,
    'L', endInner.x, endInner.y,
    'A', rInner, rInner, 0, largeArcFlag, 1, startInner.x, startInner.y,
    'Z'
  ].join(' ');
}

function SunburstChart({ rootNode, onDrillDown, onNavigateUp, canGoUp, stagedIds }) {
  const [hovered, setHovered] = useState(null);
  const cx = 220;
  const cy = 220;
  const innerHole = 74;
  const ringWidth = 42;
  const gap = 2.5;

  const arcs = useMemo(() => {
    const result = [];
    const total = rootNode.computedSize || 1;
    function traverse(node, depth, startAngle, endAngle) {
      if (depth > 3 || !node.children?.length) return;
      let cursor = startAngle;
      for (const child of node.children) {
        const span = (endAngle - startAngle) * (child.computedSize / (node.computedSize || 1));
        if (span >= 1.2) {
          const pad = span > 4 ? 0.4 : 0.1;
          result.push({
            node: child,
            depth,
            startAngle: cursor + pad,
            endAngle: cursor + span - pad,
            rInner: innerHole + (depth - 1) * (ringWidth + gap),
            rOuter: innerHole + (depth - 1) * (ringWidth + gap) + ringWidth,
            pct: (child.computedSize / total) * 100
          });
          if (child.type === 'folder' && child.children?.length) {
            traverse(child, depth + 1, cursor, cursor + span);
          }
        }
        cursor += span;
      }
    }
    traverse(rootNode, 1, 0, 360);
    return result;
  }, [rootNode]);

  const active = hovered || { node: rootNode, pct: 100 };
  const activeColor = CATEGORY_META[active.node.category]?.color || '#22D3EE';

  return (
    <div className="flex items-center justify-center w-full h-[530px] lg:h-[580px] bg-[#040406] border border-white/[0.08] rounded-xl select-none">
      <svg viewBox="0 0 440 440" className="w-full max-w-[440px] h-auto overflow-visible">
        {arcs.map((arc) => {
          const isH = hovered?.node.id === arc.node.id;
          const isStaged = stagedIds.has(arc.node.id);
          const meta = CATEGORY_META[arc.node.category] || CATEGORY_META.code;
          const opacity = arc.depth === 1 ? 0.85 : arc.depth === 2 ? 0.58 : 0.38;
          return (
            <path
              key={arc.node.id}
              d={describeArcPath(cx, cy, arc.rInner, isH ? arc.rOuter + 5 : arc.rOuter, arc.startAngle, arc.endAngle)}
              fill={isStaged ? '#F43F5E' : meta.color}
              fillOpacity={isH ? 1 : isStaged ? 0.35 : opacity}
              stroke="#000"
              strokeWidth={1.2}
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => setHovered(arc)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => arc.node.type === 'folder' && onDrillDown(arc.node)}
            />
          );
        })}
        <g onClick={() => canGoUp && onNavigateUp()} className={canGoUp ? 'cursor-pointer' : ''}>
          <circle cx={cx} cy={cy} r={innerHole - 4} fill="#07070A" stroke={hovered ? activeColor : 'rgba(255,255,255,0.12)'} strokeWidth={1.2} />
          <text x={cx} y={cy - 20} textAnchor="middle" className="fill-zinc-400 text-[9px] font-mono uppercase">
            {hovered ? `${active.pct.toFixed(1)}% OF VIEW` : canGoUp ? 'CLICK TO GO UP' : 'CURRENT ROOT'}
          </text>
          <text x={cx} y={cy + 6} textAnchor="middle" className="fill-white text-[22px] font-mono font-semibold">
            {formatSize(active.node.computedSize)}
          </text>
          <text x={cx} y={cy + 26} textAnchor="middle" className="fill-zinc-300 text-[11px]">
            {active.node.name.length > 18 ? active.node.name.slice(0, 17) + '…' : active.node.name}
          </text>
        </g>
      </svg>
    </div>
  );
}

// ============================================================================
// 8. 内存波形图组件 (Memory Sparklines & 60s Waveform)
// ============================================================================

function MiniSparkline({ data, color = '#22D3EE' }) {
  const w = 72;
  const h = 22;
  const max = Math.max(...data, 0.5);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const points = data
    .map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((v - min) / range) * (h - 4) - 2).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={w} height={h} className="overflow-visible shrink-0">
      <polyline fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={points} />
    </svg>
  );
}

function MemoryWaveform({ history }) {
  const w = 640;
  const h = 150;
  const totalPoints = history.map((pt, i) => `${((i / Math.max(history.length - 1, 1)) * w).toFixed(1)},${(h - (pt.totalPct / 100) * h).toFixed(1)}`);
  const standbyPoints = history.map((pt, i) => `${((i / Math.max(history.length - 1, 1)) * w).toFixed(1)},${(h - (pt.standbyPct / 100) * h).toFixed(1)}`);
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
          <line key={pct} x1={0} y1={h - (pct / 100) * h} x2={w} y2={h - (pct / 100) * h} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
        ))}
        <polygon points={`0,${h} ${totalPoints.join(' ')} ${w},${h}`} fill="url(#ramAreaGrad)" />
        <polyline fill="none" stroke="#22D3EE" strokeWidth="1.8" points={totalPoints.join(' ')} />
        <polyline fill="none" stroke="#F59E0B" strokeWidth="1.3" strokeDasharray="4 3" points={standbyPoints.join(' ')} />
      </svg>
      <div className="absolute top-1 right-2 font-mono text-[10px] text-zinc-500">100%</div>
      <div className="absolute top-1/2 -translate-y-1/2 right-2 font-mono text-[10px] text-zinc-600">50%</div>
      <div className="absolute bottom-1 right-2 font-mono text-[10px] text-zinc-600">0%</div>
    </div>
  );
}

// ============================================================================
// 9. 主应用 (VoidStat Multi-Volume Main Application)
// ============================================================================

export default function App() {
  const [activeTab, setActiveTab] = useState('storage');
  const [drives, setDrives] = useState(INITIAL_DRIVES);
  const [activeDriveId, setActiveDriveId] = useState('ALL'); // 'ALL' or any drive id
  const [currentNodeId, setCurrentNodeId] = useState('ALL-ROOT');

  const [vizMode, setVizMode] = useState('treemap');
  const [depthSetting, setDepthSetting] = useState('auto');
  const [searchQuery, setSearchQuery] = useState('');
  const [minSizeGB, setMinSizeGB] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [blackholeDriveFilter, setBlackholeDriveFilter] = useState('ALL');

  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [showMiniHud, setShowMiniHud] = useState(false);
  const [showMountModal, setShowMountModal] = useState(false);
  const [toast, setToast] = useState(null);

  // Mount Modal state
  const [mountLetter, setMountLetter] = useState('H');
  const [mountType, setMountType] = useState('NVMe');
  const [mountCapacity, setMountCapacity] = useState(2000);
  const [realScanStatus, setRealScanStatus] = useState(null);
  const dirInputRef = useRef(null);

  // Purge Dock state
  const [stagedItems, setStagedItems] = useState([]);
  const [purgeDrawerOpen, setPurgeDrawerOpen] = useState(false);
  const [isDragOverDock, setIsDragOverDock] = useState(false);
  const [isPurging, setIsPurging] = useState(false);

  // Memory Core state (64 GB)
  const [processes, setProcesses] = useState(INITIAL_PROCESSES);
  const [wiredGB] = useState(5.2);
  const [compressedGB, setCompressedGB] = useState(3.1);
  const [isTrimming, setIsTrimming] = useState(false);
  const [expandedProcId, setExpandedProcId] = useState(null);
  const [autoGuard, setAutoGuard] = useState(true);
  const [guardThreshold, setGuardThreshold] = useState(85);
  const [ramHistory, setRamHistory] = useState(() =>
    Array.from({ length: 60 }, (_, i) => ({
      totalPct: 72 + Math.sin(i * 0.22) * 2.5 + (Math.random() - 0.5) * 1.2,
      standbyPct: 18 + Math.cos(i * 0.18) * 1.4
    }))
  );

  // Enable webkitdirectory on hidden file input safely
  useEffect(() => {
    if (dirInputRef.current) {
      dirInputRef.current.webkitdirectory = true;
      dirInputRef.current.directory = true;
    }
  }, [showMountModal]);

  const toastTimer = useRef(null);
  const showToast = useCallback((message, tone = 'emerald') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  // Compute all drive trees
  const computedDrives = useMemo(
    () =>
      drives.map((d) => {
        const computedRoot = computeTree(d.root, d.id);
        return {
          ...d,
          root: {
            ...computedRoot,
            isDriveRoot: true,
            driveTitle: d.name,
            driveType: d.driveType
          }
        };
      }),
    [drives]
  );

  const driveTotalsMap = useMemo(() => {
    const map = {};
    computedDrives.forEach((d) => {
      map[d.id] = d.root.computedSize;
    });
    return map;
  }, [computedDrives]);

  // Unified "ALL" meta-root combining every mounted drive
  const allDrivesMetaRoot = useMemo(() => {
    const children = computedDrives.map((d) => d.root);
    const computedSize = children.reduce((s, c) => s + c.computedSize, 0);
    const itemCount = children.reduce((s, c) => s + c.itemCount, 0);
    return {
      id: 'ALL-ROOT',
      name: '全部磁盘',
      fullPath: '全部磁盘 (ALL VOLUMES)',
      type: 'folder',
      category: 'ai',
      children,
      computedSize,
      itemCount
    };
  }, [computedDrives]);

  const totalAllCapacityGB = useMemo(
    () => computedDrives.reduce((s, d) => s + d.capacityGB, 0),
    [computedDrives]
  );

  const activeDriveObj = useMemo(
    () => computedDrives.find((d) => d.id === activeDriveId) || null,
    [computedDrives, activeDriveId]
  );

  // Current Treemap Root Node
  const currentRoot = useMemo(() => {
    if (activeDriveId === 'ALL') {
      return findNodeById(allDrivesMetaRoot, currentNodeId) || allDrivesMetaRoot;
    }
    if (activeDriveObj) {
      return findNodeById(activeDriveObj.root, currentNodeId) || activeDriveObj.root;
    }
    return allDrivesMetaRoot;
  }, [activeDriveId, activeDriveObj, allDrivesMetaRoot, currentNodeId]);

  // Breadcrumbs always start from 全部磁盘
  const breadcrumbs = useMemo(() => {
    const path = getBreadcrumbPath(allDrivesMetaRoot, currentRoot.id);
    return path || [allDrivesMetaRoot];
  }, [allDrivesMetaRoot, currentRoot]);

  const hoveredAncestors = useMemo(() => {
    if (!hoveredNodeId) return new Set();
    const ids = getAncestorIds(currentRoot, hoveredNodeId) || [];
    return new Set(ids);
  }, [currentRoot, hoveredNodeId]);

  const stagedIds = useMemo(() => new Set(stagedItems.map((i) => i.id)), [stagedItems]);
  const totalStagedGB = useMemo(() => stagedItems.reduce((s, i) => s + i.sizeGB, 0), [stagedItems]);

  const selectDrive = useCallback(
    (driveId) => {
      setActiveDriveId(driveId);
      setActiveTab('storage');
      setHoveredNodeId(null);
      if (driveId === 'ALL') {
        setCurrentNodeId('ALL-ROOT');
      } else {
        const d = computedDrives.find((x) => x.id === driveId);
        if (d) setCurrentNodeId(d.root.id);
      }
    },
    [computedDrives]
  );

  const handleDrillDown = useCallback((node) => {
    if (!node) return;
    if (node.id === 'ALL-ROOT') {
      setActiveDriveId('ALL');
      setCurrentNodeId('ALL-ROOT');
    } else {
      if (node.driveId) setActiveDriveId(node.driveId);
      setCurrentNodeId(node.id);
    }
    setHoveredNodeId(null);
    setContextMenu(null);
  }, []);

  const handleNavigateUp = useCallback(() => {
    if (breadcrumbs.length > 1) {
      handleDrillDown(breadcrumbs[breadcrumbs.length - 2]);
    }
  }, [breadcrumbs, handleDrillDown]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.altKey || e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowMiniHud((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        else if (showMountModal) setShowMountModal(false);
        else if (showMiniHud) setShowMiniHud(false);
        else if (purgeDrawerOpen) setPurgeDrawerOpen(false);
        else if (activeTab === 'storage' && breadcrumbs.length > 1) handleNavigateUp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextMenu, showMountModal, showMiniHud, purgeDrawerOpen, activeTab, breadcrumbs.length, handleNavigateUp]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  // Live 1s RAM telemetry loop (64 GB)
  useEffect(() => {
    const timer = setInterval(() => {
      setProcesses((prev) => {
        const next = prev.map((p) => {
          const nextActive = Math.max(0.15, Number((p.activeGB + (Math.random() - 0.49) * 0.14).toFixed(2)));
          const nextStandby = Math.max(0.08, Number((p.standbyGB + (Math.random() - 0.48) * 0.06).toFixed(2)));
          const nextCpu = Math.max(0.1, Number((p.cpuPct + (Math.random() - 0.5) * 0.7).toFixed(1)));
          return { ...p, activeGB: nextActive, standbyGB: nextStandby, cpuPct: nextCpu, sparkline: [...p.sparkline.slice(1), nextActive] };
        });
        const activeSum = next.reduce((s, p) => s + p.activeGB, 0);
        const standbySum = next.reduce((s, p) => s + p.standbyGB, 0);
        const usedPct = Math.min(98, ((activeSum + wiredGB + compressedGB + standbySum) / TOTAL_RAM_GB) * 100);
        const standbyPct = Math.min(50, (standbySum / TOTAL_RAM_GB) * 100);
        setRamHistory((h) => [...h.slice(1), { totalPct: usedPct, standbyPct }]);
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [wiredGB, compressedGB]);

  const ramStats = useMemo(() => {
    const active = processes.reduce((s, p) => s + p.activeGB, 0);
    const standby = processes.reduce((s, p) => s + p.standbyGB, 0);
    const used = Math.min(TOTAL_RAM_GB, active + wiredGB + compressedGB + standby);
    const free = Math.max(0, TOTAL_RAM_GB - used);
    return { active, wired: wiredGB, compressed: compressedGB, standby, free, used, usedPct: (used / TOTAL_RAM_GB) * 100 };
  }, [processes, wiredGB, compressedGB]);

  // Cross-drive Space Black Holes
  const blackholeGroups = useMemo(() => {
    const allCleanable = computedDrives.flatMap((d) => collectCleanableItems(d.root));
    const filtered =
      blackholeDriveFilter === 'ALL'
        ? allCleanable
        : allCleanable.filter((i) => i.driveId === blackholeDriveFilter);

    const groups = [
      { id: 'dev', title: '开发构建与虚拟磁盘缓存', en: 'DEV & WSL ARTIFACTS', items: [] },
      { id: 'ai', title: 'AI 冗余权重与视频渲染缓存', en: 'AI WEIGHTS & MEDIA CACHE', items: [] },
      { id: 'chat', title: '通讯软件媒体缓存', en: 'MESSENGER MEDIA CACHE', items: [] },
      { id: 'game', title: '游戏着色器缓存', en: 'SHADER CACHE', items: [] },
      { id: 'system', title: '系统休眠、更新与旧冷备', en: 'SYSTEM TEMP & SNAPSHOTS', items: [] }
    ];
    filtered.forEach((item) => {
      const g = groups.find((x) => x.id === item.blackholeGroup) || groups[0];
      g.items.push(item);
    });
    return groups.filter((g) => g.items.length > 0);
  }, [computedDrives, blackholeDriveFilter]);

  // Unused drive letters A-Z
  const unusedLetters = useMemo(() => {
    const used = new Set(drives.map((d) => d.id));
    return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((l) => !used.has(l));
  }, [drives]);

  useEffect(() => {
    if (unusedLetters.length && !unusedLetters.includes(mountLetter)) {
      setMountLetter(unusedLetters[0]);
    }
  }, [unusedLetters, mountLetter]);

  // Actions
  const handleRescanAll = () => {
    if (isScanning) return;
    setIsScanning(true);
    setScanProgress(8);
    let p = 8;
    const iv = setInterval(() => {
      p += Math.floor(Math.random() * 22) + 14;
      if (p >= 100) {
        clearInterval(iv);
        setScanProgress(100);
        setTimeout(() => {
          setIsScanning(false);
          showToast(`已完成全部 ${drives.length} 个逻辑卷的 NTFS / exFAT / SMB 拓扑扫描`, 'cyan');
        }, 160);
      } else {
        setScanProgress(p);
      }
    }, 90);
  };

  // Real Local Folder / Drive Scanner
  const handleRealFolderSelected = (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setRealScanStatus(`正在解析 ${files.length} 个真实文件...`);

    setTimeout(() => {
      const nextLetter = unusedLetters[0] || `L${drives.length}`;
      const { root, rootFolderName, fileCount } = buildTreeFromFileList(files, nextLetter);
      const computed = computeTree(root, nextLetter);
      const estCap = Math.max(computed.computedSize * 1.25, 0.5);

      const newDrive = {
        id: nextLetter,
        label: `${nextLetter}:\\`,
        name: rootFolderName,
        hardware: `真实本地目录 · ${fileCount} 文件`,
        driveType: 'REAL',
        capacityGB: estCap,
        removable: true,
        root
      };

      setDrives((prev) => [...prev, newDrive]);
      setActiveDriveId(nextLetter);
      setCurrentNodeId(root.id);
      setActiveTab('storage');
      setRealScanStatus(null);
      setShowMountModal(false);
      e.target.value = '';
      showToast(`已挂载真实目录「${rootFolderName}」(${fileCount} 项 · ${formatSize(computed.computedSize)})`, 'emerald');
    }, 120);
  };

  const handleAddSimulatedDrive = () => {
    if (!mountLetter) return;
    const newDrive = createSimulatedDrive(mountLetter, mountType, Number(mountCapacity));
    setDrives((prev) => [...prev, newDrive]);
    setActiveDriveId(newDrive.id);
    setCurrentNodeId(newDrive.root.id);
    setActiveTab('storage');
    setShowMountModal(false);
    showToast(`已挂载新卷 ${newDrive.label} (${mountType} · ${formatSize(mountCapacity)})`, 'cyan');
  };

  const handleEjectDrive = (driveId, e) => {
    e.stopPropagation();
    setDrives((prev) => prev.filter((d) => d.id !== driveId));
    setStagedItems((prev) => prev.filter((i) => i.driveId !== driveId));
    if (activeDriveId === driveId) {
      setActiveDriveId('ALL');
      setCurrentNodeId('ALL-ROOT');
    }
    showToast(`已安全弹出卷 ${driveId}:\\`, 'amber');
  };

  const stageItem = useCallback(
    (node) => {
      if (node.isDriveRoot || node.id === 'ALL-ROOT' || stagedIds.has(node.id)) return;
      setStagedItems((prev) => [
        ...prev,
        {
          id: node.id,
          driveId: node.driveId || activeDriveId,
          name: node.name,
          fullPath: node.fullPath || node.name,
          sizeGB: node.computedSize,
          category: node.category
        }
      ]);
      showToast(`已将 ${node.driveId}:\\ ${node.name} (${formatSize(node.computedSize)}) 送入暂存清理舱`, 'amber');
    },
    [stagedIds, activeDriveId, showToast]
  );

  const stageMultiple = (nodes) => {
    const newOnes = nodes.filter((n) => !stagedIds.has(n.id));
    if (!newOnes.length) {
      showToast('所选项目已在暂存清理舱中', 'cyan');
      return;
    }
    const added = newOnes.reduce((s, n) => s + n.computedSize, 0);
    setStagedItems((prev) => [
      ...prev,
      ...newOnes.map((n) => ({
        id: n.id,
        driveId: n.driveId,
        name: n.name,
        fullPath: n.fullPath,
        sizeGB: n.computedSize,
        category: n.category
      }))
    ]);
    showToast(`已跨盘暂存 ${newOnes.length} 项，预计释放 ${formatSize(added)}`, 'amber');
  };

  const executePurge = () => {
    if (!stagedItems.length || isPurging) return;
    setIsPurging(true);
    const freed = totalStagedGB;
    const count = stagedItems.length;
    const ids = new Set(stagedItems.map((i) => i.id));
    setTimeout(() => {
      setDrives((prev) => prev.map((d) => ({ ...d, root: pruneTree(d.root, ids) || d.root })));
      setStagedItems([]);
      setIsPurging(false);
      setPurgeDrawerOpen(false);
      showToast(`跨盘清理完成：已移除 ${count} 项，释放 ${formatSize(freed)} 空间`, 'emerald');
    }, 520);
  };

  const resetMockData = () => {
    setDrives(INITIAL_DRIVES);
    setActiveDriveId('ALL');
    setCurrentNodeId('ALL-ROOT');
    setStagedItems([]);
    setProcesses(INITIAL_PROCESSES);
    setCompressedGB(3.1);
    showToast('已重置全部 6 个工作站盘符与 64 GB 内存数据', 'cyan');
  };

  const handleSmartTrim = () => {
    if (isTrimming) return;
    setIsTrimming(true);
    setTimeout(() => {
      let totalFreed = 0;
      setProcesses((prev) =>
        prev.map((p) => {
          const cutA = Number((p.activeGB * 0.14).toFixed(2));
          const cutS = Number((p.standbyGB * 0.78).toFixed(2));
          totalFreed += cutA + cutS;
          const nextActive = Math.max(0.15, Number((p.activeGB - cutA).toFixed(2)));
          return {
            ...p,
            activeGB: nextActive,
            standbyGB: Math.max(0.05, Number((p.standbyGB - cutS).toFixed(2))),
            sparkline: [...p.sparkline.slice(1), nextActive]
          };
        })
      );
      const cutComp = Number((compressedGB * 0.55).toFixed(2));
      totalFreed += cutComp;
      setCompressedGB((c) => Math.max(0.5, Number((c - cutComp).toFixed(2))));
      setIsTrimming(false);
      showToast(`已无损释放 ${totalFreed.toFixed(2)} GB 物理内存（0 个应用被关闭）`, 'emerald');
    }, 460);
  };

  const handleDropOnDock = (e) => {
    e.preventDefault();
    setIsDragOverDock(false);
    const nodeId = e.dataTransfer.getData('text/plain');
    if (!nodeId) return;
    const found = findNodeById(allDrivesMetaRoot, nodeId);
    if (found) stageItem(found);
  };

  const copyPath = (path) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(path).catch(() => {});
    }
    showToast(`已复制路径：${path}`, 'cyan');
  };

  const topRamProcess = useMemo(() => [...processes].sort((a, b) => b.activeGB - a.activeGB)[0], [processes]);

  return (
    <div className="min-h-screen bg-[#000000] text-zinc-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200 overflow-hidden">
      <style>{`
        ::-webkit-scrollbar { width: 6px; height: 5px; }
        ::-webkit-scrollbar-track { background: #000000; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 9999px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.28); }
      `}</style>

      {/* Hidden real directory input */}
      <input
        ref={dirInputRef}
        type="file"
        multiple
        onChange={handleRealFolderSelected}
        className="hidden"
      />

      {/* ==================================================================== */}
      {/* TOP FRAMELESS DESKTOP WINDOW CHROME                                  */}
      {/* ==================================================================== */}
      <header className="h-12 shrink-0 bg-[#050507] border-b border-white/[0.08] px-4 flex items-center justify-between gap-3 select-none z-30">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-rose-500 transition-colors" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-amber-400 transition-colors" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-emerald-400 transition-colors" />
          </div>
          <div className="flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-white">
              <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" stroke="currentColor" strokeWidth="1.6" />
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
          {[
            { id: 'storage', label: '磁盘透镜', icon: HardDrive },
            { id: 'memory', label: '内存指挥台', icon: Cpu },
            { id: 'blackholes', label: '空间黑洞', icon: Flame }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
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
            onClick={handleRescanAll}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B0B0F] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-zinc-300 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-cyan-400' : 'text-zinc-400'}`} />
            <span className="hidden md:inline">扫描全部盘符</span>
          </button>

          <button
            onClick={() => setShowMountModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-xs text-emerald-300 font-medium transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">＋ 挂载盘符 / 本地目录</span>
          </button>

          <button
            onClick={() => setShowMiniHud(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/30 text-xs text-cyan-300 font-medium transition-colors"
            title="快捷键 Ctrl+K / Alt+K"
          >
            <Command className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Mini HUD</span>
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* SCALABLE MULTI-DRIVE SELECTOR STRIP (ALL + EVERY MOUNTED VOLUME)     */}
      {/* ==================================================================== */}
      <div className="shrink-0 bg-[#040406] border-b border-white/[0.08] px-4 py-2 overflow-x-auto select-none">
        <div className="max-w-[1600px] mx-auto flex items-center gap-2 min-w-max">
          {/* ALL VOLUMES META-BUTTON */}
          <button
            onClick={() => selectDrive('ALL')}
            className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border transition-all text-left ${
              activeDriveId === 'ALL'
                ? 'bg-cyan-400/15 border-cyan-400/45 text-white'
                : 'bg-[#0A0A0D] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            }`}
          >
            <Layers className={`w-4 h-4 shrink-0 ${activeDriveId === 'ALL' ? 'text-cyan-400' : 'text-zinc-500'}`} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold">全部磁盘</span>
                <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-white/[0.08] text-zinc-300">
                  {computedDrives.length} 卷
                </span>
              </div>
              <div className="font-mono tabular-nums text-[10px] text-zinc-500">
                {formatSize(allDrivesMetaRoot.computedSize)} / {formatSize(totalAllCapacityGB)}
              </div>
            </div>
          </button>

          <div className="w-px h-7 bg-white/[0.08] mx-0.5" />

          {/* INDIVIDUAL MOUNTED DRIVES */}
          {computedDrives.map((d) => {
            const pct = Math.min(100, Math.round((d.root.computedSize / d.capacityGB) * 100));
            const active = activeDriveId === d.id;
            const badge = DRIVE_TYPE_BADGE[d.driveType] || DRIVE_TYPE_BADGE.NVMe;
            return (
              <div
                key={d.id}
                onClick={() => selectDrive(d.id)}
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
                      <span className="text-[11px] truncate text-zinc-400 max-w-[68px]">{d.name}</span>
                    </div>
                    <span className={`text-[9px] font-mono px-1 py-0.5 rounded border leading-none shrink-0 ${badge.cls}`}>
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
                    onClick={(e) => handleEjectDrive(d.id, e)}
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

      {/* Scanning Sweep Overlay */}
      {isScanning && (
        <div className="fixed inset-x-0 top-12 z-40 bg-[#050507]/95 border-b border-cyan-400/30 px-6 py-2.5 backdrop-blur-md">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-6">
            <div className="flex items-center gap-2.5 text-xs">
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
              <span className="text-white font-medium">
                正在并行扫描全部 {drives.length} 个逻辑卷 ({drives.map((d) => d.label).join(' ')})...
              </span>
            </div>
            <div className="flex items-center gap-3 w-56">
              <div className="flex-1 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
                <div className="h-full bg-cyan-400 transition-all duration-100" style={{ width: `${scanProgress}%` }} />
              </div>
              <span className="font-mono tabular-nums text-xs text-cyan-400">{scanProgress}%</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MAIN CONTENT AREA                                                    */}
      {/* ==================================================================== */}
      <main className="flex-1 overflow-y-auto px-4 lg:px-5 py-4 pb-20">
        <div className="max-w-[1600px] mx-auto">
          {/* ---------------------------------------------------------------- */}
          {/* TAB 1: 磁盘透镜 (STORAGE LENS)                                   */}
          {/* ---------------------------------------------------------------- */}
          {activeTab === 'storage' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* LEFT SIDEBAR (3 cols) */}
              <aside className="lg:col-span-3 flex flex-col gap-3">
                <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-white">
                          {activeDriveObj ? activeDriveObj.label : 'ALL'}
                        </span>
                        <span className="text-xs text-zinc-400 truncate">
                          {activeDriveObj ? activeDriveObj.name : `全部 ${computedDrives.length} 个磁盘卷`}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 mt-0.5 truncate">
                        {activeDriveObj ? activeDriveObj.hardware : 'NVMe · HDD · USB · NAS 全景汇总'}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-base font-semibold text-white">
                        {Math.round(
                          ((activeDriveObj ? activeDriveObj.root.computedSize : allDrivesMetaRoot.computedSize) /
                            (activeDriveObj ? activeDriveObj.capacityGB : totalAllCapacityGB || 1)) *
                            100
                        )}%
                      </div>
                      <div className="text-[10px] text-emerald-400">
                        {formatSize(activeDriveObj ? activeDriveObj.root.computedSize : allDrivesMetaRoot.computedSize)}
                      </div>
                    </div>
                  </div>

                  <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 via-purple-400 to-amber-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          ((activeDriveObj ? activeDriveObj.root.computedSize : allDrivesMetaRoot.computedSize) /
                            (activeDriveObj ? activeDriveObj.capacityGB : totalAllCapacityGB || 1)) *
                            100
                        )}%`
                      }}
                    />
                  </div>

                  {/* Viz Switch */}
                  <div className="mt-3 pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => setVizMode('treemap')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                        vizMode === 'treemap'
                          ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                          : 'bg-[#050507] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>嵌套树图</span>
                    </button>
                    <button
                      onClick={() => setVizMode('sunburst')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                        vizMode === 'sunburst'
                          ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                          : 'bg-[#050507] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <PieChart className="w-3.5 h-3.5" />
                      <span>旭日图</span>
                    </button>
                  </div>
                </div>

                {/* Synced Directory / Volume Ranking */}
                <div className="bg-[#09090B] border border-white/[0.08] rounded-xl flex flex-col flex-1 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      {currentRoot.id === 'ALL-ROOT' ? '各盘符占用排行' : '当前目录排行'}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                      {(currentRoot.children || []).length} 项
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] max-h-[460px]">
                    {(currentRoot.children || []).map((item) => {
                      const meta = CATEGORY_META[item.category] || CATEGORY_META.code;
                      const pct = (item.computedSize / (currentRoot.computedSize || 1)) * 100;
                      const isSyncedHover = hoveredAncestors.has(item.id);
                      const isStaged = stagedIds.has(item.id);

                      return (
                        <div
                          key={item.id}
                          draggable={!isStaged && !item.isDriveRoot}
                          onDragStart={(e) => {
                            if (item.isDriveRoot) return;
                            e.dataTransfer.setData('text/plain', item.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onMouseEnter={() => setHoveredNodeId(item.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          onClick={() => item.type === 'folder' && handleDrillDown(item)}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                            item.type === 'folder' ? 'cursor-pointer' : 'cursor-grab'
                          } ${isSyncedHover ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: isStaged ? '#F43F5E' : meta.color }} />
                              <span className="text-xs font-medium text-zinc-200 truncate">
                                {item.isDriveRoot ? `${item.name} ${item.driveTitle}` : item.name}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <div className="flex-1 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, backgroundColor: isStaged ? '#F43F5E' : meta.color }} />
                              </div>
                              <span className="font-mono tabular-nums text-[10px] text-zinc-500">{pct.toFixed(0)}%</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono tabular-nums text-xs font-semibold text-white">
                              {formatSize(item.computedSize)}
                            </div>
                            {!item.isDriveRoot &&
                              (!isStaged ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    stageItem(item);
                                  }}
                                  className="text-[10px] text-zinc-500 hover:text-rose-400 transition-colors"
                                >
                                  + 暂存
                                </button>
                              ) : (
                                <span className="text-[10px] text-rose-400 font-mono">已暂存</span>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* RIGHT MAIN STAGE (9 cols) */}
              <section className="lg:col-span-9 flex flex-col gap-3">
                {/* Breadcrumb + Nesting Depth */}
                <div className="bg-[#09090B] border border-white/[0.08] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      onClick={handleNavigateUp}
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
                            onClick={() => handleDrillDown(crumb)}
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
                        {[
                          { id: '1', label: '1层' },
                          { id: '2', label: '2层' },
                          { id: '3', label: '3层' },
                          { id: '4', label: '4层' },
                          { id: 'auto', label: '自动' }
                        ].map((d) => (
                          <button
                            key={d.id}
                            onClick={() => setDepthSetting(d.id)}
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
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="搜索文件名、路径或扩展名 (.gguf, .pak)..."
                      className="w-full bg-[#040406] border border-white/[0.08] focus:border-cyan-400/50 rounded-lg pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 outline-none transition-colors"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      onClick={() => setCategoryFilter('all')}
                      className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                        categoryFilter === 'all'
                          ? 'bg-white/[0.1] border-white/25 text-white'
                          : 'border-white/[0.06] text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      全部分类
                    </button>
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <button
                        key={key}
                        onClick={() => setCategoryFilter(categoryFilter === key ? 'all' : key)}
                        className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border transition-colors ${
                          categoryFilter === key
                            ? 'bg-white/[0.1] border-white/30 text-white'
                            : 'border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                        <span>{meta.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary Visualization */}
                {vizMode === 'treemap' ? (
                  <NestedTreemapViewport
                    rootNode={currentRoot}
                    viewTotalGB={currentRoot.computedSize}
                    driveTotalsMap={driveTotalsMap}
                    depthSetting={depthSetting}
                    hoveredNodeId={hoveredNodeId}
                    hoveredAncestors={hoveredAncestors}
                    stagedIds={stagedIds}
                    searchQuery={searchQuery}
                    minSizeGB={minSizeGB}
                    categoryFilter={categoryFilter}
                    onHoverChange={setHoveredNodeId}
                    onDrillDown={handleDrillDown}
                    onStageItem={stageItem}
                    onContextMenu={(e, node) =>
                      setContextMenu({
                        x: Math.min(e.clientX, window.innerWidth - 190),
                        y: Math.min(e.clientY, window.innerHeight - 135),
                        node
                      })
                    }
                  />
                ) : (
                  <SunburstChart
                    rootNode={currentRoot}
                    onDrillDown={handleDrillDown}
                    onNavigateUp={handleNavigateUp}
                    canGoUp={breadcrumbs.length > 1}
                    stagedIds={stagedIds}
                  />
                )}
              </section>
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* TAB 2: 内存指挥台 (64 GB MEMORY CORE)                            */}
          {/* ---------------------------------------------------------------- */}
          {activeTab === 'memory' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 bg-[#09090B] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">物理内存实时构成</h2>
                        <p className="text-[11px] font-mono text-zinc-500">64.0 GB DDR5-6400 · DUAL CHANNEL</p>
                      </div>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-2xl font-semibold text-white">{ramStats.used.toFixed(2)}</span>
                        <span className="text-xs text-zinc-500">/ 64.0 GB ({ramStats.usedPct.toFixed(1)}%)</span>
                      </div>
                    </div>

                    <div className="h-3.5 bg-white/[0.05] rounded-full overflow-hidden flex gap-0.5 p-0.5 border border-white/[0.06]">
                      <div className="h-full bg-cyan-400 rounded-l-full transition-all duration-500" style={{ width: `${(ramStats.active / TOTAL_RAM_GB) * 100}%` }} />
                      <div className="h-full bg-purple-400 transition-all duration-500" style={{ width: `${(ramStats.wired / TOTAL_RAM_GB) * 100}%` }} />
                      <div className="h-full bg-rose-400 transition-all duration-500" style={{ width: `${(ramStats.compressed / TOTAL_RAM_GB) * 100}%` }} />
                      <div className="h-full bg-amber-400 rounded-r-full transition-all duration-500" style={{ width: `${(ramStats.standby / TOTAL_RAM_GB) * 100}%` }} />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
                      {[
                        { label: '活跃进程', val: ramStats.active, dot: 'bg-cyan-400' },
                        { label: '系统内核', val: ramStats.wired, dot: 'bg-purple-400' },
                        { label: '压缩内存', val: ramStats.compressed, dot: 'bg-rose-400' },
                        { label: '待机缓存', val: ramStats.standby, dot: 'bg-amber-400' },
                        { label: '完全空闲', val: ramStats.free, dot: 'bg-emerald-400' }
                      ].map((seg) => (
                        <div key={seg.label} className="bg-[#050507] border border-white/[0.06] rounded-lg p-2.5">
                          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                            <span className={`w-2 h-2 rounded-full ${seg.dot}`} />
                            <span>{seg.label}</span>
                          </div>
                          <div className="font-mono tabular-nums text-sm font-semibold text-white mt-1">
                            {seg.val.toFixed(2)} GB
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5 text-cyan-400" />
                        <span className="text-xs font-medium text-zinc-300">60 秒实时内存负载波形</span>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-500">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> 总占用率</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> 待机缓存</span>
                      </div>
                    </div>
                    <MemoryWaveform history={ramHistory} />
                  </div>
                </div>

                <div className="lg:col-span-4 flex flex-col gap-4">
                  <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono text-cyan-400 uppercase">SMART WORKING SET TRIM</span>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </div>
                    <h3 className="text-base font-semibold text-white">无损内存瘦身引擎</h3>
                    <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                      清理系统待机列表（Standby List）与闲置进程工作集，在<strong className="text-zinc-200">不关闭任何软件</strong>的前提下瞬间回收物理内存。
                    </p>
                    <button
                      onClick={handleSmartTrim}
                      disabled={isTrimming}
                      className="mt-4 w-full py-2.5 px-4 rounded-lg bg-white text-black hover:bg-cyan-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                      <Zap className="w-4 h-4" />
                      <span>{isTrimming ? '正在整理工作集...' : '⚡ 一键无损瘦身'}</span>
                    </button>
                  </div>

                  <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-white">自动内存守卫</h3>
                          <p className="text-[11px] font-mono text-zinc-500">AUTO-GUARD DAEMON</p>
                        </div>
                        <button
                          onClick={() => setAutoGuard(!autoGuard)}
                          className={`w-10 h-5 rounded-full transition-colors relative ${autoGuard ? 'bg-emerald-500' : 'bg-zinc-700'}`}
                        >
                          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${autoGuard ? 'left-5' : 'left-0.5'}`} />
                        </button>
                      </div>
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-zinc-400">自动触发阈值</span>
                          <span className="font-mono tabular-nums text-cyan-400 font-semibold">RAM &gt; {guardThreshold}%</span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={95}
                          value={guardThreshold}
                          onChange={(e) => setGuardThreshold(Number(e.target.value))}
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[#09090B] border border-white/[0.08] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">应用级聚合进程监控</h3>
                    <p className="text-[11px] font-mono text-zinc-500">CLICK ROW TO INSPECT SUB-PROCESSES</p>
                  </div>
                  <span className="text-xs font-mono text-zinc-400">
                    {processes.length} 个应用组 · {processes.reduce((s, p) => s + p.count, 0)} 个子进程
                  </span>
                </div>
                <div className="divide-y divide-white/[0.05]">
                  {processes.map((proc) => {
                    const isExpanded = expandedProcId === proc.id;
                    const meta = CATEGORY_META[proc.category] || CATEGORY_META.code;
                    return (
                      <div key={proc.id} className="hover:bg-white/[0.02] transition-colors">
                        <div
                          onClick={() => setExpandedProcId(isExpanded ? null : proc.id)}
                          className="px-5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-[220px] flex-1">
                            <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform ${isExpanded ? 'rotate-180 text-white' : ''}`} />
                            <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                            <div>
                              <div className="text-sm font-medium text-zinc-100">{proc.name}</div>
                              <div className="text-[11px] font-mono text-zinc-500">
                                {proc.count} 个进程 · CPU {proc.cpuPct.toFixed(1)}%
                              </div>
                            </div>
                          </div>
                          <div className="hidden md:flex items-center">
                            <MiniSparkline data={proc.sparkline} color={meta.color} />
                          </div>
                          <div className="font-mono tabular-nums text-right">
                            <div className="text-sm font-semibold text-white">{proc.activeGB.toFixed(2)} GB</div>
                            <div className="text-[10px] text-amber-400/80">待机 {proc.standbyGB.toFixed(2)} GB</div>
                          </div>
                        </div>
                        {isExpanded && (
                          <div className="px-12 pb-3 pt-1 bg-[#050507] border-t border-white/[0.04] space-y-1.5">
                            {proc.subs.map((sub) => (
                              <div key={sub.pid} className="flex items-center justify-between text-xs font-mono text-zinc-400 py-1">
                                <div className="flex items-center gap-3">
                                  <span className="text-zinc-600 w-14">PID {sub.pid}</span>
                                  <span className="text-zinc-300">{sub.name}</span>
                                </div>
                                <span className="tabular-nums text-zinc-200">{sub.memGB.toFixed(2)} GB</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* TAB 3: 空间黑洞 (CROSS-DRIVE SPACE BLACKHOLES)                   */}
          {/* ---------------------------------------------------------------- */}
          {activeTab === 'blackholes' && (
            <div className="flex flex-col gap-5">
              <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-5 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>ALL-VOLUME BLACKHOLE SCANNER</span>
                    </div>
                    <h2 className="text-lg font-semibold text-white mt-1">跨全盘「空间黑洞」智能透视</h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      自动横跨全部 {computedDrives.length} 个挂载卷，精准识别构建缓存、WSL 虚拟磁盘、冗余 AI 权重与移动盘临时素材。
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[11px] font-mono text-zinc-500">当前筛选可回收</div>
                      <div className="font-mono tabular-nums text-2xl font-semibold text-amber-400">
                        {formatSize(blackholeGroups.reduce((sum, g) => sum + g.items.reduce((s, i) => s + i.computedSize, 0), 0))}
                      </div>
                    </div>
                    <button
                      onClick={() => stageMultiple(blackholeGroups.flatMap((g) => g.items))}
                      className="px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-semibold text-xs transition-colors shrink-0"
                    >
                      一键全部暂存
                    </button>
                  </div>
                </div>

                {/* Drive Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap pt-3 border-t border-white/[0.06]">
                  <button
                    onClick={() => setBlackholeDriveFilter('ALL')}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                      blackholeDriveFilter === 'ALL'
                        ? 'bg-white/[0.12] border-white/30 text-white'
                        : 'border-white/[0.08] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    全部盘符
                  </button>
                  {computedDrives.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setBlackholeDriveFilter(d.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                        blackholeDriveFilter === d.id
                          ? 'bg-cyan-400/20 border-cyan-400/40 text-cyan-200'
                          : 'border-white/[0.08] text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {d.label} {d.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {blackholeGroups.map((group) => (
                  <div key={group.id} className="bg-[#09090B] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between pb-3 border-b border-white/[0.06]">
                        <div>
                          <h3 className="text-sm font-semibold text-white">{group.title}</h3>
                          <p className="text-[10px] font-mono text-zinc-500">{group.en}</p>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold text-white">
                          {formatSize(group.items.reduce((s, i) => s + i.computedSize, 0))}
                        </span>
                      </div>
                      <div className="mt-3 space-y-2">
                        {group.items.map((item) => {
                          const isStaged = stagedIds.has(item.id);
                          return (
                            <div key={item.id} className="p-2.5 rounded-lg bg-[#050507] border border-white/[0.05] flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                                    {item.driveId}:\
                                  </span>
                                  <span className="text-xs font-medium text-zinc-200 truncate">{item.name}</span>
                                </div>
                                <p className="text-[11px] text-zinc-500 mt-1 truncate">{item.cleanReason}</p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono tabular-nums text-xs font-semibold text-zinc-200">
                                  {formatSize(item.computedSize)}
                                </span>
                                <button
                                  onClick={() => stageItem(item)}
                                  disabled={isStaged}
                                  className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                                    isStaged ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/[0.08] text-zinc-300'
                                  }`}
                                >
                                  {isStaged ? '已暂存' : '+ 暂存'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ==================================================================== */}
      {/* MOUNT DRIVE / REAL LOCAL FOLDER MODAL                                */}
      {/* ==================================================================== */}
      {showMountModal && (
        <div
          onClick={() => setShowMountModal(false)}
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
              <button onClick={() => setShowMountModal(false)} className="p-1 rounded hover:bg-white/[0.08] text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Capability A: Real Local Folder Scanner */}
              <div className="bg-[#0E0E14] border border-emerald-500/30 rounded-xl p-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-emerald-300">方式一：扫描你电脑上的真实目录 / 盘符</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200">REAL</span>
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
                <div className="text-xs font-semibold text-white mb-3">方式二：快速挂载自定义盘符 (A:\ ~ Z:\)</div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono text-zinc-500 mb-1">盘符</label>
                    <select
                      value={mountLetter}
                      onChange={(e) => setMountLetter(e.target.value)}
                      className="w-full bg-[#050507] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                    >
                      {unusedLetters.map((l) => (
                        <option key={l} value={l}>{l}:\</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono text-zinc-500 mb-1">存储介质</label>
                    <select
                      value={mountType}
                      onChange={(e) => setMountType(e.target.value)}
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
                      onChange={(e) => setMountCapacity(Number(e.target.value))}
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
                  onClick={handleAddSimulatedDrive}
                  disabled={!unusedLetters.length}
                  className="mt-3.5 w-full py-2 px-4 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.12] text-white font-medium text-xs transition-colors disabled:opacity-40"
                >
                  立即挂载 {mountLetter}:\ 卷
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* RIGHT-CLICK CONTEXT MENU                                             */}
      {/* ==================================================================== */}
      {contextMenu && (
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
              onClick={() => handleDrillDown(contextMenu.node)}
              className="w-full px-3 py-1.5 text-left text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2"
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400" />
              <span>下钻查看</span>
            </button>
          )}
          {!contextMenu.node.isDriveRoot && (
            <button
              onClick={() => {
                stageItem(contextMenu.node);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-500/15 flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>加入暂存清理舱</span>
            </button>
          )}
          <button
            onClick={() => {
              copyPath(contextMenu.node.fullPath || contextMenu.node.name);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-zinc-300 hover:bg-white/[0.08] flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5 text-amber-400" />
            <span>复制完整路径</span>
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* PERSISTENT BOTTOM STATUS BAR & CROSS-DRIVE PURGE DOCK                */}
      {/* ==================================================================== */}
      <footer className="fixed bottom-0 inset-x-0 h-14 bg-[#07070A]/95 backdrop-blur-md border-t border-white/[0.08] px-4 lg:px-5 flex items-center justify-between gap-4 z-30">
        <div className="flex items-center gap-3">
          <button onClick={() => setActiveTab('memory')} className="flex items-center gap-2.5 group">
            <span className="text-[11px] font-mono text-zinc-500">RAM</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-white group-hover:text-cyan-300 transition-colors">
              {ramStats.used.toFixed(1)} / 64.0 GB
            </span>
            <div className="hidden sm:flex w-28 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
              <div className="h-full bg-cyan-400 transition-all duration-300" style={{ width: `${(ramStats.active / TOTAL_RAM_GB) * 100}%` }} />
              <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${(ramStats.standby / TOTAL_RAM_GB) * 100}%` }} />
            </div>
          </button>
          <button
            onClick={handleSmartTrim}
            disabled={isTrimming}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-cyan-400/20 border border-white/[0.08] hover:border-cyan-400/40 text-xs text-zinc-200 hover:text-cyan-200 transition-all"
          >
            <Zap className="w-3 h-3 text-cyan-400" />
            <span>一键瘦身</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={resetMockData}
            className="hidden md:flex items-center gap-1 px-2 py-1 rounded text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>重置数据</span>
          </button>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOverDock(true);
            }}
            onDragLeave={() => setIsDragOverDock(false)}
            onDrop={handleDropOnDock}
            onClick={() => setPurgeDrawerOpen((o) => !o)}
            className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg border cursor-pointer transition-all select-none ${
              isDragOverDock
                ? 'bg-rose-500/25 border-rose-400 scale-105 shadow-[0_0_20px_rgba(244,63,94,0.35)]'
                : stagedItems.length > 0
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                : 'bg-[#101015] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            }`}
          >
            <Trash2 className={`w-3.5 h-3.5 ${stagedItems.length > 0 ? 'text-rose-400' : ''}`} />
            <span className="text-xs font-medium">
              {isDragOverDock ? '松手加入暂存舱' : '暂存清理舱'}
            </span>
            <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded bg-black/50 text-white">
              {stagedItems.length > 0 ? `${stagedItems.length} 项 · ${formatSize(totalStagedGB)}` : '0 B'}
            </span>
          </div>
        </div>
      </footer>

      {/* ==================================================================== */}
      {/* CROSS-DRIVE PURGE DOCK DRAWER                                        */}
      {/* ==================================================================== */}
      {purgeDrawerOpen && (
        <div className="fixed inset-x-0 bottom-14 z-40 px-4 lg:px-6 pb-3 pointer-events-none">
          <div className="max-w-2xl ml-auto bg-[#0B0B10] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden pointer-events-auto">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span className="text-sm font-semibold text-white">跨盘暂存清理舱 (Purge Dock)</span>
              </div>
              <button onClick={() => setPurgeDrawerOpen(false)} className="p-1 rounded hover:bg-white/[0.08] text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.05]">
              {stagedItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  暂存舱为空 · 可直接从任意盘符的嵌套矩形树图拖拽色块至此
                </div>
              ) : (
                stagedItems.map((item) => (
                  <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                          {item.driveId}:\
                        </span>
                        <span className="text-xs font-medium text-zinc-100 truncate">{item.name}</span>
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">{item.fullPath}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-xs font-semibold text-rose-300">
                        {formatSize(item.sizeGB)}
                      </span>
                      <button
                        onClick={() => setStagedItems((p) => p.filter((x) => x.id !== item.id))}
                        className="p-1 rounded hover:bg-white/[0.08] text-zinc-500 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-3 bg-[#060609] border-t border-white/[0.08] flex items-center justify-between">
              <button onClick={() => setStagedItems([])} disabled={!stagedItems.length} className="text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-30">
                清空列表
              </button>
              <button
                onClick={executePurge}
                disabled={!stagedItems.length || isPurging}
                className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-semibold text-xs flex items-center gap-2 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isPurging ? '正在跨盘清理并重算树图...' : `执行清理 (释放 ${formatSize(totalStagedGB)})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* RAYCAST-STYLE ALL-DRIVE MINI HUD OVERLAY                             */}
      {/* ==================================================================== */}
      {showMiniHud && (
        <div onClick={() => setShowMiniHud(false)} className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center pt-20 px-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl bg-[#050507] border border-white/[0.15] rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-xs font-mono font-semibold text-white">
                  VOIDSTAT MINI HUD · {computedDrives.length} VOLUMES ONLINE
                </span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 border border-white/[0.08] px-1.5 py-0.5 rounded">ESC 关闭</span>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {computedDrives.map((d) => {
                  const pct = Math.min(100, Math.round((d.root.computedSize / d.capacityGB) * 100));
                  return (
                    <button
                      key={d.id}
                      onClick={() => {
                        selectDrive(d.id);
                        setShowMiniHud(false);
                      }}
                      className="bg-[#0B0B10] hover:bg-white/[0.06] border border-white/[0.08] hover:border-cyan-400/40 rounded-xl p-2.5 text-left transition-all"
                    >
                      <div className="flex items-center justify-between text-xs font-mono mb-1">
                        <span className="text-white font-semibold">{d.label}</span>
                        <span className="text-zinc-400 tabular-nums">{pct}%</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate mb-1.5">{d.name}</div>
                      <div className="h-1 bg-white/[0.06] rounded-full overflow-hidden">
                        <div className={`h-full ${pct > 85 ? 'bg-rose-500' : 'bg-cyan-400'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400 mt-1.5 tabular-nums">
                        余 {formatSize(Math.max(0, d.capacityGB - d.root.computedSize))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#0B0B10] border border-white/[0.07] rounded-xl p-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[10px] font-mono text-zinc-500">PHYSICAL MEMORY (DDR5)</div>
                  <div className="font-mono tabular-nums text-lg font-semibold text-white mt-0.5">
                    {ramStats.used.toFixed(2)} <span className="text-xs text-zinc-500 font-normal">/ 64.0 GB</span>
                  </div>
                  {topRamProcess && (
                    <div className="text-[11px] text-zinc-400 mt-1">
                      最高占用：<span className="text-amber-400">{topRamProcess.name}</span> ({topRamProcess.activeGB.toFixed(2)} GB)
                    </div>
                  )}
                </div>
                <button
                  onClick={handleSmartTrim}
                  disabled={isTrimming}
                  className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-cyan-300 font-semibold text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>立即瘦身</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed top-14 right-5 z-50">
          <div
            className={`px-4 py-2.5 rounded-xl bg-[#0D0D12] border shadow-2xl flex items-center gap-2.5 text-xs font-medium ${
              toast.tone === 'emerald'
                ? 'border-emerald-400/40 text-emerald-300'
                : toast.tone === 'rose'
                ? 'border-rose-500/40 text-rose-300'
                : toast.tone === 'amber'
                ? 'border-amber-400/40 text-amber-300'
                : 'border-cyan-400/40 text-cyan-300'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-current" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}