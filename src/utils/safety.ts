export type SafetyLevel = 'forbidden' | 'caution' | 'safe';

export interface PathSafetyAssessment {
  level: SafetyLevel;
  badge: string;
  reason: string;
}

const PROTECTED_SUBTREES = [
  'windows\\system32',
  'windows\\syswow64',
  'windows\\winsxs',
  'windows\\boot',
  'windows\\fonts',
  'windows\\installer',
  'windows\\servicing',
  'windows\\systemapps',
  'windows\\security',
  'windows\\inf',
  'windows\\drivers',
  'windows\\system',
  'boot',
  'efi',
  'programdata\\microsoft\\windows',
  'programdata\\microsoft\\windows defender',
  'programdata\\microsoft\\crypto',
  'programdata\\microsoft\\protect',
  'programdata\\package cache',
  '$recycle.bin',
  'system volume information',
  'recovery',
];

const PROTECTED_EXACT_DIRS = new Set([
  'windows',
  'windows\\temp',
  'program files',
  'program files (x86)',
  'programdata',
  'programdata\\microsoft',
  'users',
  'perflogs',
  'msocache',
]);

const PROTECTED_ROOT_FILES = new Set([
  'bootmgr',
  'bootnxt',
  'bootsect.bak',
  'pagefile.sys',
  'hiberfil.sys',
  'swapfile.sys',
  'dumpstack.log.tmp',
  'ntldr',
  'io.sys',
  'msdos.sys',
]);

const PROTECTED_USER_EXACT_ITEMS = new Set([
  'appdata',
  'appdata\\local',
  'appdata\\roaming',
  'appdata\\locallow',
  'desktop',
  'documents',
  'pictures',
  'videos',
  'music',
  'favorites',
  'contacts',
  'saved games',
  'searches',
  'links',
  'onedrive',
  'ntuser.dat',
  'ntuser.dat.log1',
  'ntuser.dat.log2',
  'usrclass.dat',
]);

/** Known safe cache/temp segments inside AppData that even beginners can clean safely. */
const SAFE_APPDATA_CACHE_MARKERS = [
  '\\temp\\',
  '\\tmp\\',
  '\\cache\\',
  '\\caches\\',
  '\\code cache\\',
  '\\gpucache\\',
  '\\shadercache',
  '\\crashdumps\\',
  '\\diagnostics\\',
  '\\pip\\cache',
  '\\npm-cache',
  '\\yarn\\cache',
  '\\pnpm\\store',
  '\\nuget\\packages',
  '\\nvidia\\dx_cache',
  '\\nvidia\\glcache',
  '\\amd\\dxcache',
  '\\d3dscache',
];

const SYSTEM_RUNTIME_EXTS = [
  '.sys',
  '.dll',
  '.drv',
  '.ocx',
  '.cpl',
  '.msc',
  '.efi',
  '.exe',
  '.msi',
  '.reg',
  '.dat',
];

function normalizeRelativeWindowsPath(fullPath: string): {
  driveLetter: string | null;
  rel: string;
} {
  const unified = fullPath.trim().replace(/\//g, '\\').replace(/\\+$/, '');
  const stripped = unified.startsWith('\\\\?\\') ? unified.slice(4) : unified;
  if (stripped.length >= 2 && /^[a-zA-Z]:/.test(stripped)) {
    const driveLetter = stripped[0].toUpperCase();
    const rel = stripped.slice(2).replace(/^\\+/, '').toLowerCase();
    return { driveLetter, rel };
  }
  return { driveLetter: null, rel: stripped.toLowerCase() };
}

/**
 * Classifies a file/folder path into 3 safety tiers for VoidStat's Beginner Safety Shield:
 * - `forbidden`: Hard-locked OS/boot/core user profile paths (never allowed in Purge Dock).
 * - `caution`: Installed program directories, AppData app configs, or C:\ runtime binaries
 *   (blocked in Beginner Safe Mode; requires explicit checkbox confirmation in Expert Mode).
 * - `safe`: Caches, temp files, media, and regular user data.
 */
export function classifyPathSafety(
  fullPath: string,
  nodeName?: string,
  isDriveRoot?: boolean
): PathSafetyAssessment {
  if (isDriveRoot || fullPath === 'ALL-ROOT' || fullPath.startsWith('全部磁盘')) {
    return {
      level: 'forbidden',
      badge: '磁盘根目录',
      reason: '磁盘根目录受系统保护，禁止加入清理舱',
    };
  }

  const trimmedName = (nodeName || '').trim();
  if (trimmedName === '其他小文件' || fullPath.endsWith('\\其他小文件')) {
    return {
      level: 'forbidden',
      badge: '统计聚合项',
      reason: '「其他小文件」是统计汇总方块，请双击进入目录后选择具体文件',
    };
  }

  const { driveLetter, rel } = normalizeRelativeWindowsPath(fullPath);

  if (!rel) {
    return {
      level: 'forbidden',
      badge: '磁盘根目录',
      reason: '磁盘根目录受系统保护，禁止加入清理舱',
    };
  }

  if (PROTECTED_EXACT_DIRS.has(rel)) {
    return {
      level: 'forbidden',
      badge: '系统禁区',
      reason: '受保护的 Windows 核心目录禁止清理',
    };
  }

  if (PROTECTED_ROOT_FILES.has(rel)) {
    return {
      level: 'forbidden',
      badge: '系统禁区',
      reason: '系统启动/休眠/虚拟内存文件禁止手动删除',
    };
  }

  for (const subtree of PROTECTED_SUBTREES) {
    if (rel === subtree || rel.startsWith(`${subtree}\\`)) {
      return {
        level: 'forbidden',
        badge: '系统禁区',
        reason: 'Windows 系统内核与安全组件目录，删除会导致系统无法启动',
      };
    }
  }

  // Anything inside Windows\ except concrete items under Windows\Temp\
  if (rel.startsWith('windows\\')) {
    if (rel.startsWith('windows\\temp\\') && rel.length > 'windows\\temp\\'.length) {
      return {
        level: 'safe',
        badge: '系统临时文件',
        reason: 'Windows 临时目录子项，可安全移入回收站',
      };
    }
    return {
      level: 'forbidden',
      badge: '系统禁区',
      reason: 'Windows 系统目录受硬锁保护，禁止清理',
    };
  }

  // User profile core directories (`Users\<name>`, `Users\<name>\AppData`, `Desktop`, `Documents`, `NTUSER.DAT`)
  if (rel.startsWith('users\\')) {
    const afterUsers = rel.slice('users\\'.length);
    const slashIdx = afterUsers.indexOf('\\');
    if (slashIdx === -1) {
      return {
        level: 'forbidden',
        badge: '用户主目录',
        reason: '用户主目录根路径禁止整目录清理',
      };
    }
    const subRel = afterUsers.slice(slashIdx + 1);
    if (PROTECTED_USER_EXACT_ITEMS.has(subRel)) {
      return {
        level: 'forbidden',
        badge: '用户核心目录',
        reason: '用户桌面/文档/AppData 根目录及注册表文件禁止整目录清理',
      };
    }

    // Inside Users\<name>\AppData\... — allow known caches freely, guard app data/configs
    if (subRel.startsWith('appdata\\')) {
      const padded = `\\${subRel}\\`;
      const isKnownCache = SAFE_APPDATA_CACHE_MARKERS.some((marker) => padded.includes(marker));
      if (isKnownCache) {
        return {
          level: 'safe',
          badge: '应用缓存',
          reason: '应用临时缓存目录，可安全移入回收站',
        };
      }
      return {
        level: 'caution',
        badge: '高危应用数据',
        reason: '位于 AppData 应用数据目录，删除可能导致软件配置、登录态或聊天记录丢失',
      };
    }
  }

  // Installed program folders
  if (
    rel.startsWith('program files\\') ||
    rel.startsWith('program files (x86)\\') ||
    rel.startsWith('programdata\\')
  ) {
    return {
      level: 'caution',
      badge: '已安装程序',
      reason: '属于已安装软件/驱动运行目录，建议通过 Windows「设置 → 应用」正常卸载',
    };
  }

  // System drive executable / runtime files outside explicit cache/downloads
  if (driveLetter === 'C') {
    const padded = `\\${rel}\\`;
    const inSafeZone =
      padded.includes('\\downloads\\') ||
      padded.includes('\\temp\\') ||
      padded.includes('\\tmp\\') ||
      padded.includes('\\cache\\') ||
      padded.includes('\\node_modules\\');

    if (!inSafeZone && SYSTEM_RUNTIME_EXTS.some((ext) => rel.endsWith(ext))) {
      return {
        level: 'caution',
        badge: 'C盘运行文件',
        reason: 'C 盘可执行程序或动态库运行文件，误删可能导致对应软件或系统功能异常',
      };
    }
  }

  return {
    level: 'safe',
    badge: '安全可清',
    reason: '常规文件/缓存目录，将默认移入 Windows 回收站',
  };
}

export function isBlockedByShield(
  assessment: PathSafetyAssessment,
  beginnerSafeMode: boolean
): boolean {
  return assessment.level === 'forbidden' || (beginnerSafeMode && assessment.level === 'caution');
}
