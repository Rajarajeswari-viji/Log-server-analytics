import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Trash2, FileText, ChevronRight, AlertTriangle } from 'lucide-react';
import { listJobs, deleteJob } from '@/lib/api';
import { formatNumber, formatBytes, formatDuration, formatDate } from '@/lib/format';
import { EmptyState, Skeletons } from '@/components/ui';

export default function HistoryPage() {
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState(null);

  const load = () =>
    listJobs()
      .then(({ jobs }) => setJobs(jobs))
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  const onDelete = async (id) => {
    await deleteJob(id);
    load();
  };

  if (error) {
    return (
      <EmptyState icon={AlertTriangle} title="Could not load job history" description={error} />
    );
  }

  if (!jobs) return <Skeletons count={5} className="h-16" />;

  if (jobs.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No analyses yet"
        description="Upload a web server log or load the sample dataset — every analysis is saved here so you can revisit its dashboard later."
      >
        <Link to="/" className="btn-primary">Upload a log file</Link>
      </EmptyState>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-100">Job history</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {jobs.length} analysis{jobs.length === 1 ? '' : 's'}, newest first. Results are stored as JSON on disk.
        </p>
      </div>

      <ul className="space-y-3">
        {jobs.map((job) => (
          <li key={job.id} className="card p-4 flex flex-wrap items-center gap-4 hover:border-slate-600 transition-colors animate-slide-up">
            <span className="grid place-items-center w-10 h-10 rounded-lg bg-surface-overlay text-sky-400 shrink-0">
              <FileText size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-200 font-mono text-sm truncate">{job.fileName}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {formatDate(job.createdAt)} · {formatBytes(job.fileSize)} · {formatDuration(job.durationMs)}
                {job.kpis && (
                  <> · {formatNumber(job.kpis.totalRequests)} requests · {formatNumber(job.kpis.uniqueIps)} IPs</>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn-danger !px-2.5 !py-1.5" onClick={() => onDelete(job.id)} title="Delete job">
                <Trash2 size={14} />
              </button>
              <Link to={`/jobs/${job.id}`} className="btn-primary !px-3 !py-1.5">
                Dashboard
                <ChevronRight size={14} />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
