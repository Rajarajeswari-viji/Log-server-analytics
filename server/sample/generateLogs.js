// Sample log generator: produces realistic Apache Combined Log Format logs
// (~100,000 lines by default) so the app can be demoed without an upload.

import { randomInt } from 'node:crypto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const URLS = [
  ['/', 0.14], ['/index.html', 0.09], ['/login', 0.05], ['/api/users', 0.06],
  ['/api/orders', 0.05], ['/products', 0.07], ['/products/laptop-pro-15', 0.04],
  ['/products/wireless-mouse', 0.03], ['/cart', 0.04], ['/checkout', 0.03],
  ['/blog/getting-started-with-mapreduce', 0.04], ['/blog/apache-vs-nginx', 0.03],
  ['/about', 0.02], ['/contact', 0.02], ['/assets/app.js', 0.06],
  ['/assets/styles.css', 0.05], ['/assets/logo.png', 0.04], ['/favicon.ico', 0.05],
  ['/api/v2/metrics', 0.02], ['/images/hero.jpg', 0.03], ['/search?q=mapreduce', 0.02],
];

const REFERRERS = [
  'https://www.google.com/search', 'https://www.google.com/',
  'https://duckduckgo.com/', 'https://news.ycombinator.com/',
  'https://github.com/', 'https://stackoverflow.com/questions/1234/mapreduce',
  'https://twitter.com/someone/status/123', 'https://www.bing.com/search',
  'https://reddit.com/r/programming/',
];

const UAS = [
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', 0.22],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', 0.12],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0', 0.09],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', 0.08],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', 0.07],
  ['Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0', 0.04],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0', 0.05],
  ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 0.03],
  ['Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)', 0.015],
  ['curl/8.4.0', 0.01],
  ['python-requests/2.31.0', 0.008],
  ['Wget/1.21.4 (linux-gnu)', 0.005],
];

// Weighted-pick helper: entries is [[value, weight], ...]
function pickWeighted(entries) {
  let total = 0;
  for (const [, w] of entries) total += w;
  let roll = Math.random() * total;
  for (const [value, w] of entries) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

function randomIp() {
  return `${randomInt(2, 224)}.${randomInt(0, 256)}.${randomInt(0, 256)}.${randomInt(1, 255)}`;
}

function randomTimestamp(startMs, spanMs) {
  const d = new Date(startMs + Math.floor(Math.random() * spanMs));
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${MONTHS[d.getUTCMonth()]}/${d.getUTCFullYear()}:${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`;
}

function randomStatus() {
  const r = Math.random();
  if (r < 0.82) return 200;
  if (r < 0.88) return 301;
  if (r < 0.905) return 304;
  if (r < 0.955) return 404;
  if (r < 0.97) return 403;
  if (r < 0.98) return 401;
  return 500 + randomInt(0, 3);
}

function formatLine(ip, user, ts, method, path, status, bytes, referrer, ua) {
  return `${ip} - ${user} [${ts}] "${method} ${path} HTTP/1.1" ${status} ${bytes} "${referrer}" "${ua}"`;
}

/**
 * Generate a realistic sample log.
 * @param {number} lineCount - number of lines (default 100,000)
 * @returns {string} the log text
 */
export function generateSampleLog(lineCount = 100000) {
  const start = Date.now() - 7 * 24 * 3600 * 1000; // last 7 days
  const span = 7 * 24 * 3600 * 1000;

  // A pool of "regular visitors" plus a few heavy hitters (bots/scanners).
  const regularClients = Array.from({ length: 800 }, randomIp);
  const botClients = [randomIp(), randomIp(), randomIp()];

  const lines = new Array(lineCount);
  for (let i = 0; i < lineCount; i++) {
    const isBotTraffic = Math.random() < 0.06; // 6% of traffic from 3 bot IPs
    const ip = isBotTraffic ? botClients[randomInt(0, botClients.length)] : regularClients[randomInt(0, regularClients.length)];
    const [ua] = isBotTraffic ? [pickWeighted(UAS.slice(7))] : [pickWeighted(UAS)];
    const [path] = pickWeighted(URLS);
    const method = path.startsWith('/api') ? (Math.random() < 0.15 ? 'POST' : 'GET') : Math.random() < 0.99 ? 'GET' : 'POST';
    const status = path === '/search?q=mapreduce' && Math.random() < 0.5 ? 404 : randomStatus();
    const bytes = status === 404 ? randomInt(120, 400) : randomInt(300, 90000);
    const referrer = Math.random() < 0.45 ? pickWeighted(REFERRERS.map((r) => [r, 1])) : '-';
    const user = Math.random() < 0.08 ? 'frank' : '-';
    const ts = randomTimestamp(start, span);
    lines[i] = formatLine(ip, user, ts, method, path, status, bytes, referrer, ua);
  }

  // Sprinkle in some malformed lines so malformed-line handling is visible.
  for (let i = 0; i < Math.floor(lineCount * 0.002); i++) {
    lines[randomInt(0, lineCount)] = [
      'this-is-not-a-valid-log-line',
      `${randomIp()} - - [bad-date] "GET" abc def`,
      `${randomIp()} - - [32/Oct/2026:13:55:36 +0000] "GET / HTTP/1.1" 200 100`,
    ][randomInt(0, 3)];
  }

  return lines.join('\n');
}
