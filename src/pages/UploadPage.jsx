import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileText, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { uploadLogFile, analyzeSample } from '@/lib/api';
import { EmptyState } from '@/components/ui';

const STEPS = ['Uploading file', 'Parsing log lines', 'Map phase (8 tasks)', 'Shuffle & partition', 'Reduce phase (4 tasks)'];

export default function UploadPage() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [file, setFile] = useState(null);

  const run = useCallback(
    async (fn) => {
      setBusy(true);
      setError(null);
      // Progress is a friendly approximation: the server runs all jobs in one
      // request, so we advance through the conceptual MapReduce phases.
      setStep(0);
      const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
      try {
        const { jobId } = await fn();
        navigate(`/jobs/${jobId}`);
      } catch (err) {
        setError(err.message || 'Something went wrong.');
      } finally {
        clearInterval(timer);
        setBusy(false);
      }
    },
    [navigate]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files?.[0];
      if (f) {
        setFile(f);
        run(() => uploadLogFile(f));
      }
    },
    [run]
  );

  const onPick = (e) => {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      run(() => uploadLogFile(f));
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-100">Analyze a web server log</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload an Apache/Nginx access log (Common or Combined format, up to 100 MB). It is
          processed with a MapReduce pipeline — map, combine, shuffle, reduce — and you get an
          interactive analytics dashboard.
        </p>
      </div>

      {error && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {busy ? (
        <div className="card p-8 animate-fade-in" data-testid="progress">
          <div className="flex items-center gap-3 mb-6">
            <Loader2 size={18} className="animate-spin text-sky-400" />
            <span className="font-medium text-slate-200">
              {file ? `Analyzing ${file.name}…` : 'Preparing analysis…'}
            </span>
          </div>
          <ol className="space-y-3">
            {STEPS.map((label, i) => (
              <li key={label} className="flex items-center gap-3 text-sm">
                <span
                  className={`grid place-items-center w-5 h-5 rounded-full border text-[10px] ${
                    i < step
                      ? 'bg-emerald-500/20 border-emerald-600/50 text-emerald-400'
                      : i === step
                        ? 'border-sky-600 text-sky-400 animate-pulse'
                        : 'border-surface-border text-slate-600'
                  }`}
                >
                  {i < step ? '✓' : i + 1}
                </span>
                <span className={i <= step ? 'text-slate-300' : 'text-slate-600'}>{label}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6 h-1.5 rounded-full bg-surface-overlay overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-700 ease-out"
              style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            />
          </div>
        </div>
      ) : (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`card flex flex-col items-center justify-center gap-3 py-16 px-6 cursor-pointer text-center transition-all border-dashed ${
              dragging
                ? 'border-sky-500 bg-sky-950/20 scale-[1.01]'
                : 'border-surface-border hover:border-slate-600 hover:bg-surface-overlay/40'
            }`}
          >
            <input ref={inputRef} type="file" accept=".log,.txt,text/plain" className="hidden" onChange={onPick} />
            <span className="grid place-items-center w-14 h-14 rounded-2xl bg-sky-600/15 text-sky-400">
              <UploadCloud size={26} />
            </span>
            <span className="font-medium text-slate-200">Drag & drop your log file here</span>
            <span className="text-sm text-slate-500">or click to browse — .log / .txt, max 100 MB</span>
            {file && (
              <span className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono">
                <FileText size={12} /> {file.name}
              </span>
            )}
          </label>

          <div className="mt-6 flex items-center gap-4">
            <div className="flex-1 border-t border-surface-border" />
            <span className="text-xs text-slate-600">or</span>
            <div className="flex-1 border-t border-surface-border" />
          </div>

          <div className="mt-6">
            <EmptyState
              icon={Sparkles}
              title="No log file at hand?"
              description="Generate a realistic sample log of about 100,000 requests over the last 7 days — including bots, errors, and a few malformed lines — and analyze it instantly."
            >
              <button className="btn-primary" onClick={() => run(() => analyzeSample())}>
                <Sparkles size={15} />
                Load sample data
              </button>
            </EmptyState>
          </div>
        </>
      )}
    </div>
  );
}
