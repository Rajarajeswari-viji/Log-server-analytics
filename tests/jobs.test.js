import { describe, it, expect } from 'vitest';
import { topIps } from '../server/jobs/topIps.js';
import { statusDistribution, statusClass } from '../server/jobs/statusDistribution.js';
import { botDetection } from '../server/jobs/botDetection.js';
import { topUrls } from '../server/jobs/topUrls.js';
import { parseLine } from '../server/parser/logParser.js';

const line = (ip, path, status, bytes, ua = 'Mozilla/5.0 Chrome/126') =>
  parseLine(
    `${ip} - - [10/Oct/2026:13:55:36 +0000] "GET ${path} HTTP/1.1" ${status} ${bytes} "-" "${ua}"`
  );

describe('topIps job', () => {
  it('counts requests per IP with a combiner', async () => {
    const lines = [
      line('1.1.1.1', '/a', 200, 10),
      line('1.1.1.1', '/b', 200, 10),
      line('2.2.2.2', '/a', 200, 10),
    ];
    const { top, metrics } = await topIps(lines);
    expect(metrics.name).toBe('top-ips');
    expect(metrics.combinerEnabled).toBe(true);
    expect(top[0]).toEqual({ key: '1.1.1.1', value: 2 });
    expect(top.find((r) => r.key === '2.2.2.2').value).toBe(1);
  });
});

describe('topUrls job', () => {
  it('strips query strings before counting', async () => {
    const lines = [
      line('1.1.1.1', '/search?q=a', 200, 10),
      line('1.1.1.1', '/search?q=b', 200, 10),
      line('1.1.1.1', '/home', 200, 10),
    ];
    const { top } = await topUrls(lines);
    expect(top.find((r) => r.key === '/search').value).toBe(2);
    expect(top.find((r) => r.key === '/home').value).toBe(1);
  });
});

describe('statusDistribution job', () => {
  it('groups statuses into classes', async () => {
    const lines = [
      line('1.1.1.1', '/a', 200, 10),
      line('1.1.1.1', '/b', 301, 10),
      line('1.1.1.1', '/c', 404, 10),
      line('1.1.1.1', '/d', 500, 10),
      line('1.1.1.1', '/e', 503, 10),
    ];
    const { byStatus, byClass } = await statusDistribution(lines);
    expect(byClass).toEqual([
      { class: '2xx', count: 1 },
      { class: '3xx', count: 1 },
      { class: '4xx', count: 1 },
      { class: '5xx', count: 2 },
    ]);
    expect(byStatus.find((s) => s.status === 500).count).toBe(1);
  });

  it('classifies boundary codes correctly', () => {
    expect(statusClass(200)).toBe('2xx');
    expect(statusClass(299)).toBe('2xx');
    expect(statusClass(300)).toBe('3xx');
    expect(statusClass(499)).toBe('4xx');
    expect(statusClass(500)).toBe('5xx');
  });
});

describe('botDetection job', () => {
  it('flags bot user agents and bursty IPs', async () => {
    const lines = [
      line('9.9.9.9', '/a', 200, 10, 'curl/8.4.0'),
      line('9.9.9.9', '/b', 200, 10, 'curl/8.4.0'),
      // Burst: 5 requests in the same minute from 8.8.8.8 with a normal UA.
      ...Array.from({ length: 5 }, (_, i) => line('8.8.8.8', `/p${i}`, 200, 10)),
    ];
    const { suspects } = await botDetection(lines, { requestsPerMinute: 4 });
    const byIp = Object.fromEntries(suspects.map((s) => [s.ip, s]));

    expect(byIp['9.9.9.9'].reason).toBe('bot-like user agent');
    expect(byIp['8.8.8.8'].reason).toContain('requests/min');
  });
});
