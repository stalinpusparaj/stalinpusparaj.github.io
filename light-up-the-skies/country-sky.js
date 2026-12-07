/* Light Up the Skies — the New Year sky, country against country (window.LUTSSky).
 *
 * From 18 December to 6 January each country has one sky. A player adds one light a night for the country they
 * celebrate in; a night is lit when its count reaches the target, the quietest of the country's own last three nights.
 * Every lit night up to 31 December adds two fireworks to the country's midnight finale. The counts live in the
 * Realtime Database (nys/2027/c/<country>/<day>, firebase/database.rules.json); this file is only the arithmetic, the
 * same on every phone, with no network: game.js fetches and sends.
 * A day is a country's own calendar day, by its offset in December (the one the rules use: firebase/nys-tab.json). A
 * country with several time zones ends its day at its last big city's midnight (the United States and Canada on
 * Pacific time, Australia on Perth's).
 * Loaded as a plain script in the game, and with require() in the tests.
 */
(() => {
  'use strict';
  const DAY = 864e5;
  const YEAR = 2027; // the New Year the season leads to (the database path's year)
  // Days since 1970 on the country's clock: 18 Dec 2026, 31 Dec 2026, 6 Jan 2027.
  const D0 = 20805, EVE = 20818, D1 = 20824;
  // Minutes ahead of UTC on the country's last big city's clock in December (southern summer time where it is kept).
  const OFF = {
    IN: 330, PH: 480, ID: 420, MY: 480, SG: 480, VN: 420, TH: 420, JP: 540, KR: 540, TW: 480, HK: 480, AU: 480, NZ: 780,
    AE: 240, SA: 180, PK: 300, BD: 360, LK: 330, NP: 345, GB: 0, IE: 0, DE: 60, NL: 60, FR: 60, ES: 60, IT: 60, PT: 0,
    PL: 60, TR: 180, RU: 180, UA: 120, US: -480, CA: -480, MX: -360, BR: -180, AR: -180, CO: -300, CL: -180, PE: -300,
    NG: 60, KE: 180, ZA: 120, EG: 120, XX: 0,
  };
  // The rules' table (firebase/nys-tab.json): each day's start, UTC ms, and each country's offset.
  function tab() {
    const n = {};
    for (let d = D0; d <= D1; d++) n[d] = d * DAY;
    return { n, o: { ...OFF } };
  }
  const has = (cc) => Object.prototype.hasOwnProperty.call(OFF, cc);
  // The country's day at a moment (null for a code the table doesn't have).
  const dayOf = (cc, now = Date.now()) => (has(cc) ? Math.floor((now + OFF[cc] * 6e4) / DAY) : null);
  // When that day ends, UTC ms.
  const endOf = (cc, day) => (has(cc) ? (day + 1) * DAY - OFF[cc] * 6e4 : 0);
  // A count as the database has it: a whole number, 0 for none.
  const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
  // The target's ratio for a day, in per cent: r holds a value from each starting day on ({"20805": 100, "20810":
  // 112}), so a change never rewrites a night before it. 100 by default.
  function rOf(r, day) {
    let at = -1, v = 100;
    if (r && typeof r === 'object') {
      for (const [k, x] of Object.entries(r)) if (+k <= day && +k > at && Number.isFinite(+x) && +x > 0) { at = +k; v = Math.min(1000, +x); }
    }
    return v;
  }
  // T(d) = max(1, floor(min(counts of the up to three earlier season nights) × r / 100)); the first night is 1.
  function target(counts, day, r, d0 = D0) {
    const prev = [];
    for (let k = Math.max(d0, day - 3); k < day; k++) prev.push(num(counts && counts[k]));
    if (!prev.length) return 1;
    return Math.max(1, Math.floor((Math.min(...prev) * rOf(r, day)) / 100));
  }
  // Every night of the season for one country: { day, n, t, lit, st: lit | dark | tonight | later }, and the summary:
  // lit (finished nights lit, and tonight once it is lit), of (the nights that counts), pts (each finished night's count
  // over its target, at most 2: the board's hidden tie-break) and tonight's entry.
  function nights(counts, today, r, d0 = D0, d1 = D1) {
    const list = [];
    for (let d = d0; d <= d1; d++) {
      const n = num(counts && counts[d]), t = target(counts, d, r, d0), lit = n >= t;
      list.push({ day: d, n, t, lit, st: d < today ? (lit ? 'lit' : 'dark') : d === today ? 'tonight' : 'later' });
    }
    const done = list.filter((x) => x.day < today), tonight = list.find((x) => x.day === today) || null, now = tonight && tonight.lit ? 1 : 0;
    return { list, tonight, lit: done.filter((x) => x.lit).length + now, of: done.length + now, pts: done.reduce((a, x) => a + Math.min(2, x.n / x.t), 0) };
  }
  // The country's highest night so far (tonight included).
  function best(counts, d0 = D0, d1 = D1) {
    let b = 0;
    for (let d = d0; d <= d1; d++) b = Math.max(b, num(counts && counts[d]));
    return b;
  }
  // What tonight asks for: the lights still missing (gap), or once lit, one more than the best night (best).
  function ask(counts, today, r, d0 = D0, d1 = D1) {
    const n = num(counts && counts[today]), t = target(counts, today, r, d0);
    return n < t ? { kind: 'gap', k: t - n, n, t } : { kind: 'best', k: best(counts, d0, d1) - n + 1, n, t };
  }
  // The board: every country with a light this season, by nights lit, then points, then name (never by size). Not
  // Somewhere else (XX: players from many countries, not a country to rank), and not a country the console holds
  // (hold: {CC: true}, nys_cfg's).
  function board(all, now, r, { d0 = D0, d1 = D1, name = (cc) => cc, hold = null } = {}) {
    const rows = [];
    for (const cc of Object.keys(all || {})) {
      if (!has(cc) || cc === 'XX' || (hold && hold[cc] === true) || !all[cc] || typeof all[cc] !== 'object') continue;
      const s = nights(all[cc], dayOf(cc, now), r, d0, d1);
      if (!s.list.some((x) => x.n > 0)) continue;
      rows.push({ cc, lit: s.lit, of: s.of, pts: s.pts, n: s.tonight ? s.tonight.n : 0, t: s.tonight ? s.tonight.t : 0 });
    }
    const names = new Map(rows.map((x) => [x.cc, String(name(x.cc) || x.cc)]));
    return rows.sort((a, b) => b.lit - a.lit || b.pts - a.pts || names.get(a.cc).localeCompare(names.get(b.cc)));
  }
  // The lit nights up to New Year's Eve (tonight's once it is lit) that build the midnight finale.
  function finaleNights(counts, today, r, d0 = D0) {
    return nights(counts, today, r, d0, EVE).list.filter((x) => x.day <= today && x.lit).length;
  }
  // The finale: 8 shells and 2 more for each lit night from 18 to 31 December (36 at most), the country's name after
  // the greeting, and the drone finale with ten lit nights.
  const finale = (lit, name = '') => { const l = Math.max(0, Math.min(EVE - D0 + 1, Math.floor(+lit || 0))); return { extra: 2 * l, name, drones: l >= 10 }; };
  // The name the sky writes: the player's language's when it has 12 letters at most, else UAE, UK or USA, else the
  // English name when that is short enough, else none (Somewhere else has none).
  const SHORT = { AE: 'UAE', GB: 'UK', US: 'USA' };
  const letters = (s) => Array.from(String(s || '').trim()).length;
  function skyName(cc, local, english) {
    if (cc === 'XX' || !has(cc)) return '';
    if (local && letters(local) <= 12) return String(local).trim();
    if (SHORT[cc]) return SHORT[cc];
    if (english && letters(english) <= 12) return String(english).trim();
    return '';
  }
  const api = { DAY, YEAR, D0, EVE, D1, OFF, tab, dayOf, endOf, rOf, target, nights, best, ask, board, finaleNights, finale, skyName };
  if (typeof window !== 'undefined') window.LUTSSky = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
