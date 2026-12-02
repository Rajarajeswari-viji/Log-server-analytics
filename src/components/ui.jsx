// Small shared UI primitives: KPI card, skeleton, empty state, sortable table.

export function KpiCard({ label, value, sub, icon: Icon, accent = 'text-sky-400' }) {
  return (
    <div className="card p-4 flex items-start gap-3 animate-slide-up">
      {Icon && (
        <span className={`grid place-items-center w-9 h-9 rounded-lg bg-surface-overlay ${accent}`}>
          <Icon size={17} />
        </span>
      )}
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
        <div className="kpi-value truncate">{value}</div>
        {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} />;
}

export function Skeletons({ count = 4, className = 'h-20' }) {
  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={`${className} w-full`} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, children }) {
  return (
    <div className="card flex flex-col items-center justify-center text-center py-16 px-6 animate-fade-in">
      {Icon && (
        <span className="grid place-items-center w-14 h-14 rounded-2xl bg-surface-overlay text-slate-500 mb-4">
          <Icon size={26} />
        </span>
      )}
      <h2 className="text-lg font-medium text-slate-200">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-500 max-w-sm">{description}</p>}
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

export function ChartCard({ title, subtitle, children, actions, className = '' }) {
  return (
    <section className={`card p-5 animate-slide-up ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="font-medium text-slate-200">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
