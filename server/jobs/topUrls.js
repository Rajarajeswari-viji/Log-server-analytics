// Job 2: Top URLs - most requested paths, query string stripped.

import { runAnalyticsJob, sumCombiner, topN } from './jobUtils.js';

export async function topUrls(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'top-urls',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit (pathWithoutQuery, 1)
    mapper: (line, emit) => {
      const q = line.path.indexOf('?');
      emit(q === -1 ? line.path : line.path.slice(0, q), 1);
    },
    reducer: (path, counts) => counts.reduce((a, b) => a + b, 0),
  });

  return { top: topN(results, 20), all: results, metrics };
}
