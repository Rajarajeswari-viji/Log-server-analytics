// Partitioner: decides which reducer task receives a given key.
// In real MapReduce this is hash(key) % numReducers; we do exactly the same,
// using FNV-1a so the spread across partitions is even for string keys.

/** FNV-1a hash of a key, returned as a non-negative 32-bit integer. */
export function hashKey(key) {
  const str = String(key);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Partition index for a key: hash(key) % numReducers. */
export function partitionKey(key, numReducers) {
  return numReducers <= 1 ? 0 : hashKey(key) % numReducers;
}
