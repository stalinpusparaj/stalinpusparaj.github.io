/* Event Sky on the home screen: window.ESBoot (event-sky-boot.js), loaded by index.html only, after game.js and
 * home-menu.js. Build spec: research/event-sky-spec.md §5.1–§5.3 (WP-I).
 *
 * The "For your people" tile #btnEventSky (and its home-menu row, which taps the tile) opens the organiser console,
 * event-host.html, bundled with the app. Rules:
 *  - The tile shows only inside the app (window.LUTSNative). On the website (github.io, or ?viewer, the card viewer)
 *    and in a plain browser it stays hidden, so creating events and buying passes happen only in the app.
 *  - It stays hidden in the iOS app too (LUTSNative.platform 'ios'): passes and activation codes are Google Play only
 *    (App Store rule 3.1.1), so iOS has no organiser entry; guest pages opened from an event link still work there.
 *  - On Android TV (html.tv) it reads "Show an event on this TV" and opens the big screen's PIN pairing screen,
 *    event-wall.html?pair=1&tv=1, where the host pairs the TV from their phone.
 *  - It sets no #hash, so the first-run Live Sky start is unaffected, and game.js is not changed.
 *  - Back (window.LUTSBack, game.js) is wrapped: while an event page is still opening after a tap, Back stops the
 *    opening and stays on home; otherwise it falls through to the game's own Back.
 *
 * The "Photo Mosaic Wall" tile #btnMosaic, right after it (Photo Mosaic design §2, decision 1: Free users see it too),
 * opens the same console straight into a mosaic: event-host.html?new=1&kind=mosaic (the wizard), or, when this phone
 * hosts or co-hosts a mosaic event that has not closed yet (luts:es-host entries carry mz and c), that event's Live tab,
 * event-host.html?e=CODE&tab=live. It follows the Event Sky tile's rules (the app only: not the website, ?viewer or
 * iOS), plus two of its own:
 *  - It shows only while the Photo Mosaic switch is on, RTDB es_cfg/mz === true (off by default, so it stays hidden
 *    until the rules that accept mosaic events are published). One public read, kept for 10 minutes like the totals;
 *    a fresher copy of es_cfg that an event page cached (luts:es-cfg, event-sky.js) is used too.
 *  - It stays hidden on Android TV: the Event Sky tile already pairs a TV, and a mosaic is made on a phone.
 * It has no counter and no long press; Back while it opens behaves as for the Event Sky tile.
 *
 * The tiles' words live on index.html, so they are translated by the game's dictionaries (i18n/<lang>.js), not by the
 * event dictionaries (i18n/event/). They are listed here for those dictionaries.
 *
 * Test hooks: window.ESBoot = { state() → {shown, mode:'phone'|'tv'|'', target, pending}, refresh(), open(), back(),
 *   mosaic() → {shown, target}, openMosaic() }. state() is the Event Sky tile's alone.
 */
/* STRINGS:
Event Sky
Guest check-in and a live photo wall for your event
Show an event on this TV
Pair it with a PIN from the host’s phone
Photo Mosaic Wall
Guests’ photos become one big picture
*/
(function () {
  'use strict';
  if (window.ESBoot) return;

  const HOST_PAGE = 'event-host.html';
  const TV_PAGE = 'event-wall.html?pair=1&tv=1';
  const WORDS = {
    phone: ['Event Sky', 'Guest check-in and a live photo wall for your event'],
    tv: ['Show an event on this TV', 'Pair it with a PIN from the host’s phone'],
  };
  // An event page opens in well under a second from the app's own files; a Back press within this time after a tap
  // means "stay here", not "leave the app".
  const PENDING_MS = 6000;
  // The public totals (es_tot/n = {e, g}, event-sky.js ES.tally): one read, kept for 10 minutes. Shown from 10 events.
  const DB = window.LUTS_RTDB || 'https://light-up-the-skies-default-rtdb.asia-southeast1.firebasedatabase.app';
  const TOT_KEY = 'luts:es-tot', TOT_MS = 10 * 60 * 1000, TOT_MIN = 10;
  let totP = null;
  let pendingAt = 0, wired = null;
  // Photo Mosaic: the switch (es_cfg/mz, kept here as {at, on}; event-sky.js keeps all of es_cfg as luts:es-cfg {at, v}),
  // the wizard, and the host's own events (event-sky.js remember(): {code, role, at, mz, c, …}, newest first).
  const MZ_KEY = 'luts:es-mz', CFG_KEY = 'luts:es-cfg', HOST_KEY = 'luts:es-host';
  const MZ_NEW = `${HOST_PAGE}?new=1&kind=mosaic`;
  const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/; // (event-sky.js CODE_RE; ES is not loaded on index.html)
  // mzMem: this page's own last read, kept here too, so an answer the phone's storage refuses (full, or blocked) still
  // counts and is not read again on every load/pageshow.
  let mzP = null, mzWired = null, mzMem = null;

  // The website is a card viewer (game.js uses the same test): no tile there, even if a shell object is faked.
  const viewer = () => /(^|\.)github\.io$/i.test(location.hostname) || /[?&]viewer\b/.test(location.search);
  const inApp = () => !!window.LUTSNative && !viewer() && window.LUTSNative.platform !== 'ios';
  const isTv = () => document.documentElement.classList.contains('tv');
  const tile = () => document.getElementById('btnEventSky');
  const mzTile = () => document.getElementById('btnMosaic');
  const target = () => (isTv() ? TV_PAGE : HOST_PAGE);
  const pending = () => pendingAt > 0 && Date.now() - pendingAt < PENDING_MS;

  // Words are written only when the mode changes: i18n.js translates them as they appear, and writing English again
  // on every refresh would undo that.
  function label(el, mode) {
    if (el.dataset.esMode === mode) return;
    const [name, sub] = WORDS[mode];
    const b = el.querySelector('.tile-text b'), s = el.querySelector('.tile-text small');
    if (b) b.textContent = name;
    if (s) s.textContent = sub;
    el.dataset.esMode = mode;
  }

  function refresh() {
    refreshMosaic();
    const el = tile();
    if (!el) return false;
    if (!inApp()) { el.hidden = true; return false; }
    label(el, isTv() ? 'tv' : 'phone');
    if (wired !== el) { el.addEventListener('click', onTap); wired = el; }
    el.hidden = false;
    totals(el);
    return true;
  }

  function showTotals(el, n) {
    const line = el.querySelector('#esTotals');
    if (!line) return;
    const e = Math.max(0, Math.floor(+(n && n.e) || 0)), g = Math.max(0, Math.floor(+(n && n.g) || 0));
    if (e < TOT_MIN) { line.hidden = true; return; }
    // English here: i18n.js translates it as it appears ("🟢 {0} events · {1} guests so far" in i18n/<lang>.js)
    const num = (n) => (window.LUTSCountry ? LUTSCountry.num(n) : n.toLocaleString('en-IN')); // (the player's own style, country.js)
    line.textContent = `🟢 ${num(e)} events · ${num(g)} guests so far`;
    line.hidden = false;
  }
  function totals(el) {
    let c = null;
    try { c = JSON.parse(localStorage.getItem(TOT_KEY) || 'null'); } catch (e) { /* none */ }
    if (c && c.n) showTotals(el, c.n);
    if ((c && Date.now() - c.at < TOT_MS) || totP || typeof fetch !== 'function') return;
    totP = fetch(`${DB}/es_tot/n.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((n) => {
      if (!n || typeof n !== 'object') return;
      try { localStorage.setItem(TOT_KEY, JSON.stringify({ at: Date.now(), n: { e: +n.e || 0, g: +n.g || 0 } })); } catch (e) { /* private mode */ }
      const t = tile();
      if (t) showTotals(t, n);
    }).catch(() => {}).finally(() => { totP = null; });
  }

  // ---- Photo Mosaic tile
  const lsJson = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  // The switch as last read: this page's own read of es_cfg/mz (stored, or held in memory), or an event page's read of
  // all of es_cfg, the newest.
  function mzCached() {
    const a = lsJson(MZ_KEY), b = lsJson(CFG_KEY);
    const own = a && typeof a === 'object' && Number.isFinite(a.at) ? { at: a.at, on: a.on === true } : null;
    const page = b && typeof b === 'object' && Number.isFinite(b.at) && b.v && typeof b.v === 'object' ? { at: b.at, on: b.v.mz === true } : null;
    return [own, mzMem, page].reduce((best, x) => (x && (!best || x.at > best.at) ? x : best), null);
  }
  const mzOn = () => { const c = mzCached(); return !!(c && c.on); };
  const mzShows = () => inApp() && !isTv() && mzOn();
  function mzSwitch() {
    const c = mzCached(), age = c ? Date.now() - c.at : -1;
    if ((c && age >= 0 && age < TOT_MS) || mzP || typeof fetch !== 'function') return;
    // A refused or failed read changes nothing: the last answer stands, and with none the tile stays hidden.
    mzP = fetch(`${DB}/es_cfg/mz.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`es_cfg/mz ${r.status}`)))).then((v) => {
      mzMem = { at: Date.now(), on: v === true };
      try { localStorage.setItem(MZ_KEY, JSON.stringify(mzMem)); } catch (e) { /* storage full or blocked: mzMem still counts */ }
      showMosaic();
    }).catch(() => {}).finally(() => { mzP = null; });
  }
  // The newest of this phone's mosaic events that it hosts or co-hosts and that has not closed: its Live tab. One that is
  // on now (opened) comes before one that opens later; else the wizard.
  function mzTarget() {
    const now = Date.now();
    const list = lsJson(HOST_KEY);
    const open = (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object' && CODE_RE.test(String(x.code || ''))
      && +x.mz > 0 && (x.role === 'h' || x.role === 'c') && +x.c > now);
    const pick = open.find((x) => !(+x.at > now)) || open[0];
    return pick ? `${HOST_PAGE}?e=${pick.code}&tab=live` : MZ_NEW;
  }
  function showMosaic() {
    const el = mzTile();
    if (!el) return false;
    if (!mzShows()) { el.hidden = true; return false; }
    if (mzWired !== el) { el.addEventListener('click', onMosaicTap); mzWired = el; }
    el.hidden = false;
    return true;
  }
  function refreshMosaic() {
    const el = mzTile();
    if (!el) return false;
    if (!inApp() || isTv()) { el.hidden = true; return false; } // (no read at all on the website or a TV)
    mzSwitch();
    return showMosaic();
  }

  function onTap(e) {
    if (e) e.preventDefault();
    open();
  }
  function onMosaicTap(e) {
    if (e) e.preventDefault();
    openMosaic();
  }

  function open() {
    if (!inApp()) return false; // never from the website, whatever called it
    const url = target();
    pendingAt = Date.now();
    try { location.href = url; } catch (err) { pendingAt = 0; return false; }
    return true;
  }
  // The mosaic tile: only where it shows (never from the website, a TV, or while the switch is off).
  function openMosaic() {
    if (!mzShows()) return false;
    const url = mzTarget();
    pendingAt = Date.now();
    try { location.href = url; } catch (err) { pendingAt = 0; return false; }
    return true;
  }

  // Back while the event page is still opening: stop it and stay on home.
  function back() {
    if (!pending()) { pendingAt = 0; return false; }
    pendingAt = 0;
    try { window.stop(); } catch (e) { /* nothing to stop */ }
    return true;
  }

  function wrapBack() {
    const inner = window.LUTSBack;
    if (inner && inner.__esBoot) return;
    const wrapped = function () {
      if (back()) return true;
      return typeof inner === 'function' ? inner.apply(this, arguments) : false;
    };
    wrapped.__esBoot = true;
    window.LUTSBack = wrapped;
  }

  window.ESBoot = Object.freeze({
    state: () => { const el = tile(); const shown = !!el && !el.hidden; return { shown, mode: shown ? (el.dataset.esMode || '') : '', target: shown ? target() : '', pending: pending() }; },
    refresh, open, back,
    mosaic: () => { const el = mzTile(); const shown = !!el && !el.hidden; return { shown, target: shown ? mzTarget() : '' }; },
    openMosaic,
  });

  refresh();
  wrapBack();
  // Again once the page is complete (the app shell's html.tv and LUTSNative are set before any script, but a late
  // shell, a game.js that set LUTSBack later, or a page restored from the back/forward cache are covered too).
  const again = () => { refresh(); wrapBack(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', again, { once: true });
  window.addEventListener('load', again, { once: true });
  window.addEventListener('pageshow', () => { pendingAt = 0; again(); });
})();
