// Job 8: Referrer analysis - top external referrer domains.

import { runAnalyticsJob, sumCombiner, topN } from './jobUtils.js';

/** Extract the hostname from a referrer URL, or null for internal/absent. */
export function referrerDomain(referrer, selfHosts = []) {
  if (!referrer) return null;
  try {
    const u = new URL(referrer);
    if (selfHosts.includes(u.hostname)) return null; // internal traffic
    return u.hostname;
  } catch {
    return null; // not a parseable URL
  }
}

export async function referrerAnalysis(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'referrer-analysis',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit (externalDomain, 1)
    mapper: (line, emit) => {
      const domain = referrerDomain(line.referrer);
      if (domain) emit(domain, 1);
    },
    reducer: (domain, counts) => counts.reduce((a, b) => a + b, 0),
  });

  return { top: topN(results, 15), all: results, metrics };
}
