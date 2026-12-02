import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';

/**
 * Sortable + searchable data table.
 * columns: [{ key, label, sortable?, align?, render?(row) }]
 * data: array of row objects (pre-shaped by the caller)
 */
export default function DataTable({ columns, data, searchKeys = [], initialSort = null, maxRows }) {
  const [sort, setSort] = useState(initialSort); // { key, dir: 'asc'|'desc' }
  const [query, setQuery] = useState('');

  const searched = useMemo(() => {
    if (!query.trim()) return data;
    const q = query.toLowerCase();
    return data.filter((row) =>
      searchKeys.some((k) => String(row[k] ?? '').toLowerCase().includes(q))
    );
  }, [data, query, searchKeys]);

  const sorted = useMemo(() => {
    if (!sort) return searched;
    const { key, dir } = sort;
    const mult = dir === 'asc' ? 1 : -1;
    return [...searched].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * mult;
      return String(av ?? '').localeCompare(String(bv ?? '')) * mult;
    });
  }, [searched, sort]);

  const rows = maxRows ? sorted.slice(0, maxRows) : sorted;

  const toggleSort = (col) => {
    setSort((prev) =>
      prev && prev.key === col.key
        ? { key: col.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: 'desc' }
    );
  };

  return (
    <div>
      {searchKeys.length > 0 && (
        <div className="relative mb-3 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="input w-full pl-8"
          />
        </div>
      )}
      <div className="overflow-x-auto -mx-5 -mb-5">
        <table className="w-full min-w-[420px]">
          <thead>
            <tr className="border-b border-surface-border">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`th ${col.align === 'right' ? 'text-right' : ''}`}
                  onClick={col.sortable !== false ? () => toggleSort(col) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {col.sortable !== false && (
                      <ArrowUpDown
                        size={11}
                        className={sort?.key === col.key ? 'text-sky-400' : 'text-slate-600'}
                      />
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td className="td text-slate-500 text-center py-8" colSpan={columns.length}>
                  No matching rows.
                </td>
              </tr>
            )}
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-overlay/50">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`td ${col.align === 'right' ? 'text-right tabular-nums' : ''} ${
                      col.className || ''
                    }`}
                  >
                    {col.render ? col.render(row, i) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {maxRows && sorted.length > maxRows && (
        <p className="text-xs text-slate-500 mt-2">
          Showing {maxRows} of {sorted.length} rows (sorted results).
        </p>
      )}
    </div>
  );
}
