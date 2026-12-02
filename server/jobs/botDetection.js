// Job 9: Bot detection - IPs with more than N requests per minute, or with
// bot-like user agents.

import { runJob } from '../mapreduce/engine.js';
import { isBotUserAgent } from '../parser/userAgent.js';

export async function botDetection(lines, { numSplits, numReducers, requestsPerMinute = 60 } = {}) {
  // Two MapReduce passes:
  //   Pass A: (ip -> request count) and (ip -> set of bot-ish UA flags)
  //   Pass B: (ip -> distinct minutes seen), to compute peak requests/minute
  const { results, metrics } = await runJob({
    input: lines,
    numSplits,
    numReducers,
    name: 'bot-detection',
    // MAP: emit per-IP aggregates. Values are tagged so the reducer can merge
    // them: [requests], [botUA], [minute].
    mapper: (line, emit) => {
      if (!line.ip) return;
      emit(line.ip, { t: 'req', n: 1 });
      if (line.userAgent && isBotUserAgent(line.userAgent)) emit(line.ip, { t: 'bot' });
      if (line.timestamp && !Number.isNaN(line.timestamp.getTime())) {
        emit(line.ip, { t: 'min', m: Math.floor(line.timestamp.getTime() / 60000) });
      }
    },
    reducer: (ip, values) => {
      let requests = 0;
      let botUa = false;
      const minutes = new Map();
      for (const v of values) {
        if (v.t === 'req') requests++;
        else if (v.t === 'bot') botUa = true;
        else if (v.t === 'min') minutes.set(v.m, (minutes.get(v.m) || 0) + 1);
      }
      let peakPerMinute = 0;
      for (const count of minutes.values()) {
        if (count > peakPerMinute) peakPerMinute = count;
      }
      return { requests, botUa, peakPerMinute, minutes: minutes.size };
    },
  });

  const suspects = results
    .map(({ key: ip, value }) => ({
      ip,
      requests: value.requests,
      peakPerMinute: value.peakPerMinute,
      botUserAgent: value.botUa,
      // A bot if: known bot-like UA, or bursty traffic above the threshold.
      reason: value.botUa
        ? 'bot-like user agent'
        : value.peakPerMinute > requestsPerMinute
          ? `>${requestsPerMinute} requests/min`
          : null,
    }))
    .filter((s) => s.reason);

  suspects.sort((a, b) => b.peakPerMinute - a.peakPerMinute || b.requests - a.requests);

  return { suspects: suspects.slice(0, 25), totalSuspects: suspects.length, metrics };
}
