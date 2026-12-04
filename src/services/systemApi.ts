import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { TOTAL_RAM_GB } from '../constants/palette';
import type {
  DriveType,
  DriveVolume,
  MemorySnapshot,
  MemorySnapshotResponse,
  MemoryTickResult,
  ProcessGroup,
  PurgeFailure,
  PurgeItemsBackendResult,
  ScanProgressEvent,
  ScanVolumeResult,
  SimulatedDriveType,
  StagedItem,
  TrayTrimEventPayload,
  TrimMemoryResponse,
  TrimMemoryResult,
  VolumeInfo,
} from '../types';
import {
  buildTreeFromFileList,
  computeTree,
  createSimulatedDrive,
} from '../utils/tree';
import {
  createInitialProcesses,
  createInitialRamHistory,
  INITIAL_DRIVES,
} from './mockData';

export interface MountLocalDirectoryResult {
  drive: DriveVolume;
  rootFolderName: string;
  fileCount: number;
  computedSizeGB: number;
}

export interface PurgeResult {
  removedIds: string[];
  freedGB: number;
  failed: PurgeFailure[];
}

export interface SystemApi {
  listDrives(): Promise<DriveVolume[]>;
  scanVolume(
    rootPath: string,
    onProgress?: (event: ScanProgressEvent) => void
  ): Promise<ScanVolumeResult>;
  scanAllDrives(
    drives: DriveVolume[],
    onProgress: (event: ScanProgressEvent) => void,
    onVolumeScanned?: (result: ScanVolumeResult) => void
  ): Promise<void>;
  mountLocalDirectory(
    files: FileList,
    assignedLetter: string
  ): Promise<MountLocalDirectoryResult>;
  mountSimulatedDrive(
    letter: string,
    driveType: SimulatedDriveType,
    capacityGB: number
  ): Promise<DriveVolume>;
  ejectDrive(driveId: string): Promise<void>;
  purgeItems(items: StagedItem[], permanent?: boolean): Promise<PurgeResult>;
  getInitialMemorySnapshot(): Promise<MemorySnapshot>;
  getLiveMemorySnapshot(includeProcesses?: boolean): Promise<MemorySnapshotResponse | null>;
  sampleMemoryTick(
    processes: ProcessGroup[],
    wiredGB: number,
    compressedGB: number,
    includeProcesses?: boolean
  ): Promise<MemoryTickResult>;
  trimWorkingSet(
    processes: ProcessGroup[],
    compressedGB: number
  ): Promise<TrimMemoryResult>;
  resetWorkspace(): Promise<{ drives: DriveVolume[]; memory: MemorySnapshot }>;
}

const EVENT_SCAN_PROGRESS = 'voidstat://scan-progress';
const EVENT_VOLUME_SCANNED = 'voidstat://volume-scanned';
const EVENT_TRAY_TRIM_RESULT = 'voidstat://tray-trim-result';
const EVENT_HUD_REFRESH = 'voidstat://hud-refresh';
const EVENT_HUD_SELECT_DRIVE = 'voidstat://hud-select-drive';
const BYTES_PER_GB = 1024 * 1024 * 1024;

const PROTECTED_ROOT_PATHS = new Set([
  'c:',
  'c:\\',
  'c:\\windows',
  'c:\\windows\\system32',
  '/',
]);

function normalizePathKey(p: string): string {
  return p.trim().replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}

function isProtectedSystemPath(fullPath: string): boolean {
  const normalized = normalizePathKey(fullPath);
  if (!normalized) return true;
  if (/^[a-z]:$/.test(normalized)) return true;
  return PROTECTED_ROOT_PATHS.has(normalized);
}

const VALID_DRIVE_TYPES = new Set<DriveType>([
  'NVMe',
  'SATA SSD',
  'HDD',
  'USB',
  'NAS',
  'REAL',
]);

function toDriveType(raw: string): DriveType {
  if (VALID_DRIVE_TYPES.has(raw as DriveType)) {
    return raw as DriveType;
  }
  return 'SATA SSD';
}

function volumeInfoToDrive(vol: VolumeInfo): DriveVolume {
  const rootId = `${vol.id.toLowerCase()}-root`;
  const rawCapGB =
    vol.totalBytes > 0
      ? vol.totalBytes / BYTES_PER_GB
      : Number.isFinite(vol.capacityGB)
        ? vol.capacityGB
        : 0;
  const rawUsedGB =
    vol.usedBytes > 0
      ? vol.usedBytes / BYTES_PER_GB
      : Number.isFinite(vol.usedGB)
        ? vol.usedGB
        : 0;
  const capacityGB = Number.isFinite(rawCapGB) && rawCapGB > 0 ? rawCapGB : 0;
  const usedGB = Number.isFinite(rawUsedGB) && rawUsedGB > 0 ? rawUsedGB : 0;

  return {
    id: vol.id,
    label: vol.label,
    name: vol.name,
    hardware: vol.hardware,
    driveType: toDriveType(vol.driveType),
    capacityGB,
    removable: vol.removable,
    root: {
      id: rootId,
      name: vol.label,
      type: 'folder',
      category: vol.id === 'C' ? 'system' : 'code',
      children: [
        {
          id: `${rootId}-pending`,
          name: '等待扫描目录拓扑...',
          type: 'file',
          sizeGB: usedGB > 0 ? usedGB : 0.001,
          category: vol.id === 'C' ? 'system' : 'ai',
        },
      ],
    },
  };
}

/**
 * Runtime detector: true when running inside the Tauri v2 desktop webview.
 */
export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

export async function toggleNativeMiniHud(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('toggle_mini_hud');
}

export async function hideNativeMiniHud(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('hide_mini_hud');
}

export async function focusMainDriveFromHud(driveId: string): Promise<void> {
  if (!isTauriRuntime()) {
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
    return;
  }
  await invoke('focus_main_drive', { driveId });
}

export async function subscribeTrayTrimResult(
  handler: (payload: TrayTrimEventPayload) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<TrayTrimEventPayload>(EVENT_TRAY_TRIM_RESULT, (event) => {
    handler(event.payload);
  });
}

export async function subscribeHudRefresh(handler: () => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen(EVENT_HUD_REFRESH, () => handler());
}

export async function subscribeHudSelectDrive(
  handler: (driveId: string) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<string>(EVENT_HUD_SELECT_DRIVE, (event) => {
    handler(event.payload);
  });
}

/**
 * Browser preview fallback using the 6-volume workstation mock dataset.
 */
export const mockSystemApi: SystemApi = {
  async listDrives(): Promise<DriveVolume[]> {
    return INITIAL_DRIVES;
  },

  async scanVolume(
    rootPath: string,
    onProgress?: (event: ScanProgressEvent) => void
  ): Promise<ScanVolumeResult> {
    const match =
      INITIAL_DRIVES.find((d) =>
        rootPath.toUpperCase().startsWith(d.id.toUpperCase())
      ) || INITIAL_DRIVES[0];

    onProgress?.({
      volumeId: match.id,
      rootPath: match.label,
      progress: 50,
      done: false,
    });
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    onProgress?.({
      volumeId: match.id,
      rootPath: match.label,
      progress: 100,
      done: true,
    });

    const computed = computeTree(match.root, match.id);
    return {
      volumeId: match.id,
      rootPath: match.label,
      scannedFiles: computed.itemCount,
      scannedBytes: Math.round(computed.computedSize * BYTES_PER_GB),
      root: match.root,
    };
  },

  async scanAllDrives(
    drives: DriveVolume[],
    onProgress: (event: ScanProgressEvent) => void,
    _onVolumeScanned?: (result: ScanVolumeResult) => void
  ): Promise<void> {
    return new Promise((resolve) => {
      let progress = 8;
      onProgress({
        volumeId: 'ALL',
        progress,
        completedVolumes: 0,
        totalVolumes: drives.length,
        done: false,
      });
      const iv = window.setInterval(() => {
        progress += Math.floor(Math.random() * 22) + 14;
        if (progress >= 100) {
          window.clearInterval(iv);
          onProgress({
            volumeId: 'ALL',
            progress: 100,
            completedVolumes: drives.length,
            totalVolumes: drives.length,
            done: false,
          });
          window.setTimeout(() => {
            onProgress({
              volumeId: 'ALL',
              progress: 100,
              completedVolumes: drives.length,
              totalVolumes: drives.length,
              done: true,
            });
            resolve();
          }, 160);
        } else {
          onProgress({
            volumeId: 'ALL',
            progress,
            completedVolumes: Math.floor((progress / 100) * drives.length),
            totalVolumes: drives.length,
            done: false,
          });
        }
      }, 90);
    });
  },

  async mountLocalDirectory(
    files: FileList,
    assignedLetter: string
  ): Promise<MountLocalDirectoryResult> {
    return new Promise((resolve) => {
      window.setTimeout(() => {
        const { root, rootFolderName, fileCount } = buildTreeFromFileList(
          files,
          assignedLetter
        );
        const computed = computeTree(root, assignedLetter);
        const estCap = Math.max(computed.computedSize * 1.25, 0.5);

        const drive: DriveVolume = {
          id: assignedLetter,
          label: `${assignedLetter}:\\`,
          name: rootFolderName,
          hardware: `真实本地目录 · ${fileCount} 文件`,
          driveType: 'REAL',
          capacityGB: estCap,
          removable: true,
          root,
        };

        resolve({
          drive,
          rootFolderName,
          fileCount,
          computedSizeGB: computed.computedSize,
        });
      }, 120);
    });
  },

  async mountSimulatedDrive(
    letter: string,
    driveType: SimulatedDriveType,
    capacityGB: number
  ): Promise<DriveVolume> {
    return createSimulatedDrive(letter, driveType, capacityGB);
  },

  async ejectDrive(_driveId: string): Promise<void> {
    return Promise.resolve();
  },

  async purgeItems(
    items: StagedItem[],
    _permanent = false
  ): Promise<PurgeResult> {
    for (const item of items) {
      if (isProtectedSystemPath(item.fullPath)) {
        throw new Error(`受保护的系统路径禁止清理: ${item.fullPath}`);
      }
    }

    return new Promise((resolve) => {
      const freedGB = items.reduce((sum, item) => sum + item.sizeGB, 0);
      const removedIds = items.map((item) => item.id);
      window.setTimeout(() => {
        resolve({ removedIds, freedGB, failed: [] });
      }, 520);
    });
  },

  async getInitialMemorySnapshot(): Promise<MemorySnapshot> {
    return {
      totalRamGB: TOTAL_RAM_GB,
      wiredGB: 5.2,
      compressedGB: 3.1,
      processes: createInitialProcesses(),
      history: createInitialRamHistory(),
    };
  },

  async getLiveMemorySnapshot(): Promise<MemorySnapshotResponse | null> {
    const processes = createInitialProcesses().sort((a, b) => b.activeGB - a.activeGB);
    const wiredGB = 5.2;
    const compressedGB = 3.1;
    const activeGB = processes.reduce((s, p) => s + p.activeGB, 0);
    const standbyGB = processes.reduce((s, p) => s + p.standbyGB, 0);
    const usedGB = activeGB + wiredGB + compressedGB;
    const freeGB = Math.max(0, TOTAL_RAM_GB - usedGB - standbyGB);
    const usedPct = (usedGB / TOTAL_RAM_GB) * 100;
    const standbyPct = (standbyGB / TOTAL_RAM_GB) * 100;

    return {
      totalRamGB: TOTAL_RAM_GB,
      usedGB,
      activeGB,
      wiredGB,
      compressedGB,
      standbyGB,
      freeGB,
      usedPct,
      standbyPct,
      processes,
    };
  },

  async sampleMemoryTick(
    processes: ProcessGroup[],
    wiredGB: number,
    compressedGB: number
  ): Promise<MemoryTickResult> {
    const nextProcesses = processes.map((p) => {
      const nextActive = Math.max(
        0.15,
        Number((p.activeGB + (Math.random() - 0.49) * 0.14).toFixed(2))
      );
      const nextStandby = Math.max(
        0.08,
        Number((p.standbyGB + (Math.random() - 0.48) * 0.06).toFixed(2))
      );
      const nextCpu = Math.max(
        0.1,
        Number((p.cpuPct + (Math.random() - 0.5) * 0.7).toFixed(1))
      );
      return {
        ...p,
        activeGB: nextActive,
        standbyGB: nextStandby,
        cpuPct: nextCpu,
        sparkline: [...p.sparkline.slice(1), nextActive],
      };
    });

    const activeSum = nextProcesses.reduce((s, p) => s + p.activeGB, 0);
    const standbySum = nextProcesses.reduce((s, p) => s + p.standbyGB, 0);
    const usedPct = Math.min(
      98,
      ((activeSum + wiredGB + compressedGB + standbySum) / TOTAL_RAM_GB) * 100
    );
    const standbyPct = Math.min(50, (standbySum / TOTAL_RAM_GB) * 100);

    return {
      processes: nextProcesses,
      historyPoint: { totalPct: usedPct, standbyPct },
    };
  },

  async trimWorkingSet(
    processes: ProcessGroup[],
    compressedGB: number
  ): Promise<TrimMemoryResult> {
    return new Promise((resolve) => {
      window.setTimeout(() => {
        let totalFreed = 0;
        const nextProcesses = processes.map((p) => {
          const cutA = Number((p.activeGB * 0.14).toFixed(2));
          const cutS = Number((p.standbyGB * 0.78).toFixed(2));
          totalFreed += cutA + cutS;
          const nextActive = Math.max(
            0.15,
            Number((p.activeGB - cutA).toFixed(2))
          );
          return {
            ...p,
            activeGB: nextActive,
            standbyGB: Math.max(
              0.05,
              Number((p.standbyGB - cutS).toFixed(2))
            ),
            sparkline: [...p.sparkline.slice(1), nextActive],
          };
        });
        const cutComp = Number((compressedGB * 0.55).toFixed(2));
        totalFreed += cutComp;
        const nextCompressedGB = Math.max(
          0.5,
          Number((compressedGB - cutComp).toFixed(2))
        );

        resolve({
          processes: nextProcesses,
          nextCompressedGB,
          freedGB: totalFreed,
          freedBytes: Math.round(totalFreed * BYTES_PER_GB),
          trimmedProcesses: processes.reduce((s, p) => s + p.count, 0),
        });
      }, 460);
    });
  },

  async resetWorkspace(): Promise<{
    drives: DriveVolume[];
    memory: MemorySnapshot;
  }> {
    return {
      drives: INITIAL_DRIVES,
      memory: {
        totalRamGB: TOTAL_RAM_GB,
        wiredGB: 5.2,
        compressedGB: 3.1,
        processes: createInitialProcesses(),
        history: createInitialRamHistory(),
      },
    };
  },
};

/**
 * Native Tauri v2 Windows Disk + Memory Engine implementation backed by Rust:
 * - list_volumes (sysinfo::Disks)
 * - scan_volume / scan_all_volumes (jwalk + rayon + Tauri Event streaming)
 * - purge_items (trash Recycle Bin + Rust path safety guard)
 * - get_memory_snapshot (sysinfo + Windows GetPerformanceInfo + process tree aggregation)
 * - trim_memory (Win32 EmptyWorkingSet / SetProcessWorkingSetSize)
 */
export const tauriSystemApi: SystemApi = {
  async listDrives(): Promise<DriveVolume[]> {
    const volumes = await invoke<VolumeInfo[]>('list_volumes');
    return volumes.map(volumeInfoToDrive);
  },

  async scanVolume(
    rootPath: string,
    onProgress?: (event: ScanProgressEvent) => void
  ): Promise<ScanVolumeResult> {
    let unlistenProgress: UnlistenFn | null = null;
    if (onProgress) {
      unlistenProgress = await listen<ScanProgressEvent>(
        EVENT_SCAN_PROGRESS,
        (event) => {
          onProgress(event.payload);
        }
      );
    }

    try {
      return await invoke<ScanVolumeResult>('scan_volume', { rootPath });
    } finally {
      unlistenProgress?.();
    }
  },

  async scanAllDrives(
    _drives: DriveVolume[],
    onProgress: (event: ScanProgressEvent) => void,
    onVolumeScanned?: (result: ScanVolumeResult) => void
  ): Promise<void> {
    let unlistenProgress: UnlistenFn | null = null;
    let unlistenVolume: UnlistenFn | null = null;

    try {
      unlistenProgress = await listen<ScanProgressEvent>(
        EVENT_SCAN_PROGRESS,
        (event) => {
          onProgress(event.payload);
        }
      );

      if (onVolumeScanned) {
        unlistenVolume = await listen<ScanVolumeResult>(
          EVENT_VOLUME_SCANNED,
          (event) => {
            onVolumeScanned(event.payload);
          }
        );
      }

      await invoke<ScanVolumeResult[]>('scan_all_volumes');
    } finally {
      unlistenProgress?.();
      unlistenVolume?.();
    }
  },

  mountLocalDirectory: mockSystemApi.mountLocalDirectory,
  mountSimulatedDrive: mockSystemApi.mountSimulatedDrive,
  ejectDrive: mockSystemApi.ejectDrive,

  async purgeItems(
    items: StagedItem[],
    permanent = false
  ): Promise<PurgeResult> {
    const res = await invoke<PurgeItemsBackendResult>('purge_items', {
      paths: items.map((i) => i.fullPath),
      permanent,
    });

    const deletedSet = new Set(res.deletedPaths.map(normalizePathKey));
    const removedIds = items
      .filter((item) => deletedSet.has(normalizePathKey(item.fullPath)))
      .map((item) => item.id);

    const freedGB =
      res.freedBytes > 0
        ? res.freedBytes / BYTES_PER_GB
        : items
            .filter((item) => removedIds.includes(item.id))
            .reduce((sum, item) => sum + item.sizeGB, 0);

    return {
      removedIds,
      freedGB,
      failed: res.failed,
    };
  },

  async getInitialMemorySnapshot(): Promise<MemorySnapshot> {
    const snap = await invoke<MemorySnapshotResponse>('get_memory_snapshot');
    const history = Array.from({ length: 60 }, () => ({
      totalPct: snap.usedPct,
      standbyPct: snap.standbyPct,
    }));
    return {
      totalRamGB: snap.totalRamGB,
      wiredGB: snap.wiredGB,
      compressedGB: snap.compressedGB,
      processes: snap.processes,
      history,
    };
  },

  async getLiveMemorySnapshot(
    includeProcesses = true
  ): Promise<MemorySnapshotResponse | null> {
    return invoke<MemorySnapshotResponse>('get_memory_snapshot', {
      includeProcesses,
    });
  },

  async sampleMemoryTick(
    _processes: ProcessGroup[],
    _wiredGB: number,
    _compressedGB: number,
    includeProcesses = true
  ): Promise<MemoryTickResult> {
    const snap = await invoke<MemorySnapshotResponse>('get_memory_snapshot', {
      includeProcesses,
    });
    return {
      processes: snap.processes,
      historyPoint: {
        totalPct: snap.usedPct,
        standbyPct: snap.standbyPct,
      },
      snapshot: snap,
    };
  },

  async trimWorkingSet(): Promise<TrimMemoryResult> {
    const res = await invoke<TrimMemoryResponse>('trim_memory');
    return {
      processes: res.snapshot.processes,
      nextCompressedGB: res.snapshot.compressedGB,
      freedGB: res.freedGB,
      freedBytes: res.freedBytes,
      trimmedProcesses: res.trimmedProcesses,
      snapshot: res.snapshot,
    };
  },

  async resetWorkspace(): Promise<{
    drives: DriveVolume[];
    memory: MemorySnapshot;
  }> {
    const [drives, memory] = await Promise.all([
      tauriSystemApi.listDrives(),
      tauriSystemApi.getInitialMemorySnapshot(),
    ]);
    return { drives, memory };
  },
};

export const systemApi: SystemApi = isTauriRuntime()
  ? tauriSystemApi
  : mockSystemApi;
