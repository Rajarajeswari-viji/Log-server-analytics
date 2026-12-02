// Combiner: a *local* reduce that runs on the map side, inside a single split.
// Pre-aggregating locally (e.g. summing counts for repeated keys in the same
// chunk) shrinks the data shipped to the shuffle phase — the same reason
// Hadoop jobs use combiners.

/**
 * Apply a combiner to one split's emitted pairs.
 * @param {Array<[string|number, any]>} pairs - (key, value) pairs from a mapper
 * @param {(key: any, values: any[]) => any} combineFn - mini-reducer
 * @returns {Array<[any, any]>} pre-aggregated pairs (key order preserved)
 */
export function applyCombiner(pairs, combineFn) {
  if (typeof combineFn !== 'function') return pairs;

  // Group values by key, keeping first-seen order so output is deterministic.
  const groups = new Map();
  for (const [key, value] of pairs) {
    const values = groups.get(key);
    if (values) values.push(value);
    else groups.set(key, [value]);
  }

  const combined = [];
  for (const [key, values] of groups) {
    combined.push([key, combineFn(key, values)]);
  }
  return combined;
}
