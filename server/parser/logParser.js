// Parser for Apache/Nginx access logs in Common and Combined Log Format.
//
// Common Log Format:
//   127.0.0.1 - frank [10/Oct/2026:13:55:36 -0700] "GET /index.html HTTP/1.1" 200 2326
// Combined adds a referrer and a User-Agent in quotes at the end.
//
// parseLine() returns a structured entry or null for malformed lines so that
// callers can count and skip them instead of crashing.

const MONTHS = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

// Matches both Common and Combined format. The referrer and user agent are
// optional so Common-format lines parse too.
const LOG_REGEX =
  /^(\S+)\s+(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+"([^"]*)"\s+(\d{3}|-)\s+(\d+|-)(?:\s+"([^"]*)"\s+"([^"]*)")?\s*$/;

// Matches the request line inside quotes, e.g. "GET /index.html HTTP/1.1".
const REQUEST_REGEX = /^([A-Z]+)\s+(\S+)\s+(HTTP\/[\d.]+)$/;

/**
 * Parse a single log line.
 * @param {string} line
 * @returns {object|null} parsed entry, or null when the line is malformed
 */
export function parseLine(line) {
  if (typeof line !== 'string') return null;
  const trimmed = line.trim();
  if (!trimmed) return null;

  const match = LOG_REGEX.exec(trimmed);
  if (!match) return null;

  const [, ip, identity, user, rawTimestamp, request, status, bytes, referrer, userAgent] = match;

  // Request line: method, path and protocol. A missing/odd request line
  // (e.g. "-" for malformed requests) still yields a usable entry.
  const requestMatch = REQUEST_REGEX.exec(request);
  const method = requestMatch ? requestMatch[1] : null;
  let path = requestMatch ? requestMatch[2] : request || '/';
  const protocol = requestMatch ? requestMatch[3] : null;
  if (!path || path === '-') path = '/';

  const timestamp = parseTimestamp(rawTimestamp);
  if (!timestamp) return null;

  return {
    ip,
    identity: identity === '-' ? null : identity,
    user: user === '-' ? null : user,
    timestamp,
    method,
    path,
    protocol,
    status: status === '-' ? 0 : Number(status),
    bytes: bytes === '-' ? 0 : Number(bytes),
    referrer: referrer && referrer !== '-' ? referrer : null,
    userAgent: userAgent && userAgent !== '-' ? userAgent : null,
  };
}

/**
 * Parse "10/Oct/2026:13:55:36 -0700" into a Date (epoch ms kept in `time`).
 */
export function parseTimestamp(raw) {
  // day/month/year:hour:minute:second +0000
  const m = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s+([+-]\d{4})$/.exec(raw || '');
  if (!m) return null;
  const month = MONTHS[m[2]];
  if (month === undefined) return null;
  const day = Number(m[1]);
  if (day < 1 || day > 31) return null;
  const year = Number(m[3]);
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6]);

  // Convert the local offset to UTC: -0700 means the clock is 7h behind UTC.
  const offsetMin = Number(m[7].slice(1, 3)) * 60 + Number(m[7].slice(3, 5));
  const offsetMs = (m[7][0] === '-' ? -1 : 1) * offsetMin * 60 * 1000;

  const date = new Date(Date.UTC(year, month, day, hh, mm, ss) - offsetMs);
  // Guard against rollover (e.g. 32/Oct silently becoming Nov 1).
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month) return null;
  return date;
}

/**
 * Parse a whole log file (string) into { entries, totalLines, malformedLines }.
 * Malformed lines are counted and skipped, never thrown.
 */
export function parseLogText(text) {
  let entries = [];
  let totalLines = 0;
  let malformedLines = 0;

  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue; // blank lines are ignored entirely
    totalLines++;
    const entry = parseLine(line);
    if (entry) entries.push(entry);
    else malformedLines++;
  }

  return { entries, totalLines, malformedLines };
}
