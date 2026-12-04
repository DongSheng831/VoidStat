import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BlackholesView } from './components/blackholes/BlackholesView';
import { DriveSelectorStrip } from './components/layout/DriveSelectorStrip';
import { ScanProgressBanner } from './components/layout/ScanProgressBanner';
import { StatusFooterDock } from './components/layout/StatusFooterDock';
import { TitleBar } from './components/layout/TitleBar';
import { MemoryCoreView } from './components/memory/MemoryCoreView';
import { ContextMenu } from './components/overlays/ContextMenu';
import { MiniHudModal } from './components/overlays/MiniHudModal';
import { MountDriveModal } from './components/overlays/MountDriveModal';
import { PurgeDockDrawer } from './components/overlays/PurgeDockDrawer';
import { ToastBanner } from './components/overlays/ToastBanner';
import { StorageLensView } from './components/storage/StorageLensView';
import { TOTAL_RAM_GB } from './constants/palette';
import {
  createInitialProcesses,
  createInitialRamHistory,
  INITIAL_DRIVES,
} from './services/mockData';
import {
  isTauriRuntime,
  subscribeHudSelectDrive,
  subscribeTrayTrimResult,
  systemApi,
  toggleNativeMiniHud,
} from './services/systemApi';
import type {
  ActiveTab,
  BlackholeGroup,
  CategoryKey,
  ComputedDriveVolume,
  ContextMenuState,
  DepthSetting,
  DriveVolume,
  FileNode,
  MemorySnapshotResponse,
  ProcessGroup,
  RamHistoryPoint,
  RamStats,
  SimulatedDriveType,
  StagedItem,
  ToastState,
  ToastTone,
  VizMode,
} from './types';
import { formatSize } from './utils/format';
import { classifyPathSafety, isBlockedByShield } from './utils/safety';
import {
  collectCleanableItems,
  computeTree,
  findNodeById,
  getAncestorIds,
  getBreadcrumbPath,
  pruneTree,
} from './utils/tree';

type DirectoryInputElement = HTMLInputElement & {
  webkitdirectory?: boolean;
  directory?: boolean;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('storage');
  const [drives, setDrives] = useState<DriveVolume[]>(INITIAL_DRIVES);
  const [activeDriveId, setActiveDriveId] = useState<string>('ALL');
  const [currentNodeId, setCurrentNodeId] = useState<string>('ALL-ROOT');

  const [vizMode, setVizMode] = useState<VizMode>('treemap');
  const [depthSetting, setDepthSetting] = useState<DepthSetting>('auto');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [minSizeGB] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | 'all'>('all');
  const [blackholeDriveFilter, setBlackholeDriveFilter] = useState<string>('ALL');

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanTelemetry, setScanTelemetry] = useState<{
    scannedFiles: number;
    scannedBytes: number;
    completedVolumes: number;
    totalVolumes: number;
  }>({ scannedFiles: 0, scannedBytes: 0, completedVolumes: 0, totalVolumes: 0 });
  const [showMiniHud, setShowMiniHud] = useState<boolean>(false);
  const [showMountModal, setShowMountModal] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Mount Modal state
  const [mountLetter, setMountLetter] = useState<string>('H');
  const [mountType, setMountType] = useState<SimulatedDriveType>('NVMe');
  const [mountCapacity, setMountCapacity] = useState<number>(2000);
  const [realScanStatus, setRealScanStatus] = useState<string | null>(null);
  const dirInputRef = useRef<DirectoryInputElement | null>(null);

  // Purge Dock state
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);
  const [purgeDrawerOpen, setPurgeDrawerOpen] = useState<boolean>(false);
  const [isDragOverDock, setIsDragOverDock] = useState<boolean>(false);
  const [isPurging, setIsPurging] = useState<boolean>(false);
  const [beginnerSafeMode, setBeginnerSafeMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('voidstat:beginner-safe-mode');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Memory Core state (dynamic real RAM in Tauri, 64 GB in browser preview)
  const [totalRamGB, setTotalRamGB] = useState<number>(TOTAL_RAM_GB);
  const [liveSnapshot, setLiveSnapshot] = useState<MemorySnapshotResponse | null>(null);
  const [processes, setProcesses] = useState<ProcessGroup[]>(() => createInitialProcesses());
  const [wiredGB, setWiredGB] = useState<number>(5.2);
  const [compressedGB, setCompressedGB] = useState<number>(3.1);
  const [isTrimming, setIsTrimming] = useState<boolean>(false);
  const [expandedProcId, setExpandedProcId] = useState<string | null>(null);
  const [autoGuard, setAutoGuard] = useState<boolean>(true);
  const [guardThreshold, setGuardThreshold] = useState<number>(85);
  const [ramHistory, setRamHistory] = useState<RamHistoryPoint[]>(() =>
    createInitialRamHistory()
  );
  const lastAutoTrimAt = useRef<number>(0);

  // Enable webkitdirectory on hidden file input safely
  useEffect(() => {
    if (dirInputRef.current) {
      dirInputRef.current.webkitdirectory = true;
      dirInputRef.current.directory = true;
    }
  }, [showMountModal]);

  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((message: string, tone: ToastTone = 'emerald') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const handleToggleBeginnerSafeMode = useCallback(() => {
    setBeginnerSafeMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('voidstat:beginner-safe-mode', String(next));
      } catch {
        // ignore storage errors
      }
      showToast(
        next
          ? '🛡️ 已开启「新手护盾」：已自动锁定系统运行文件、Program Files 与 AppData 配置目录'
          : '⚠️ 已切换为「专家模式」：允许暂存已安装程序与 C 盘运行文件（系统禁区仍保持硬锁）',
        next ? 'emerald' : 'amber'
      );
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        window.clearTimeout(toastTimer.current);
        toastTimer.current = null;
      }
    };
  }, []);

  // Compute all drive trees
  const computedDrives = useMemo<ComputedDriveVolume[]>(
    () =>
      drives.map((d) => {
        const computedRoot = computeTree(d.root, d.id);
        return {
          ...d,
          root: {
            ...computedRoot,
            isDriveRoot: true,
            driveTitle: d.name,
            driveType: d.driveType,
          },
        };
      }),
    [drives]
  );

  const driveTotalsMap = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    computedDrives.forEach((d) => {
      map[d.id] = d.root.computedSize;
    });
    return map;
  }, [computedDrives]);

  // Unified "ALL" meta-root combining every mounted drive
  const allDrivesMetaRoot = useMemo<FileNode>(() => {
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
      itemCount,
    };
  }, [computedDrives]);

  const totalAllCapacityGB = useMemo(
    () =>
      computedDrives.reduce(
        (s, d) => s + (Number.isFinite(d.capacityGB) && d.capacityGB > 0 ? d.capacityGB : 0),
        0
      ),
    [computedDrives]
  );

  const activeDriveObj = useMemo(
    () => computedDrives.find((d) => d.id === activeDriveId) || null,
    [computedDrives, activeDriveId]
  );

  // Current Treemap Root Node
  const currentRoot = useMemo<FileNode>(() => {
    if (activeDriveId === 'ALL') {
      return findNodeById(allDrivesMetaRoot, currentNodeId) || allDrivesMetaRoot;
    }
    if (activeDriveObj) {
      return findNodeById(activeDriveObj.root, currentNodeId) || activeDriveObj.root;
    }
    return allDrivesMetaRoot;
  }, [activeDriveId, activeDriveObj, allDrivesMetaRoot, currentNodeId]);

  // Breadcrumbs always start from 全部磁盘
  const breadcrumbs = useMemo<FileNode[]>(() => {
    const path = getBreadcrumbPath(allDrivesMetaRoot, currentRoot.id);
    return path || [allDrivesMetaRoot];
  }, [allDrivesMetaRoot, currentRoot]);

  const hoveredAncestors = useMemo<Set<string>>(() => {
    if (!hoveredNodeId) return new Set();
    const ids = getAncestorIds(currentRoot, hoveredNodeId) || [];
    return new Set(ids);
  }, [currentRoot, hoveredNodeId]);

  const stagedIds = useMemo(() => new Set(stagedItems.map((i) => i.id)), [stagedItems]);
  const totalStagedGB = useMemo(
    () => stagedItems.reduce((s, i) => s + i.sizeGB, 0),
    [stagedItems]
  );

  const selectDrive = useCallback(
    (driveId: string) => {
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

  const handleDrillDown = useCallback((node: FileNode) => {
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ((e.altKey || e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') ||
        (!isTauriRuntime() && e.altKey && e.shiftKey && e.code === 'KeyV')
      ) {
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
  }, [
    contextMenu,
    showMountModal,
    showMiniHud,
    purgeDrawerOpen,
    activeTab,
    breadcrumbs.length,
    handleNavigateUp,
  ]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [contextMenu]);

  // Live RAM telemetry loop: 2500ms real Windows snapshot in Tauri (pauses process list when hidden or not on Memory tab), 1s simulated loop in browser
  const processesRef = useRef<ProcessGroup[]>(processes);
  processesRef.current = processes;

  const [isDocumentHidden, setIsDocumentHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    const onVisibility = () => setIsDocumentHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const applyMemorySnapshot = useCallback(
    (snap: MemorySnapshotResponse, includeProcesses = true) => {
      setTotalRamGB(snap.totalRamGB);
      setWiredGB(snap.wiredGB);
      setCompressedGB(snap.compressedGB);
      if (includeProcesses) {
        setProcesses(snap.processes);
        setLiveSnapshot(snap);
      } else {
        setLiveSnapshot((prev) => ({
          ...snap,
          processes: prev?.processes ?? processesRef.current,
        }));
      }
    },
    []
  );

  const shouldPollProcesses = !isDocumentHidden && activeTab === 'memory';

  useEffect(() => {
    let active = true;
    const tauriMode = isTauriRuntime();
    if (tauriMode) {
      // Immediate snapshot when entering Memory tab or becoming visible
      void systemApi.getLiveMemorySnapshot(shouldPollProcesses).then((snap) => {
        if (!active || !snap) return;
        applyMemorySnapshot(snap, shouldPollProcesses);
        setRamHistory((h) =>
          h.length === 0
            ? Array.from({ length: 60 }, () => ({
                totalPct: snap.usedPct,
                standbyPct: snap.standbyPct,
              }))
            : h.slice(-60)
        );
      });
    }

    const intervalMs = tauriMode ? 2500 : 1000;
    const timer = window.setInterval(() => {
      void systemApi
        .sampleMemoryTick(
          processesRef.current,
          wiredGB,
          compressedGB,
          shouldPollProcesses
        )
        .then(({ processes: nextProcesses, historyPoint, snapshot }) => {
          if (!active) return;
          if (snapshot) {
            applyMemorySnapshot(snapshot, shouldPollProcesses);
          } else {
            setProcesses(nextProcesses);
          }
          setRamHistory((h) => [...h, historyPoint].slice(-60));
        });
    }, intervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [wiredGB, compressedGB, shouldPollProcesses, applyMemorySnapshot]);

  const selectDriveRef = useRef(selectDrive);
  selectDriveRef.current = selectDrive;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Listen to System Tray trim events & Standalone Mini HUD drive selection (async-safe cleanup)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlistenTrim: (() => void) | null = null;
    let unlistenDrive: (() => void) | null = null;

    void subscribeTrayTrimResult((payload) => {
      if (!active) return;
      const freedText =
        payload.freedBytes > 0
          ? formatSize(payload.freedBytes / (1024 * 1024 * 1024))
          : `${payload.freedGB.toFixed(2)} GB`;
      showToast(
        `托盘一键瘦身完成：已无损释放 ${freedText}（整理 ${payload.trimmedProcesses} 个进程）`,
        'emerald'
      );
      const withProcs = activeTabRef.current === 'memory';
      void systemApi.getLiveMemorySnapshot(withProcs).then((snap) => {
        if (active && snap) applyMemorySnapshot(snap, withProcs);
      });
    }).then((fn) => {
      if (!active) {
        fn();
      } else {
        unlistenTrim = fn;
      }
    });

    void subscribeHudSelectDrive((target) => {
      if (!active) return;
      if (target === 'TAB:storage') {
        setActiveTab('storage');
      } else if (target === 'TAB:memory') {
        setActiveTab('memory');
      } else if (target === 'TAB:blackholes') {
        setActiveTab('blackholes');
      } else {
        selectDriveRef.current(target);
      }
    }).then((fn) => {
      if (!active) {
        fn();
      } else {
        unlistenDrive = fn;
      }
    });

    return () => {
      active = false;
      unlistenTrim?.();
      unlistenDrive?.();
    };
  }, [applyMemorySnapshot, showToast]);

  const ramStats = useMemo<RamStats>(() => {
    if (liveSnapshot) {
      return {
        totalBytes: liveSnapshot.totalBytes,
        usedBytes: liveSnapshot.usedBytes,
        active: liveSnapshot.activeGB,
        wired: liveSnapshot.wiredGB,
        compressed: liveSnapshot.compressedGB,
        standby: liveSnapshot.standbyGB,
        free: liveSnapshot.freeGB,
        used: liveSnapshot.usedGB,
        usedPct: liveSnapshot.usedPct,
      };
    }
    const active = processes.reduce((s, p) => s + p.activeGB, 0);
    const standby = processes.reduce((s, p) => s + p.standbyGB, 0);
    const used = Math.min(totalRamGB, active + wiredGB + compressedGB + standby);
    const free = Math.max(0, totalRamGB - used);
    return {
      active,
      wired: wiredGB,
      compressed: compressedGB,
      standby,
      free,
      used,
      usedPct: (used / (totalRamGB || TOTAL_RAM_GB)) * 100,
    };
  }, [liveSnapshot, processes, wiredGB, compressedGB, totalRamGB]);

  // Cross-drive Space Black Holes
  const blackholeGroups = useMemo<BlackholeGroup[]>(() => {
    const allCleanable = computedDrives.flatMap((d) => collectCleanableItems(d.root));
    const filtered =
      blackholeDriveFilter === 'ALL'
        ? allCleanable
        : allCleanable.filter((i) => i.driveId === blackholeDriveFilter);

    const groups: BlackholeGroup[] = [
      { id: 'dev', title: '开发构建与虚拟磁盘缓存', en: 'DEV & WSL ARTIFACTS', items: [] },
      { id: 'ai', title: 'AI 冗余权重与视频渲染缓存', en: 'AI WEIGHTS & MEDIA CACHE', items: [] },
      { id: 'chat', title: '通讯软件媒体缓存', en: 'MESSENGER MEDIA CACHE', items: [] },
      { id: 'game', title: '游戏着色器缓存', en: 'SHADER CACHE', items: [] },
      { id: 'system', title: '系统休眠、更新与旧冷备', en: 'SYSTEM TEMP & SNAPSHOTS', items: [] },
    ];
    filtered.forEach((item) => {
      const g = groups.find((x) => x.id === item.blackholeGroup) || groups[0];
      g.items.push(item);
    });
    return groups
      .filter((g) => g.items.length > 0)
      .map((g) => ({
        ...g,
        items: g.items
          .sort((a, b) => b.computedSize - a.computedSize)
          .slice(0, 40),
      }));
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
  const runScanAll = useCallback(
    async (targetDrives: DriveVolume[]) => {
      setIsScanning(true);
      setScanProgress(8);
      setScanTelemetry({
        scannedFiles: 0,
        scannedBytes: 0,
        completedVolumes: 0,
        totalVolumes: targetDrives.length,
      });

      try {
        await systemApi.scanAllDrives(
          targetDrives,
          (ev) => {
            setScanProgress(ev.progress);
            setScanTelemetry((prev) => ({
              scannedFiles: ev.scannedFiles ?? prev.scannedFiles,
              scannedBytes: ev.scannedBytes ?? prev.scannedBytes,
              completedVolumes: ev.completedVolumes ?? prev.completedVolumes,
              totalVolumes: ev.totalVolumes ?? prev.totalVolumes,
            }));
          },
          (volResult) => {
            setDrives((prev) =>
              prev.map((d) =>
                d.id === volResult.volumeId ? { ...d, root: volResult.root } : d
              )
            );
          }
        );
        showToast(
          `已完成全部 ${targetDrives.length} 个逻辑卷的 NTFS / exFAT / SMB 拓扑扫描`,
          'cyan'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '磁盘扫描失败';
        showToast(msg, 'rose');
      } finally {
        setIsScanning(false);
      }
    },
    [showToast]
  );

  // Auto-discover real Windows volumes and launch concurrent scan inside Tauri desktop runtime
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    void (async () => {
      try {
        const realDrives = await systemApi.listDrives();
        if (cancelled || realDrives.length === 0) return;
        setDrives(realDrives);
        setActiveDriveId('ALL');
        setCurrentNodeId('ALL-ROOT');
        await runScanAll(realDrives);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '盘符枚举失败';
          showToast(msg, 'rose');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [runScanAll, showToast]);

  const handleRescanAll = async () => {
    if (isScanning) return;
    let targetDrives = drives;
    if (isTauriRuntime()) {
      try {
        const refreshed = await systemApi.listDrives();
        if (refreshed.length > 0) {
          setDrives(refreshed);
          targetDrives = refreshed;
        }
      } catch {
        // fallback to current drive list
      }
    }
    await runScanAll(targetDrives);
  };

  // Real Local Folder / Drive Scanner
  const handleRealFolderSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setRealScanStatus(`正在解析 ${files.length} 个真实文件...`);

    const nextLetter = unusedLetters[0] || `L${drives.length}`;
    const { drive, rootFolderName, fileCount, computedSizeGB } =
      await systemApi.mountLocalDirectory(files, nextLetter);

    setDrives((prev) => [...prev, drive]);
    setActiveDriveId(nextLetter);
    setCurrentNodeId(drive.root.id);
    setActiveTab('storage');
    setRealScanStatus(null);
    setShowMountModal(false);
    e.target.value = '';
    showToast(
      `已挂载真实目录「${rootFolderName}」(${fileCount} 项 · ${formatSize(computedSizeGB)})`,
      'emerald'
    );
  };

  const handleAddSimulatedDrive = async () => {
    if (!mountLetter) return;
    const newDrive = await systemApi.mountSimulatedDrive(
      mountLetter,
      mountType,
      Number(mountCapacity)
    );
    setDrives((prev) => [...prev, newDrive]);
    setActiveDriveId(newDrive.id);
    setCurrentNodeId(newDrive.root.id);
    setActiveTab('storage');
    setShowMountModal(false);
    showToast(`已挂载新卷 ${newDrive.label} (${mountType} · ${formatSize(mountCapacity)})`, 'cyan');
  };

  const handleEjectDrive = async (driveId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await systemApi.ejectDrive(driveId);
    setDrives((prev) => prev.filter((d) => d.id !== driveId));
    setStagedItems((prev) => prev.filter((i) => i.driveId !== driveId));
    if (activeDriveId === driveId) {
      setActiveDriveId('ALL');
      setCurrentNodeId('ALL-ROOT');
    }
    showToast(`已安全弹出卷 ${driveId}:\\`, 'amber');
  };

  const stageItem = useCallback(
    (node: FileNode) => {
      if (node.isDriveRoot || node.id === 'ALL-ROOT' || stagedIds.has(node.id)) return;
      const safety = classifyPathSafety(node.fullPath || node.name, node.name, node.isDriveRoot);
      if (safety.level === 'forbidden') {
        showToast(`🔒 已拦截（${safety.badge}）：${safety.reason}`, 'rose');
        return;
      }
      if (isBlockedByShield(safety, beginnerSafeMode)) {
        showToast(
          `🛡️ 新手护盾已拦截（${safety.badge}）：${safety.reason}。如需强制清理请先点击顶部关闭「新手护盾」`,
          'amber'
        );
        return;
      }
      setStagedItems((prev) => [
        ...prev,
        {
          id: node.id,
          driveId: node.driveId || activeDriveId,
          name: node.name,
          fullPath: node.fullPath || node.name,
          sizeGB: node.computedSize,
          category: node.category,
          safetyLevel: safety.level,
          safetyReason: safety.reason,
        },
      ]);
      showToast(
        safety.level === 'caution'
          ? `⚠️ 已暂存高危项 ${node.name}（${safety.badge}），执行清理前需二次确认`
          : `已将 ${node.driveId}:\\ ${node.name} (${formatSize(node.computedSize)}) 送入暂存清理舱`,
        'amber'
      );
    },
    [stagedIds, activeDriveId, beginnerSafeMode, showToast]
  );

  const stageMultiple = (nodes: FileNode[]) => {
    const candidates = nodes.filter((n) => !stagedIds.has(n.id));
    if (!candidates.length) {
      showToast('所选项目已在暂存清理舱中', 'cyan');
      return;
    }
    const allowed: { node: FileNode; safety: ReturnType<typeof classifyPathSafety> }[] = [];
    let blockedCount = 0;
    for (const node of candidates) {
      const safety = classifyPathSafety(node.fullPath || node.name, node.name, node.isDriveRoot);
      if (isBlockedByShield(safety, beginnerSafeMode)) {
        blockedCount += 1;
      } else {
        allowed.push({ node, safety });
      }
    }
    if (!allowed.length) {
      showToast(`🛡️ 新手护盾已拦截全部 ${blockedCount} 项受保护路径`, 'amber');
      return;
    }
    const added = allowed.reduce((s, x) => s + x.node.computedSize, 0);
    setStagedItems((prev) => [
      ...prev,
      ...allowed.map(({ node: n, safety }) => ({
        id: n.id,
        driveId: n.driveId || 'ALL',
        name: n.name,
        fullPath: n.fullPath,
        sizeGB: n.computedSize,
        category: n.category,
        safetyLevel: safety.level,
        safetyReason: safety.reason,
      })),
    ]);
    showToast(
      blockedCount > 0
        ? `已跨盘暂存 ${allowed.length} 项（预计释放 ${formatSize(added)}），已自动跳过 ${blockedCount} 项受保护路径`
        : `已跨盘暂存 ${allowed.length} 项，预计释放 ${formatSize(added)}`,
      'amber'
    );
  };

  const executePurge = async () => {
    if (!stagedItems.length || isPurging) return;
    setIsPurging(true);
    try {
      const { removedIds, freedGB, failed } = await systemApi.purgeItems(stagedItems, false);
      const ids = new Set(removedIds);
      if (ids.size > 0) {
        setDrives((prev) =>
          prev.map((d) => ({ ...d, root: pruneTree(d.root, ids) || d.root }))
        );
        setStagedItems((prev) => prev.filter((item) => !ids.has(item.id)));
      }
      if (failed.length === 0) {
        setPurgeDrawerOpen(false);
        showToast(
          `跨盘清理完成：已移入回收站 ${removedIds.length} 项，释放 ${formatSize(freedGB)} 空间`,
          'emerald'
        );
      } else if (removedIds.length > 0) {
        showToast(
          `已移入回收站 ${removedIds.length} 项，${failed.length} 项被拦截或失败：${failed[0].reason}`,
          'amber'
        );
      } else {
        showToast(`清理被拦截：${failed[0].reason}`, 'rose');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '清理失败';
      showToast(msg, 'rose');
    } finally {
      setIsPurging(false);
    }
  };

  const resetMockData = async () => {
    if (isScanning) {
      showToast('正在扫描磁盘，请等待本次扫描完成后再重置', 'amber');
      return;
    }
    try {
      const { drives: resetDrives, memory } = await systemApi.resetWorkspace();
      setDrives(resetDrives);
      setActiveDriveId('ALL');
      setCurrentNodeId('ALL-ROOT');
      setStagedItems([]);
      setSearchQuery('');
      setCategoryFilter('all');
      setTotalRamGB(memory.totalRamGB);
      setWiredGB(memory.wiredGB);
      setCompressedGB(memory.compressedGB);
      setProcesses(memory.processes);
      setRamHistory(memory.history.slice(-60));

      if (isTauriRuntime()) {
        showToast('已重置工作区并清空暂存舱，正在重新扫描全部磁盘...', 'cyan');
        await runScanAll(resetDrives);
      } else {
        showToast('已重置全部 6 个工作站盘符与 64 GB 内存数据', 'cyan');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '重置数据失败';
      showToast(msg, 'rose');
    }
  };

  const handleSmartTrim = useCallback(async () => {
    if (isTrimming) return;
    setIsTrimming(true);
    try {
      const result = await systemApi.trimWorkingSet(processesRef.current, compressedGB);
      if (result.snapshot) {
        applyMemorySnapshot(result.snapshot);
        setRamHistory((h) =>
          [
            ...h,
            { totalPct: result.snapshot!.usedPct, standbyPct: result.snapshot!.standbyPct },
          ].slice(-60)
        );
      } else {
        setProcesses(result.processes);
        setCompressedGB(result.nextCompressedGB);
      }
      const freedLabel =
        result.freedBytes !== undefined
          ? formatSize(result.freedBytes / (1024 * 1024 * 1024))
          : `${result.freedGB.toFixed(2)} GB`;
      const procSuffix =
        result.trimmedProcesses !== undefined
          ? `（整理 ${result.trimmedProcesses} 个进程，0 个应用被关闭）`
          : '（0 个应用被关闭）';
      showToast(`已无损释放 ${freedLabel} 物理内存${procSuffix}`, 'emerald');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '内存瘦身失败';
      showToast(msg, 'rose');
    } finally {
      setIsTrimming(false);
    }
  }, [isTrimming, compressedGB, applyMemorySnapshot, showToast]);

  // Auto-Guard Daemon: triggers Working Set trim when RAM exceeds threshold (60s cooldown)
  useEffect(() => {
    if (!autoGuard || isTrimming) return;
    if (ramStats.usedPct > guardThreshold) {
      const now = Date.now();
      if (now - lastAutoTrimAt.current >= 60_000) {
        lastAutoTrimAt.current = now;
        void handleSmartTrim();
      }
    }
  }, [autoGuard, guardThreshold, isTrimming, ramStats.usedPct, handleSmartTrim]);

  const handleDropOnDock = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverDock(false);
    const nodeId = e.dataTransfer.getData('text/plain');
    if (!nodeId) return;
    const found = findNodeById(allDrivesMetaRoot, nodeId);
    if (found) stageItem(found);
  };

  const copyPath = (path: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(path).catch(() => {});
    }
    showToast(`已复制路径：${path}`, 'cyan');
  };

  return (
    <div className="min-h-screen bg-[#000000] text-zinc-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200 overflow-hidden">
      {/* Hidden real directory input */}
      <input
        ref={dirInputRef}
        type="file"
        multiple
        onChange={handleRealFolderSelected}
        className="hidden"
      />

      <TitleBar
        activeTab={activeTab}
        isScanning={isScanning}
        beginnerSafeMode={beginnerSafeMode}
        onSelectTab={setActiveTab}
        onRescanAll={handleRescanAll}
        onToggleBeginnerSafeMode={handleToggleBeginnerSafeMode}
        onOpenMountModal={() => setShowMountModal(true)}
        onOpenMiniHud={() => {
          if (isTauriRuntime()) {
            void toggleNativeMiniHud();
          } else {
            setShowMiniHud(true);
          }
        }}
      />

      <ScanProgressBanner
        isScanning={isScanning}
        scanProgress={scanProgress}
        scannedFiles={scanTelemetry.scannedFiles}
        scannedBytes={scanTelemetry.scannedBytes}
        completedVolumes={scanTelemetry.completedVolumes}
        totalVolumes={scanTelemetry.totalVolumes || drives.length}
        drives={drives}
      />

      <DriveSelectorStrip
        computedDrives={computedDrives}
        activeDriveId={activeDriveId}
        allDrivesUsedGB={allDrivesMetaRoot.computedSize}
        totalAllCapacityGB={totalAllCapacityGB}
        onSelectDrive={selectDrive}
        onEjectDrive={handleEjectDrive}
      />

      <main className="flex-1 overflow-y-auto px-4 lg:px-5 py-4 pb-20">
        <div className="max-w-[1600px] mx-auto">
          {activeTab === 'storage' && (
            <StorageLensView
              activeDriveObj={activeDriveObj}
              computedDrivesCount={computedDrives.length}
              allDrivesUsedGB={allDrivesMetaRoot.computedSize}
              totalAllCapacityGB={totalAllCapacityGB}
              driveTotalsMap={driveTotalsMap}
              vizMode={vizMode}
              depthSetting={depthSetting}
              searchQuery={searchQuery}
              minSizeGB={minSizeGB}
              categoryFilter={categoryFilter}
              currentRoot={currentRoot}
              breadcrumbs={breadcrumbs}
              hoveredNodeId={hoveredNodeId}
              hoveredAncestors={hoveredAncestors}
              stagedIds={stagedIds}
              beginnerSafeMode={beginnerSafeMode}
              onChangeVizMode={setVizMode}
              onChangeDepth={setDepthSetting}
              onChangeSearch={setSearchQuery}
              onChangeCategory={setCategoryFilter}
              onHoverChange={setHoveredNodeId}
              onDrillDown={handleDrillDown}
              onNavigateUp={handleNavigateUp}
              onStageItem={stageItem}
              onContextMenu={(e, node) =>
                setContextMenu({
                  x: Math.min(e.clientX, window.innerWidth - 190),
                  y: Math.min(e.clientY, window.innerHeight - 135),
                  node,
                })
              }
            />
          )}

          {activeTab === 'memory' && (
            <MemoryCoreView
              totalRamGB={totalRamGB}
              ramStats={ramStats}
              ramHistory={ramHistory}
              processes={processes}
              isTrimming={isTrimming}
              expandedProcId={expandedProcId}
              autoGuard={autoGuard}
              guardThreshold={guardThreshold}
              onSmartTrim={handleSmartTrim}
              onToggleExpandProc={(id) =>
                setExpandedProcId((prev) => (prev === id ? null : id))
              }
              onToggleAutoGuard={() => setAutoGuard((prev) => !prev)}
              onChangeGuardThreshold={setGuardThreshold}
            />
          )}

          {activeTab === 'blackholes' && (
            <BlackholesView
              computedDrives={computedDrives}
              blackholeGroups={blackholeGroups}
              blackholeDriveFilter={blackholeDriveFilter}
              stagedIds={stagedIds}
              onChangeDriveFilter={setBlackholeDriveFilter}
              onStageItem={stageItem}
              onStageMultiple={stageMultiple}
            />
          )}
        </div>
      </main>

      <MountDriveModal
        open={showMountModal}
        unusedLetters={unusedLetters}
        mountLetter={mountLetter}
        mountType={mountType}
        mountCapacity={mountCapacity}
        realScanStatus={realScanStatus}
        dirInputRef={dirInputRef}
        onClose={() => setShowMountModal(false)}
        onChangeMountLetter={setMountLetter}
        onChangeMountType={setMountType}
        onChangeMountCapacity={setMountCapacity}
        onAddSimulatedDrive={handleAddSimulatedDrive}
      />

      <ContextMenu
        contextMenu={contextMenu}
        beginnerSafeMode={beginnerSafeMode}
        onDrillDown={handleDrillDown}
        onStageItem={stageItem}
        onCopyPath={copyPath}
        onClose={() => setContextMenu(null)}
      />

      <StatusFooterDock
        totalRamGB={totalRamGB}
        ramStats={ramStats}
        isTrimming={isTrimming}
        isScanning={isScanning}
        stagedItems={stagedItems}
        totalStagedGB={totalStagedGB}
        isDragOverDock={isDragOverDock}
        onOpenMemoryTab={() => setActiveTab('memory')}
        onSmartTrim={handleSmartTrim}
        onResetMockData={resetMockData}
        onTogglePurgeDrawer={() => setPurgeDrawerOpen((o) => !o)}
        onDragOverDock={(e) => {
          e.preventDefault();
          setIsDragOverDock(true);
        }}
        onDragLeaveDock={() => setIsDragOverDock(false)}
        onDropOnDock={handleDropOnDock}
      />

      <PurgeDockDrawer
        open={purgeDrawerOpen}
        stagedItems={stagedItems}
        totalStagedGB={totalStagedGB}
        isPurging={isPurging}
        onClose={() => setPurgeDrawerOpen(false)}
        onRemoveItem={(id) => setStagedItems((p) => p.filter((x) => x.id !== id))}
        onClearAll={() => setStagedItems([])}
        onExecutePurge={executePurge}
      />

      <MiniHudModal
        open={showMiniHud}
        totalRamGB={totalRamGB}
        computedDrives={computedDrives}
        ramStats={ramStats}
        processes={processes}
        isTrimming={isTrimming}
        onClose={() => setShowMiniHud(false)}
        onSelectDrive={selectDrive}
        onSelectTab={setActiveTab}
        onSmartTrim={handleSmartTrim}
      />

      <ToastBanner toast={toast} />
    </div>
  );
}
