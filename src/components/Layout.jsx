import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Network, Upload, LayoutDashboard, History } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Upload', icon: Upload, end: true },
  { to: '/inspector', label: 'Inspector', icon: Network },
  { to: '/history', label: 'History', icon: History },
];

export default function Layout({ children }) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b border-surface-border bg-surface/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-14 flex items-center gap-6">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 font-semibold text-slate-100 tracking-tight"
          >
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-sky-600/20 border border-sky-600/40">
              <Network className="w-4.5 h-4.5 text-sky-400" size={18} />
            </span>
            LogMR
            <span className="hidden sm:inline text-xs font-normal text-slate-500 border-l border-surface-border pl-3">
              Web Server Log Analytics using MapReduce
            </span>
          </button>
          <nav className="ml-auto flex items-center gap-1">
            {tabs.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    isActive
                      ? 'bg-surface-overlay text-slate-100'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-surface-overlay/60'
                  }`
                }
              >
                <Icon size={15} />
                <span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
            <Link
              to="/history"
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-slate-400 hover:text-slate-200 hover:bg-surface-overlay/60"
            >
              <LayoutDashboard size={15} />
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 animate-fade-in">
        {children}
      </main>
      <footer className="border-t border-surface-border py-4 text-center text-xs text-slate-600">
        LogMR — Map (splits) → Combine → Shuffle (hash partition) → Reduce, in plain Node.js
      </footer>
    </div>
  );
}
