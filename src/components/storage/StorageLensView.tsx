import type React from 'react';
import type {
  CategoryKey,
  ComputedDriveVolume,
  DepthSetting,
  FileNode,
  VizMode,
} from '../../types';
import { NestedTreemapViewport } from './NestedTreemapViewport';
import { StorageSidebar } from './StorageSidebar';
import { StorageToolbar } from './StorageToolbar';
import { SunburstChart } from './SunburstChart';

interface StorageLensViewProps {
  activeDriveObj: ComputedDriveVolume | null;
  computedDrivesCount: number;
  allDrivesUsedGB: number;
  totalAllCapacityGB: number;
  driveTotalsMap: Record<string, number>;
  vizMode: VizMode;
  depthSetting: DepthSetting;
  searchQuery: string;
  minSizeGB: number;
  categoryFilter: CategoryKey | 'all';
  currentRoot: FileNode;
  breadcrumbs: FileNode[];
  hoveredNodeId: string | null;
  hoveredAncestors: Set<string>;
  stagedIds: Set<string>;
  beginnerSafeMode: boolean;
  onChangeVizMode: (mode: VizMode) => void;
  onChangeDepth: (depth: DepthSetting) => void;
  onChangeSearch: (query: string) => void;
  onChangeCategory: (category: CategoryKey | 'all') => void;
  onHoverChange: (nodeId: string | null) => void;
  onDrillDown: (node: FileNode) => void;
  onNavigateUp: () => void;
  onStageItem: (node: FileNode) => void;
  onContextMenu: (e: React.MouseEvent, node: FileNode) => void;
}

export function StorageLensView({
  activeDriveObj,
  computedDrivesCount,
  allDrivesUsedGB,
  totalAllCapacityGB,
  driveTotalsMap,
  vizMode,
  depthSetting,
  searchQuery,
  minSizeGB,
  categoryFilter,
  currentRoot,
  breadcrumbs,
  hoveredNodeId,
  hoveredAncestors,
  stagedIds,
  beginnerSafeMode,
  onChangeVizMode,
  onChangeDepth,
  onChangeSearch,
  onChangeCategory,
  onHoverChange,
  onDrillDown,
  onNavigateUp,
  onStageItem,
  onContextMenu,
}: StorageLensViewProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <StorageSidebar
        activeDriveObj={activeDriveObj}
        computedDrivesCount={computedDrivesCount}
        allDrivesUsedGB={allDrivesUsedGB}
        totalAllCapacityGB={totalAllCapacityGB}
        vizMode={vizMode}
        currentRoot={currentRoot}
        hoveredAncestors={hoveredAncestors}
        stagedIds={stagedIds}
        onChangeVizMode={onChangeVizMode}
        onHoverNode={onHoverChange}
        onDrillDown={onDrillDown}
        onStageItem={onStageItem}
      />

      <section className="lg:col-span-9 flex flex-col gap-3">
        <StorageToolbar
          breadcrumbs={breadcrumbs}
          vizMode={vizMode}
          depthSetting={depthSetting}
          searchQuery={searchQuery}
          categoryFilter={categoryFilter}
          onNavigateUp={onNavigateUp}
          onDrillDown={onDrillDown}
          onChangeDepth={onChangeDepth}
          onChangeSearch={onChangeSearch}
          onChangeCategory={onChangeCategory}
        />

        {vizMode === 'treemap' ? (
          <NestedTreemapViewport
            rootNode={currentRoot}
            viewTotalGB={currentRoot.computedSize}
            driveTotalsMap={driveTotalsMap}
            depthSetting={depthSetting}
            hoveredNodeId={hoveredNodeId}
            hoveredAncestors={hoveredAncestors}
            stagedIds={stagedIds}
            beginnerSafeMode={beginnerSafeMode}
            searchQuery={searchQuery}
            minSizeGB={minSizeGB}
            categoryFilter={categoryFilter}
            onHoverChange={onHoverChange}
            onDrillDown={onDrillDown}
            onStageItem={onStageItem}
            onContextMenu={onContextMenu}
          />
        ) : (
          <SunburstChart
            rootNode={currentRoot}
            onDrillDown={onDrillDown}
            onNavigateUp={onNavigateUp}
            canGoUp={breadcrumbs.length > 1}
            stagedIds={stagedIds}
          />
        )}
      </section>
    </div>
  );
}
