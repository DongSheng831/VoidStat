import type {
  CategoryKey,
  DriveVolume,
  FileNode,
  RawFileNode,
  SimulatedDriveType,
} from '../types';
import { inferCategoryFromName } from './format';

type FileWithRelativePath = File & { webkitRelativePath?: string };

export function computeTree(
  node: RawFileNode,
  driveId: string,
  parentPath: string[] = []
): FileNode {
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
      children: undefined,
      driveId,
      fullPath,
      computedSize: node.sizeGB || 0,
      itemCount: 1,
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
    itemCount,
  };
}

export function pruneTree(
  node: RawFileNode,
  deletedIds: Set<string>
): RawFileNode | null {
  if (deletedIds.has(node.id)) return null;
  if (!node.children) return node;
  return {
    ...node,
    children: node.children
      .map((c) => pruneTree(c, deletedIds))
      .filter((c): c is RawFileNode => c !== null),
  };
}

export function findNodeById(
  node: FileNode | null | undefined,
  id: string
): FileNode | null {
  if (!node) return null;
  if (node.id === id) return node;
  if (!node.children) return null;
  for (const child of node.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export function getAncestorIds(
  root: FileNode | null | undefined,
  targetId: string | null,
  trail: string[] = []
): string[] | null {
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

export function getBreadcrumbPath(
  root: FileNode,
  targetId: string,
  trail: FileNode[] = []
): FileNode[] | null {
  const nextTrail = [...trail, root];
  if (root.id === targetId) return nextTrail;
  if (!root.children) return null;
  for (const child of root.children) {
    const res = getBreadcrumbPath(child, targetId, nextTrail);
    if (res) return res;
  }
  return null;
}

export function collectCleanableItems(
  node: FileNode,
  acc: FileNode[] = []
): FileNode[] {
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

export function subtreeMatchesFilters(
  node: FileNode,
  queryLower: string,
  minSizeGB: number,
  categoryFilter: CategoryKey | 'all'
): boolean {
  const selfNameMatch =
    !queryLower ||
    node.name.toLowerCase().includes(queryLower) ||
    (Boolean(node.fullPath) && node.fullPath.toLowerCase().includes(queryLower));
  const selfSizeMatch = node.computedSize >= minSizeGB;
  const selfCatMatch = categoryFilter === 'all' || node.category === categoryFilter;

  if (node.type === 'file' || !node.children || node.children.length === 0) {
    return selfNameMatch && selfSizeMatch && selfCatMatch;
  }
  if (selfNameMatch && selfSizeMatch && selfCatMatch && !queryLower && categoryFilter === 'all') {
    return true;
  }
  return node.children.some((c) =>
    subtreeMatchesFilters(c, queryLower, minSizeGB, categoryFilter)
  );
}

export function buildTreeFromFileList(
  fileList: FileList,
  driveId: string
): { root: RawFileNode; rootFolderName: string; fileCount: number } {
  const files = Array.from(fileList || []) as FileWithRelativePath[];
  const firstRel = files[0]?.webkitRelativePath || 'LocalFolder';
  const rootFolderName = firstRel.split('/')[0] || 'LocalFolder';

  const root: RawFileNode = {
    id: `${driveId}-root`,
    name: `${rootFolderName}\\`,
    type: 'folder',
    category: 'code',
    children: [],
  };

  let idSeq = 1;
  const maxFiles = Math.min(files.length, 4500);

  for (let i = 0; i < maxFiles; i++) {
    const file = files[i];
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split('/').filter(Boolean);
    const subParts = parts.length > 1 ? parts.slice(1) : parts;
    let current = root;

    for (let j = 0; j < subParts.length; j++) {
      const part = subParts[j];
      const isLeaf = j === subParts.length - 1;
      if (!current.children) {
        current.children = [];
      }
      if (isLeaf) {
        const sizeGB = Math.max(file.size / (1024 * 1024 * 1024), 0.000001);
        current.children.push({
          id: `${driveId}-f-${idSeq++}`,
          name: part,
          type: 'file',
          sizeGB,
          category: inferCategoryFromName(part, sizeGB),
        });
      } else {
        let existing = current.children.find(
          (c) => c.type === 'folder' && c.name === part
        );
        if (!existing) {
          existing = {
            id: `${driveId}-d-${idSeq++}`,
            name: part,
            type: 'folder',
            category: inferCategoryFromName(part, 0),
            children: [],
          };
          current.children.push(existing);
        }
        current = existing;
      }
    }
  }

  return { root, rootFolderName, fileCount: files.length };
}

export function createSimulatedDrive(
  letter: string,
  driveType: SimulatedDriveType,
  capacityGB: number
): DriveVolume {
  const id = letter.toUpperCase();
  const baseUsed = capacityGB * (0.48 + Math.random() * 0.32);
  const hardwareMap: Record<SimulatedDriveType, string> = {
    NVMe: 'NVMe Gen4 · NTFS',
    'SATA SSD': 'SATA III SSD · NTFS',
    HDD: 'SATA 7200RPM · NTFS',
    USB: 'USB 3.2 Gen2 · exFAT',
    NAS: 'SMB 10GbE · Network',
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
            {
              id: `${id.toLowerCase()}-m1`,
              name: '4K_Projects_Master.mov',
              type: 'file',
              sizeGB: Number((baseUsed * 0.28).toFixed(2)),
              category: 'ai',
            },
            {
              id: `${id.toLowerCase()}-m2`,
              name: 'AI_Weights_Pack.safetensors',
              type: 'file',
              sizeGB: Number((baseUsed * 0.16).toFixed(2)),
              category: 'ai',
            },
          ],
        },
        {
          id: `${id.toLowerCase()}-apps`,
          name: 'Applications_Games',
          type: 'folder',
          category: 'game',
          children: [
            {
              id: `${id.toLowerCase()}-a1`,
              name: 'GameLibrary_Main.pak',
              type: 'file',
              sizeGB: Number((baseUsed * 0.24).toFixed(2)),
              category: 'game',
            },
            {
              id: `${id.toLowerCase()}-a2`,
              name: 'Sandbox_Tools',
              type: 'file',
              sizeGB: Number((baseUsed * 0.10).toFixed(2)),
              category: 'game',
            },
          ],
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
            {
              id: `${id.toLowerCase()}-c1`,
              name: 'build_artifacts.cache',
              type: 'file',
              sizeGB: Number((baseUsed * 0.12).toFixed(2)),
              category: 'cache',
            },
          ],
        },
        {
          id: `${id.toLowerCase()}-arch`,
          name: 'Archives_Backups',
          type: 'folder',
          category: 'code',
          children: [
            {
              id: `${id.toLowerCase()}-ar1`,
              name: 'Snapshot_2026.7z',
              type: 'file',
              sizeGB: Number((baseUsed * 0.10).toFixed(2)),
              category: 'code',
            },
          ],
        },
      ],
    },
  };
}
