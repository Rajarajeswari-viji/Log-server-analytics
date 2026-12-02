// Simple rule-based User-Agent classification. Real deployments would use a
// full database (uap-core etc.), but for this learning project a small set of
// ordered rules is enough and easy to read.

const BROWSER_RULES = [
  ['Googlebot', /googlebot/i],
  ['bingbot', /bingbot/i],
  ['curl', /curl\//i],
  ['Wget', /wget/i],
  ['Python', /python-requests|python-urllib/i],
  ['Edge', /edg(?:e|a|ios)?\//i],
  ['Opera', /opr\/|opera/i],
  ['Chrome', /chrome|crios/i],
  ['Firefox', /firefox|fxios/i],
  ['Safari', /safari/i],
];

const OS_RULES = [
  ['Windows', /windows/i],
  ['macOS', /mac os|macintosh/i],
  ['Android', /android/i],
  ['iOS', /iphone|ipad|ipod/i],
  ['Linux', /linux|x11/i],
];

/**
 * Map a User-Agent string to a browser family.
 * Order matters: Chrome must be tested before Safari because Chrome UAs
 * also contain the "Safari" token.
 */
export function parseBrowser(ua) {
  if (!ua) return 'Unknown';
  for (const [name, re] of BROWSER_RULES) {
    if (re.test(ua)) return name;
  }
  return 'Other';
}

/** Map a User-Agent string to an operating system family. */
export function parseOs(ua) {
  if (!ua) return 'Unknown';
  for (const [name, re] of OS_RULES) {
    if (re.test(ua)) return name;
  }
  return 'Other';
}

/** Heuristic: does this UA look like a bot/crawler? */
export function isBotUserAgent(ua) {
  if (!ua) return false;
  return /bot|crawler|spider|slurp|curl|wget|python|headless|scanner|monitor/i.test(ua);
}
