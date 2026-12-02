import { describe, it, expect } from 'vitest';
import { runJob, splitInput } from '../server/mapreduce/engine.js';
import { partitionKey, hashKey } from '../server/mapreduce/partitioner.js';
import { applyCombiner } from '../server/mapreduce/combiner.js';

const sum = (key, values) => values.reduce((a, b) => a + b, 0);

describe('splitInput', () => {
  it('splits input into N roughly equal chunks', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `w${i}`);
    const splits = splitInput(lines, 4);
    expect(splits).toHaveLength(4);
    expect(splits[0].lines).toHaveLength(25);
    expect(splits.flatMap((s) => s.lines)).toEqual(lines);
  });
});

describe('runJob - word count (the classic MapReduce example)', () => {
  const input = ['a b c', 'a b', 'a', 'd e', 'b d'];

  const wordCountJob = {
    name: 'word-count-test',
    input,
    mapper: (line, emit) => {
      for (const word of line.split(' ')) emit(word, 1);
    },
    combiner: sum,
    reducer: sum,
  };

  it('counts words correctly across phases', async () => {
    const { results } = await runJob(wordCountJob);
    const counts = Object.fromEntries(results.map((r) => [r.key, r.value]));
    expect(counts).toEqual({ a: 3, b: 3, c: 1, d: 2, e: 1 });
  });

  it('reports accurate metrics', async () => {
    const { metrics } = await runJob(wordCountJob);
    expect(metrics.inputLines).toBe(5);
    expect(metrics.pairsEmitted).toBe(10); // 3+2+1+2+2 words
    expect(metrics.combinerEnabled).toBe(true);
    // Combiner must shrink or preserve data, never grow it.
    expect(metrics.pairsAfterCombiner).toBeLessThanOrEqual(metrics.pairsEmitted);
    expect(metrics.mapTasks).toBeGreaterThan(0);
    expect(metrics.reduceTasks).toBeGreaterThan(0);
    // Partition sizes count distinct keys per partition, not raw pairs.
    const distinctKeys = new Set(wordCountJob.input.flatMap((l) => l.split(' '))).size;
    expect(metrics.partitionSizes.reduce((a, b) => a + b, 0)).toBe(distinctKeys);
  });

  it('is correct regardless of numSplits/numReducers', async () => {
    for (const [splits, reducers] of [[1, 1], [2, 3], [7, 5]]) {
      const { results } = await runJob({ ...wordCountJob, numSplits: splits, numReducers: reducers });
      const counts = Object.fromEntries(results.map((r) => [r.key, r.value]));
      expect(counts).toEqual({ a: 3, b: 3, c: 1, d: 2, e: 1 });
    }
  });
});

describe('partitioner', () => {
  it('is deterministic and within range', () => {
    for (const key of ['a', 'hello', 'some/path', 12345]) {
      const p = partitionKey(key, 4);
      expect(p).toBe(partitionKey(key, 4)); // same key -> same partition
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(4);
    }
  });

  it('spreads keys across partitions', () => {
    const seen = new Set();
    for (let i = 0; i < 100; i++) seen.add(partitionKey(`key-${i}`, 4));
    expect(seen.size).toBe(4);
  });
});

describe('combiner', () => {
  it('pre-aggregates values per key', () => {
    const out = applyCombiner([['a', 1], ['b', 1], ['a', 1]], sum);
    expect(out).toEqual([['a', 2], ['b', 1]]);
  });

  it('passes pairs through unchanged when no combiner is given', () => {
    const pairs = [['a', 1], ['a', 2]];
    expect(applyCombiner(pairs, null)).toEqual(pairs);
  });
});
