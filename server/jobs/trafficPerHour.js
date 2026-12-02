// Job 4: Traffic per hour - requests and bytes per hour bucket (UTC).

import { runJob } from '../mapreduce/engine.js';
import { topN } from './jobUtils.js';

export async function trafficPerHour(lines, { numSplits, numReducers } = {}) {
  const { results, metrics } = await runJob({
    input: lines,
    numSplits,
    numReducers,
    name: 'traffic-per-hour',
    // MAP: emit ("2026-10-10T13", {requests: 1, bytes: line.bytes})
    mapper: (line, emit) => {
      const d = line.timestamp;
      if (!d || Number.isNaN(d.getTime())) return;
      const hour = d.toISOString().slice(0, 13);
      emit(hour, { requests: 1, bytes: line.bytes });
    },
    // No combiner: values are objects, and the reduce is a simple merge.
    reducer: (hour, values) =>
      values.reduce(
        (acc, v) => ({ requests: acc.requests + v.requests, bytes: acc.bytes + v.bytes }),
        { requests: 0, bytes: 0 }
      ),
  });

  const buckets = results.map((r) => ({ hour: r.key, ...r.value })).sort((a, b) => a.hour.localeCompare(b.hour));
  return { buckets, metrics };
}

export { topN };
