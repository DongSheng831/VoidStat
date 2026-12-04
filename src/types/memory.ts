import type { CategoryKey } from './storage';

export interface SubProcessInfo {
  pid: number;
  name: string;
  memGB: number;
}

export interface ProcessGroup {
  id: string;
  name: string;
  count: number;
  activeGB: number;
  standbyGB: number;
  cpuPct: number;
  category: CategoryKey;
  sparkline: number[];
  subs: SubProcessInfo[];
}

export interface RamHistoryPoint {
  totalPct: number;
  standbyPct: number;
}

export interface RamStats {
  totalBytes?: number;
  usedBytes?: number;
  active: number;
  wired: number;
  compressed: number;
  standby: number;
  free: number;
  used: number;
  usedPct: number;
}

export interface MemorySnapshot {
  totalRamGB: number;
  wiredGB: number;
  compressedGB: number;
  processes: ProcessGroup[];
  history: RamHistoryPoint[];
}

export interface MemorySnapshotResponse {
  totalBytes?: number;
  usedBytes?: number;
  totalRamGB: number;
  usedGB: number;
  activeGB: number;
  wiredGB: number;
  compressedGB: number;
  standbyGB: number;
  freeGB: number;
  usedPct: number;
  standbyPct: number;
  processes: ProcessGroup[];
}

export interface MemoryTickResult {
  processes: ProcessGroup[];
  historyPoint: RamHistoryPoint;
  snapshot?: MemorySnapshotResponse;
}

export interface TrimMemoryResponse {
  freedBytes: number;
  freedGB: number;
  beforeUsedBytes: number;
  afterUsedBytes: number;
  trimmedProcesses: number;
  skippedProcesses: number;
  snapshot: MemorySnapshotResponse;
}

export interface TrimMemoryResult {
  processes: ProcessGroup[];
  nextCompressedGB: number;
  freedGB: number;
  freedBytes?: number;
  trimmedProcesses?: number;
  snapshot?: MemorySnapshotResponse;
}

export interface TrayTrimEventPayload {
  freedBytes: number;
  freedGB: number;
  trimmedProcesses: number;
}
