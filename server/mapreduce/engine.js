// Generic MapReduce engine, modeled on the classic MapReduce paper
// (Dean & Ghemawat, 2004) but implemented in plain Node.js so every phase is
// explicit and inspectable. Hadoop is not required.
//
// The pipeline, and where each phase lives in this file:
//
//   1. SPLIT    - splitInput():       input lines -> N chunks ("input splits",
//                                 the analogue of HDFS blocks).
//   2. MAP      - runMapPhase():      every split runs userJob.mapper and emits
//                                 (key, value) pairs. Splits run concurrently
//                                 with Promise.all (Promise-based batching).
//   3. COMBINE  - runCombineStep():   optional local pre-aggregation *inside
//                                 each split* to cut shuffle data volume.
//   4. SHUFFLE  - runShufflePhase():  partition pairs by hash(key) % numReducers
//                                 and group values by key ("shuffle & sort").
//   5. REDUCE   - runReducePhase():   each reducer gets (key, values[]) and
//                                 emits the final result for that key.
//
// runJob() orchestrates all five phases, times each one, and returns both the
// results and a metrics object the /server UI uses for the MapReduce Inspector.

import { partitionKey } from './partitioner.js';
import { applyCombiner } from './combiner.js';

const DEFAULT_NUM_SPLITS = 8;
const DEFAULT_NUM_REDUCERS = 4;

/**
 * Run a MapReduce job over an array of input lines.
 *
 * @param {object} job
 * @param {string[]} job.input          - input lines (already split by newline)
 * @param {(line: string, emit: (key, value) => void, index: number) => void} job.mapper
 *        Called once per input line; calls emit(key, value) zero or more times.
 * @param {(key: any, values: any[]) => any} job.reducer
 *        Called once per distinct key with all its values; returns the result.
 * @param {(key: any, values: any[]) => any} [job.combiner]
 *        Optional map-side mini-reducer (usually the same function as reducer).
 * @param {number} [job.numSplits]      - number of input splits / map tasks
 * @param {number} [job.numReducers]    - number of reduce tasks (partitions)
 * @param {string} [job.name]           - human-readable job name for metrics
 *
 * @returns {Promise<{ results: Array<{ key: any, value: any }>, metrics: object }>}
 */
export async function runJob(job) {
  const {
    input,
    mapper,
    reducer,
    combiner = null,
    numSplits = DEFAULT_NUM_SPLITS,
    numReducers = DEFAULT_NUM_REDUCERS,
    name = 'unnamed-job',
  } = job;

  if (!Array.isArray(input)) throw new TypeError('runJob: input must be an array of lines');
  if (typeof mapper !== 'function') throw new TypeError('runJob: mapper is required');
  if (typeof reducer !== 'function') throw new TypeError('runJob: reducer is required');

  const jobStart = now();

  // ---------------------------------------------------------------
  // PHASE 1: SPLIT - chop the input into N chunks (simulated HDFS splits)
  // ---------------------------------------------------------------
  const splits = splitInput(input, numSplits);

  // ---------------------------------------------------------------
  // PHASE 2: MAP - each split runs the mapper; splits run concurrently
  // ---------------------------------------------------------------
  const mapStart = now();
  const mapResults = await runMapPhase(splits, mapper, combiner);
  const mapTime = now() - mapStart;

  // ---------------------------------------------------------------
  // PHASE 4: SHUFFLE/SORT - partition by hash(key) % numReducers and
  // group values by key. (Phase 3, the combiner, already ran inside
  // each map task above.)
  // ---------------------------------------------------------------
  const shuffleStart = now();
  const { partitions, pairsAfterCombine } = runShufflePhase(mapResults, numReducers);
  const shuffleTime = now() - shuffleStart;

  // ---------------------------------------------------------------
  // PHASE 5: REDUCE - each reducer task processes one partition
  // ---------------------------------------------------------------
  const reduceStart = now();
  const { results, reduceTaskTimes } = await runReducePhase(partitions, reducer);
  const reduceTime = now() - reduceStart;

  // ---------------------------------------------------------------
  // Metrics: what the MapReduce Inspector visualizes
  // ---------------------------------------------------------------
  const pairsEmitted = mapResults.reduce((sum, t) => sum + t.pairsEmitted, 0);
  const pairsAfterCombiner = pairsAfterCombine;
  const totalMs = now() - jobStart;

  const metrics = {
    name,
    inputLines: input.length,
    mapTasks: splits.length,
    reduceTasks: numReducers,
    pairsEmitted,
    pairsAfterCombiner,
    combinerEnabled: Boolean(combiner),
    partitionSizes: partitions.map((p) => p.size),
    mapTaskTimesMs: mapResults.map((t) => round(t.timeMs)),
    reduceTaskTimesMs: reduceTaskTimes.map((t) => round(t)),
    phaseTimesMs: {
      map: round(mapTime),
      shuffle: round(shuffleTime),
      reduce: round(reduceTime),
      total: round(totalMs),
    },
    throughputLinesPerSec: totalMs > 0 ? Math.round((input.length / totalMs) * 1000) : input.length,
  };

  return { results, metrics };
}

/**
 * PHASE 1 (SPLIT): divide lines into `numSplits` roughly equal chunks.
 * Returns an array of { index, lines }.
 */
export function splitInput(input, numSplits) {
  const splits = [];
  const chunkSize = Math.ceil(input.length / numSplits) || 1;
  for (let i = 0; i < input.length; i += chunkSize) {
    splits.push({ index: splits.length, lines: input.slice(i, i + chunkSize) });
  }
  return splits;
}

/**
 * PHASE 2 (MAP) + PHASE 3 (COMBINE): run the mapper over every split.
 * Splits are executed concurrently with Promise.all - each task gets its own
 * timing so the UI can show per-map-task durations.
 */
async function runMapPhase(splits, mapper, combiner) {
  const tasks = splits.map(async (split) => {
    const start = now();
    const pairs = [];

    // The mapper emits via the emit() callback - same shape as Hadoop's
    // Context.write(key, value).
    const emit = (key, value) => pairs.push([key, value]);
    for (let i = 0; i < split.lines.length; i++) {
      mapper(split.lines[i], emit, i);
    }

    const pairsEmitted = pairs.length;

    // PHASE 3 (COMBINE): local pre-aggregation on this split's output,
    // before anything is shipped to the shuffle phase.
    const combined = combiner ? applyCombiner(pairs, combiner) : pairs;

    return {
      index: split.index,
      pairs: combined,
      pairsEmitted,
      timeMs: now() - start,
    };
  });

  return Promise.all(tasks); // concurrent map tasks (Promise-based batching)
}

/**
 * PHASE 4 (SHUFFLE/SORT): take every map task's output, assign each pair to a
 * reducer partition via hash(key) % numReducers, and group values by key.
 * Returns the partitions (Maps of key -> values[]) plus the number of pairs
 * that actually needed shuffling (i.e. after any combining).
 */
function runShufflePhase(mapResults, numReducers) {
  const partitions = Array.from({ length: numReducers }, () => new Map());
  let pairsAfterCombine = 0;

  for (const task of mapResults) {
    for (const [key, value] of task.pairs) {
      const p = partitionKey(key, numReducers);
      const partition = partitions[p];
      const values = partition.get(key);
      if (values) values.push(value);
      else partition.set(key, [value]);
      pairsAfterCombine++;
    }
  }

  return { partitions, pairsAfterCombine };
}

/**
 * PHASE 5 (REDUCE): run one reduce task per partition, concurrently.
 * Each task calls userReducer(key, values) for every key it owns.
 */
async function runReducePhase(partitions, reducer) {
  const tasks = partitions.map(async (partition, index) => {
    const start = now();
    const out = [];
    for (const [key, values] of partition) {
      out.push({ key, value: reducer(key, values) });
    }
    return { index, out, timeMs: now() - start };
  });

  const done = await Promise.all(tasks);
  return {
    results: done.flatMap((t) => t.out),
    reduceTaskTimes: done.map((t) => t.timeMs),
  };
}

function now() {
  return performance.now();
}

function round(n) {
  return Math.round(n * 100) / 100;
}
