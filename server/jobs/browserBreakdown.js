// Job 7: Browser/OS breakdown from the User-Agent (simple rule-based parsing).

import { runAnalyticsJob, sumCombiner } from './jobUtils.js';
import { parseBrowser, parseOs } from '../parser/userAgent.js';

export async function browserBreakdown(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runAnalyticsJob({
    name: 'browser-os-breakdown',
    lines,
    numSplits,
    numReducers,
    combiner: sumCombiner,
    // MAP: emit ("browser:Chrome", 1) and ("os:Windows", 1)
    mapper: (line, emit) => {
      if (!line.userAgent) return;
      emit(`browser:${parseBrowser(line.userAgent)}`, 1);
      emit(`os:${parseOs(line.userAgent)}`, 1);
    },
    reducer: (key, counts) => counts.reduce((a, b) => a + b, 0),
  });

  const browsers = [];
  const oses = [];
  for (const { key, value } of results) {
    const [kind, ...name] = key.split(':');
    if (kind === 'browser') browsers.push({ name: name.join(':'), count: value });
    else oses.push({ name: name.join(':'), count: value });
  }

  browsers.sort((a, b) => b.count - a.count);
  oses.sort((a, b) => b.count - a.count);

  return { browsers, oses, metrics };
}
