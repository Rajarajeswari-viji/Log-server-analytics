// Orchestrator: runs ALL analytics jobs over one uploaded/sample log and
// assembles the full analytics payload for a job record.

import { parseLogText } from '../parser/logParser.js';
import { topIps } from './topIps.js';
import { topUrls } from './topUrls.js';
import { statusDistribution } from './statusDistribution.js';
import { trafficPerHour } from './trafficPerHour.js';
import { bandwidthPerUrl } from './bandwidthPerUrl.js';
import { errorAnalysis } from './errorAnalysis.js';
import { browserBreakdown } from './browserBreakdown.js';
import { referrerAnalysis } from './referrerAnalysis.js';
import { botDetection } from './botDetection.js';

const NUM_SPLITS = 8;
const NUM_REDUCERS = 4;

/**
 * Run every analytics job over a log text.
 * @param {string} logText - raw log file contents
 * @returns {object} analytics payload (all jobs + KPIs + global metrics)
 */
export async function analyzeLog(logText) {
  const { entries, totalLines, malformedLines } = parseLogText(logText);

  const opts = { numSplits: NUM_SPLITS, numReducers: NUM_REDUCERS };

  const [
    ips, urls, statuses, hourly, bandwidth, errors, browsers, referrers, bots,
  ] = await Promise.all([
    topIps(entries, opts),
    topUrls(entries, opts),
    statusDistribution(entries, opts),
    trafficPerHour(entries, opts),
    bandwidthPerUrl(entries, opts),
    errorAnalysis(entries, opts),
    browserBreakdown(entries, opts),
    referrerAnalysis(entries, opts),
    botDetection(entries, opts),
  ]);

  // KPIs, derived from the job outputs (not computed separately).
  const totalRequests = entries.length;
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const uniqueIps = new Set(entries.map((e) => e.ip)).size;
  const errorCount = statuses.byClass
    .filter((c) => c.class === '4xx' || c.class === '5xx')
    .reduce((sum, c) => sum + c.count, 0);
  const errorRate = totalRequests ? (errorCount / totalRequests) * 100 : 0;

  return {
    kpis: {
      totalRequests,
      uniqueIps,
      totalBytes,
      errorRate: Math.round(errorRate * 100) / 100,
      malformedLines,
      totalLines,
    },
    topIps: ips,
    topUrls: urls,
    statusDistribution: statuses,
    trafficPerHour: hourly,
    bandwidthPerUrl: bandwidth,
    errorAnalysis: errors,
    browserBreakdown: browsers,
    referrerAnalysis: referrers,
    botDetection: bots,
    // Aggregate the engine metrics from every job, for the inspector.
    allMetrics: [ips, urls, statuses, hourly, bandwidth, errors, browsers, referrers, bots].map(
      (j) => j.metrics
    ),
  };
}
