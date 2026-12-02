import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from 'recharts';
import { Network, AlertTriangle, Cpu, Shuffle, Split, Layers } from 'lucide-react';
import { getJob, listJobs } from '@/lib/api';
import { formatNumber, formatDuration, CHART_COLORS } from '@/lib/format';
import { ChartCard, KpiCard, EmptyState, Skeletons } from '@/components/ui';

const tooltipStyle = {
  backgroundColor: '#1c2128',
  border: '1px solid #30363d',
  borderRadius: '8px',
  fontSize: 12,
  color: '#e2e8f0',
};

function FlowArrow({ label }) {
  return (
    <div className="flex flex-col items-center gap-1 py-4">
      <div className="h-px w-8 md:w-14 bg-gradient-to-r from-sky-600/60 to-emerald-600/60" />
      <span className="text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
    </div>
  );
}

function PhaseBadge({ icon: Icon, title, children }) {
  return (
    <div className="card p-4 flex-1 min-w-[160px] animate-slide-up">
      <div className="flex items-center gap-2 mb-1.5 text-sky-400">
        <Icon size={15} />
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</span>
      </div>
      {children}
    </div>
  );
}

export default function InspectorPage() {
  const [params] = useSearchParams();
  const [jobs, setJobs] = useState(null);
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);

  // Default to the latest job when no ?job= param is given.
  useEffect(() => {
    listJobs()
      .then(({ jobs }) => {
        setJobs(jobs);
        const wanted = params.get('job') || jobs[0]?.id;
        if (wanted) return getJob(wanted).then(setJob);
        throw new Error('no jobs');
      })
      .catch((e) => setError(e.message === 'no jobs' ? null : e.message));
  }, [params]);

  const metrics = job?.allMetrics || [];
  const aggregate = useMemo(() => {
    if (!metrics.length) return null;
    return {
      mapTasks: metrics[0].mapTasks,
      reduceTasks: metrics[0].reduceTasks,
      totalMapMs: metrics.reduce((a, m) => a + m.phaseTimesMs.map, 0),
      totalShuffleMs: metrics.reduce((a, m) => a + m.phaseTimesMs.shuffle, 0),
      totalReduceMs: metrics.reduce((a, m) => a + m.phaseTimesMs.reduce, 0),
      pairsEmitted: metrics.reduce((a, m) => a + m.pairsEmitted, 0),
      pairsAfterCombiner: metrics.reduce((a, m) => a + m.pairsAfterCombiner, 0),
      partitionSizes: metrics[0].partitionSizes,
      inputLines: metrics[0].inputLines,
      throughput: Math.max(...metrics.map((m) => m.throughputLinesPerSec)),
    };
  }, [metrics]);

  const mapTasksChart = useMemo(() => {
    if (!metrics.length) return [];
    // Use the longest-running job (usually the heuristic-heavy one) to show
    // per-task durations; pad/truncate to mapTasks entries.
    const longest = [...metrics].sort((a, b) => b.phaseTimesMs.map - a.phaseTimesMs.map)[0];
    return longest.mapTaskTimesMs.map((ms, i) => ({ name: `M${i}`, ms }));
  }, [metrics]);

  const reduceTasksChart = useMemo(() => {
    if (!metrics.length) return [];
    const longest = [...metrics].sort((a, b) => b.phaseTimesMs.reduce - a.phaseTimesMs.reduce)[0];
    return longest.reduceTaskTimesMs.map((ms, i) => ({ name: `R${i}`, ms }));
  }, [metrics]);

  if (error) {
    return (
      <EmptyState icon={AlertTriangle} title="Could not load the inspector" description={error} />
    );
  }

  if (!jobs) {
    return <Skeletons count={4} className="h-24" />;
  }

  if (!job) {
    return (
      <EmptyState
        icon={Network}
        title="Nothing to inspect yet"
        description="Run your first analysis to see the MapReduce pipeline in action: splits, map tasks, combiner output, shuffle partitions, and reduce tasks."
      >
        <Link to="/" className="btn-primary">Upload a log file</Link>
      </EmptyState>
    );
  }

  const combinerSaved = aggregate.pairsEmitted - aggregate.pairsAfterCombiner;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">MapReduce Inspector</h1>
          <p className="text-xs text-slate-500">
            Pipeline visualization for <span className="font-mono">{job.fileName}</span> — 9 jobs ×{' '}
            {aggregate.mapTasks} map tasks × {aggregate.reduceTasks} reducers
          </p>
        </div>
        <select
          className="input ml-auto"
          value={job.id}
          onChange={(e) => getJob(e.target.value).then(setJob)}
        >
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.fileName} — {new Date(j.createdAt).toLocaleString()}
            </option>
          ))}
        </select>
      </div>

      {/* Pipeline flow diagram */}
      <div className="card p-6">
        <div className="flex flex-col md:flex-row md:items-stretch gap-2">
          <PhaseBadge icon={Split} title="Split">
            <div className="text-2xl font-semibold text-slate-100">{aggregate.mapTasks}</div>
            <div className="text-xs text-slate-500">input splits (~{formatNumber(Math.ceil(aggregate.inputLines / aggregate.mapTasks))} lines each)</div>
          </PhaseBadge>
          <FlowArrow label="map" />
          <PhaseBadge icon={Cpu} title="Map">
            <div className="text-2xl font-semibold text-slate-100">{formatNumber(aggregate.pairsEmitted)}</div>
            <div className="text-xs text-slate-500">pairs emitted ({formatDuration(aggregate.totalMapMs)} total)</div>
          </PhaseBadge>
          <FlowArrow label="combine" />
          <PhaseBadge icon={Layers} title="Combine">
            <div className="text-2xl font-semibold text-emerald-400">−{formatNumber(combinerSaved)}</div>
            <div className="text-xs text-slate-500">pairs saved by pre-aggregation</div>
          </PhaseBadge>
          <FlowArrow label="shuffle" />
          <PhaseBadge icon={Shuffle} title="Shuffle">
            <div className="text-2xl font-semibold text-slate-100">{aggregate.reduceTasks}</div>
            <div className="text-xs text-slate-500">partitions via hash(key) % {aggregate.reduceTasks}</div>
          </PhaseBadge>
          <FlowArrow label="reduce" />
          <PhaseBadge icon={Network} title="Reduce">
            <div className="text-2xl font-semibold text-slate-100">{formatDuration(aggregate.totalReduceMs)}</div>
            <div className="text-xs text-slate-500">total reduce time</div>
          </PhaseBadge>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Input lines" value={formatNumber(aggregate.inputLines)} icon={Split} />
        <KpiCard
          label="Combiner reduction"
          value={aggregate.pairsEmitted ? `${Math.round((combinerSaved / aggregate.pairsEmitted) * 100)}%` : '0%'}
          sub={`${formatNumber(aggregate.pairsEmitted)} → ${formatNumber(aggregate.pairsAfterCombiner)} pairs`}
          icon={Layers}
          accent="text-emerald-400"
        />
        <KpiCard label="Map time (all jobs)" value={formatDuration(aggregate.totalMapMs)} icon={Cpu} accent="text-blue-400" />
        <KpiCard label="Best throughput" value={`${formatNumber(aggregate.throughput)} lines/s`} icon={Network} accent="text-amber-400" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <ChartCard title="Map task durations" subtitle="Time spent per map task (longest job, ms)">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={mapTasksChart}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} ms`, null]} />
              <Bar dataKey="ms" radius={[4, 4, 0, 0]}>
                {mapTasksChart.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Reduce task durations" subtitle="Time spent per reducer (longest job, ms)">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={reduceTasksChart}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} ms`, null]} />
              <Bar dataKey="ms" fill="#22c55e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Shuffle partition sizes"
          subtitle={`Distinct keys per partition, across all ${metrics.length} jobs (hash(key) % ${aggregate.reduceTasks})`}
          className="lg:col-span-2"
        >
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={aggregate.partitionSizes.map((size, i) => ({ name: `P${i}`, size }))}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="size" name="Distinct keys" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Per-job metrics table */}
      <ChartCard title="Per-job MapReduce metrics" subtitle="Every analytics job in this analysis, with phase timings">
        <div className="overflow-x-auto -mx-5 -mb-5">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-surface-border text-left">
                {['Job', 'Map tasks', 'Pairs emitted', 'After combiner', 'Map (ms)', 'Shuffle (ms)', 'Reduce (ms)', 'Lines/s'].map((h) => (
                  <th key={h} className="th">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => (
                <tr key={m.name} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-overlay/50">
                  <td className="td font-mono text-xs">{m.name}</td>
                  <td className="td tabular-nums">{m.mapTasks}</td>
                  <td className="td tabular-nums">{formatNumber(m.pairsEmitted)}</td>
                  <td className="td tabular-nums">{formatNumber(m.pairsAfterCombiner)}</td>
                  <td className="td tabular-nums">{m.phaseTimesMs.map}</td>
                  <td className="td tabular-nums">{m.phaseTimesMs.shuffle}</td>
                  <td className="td tabular-nums">{m.phaseTimesMs.reduce}</td>
                  <td className="td tabular-nums">{formatNumber(m.throughputLinesPerSec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}
