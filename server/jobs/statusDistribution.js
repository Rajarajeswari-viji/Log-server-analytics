// Job 3: HTTP status distribution - counts per code and per class (2xx..5xx).

import { runAnalyticsJob, sumCombiner, toMap } from './jobUtils.js';

export function statusClass(status) {
  if (status >= 200 && status < 300) return '2xx';
  if (status >= 300 && status < 400) return '3xx';
  if (status >= 400 && status < 500) return '4xx';
  if (status >= 500 && status < 600) return '5xx';
  return '1xx';
}

export async function statusDistribution(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'status-distribution',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit once per status code ("200", 1) and once per class ("4xx", 1)
    mapper: (line, emit) => {
      if (!line.status) return;
      emit(String(line.status), 1);
      emit(statusClass(line.status), 1);
    },
    reducer: (key, counts) => counts.reduce((a, b) => a + b, 0),
  });

  const map = toMap(results);
  const byStatus = Object.entries(map)
    .filter(([key]) => /^\d{3}$/.test(key))
    .map(([status, count]) => ({ status: Number(status), count }))
    .sort((a, b) => b.count - a.count);

  const byClass = ['2xx', '3xx', '4xx', '5xx'].map((cls) => ({
    class: cls,
    count: map[cls] || 0,
  }));

  return { byStatus, byClass, metrics };
}
