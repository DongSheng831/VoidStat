export type CategoryKey = 'ai' | 'cache' | 'game' | 'code' | 'system';

export interface CategoryMeta {
  label: string;
  en: string;
  color: string;
  bgTint: string;
  borderTint: string;
  text: string;
  dot: string;
}

export type DriveType = 'NVMe' | 'SATA SSD' | 'HDD' | 'USB' | 'NAS' | 'REAL';
export type SimulatedDriveType = Exclude<DriveType, 'REAL'>;

export interface DriveTypeBadge {
  label: string;
  cls: string;
}

export type BlackholeGroupId = 'dev' | 'ai' | 'chat' | 'game' | 'system';

export type FileNodeType = 'folder' | 'file';

export interface RawFileNode {
  id: string;
  name: string;
  type: FileNodeType;
  category: CategoryKey;
  sizeGB?: number;
  cleanable?: boolean;
  blackholeGroup?: BlackholeGroupId;
  cleanReason?: string;
  children?: RawFileNode[];
}

export interface FileNode {
  id: string;
  name: string;
  type: FileNodeType;
  category: CategoryKey;
  driveId?: string;
  fullPath: string;
  sizeGB?: number;
  computedSize: number;
  itemCount: number;
  isDriveRoot?: boolean;
  driveTitle?: string;
  driveType?: DriveType;
  cleanable?: boolean;
  blackholeGroup?: BlackholeGroupId;
  cleanReason?: string;
  children?: FileNode[];
}

export interface DriveVolume {
  id: string;
  label: string;
  name: string;
  hardware: string;
  driveType: DriveType;
  capacityGB: number;
  removable: boolean;
  root: RawFileNode;
}

export interface ComputedDriveVolume extends Omit<DriveVolume, 'root'> {
  root: FileNode;
}

export interface StagedItem {
  id: string;
  driveId: string;
  name: string;
  fullPath: string;
  sizeGB: number;
  category: CategoryKey;
  safetyLevel?: 'forbidden' | 'caution' | 'safe';
  safetyReason?: string;
}

export interface BlackholeGroup {
  id: BlackholeGroupId;
  title: string;
  en: string;
  items: FileNode[];
}

export interface TreemapRect {
  node: FileNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type DepthSetting = '1' | '2' | '3' | '4' | 'auto';
export type VizMode = 'treemap' | 'sunburst';
export type ActiveTab = 'storage' | 'memory' | 'blackholes';

export interface ContextMenuState {
  x: number;
  y: number;
  node: FileNode;
}

export type ToastTone = 'emerald' | 'rose' | 'amber' | 'cyan';

export interface ToastState {
  message: string;
  tone: ToastTone;
}

export interface ScanProgressEvent {
  volumeId?: string;
  rootPath?: string;
  scannedFiles?: number;
  scannedBytes?: number;
  completedVolumes?: number;
  totalVolumes?: number;
  progress: number;
  done: boolean;
}

export interface VolumeInfo {
  id: string;
  label: string;
  name: string;
  fileSystem: string;
  mediaType: 'SSD' | 'HDD' | 'Removable' | 'Network' | 'Unknown' | string;
  hardware: string;
  driveType: DriveType;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  capacityGB: number;
  usedGB: number;
  removable: boolean;
  mountPoint: string;
}

export interface ScanVolumeResult {
  volumeId: string;
  rootPath: string;
  scannedFiles: number;
  scannedBytes: number;
  root: RawFileNode;
}

export interface PurgeFailure {
  path: string;
  reason: string;
}

export interface PurgeItemsBackendResult {
  deletedPaths: string[];
  failed: PurgeFailure[];
  freedBytes: number;
  permanent: boolean;
}
