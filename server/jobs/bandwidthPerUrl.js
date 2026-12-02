// Job 5: Bandwidth per URL - total bytes served per path (query stripped).

import { runAnalyticsJob, sumCombiner, topN } from './jobUtils.js';

export async function bandwidthPerUrl(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'bandwidth-per-url',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit (path, bytes)
    mapper: (line, emit) => {
      const q = line.path.indexOf('?');
      const path = q === -1 ? line.path : line.path.slice(0, q);
      if (line.bytes > 0) emit(path, line.bytes);
    },
    // REDUCE: sum bytes for the path
    reducer: (path, byteCounts) => byteCounts.reduce((a, b) => a + b, 0),
  });

  return { top: topN(results, 20), all: results, metrics };
}
