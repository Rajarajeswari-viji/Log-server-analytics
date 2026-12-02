import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, BarChart, Bar, Legend,
} from 'recharts';
import { Globe, Users, HardDrive, AlertTriangle, FileWarning, ArrowLeft } from 'lucide-react';
import { getJob } from '@/lib/api';
import { formatNumber, formatBytes, formatDuration, STATUS_CLASS_COLORS, CHART_COLORS } from '@/lib/format';
import { KpiCard, ChartCard, Skeletons, EmptyState } from '@/components/ui';
import DataTable from '@/components/DataTable';

const tooltipStyle = {
  backgroundColor: '#1c2128',
  border: '1px solid #30363d',
  borderRadius: '8px',
  fontSize: 12,
  color: '#e2e8f0',
};

function StatusBadge({ code }) {
  const cls =
    code >= 500 ? 'text-red-400 bg-red-950/40 border-red-900/50'
    : code >= 400 ? 'text-amber-400 bg-amber-950/40 border-amber-900/50'
    : code >= 300 ? 'text-blue-400 bg-blue-950/40 border-blue-900/50'
    : 'text-emerald-400 bg-emerald-950/40 border-emerald-900/50';
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-xs font-mono ${cls}`}>{code}</span>;
}

export default function DashboardPage() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    getJob(id)
      .then((j) => alive && setJob(j))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) {
    return (
      <EmptyState icon={AlertTriangle} title="Could not load this job" description={error}>
        <Link className="btn-secondary" to="/history">Back to history</Link>
      </EmptyState>
    );
  }

  if (!job) {
    return (
      <div className="space-y-6">
        <Skeletons />
        <div className="grid lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  const { kpis } = job;
  const hourly = job.trafficPerHour.buckets.map((b) => ({
    time: b.hour.slice(5, 13).replace('T', ' '),
    requests: b.requests,
    mb: Math.round((b.bytes / 1048576) * 100) / 100,
  }));
  const statusPie = job.statusDistribution.byClass.filter((c) => c.count > 0);
  const browsers = job.browserBreakdown.browsers.slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/history" className="btn-secondary !px-2.5 !py-1.5">
          <ArrowLeft size={15} />
        </Link>
        <div>
          <h1 className="text-xl font-semibold text-slate-100 font-mono">{job.fileName}</h1>
          <p className="text-xs text-slate-500">
            {formatBytes(job.fileSize)} · analyzed in {formatDuration(job.durationMs)} ·{' '}
            {kpis.totalLines.toLocaleString()} lines read
          </p>
        </div>
        <Link to={`/inspector?job=${job.id}`} className="btn-primary ml-auto">
          View MapReduce Inspector
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Total requests" value={formatNumber(kpis.totalRequests)} icon={Globe} />
        <KpiCard label="Unique IPs" value={formatNumber(kpis.uniqueIps)} icon={Users} accent="text-emerald-400" />
        <KpiCard label="Total bytes" value={formatBytes(kpis.totalBytes)} icon={HardDrive} accent="text-blue-400" />
        <KpiCard label="Error rate" value={`${kpis.errorRate}%`} sub="4xx + 5xx" icon={AlertTriangle} accent="text-amber-400" />
        <KpiCard label="Malformed lines" value={formatNumber(kpis.malformedLines)} sub="skipped safely" icon={FileWarning} accent="text-red-400" />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <ChartCard title="Requests per hour" subtitle="Requests and megabytes served, per hour bucket (UTC)">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={hourly} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" />
              <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis yAxisId="l" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis yAxisId="r" orientation="right" tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line yAxisId="l" type="monotone" dataKey="requests" name="Requests" stroke="#38bdf8" strokeWidth={2} dot={false} />
              <Line yAxisId="r" type="monotone" dataKey="mb" name="MB" stroke="#22c55e" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Status code distribution" subtitle="Grouped by class — green 2xx, blue 3xx, amber 4xx, red 5xx">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={statusPie}
                dataKey="count"
                nameKey="class"
                innerRadius={60}
                outerRadius={95}
                paddingAngle={2}
              >
                {statusPie.map((entry) => (
                  <Cell key={entry.class} fill={STATUS_CLASS_COLORS[entry.class]} stroke="#0d1117" />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top URLs" subtitle="Most requested paths (query strings stripped)">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={job.topUrls.top.slice(0, 10)} layout="vertical" margin={{ left: 60 }}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis type="category" dataKey="key" width={110} tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Requests" fill="#38bdf8" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Top IPs" subtitle="Clients by number of requests">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={job.topIps.top.slice(0, 10)} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis type="category" dataKey="key" width={110} tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Requests" fill="#22c55e" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Browser breakdown" subtitle="User-Agent families (simple rule-based parsing)">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={browsers} dataKey="value" nameKey="key" outerRadius={95} paddingAngle={1}>
                {browsers.map((entry, i) => (
                  <Cell key={entry.key} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="#0d1117" />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="OS breakdown" subtitle="Operating systems seen in User-Agents">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={job.browserBreakdown.oses} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid stroke="#30363d" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis type="category" dataKey="key" width={90} tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" name="Requests" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Tables */}
      <div className="grid lg:grid-cols-2 gap-6">
        <ChartCard title="404 paths" subtitle="Most requested paths that were not found">
          <DataTable
            columns={[
              { key: 'key', label: 'Path' },
              { key: 'value', label: 'Hits', align: 'right' },
            ]}
            data={job.errorAnalysis.top404}
            searchKeys={['key']}
            maxRows={10}
          />
        </ChartCard>

        <ChartCard title="5xx paths" subtitle="Paths that caused server errors">
          <DataTable
            columns={[
              { key: 'path', label: 'Path' },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge code={Number(r.status.replace('5xx', '5') + '00') || 500} /> },
              { key: 'count', label: 'Hits', align: 'right' },
            ]}
            data={job.errorAnalysis.top5xx}
            searchKeys={['path']}
            maxRows={10}
          />
        </ChartCard>

        <ChartCard title="Suspected bots" subtitle="Bot-like user agents or bursty request rates">
          <DataTable
            columns={[
              { key: 'ip', label: 'IP' },
              { key: 'requests', label: 'Requests', align: 'right' },
              { key: 'peakPerMinute', label: 'Peak/min', align: 'right' },
              { key: 'reason', label: 'Reason' },
            ]}
            data={job.botDetection.suspects}
            searchKeys={['ip', 'reason']}
            maxRows={10}
          />
        </ChartCard>

        <ChartCard title="Referrer domains" subtitle="Top external referrers">
          <DataTable
            columns={[
              { key: 'key', label: 'Domain' },
              { key: 'value', label: 'Referrals', align: 'right' },
            ]}
            data={job.referrerAnalysis.top}
            searchKeys={['key']}
            maxRows={10}
          />
        </ChartCard>
      </div>
    </div>
  );
}
