// Job 1: Top IPs - count requests per client IP (combiner enabled).

import { runAnalyticsJob, sumCombiner, topN } from './jobUtils.js';

export async function topIps(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'top-ips',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit (ip, 1) for every line
    mapper: (line, emit) => emit(line.ip, 1),
    // REDUCE: sum all the 1s (already partially summed by the combiner)
    reducer: (ip, counts) => counts.reduce((a, b) => a + b, 0),
  });

  return { top: topN(results, 20), all: results, metrics };
}
