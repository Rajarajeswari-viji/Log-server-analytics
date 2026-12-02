import { describe, it, expect } from 'vitest';
import { parseLine, parseTimestamp, parseLogText } from '../server/parser/logParser.js';
import { parseBrowser, parseOs, isBotUserAgent } from '../server/parser/userAgent.js';

const COMBINED =
  '127.0.0.1 - frank [10/Oct/2026:13:55:36 -0700] "GET /index.html HTTP/1.1" 200 2326 "http://example.com/start.html" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0"';

const COMMON = '127.0.0.1 - - [10/Oct/2026:13:55:36 -0700] "GET /index.html HTTP/1.1" 200 2326';

describe('parseLine', () => {
  it('parses a full Combined Log Format line', () => {
    const e = parseLine(COMBINED);
    expect(e).not.toBeNull();
    expect(e.ip).toBe('127.0.0.1');
    expect(e.user).toBe('frank');
    expect(e.method).toBe('GET');
    expect(e.path).toBe('/index.html');
    expect(e.protocol).toBe('HTTP/1.1');
    expect(e.status).toBe(200);
    expect(e.bytes).toBe(2326);
    expect(e.referrer).toBe('http://example.com/start.html');
    expect(e.userAgent).toContain('Chrome/126.0.0.0');
  });

  it('parses a Common Log Format line (no referrer/UA)', () => {
    const e = parseLine(COMMON);
    expect(e).not.toBeNull();
    expect(e.path).toBe('/index.html');
    expect(e.referrer).toBeNull();
    expect(e.userAgent).toBeNull();
  });

  it('handles "-" for bytes and missing request fields', () => {
    const e = parseLine('10.0.0.1 - - [10/Oct/2026:13:55:36 +0000] "- Failed" 400 -');
    expect(e).not.toBeNull();
    expect(e.bytes).toBe(0);
    expect(e.status).toBe(400);
  });

  it('strips query strings? no - keeps path intact for caller', () => {
    const e = parseLine('10.0.0.1 - - [10/Oct/2026:13:55:36 +0000] "GET /search?q=mapreduce HTTP/1.1" 200 100');
    expect(e.path).toBe('/search?q=mapreduce');
  });

  it('returns null for malformed lines instead of throwing', () => {
    expect(parseLine('this is garbage')).toBeNull();
    expect(parseLine('1.2.3.4 - - [not a date] "GET / HTTP/1.1" 200 1')).toBeNull();
    expect(parseLine('')).toBeNull();
    expect(parseLine(null)).toBeNull();
  });

  it('converts timestamps with offsets to UTC', () => {
    const e = parseLine(COMBINED);
    // 13:55:36 -0700 == 20:55:36 UTC
    expect(e.timestamp.toISOString()).toBe('2026-10-10T20:55:36.000Z');
  });
});

describe('parseTimestamp', () => {
  it('parses a valid timestamp', () => {
    const d = parseTimestamp('10/Oct/2026:13:55:36 +0000');
    expect(d.toISOString()).toBe('2026-10-10T13:55:36.000Z');
  });

  it('rejects an impossible date (month 32)', () => {
    expect(parseTimestamp('32/Oct/2026:13:55:36 +0000')).toBeNull();
  });
});

describe('parseLogText', () => {
  it('counts malformed lines and skips them', () => {
    const text = [
      COMBINED,
      'garbage line',
      '',
      COMMON,
      'another bad one',
    ].join('\n');
    const { entries, totalLines, malformedLines } = parseLogText(text);
    expect(entries).toHaveLength(2);
    expect(totalLines).toBe(4); // blanks ignored
    expect(malformedLines).toBe(2);
  });
});

describe('user agent parsing', () => {
  it('identifies Chrome before Safari (order matters)', () => {
    expect(parseBrowser('Mozilla/5.0 Chrome/126 Safari/537')).toBe('Chrome');
    expect(parseBrowser('Mozilla/5.0 Safari/605')).toBe('Safari');
    expect(parseBrowser('curl/8.4.0')).toBe('curl');
    expect(parseBrowser('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe('Googlebot');
  });

  it('identifies OS families', () => {
    expect(parseOs('Mozilla/5.0 (Windows NT 10.0) Chrome')).toBe('Windows');
    expect(parseOs('Mozilla/5.0 (iPhone) Safari')).toBe('iOS');
    expect(parseOs('Wget/1.21.4 (linux-gnu)')).toBe('Linux');
  });

  it('flags bot-like user agents', () => {
    expect(isBotUserAgent('Googlebot/2.1')).toBe(true);
    expect(isBotUserAgent('curl/8.4')).toBe(true);
    expect(isBotUserAgent('Mozilla/5.0 Chrome/126')).toBe(false);
  });
});
