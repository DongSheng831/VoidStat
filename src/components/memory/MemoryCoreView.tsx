import { Activity, ChevronDown, ShieldCheck, Zap } from 'lucide-react';
import { CATEGORY_META, TOTAL_RAM_GB } from '../../constants/palette';
import type { ProcessGroup, RamHistoryPoint, RamStats } from '../../types';
import { MemoryWaveform } from './MemoryWaveform';
import { MiniSparkline } from './MiniSparkline';

interface MemoryCoreViewProps {
  totalRamGB: number;
  ramStats: RamStats;
  ramHistory: RamHistoryPoint[];
  processes: ProcessGroup[];
  isTrimming: boolean;
  expandedProcId: string | null;
  autoGuard: boolean;
  guardThreshold: number;
  onSmartTrim: () => void;
  onToggleExpandProc: (procId: string) => void;
  onToggleAutoGuard: () => void;
  onChangeGuardThreshold: (val: number) => void;
}

export function MemoryCoreView({
  totalRamGB,
  ramStats,
  ramHistory,
  processes,
  isTrimming,
  expandedProcId,
  autoGuard,
  guardThreshold,
  onSmartTrim,
  onToggleExpandProc,
  onToggleAutoGuard,
  onChangeGuardThreshold,
}: MemoryCoreViewProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[#09090B] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">物理内存实时构成</h2>
                <p className="text-[11px] font-mono text-zinc-500">
                  {totalRamGB.toFixed(1)} GB PHYSICAL RAM · REAL-TIME WORKING SET
                </p>
              </div>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-white">
                  {ramStats.used.toFixed(2)}
                </span>
                <span className="text-xs text-zinc-500">
                  / {totalRamGB.toFixed(1)} GB ({ramStats.usedPct.toFixed(1)}%)
                </span>
              </div>
            </div>

            <div className="h-3.5 bg-white/[0.05] rounded-full overflow-hidden flex gap-0.5 p-0.5 border border-white/[0.06]">
              <div
                className="h-full bg-cyan-400 rounded-l-full transition-all duration-500"
                style={{ width: `${(ramStats.active / (totalRamGB || TOTAL_RAM_GB)) * 100}%` }}
              />
              <div
                className="h-full bg-purple-400 transition-all duration-500"
                style={{ width: `${(ramStats.wired / (totalRamGB || TOTAL_RAM_GB)) * 100}%` }}
              />
              <div
                className="h-full bg-rose-400 transition-all duration-500"
                style={{ width: `${(ramStats.compressed / (totalRamGB || TOTAL_RAM_GB)) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 rounded-r-full transition-all duration-500"
                style={{ width: `${(ramStats.standby / (totalRamGB || TOTAL_RAM_GB)) * 100}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
              {[
                { label: '活跃进程', val: ramStats.active, dot: 'bg-cyan-400' },
                { label: '系统内核', val: ramStats.wired, dot: 'bg-purple-400' },
                { label: '压缩内存', val: ramStats.compressed, dot: 'bg-rose-400' },
                { label: '待机缓存', val: ramStats.standby, dot: 'bg-amber-400' },
                { label: '完全空闲', val: ramStats.free, dot: 'bg-emerald-400' },
              ].map((seg) => (
                <div
                  key={seg.label}
                  className="bg-[#050507] border border-white/[0.06] rounded-lg p-2.5"
                >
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
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> 总占用率
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> 待机缓存
                </span>
              </div>
            </div>
            <MemoryWaveform history={ramHistory} />
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-cyan-400 uppercase">
                SMART WORKING SET TRIM
              </span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <h3 className="text-base font-semibold text-white">无损内存瘦身引擎</h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              清理系统待机列表（Standby List）与闲置进程工作集，在
              <strong className="text-zinc-200">不关闭任何软件</strong>
              的前提下瞬间回收物理内存。
            </p>
            <button
              onClick={onSmartTrim}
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
                  onClick={onToggleAutoGuard}
                  className={`w-10 h-5 rounded-full transition-colors relative ${
                    autoGuard ? 'bg-emerald-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                      autoGuard ? 'left-5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-zinc-400">自动触发阈值</span>
                  <span className="font-mono tabular-nums text-cyan-400 font-semibold">
                    RAM &gt; {guardThreshold}%
                  </span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={95}
                  value={guardThreshold}
                  onChange={(e) => onChangeGuardThreshold(Number(e.target.value))}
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
            <p className="text-[11px] font-mono text-zinc-500">
              CLICK ROW TO INSPECT SUB-PROCESSES
            </p>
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
                  onClick={() => onToggleExpandProc(proc.id)}
                  className="px-5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-[220px] flex-1">
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-500 transition-transform ${
                        isExpanded ? 'rotate-180 text-white' : ''
                      }`}
                    />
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
                    <div className="text-sm font-semibold text-white">
                      {proc.activeGB.toFixed(2)} GB
                    </div>
                    <div className="text-[10px] text-amber-400/80">
                      待机 {proc.standbyGB.toFixed(2)} GB
                    </div>
                  </div>
                </div>
                {isExpanded && (
                  <div className="px-12 pb-3 pt-1 bg-[#050507] border-t border-white/[0.04] space-y-1.5">
                    {proc.subs.map((sub) => (
                      <div
                        key={sub.pid}
                        className="flex items-center justify-between text-xs font-mono text-zinc-400 py-1"
                      >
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
  );
}
