// Job 6: Error analysis - top 404 paths and top 5xx paths.

import { runJob } from '../mapreduce/engine.js';
import { topN } from './jobUtils.js';

export async function errorAnalysis(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runJob({
    input: lines,
    numSplits,
    numReducers,
    name: 'error-analysis',
    // MAP: only emit for errors, keyed as "404:<path>" or "5xx:<path>"
    mapper: (line, emit) => {
      if (!line.status) return;
      if (line.status === 404) emit(`404:${line.path}`, 1);
      else if (line.status >= 500 && line.status < 600) emit(`5xx:${line.path}`, 1);
    },
    reducer: (key, counts) => counts.reduce((a, b) => a + b, 0),
  });

  const notFound = [];
  const serverErrors = [];
  for (const { key, value } of results) {
    const [prefix, ...rest] = key.split(':');
    const path = rest.join(':');
    if (prefix === '404') notFound.push({ path, count: value });
    else serverErrors.push({ path, status: prefix, count: value });
  }

  return {
    top404: topN(notFound.map((r) => ({ key: r.path, value: r.count })), 15).map((r) => ({
      path: r.key,
      count: r.value,
    })),
    top5xx: serverErrors.sort((a, b) => b.count - a.count).slice(0, 15),
    metrics,
  };
}
