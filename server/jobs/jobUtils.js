// Shared helpers for the analytics jobs. Every job has the same shape:
// run(entries) -> MapReduce job over the *parsed* log entries, returning
// { results, metrics } from the engine.

import { runJob } from '../mapreduce/engine.js';

/**
 * Standard combiner/reducer for counting: sum an array of numbers.
 * Works both as a map-side combiner (sum counts within a split) and as the
 * reducer (sum all counts for a key across the cluster).
 */
export function sumCombiner(key, values) {
  return values.reduce((a, b) => a + b, 0);
}

/**
 * Run one analytics job.
 * @param {object} spec
 * @param {string} spec.name          - job name, shown in metrics/UI
 * @param {string[]} spec.lines       - raw input lines (the "input split" source)
 * @param {Function} spec.mapper      - emits (key, value) per line
 * @param {Function} spec.reducer     - final reduce per key
 * @param {Function} [spec.combiner]  - optional map-side combiner
 * @param {number} [spec.numSplits]
 * @param {number} [spec.numReducers]
 */
export function runAnalyticsJob({ name, lines, mapper, reducer, combiner, numSplits, numReducers }) {
  return runJob({
    input: lines,
    mapper,
    reducer,
    combiner,
    numSplits,
    numReducers,
    name,
  });
}

/** Take engine results ({key,value}[]) and return the top N by value. */
export function topN(results, n, valueField = null) {
  const sorted = [...results].sort((a, b) => {
    const va = valueField ? a.value[valueField] : a.value;
    const vb = valueField ? b.value[valueField] : b.value;
    return vb - va;
  });
  return sorted.slice(0, n);
}

/** Convert [{key,value}] into a plain object map. */
export function toMap(results) {
  const map = {};
  for (const { key, value } of results) map[key] = value;
  return map;
}
