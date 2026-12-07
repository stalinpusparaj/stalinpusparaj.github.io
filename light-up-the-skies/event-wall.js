/* Event Sky wall: window.EventWall (build spec research/event-sky-spec.md §3.6, §4.13, §4.20, §4.24, §5.5).

   The big screen at the venue. One schedule for every screen of an event: a frame is drawn from server time (ES.clock)
   and from data every screen reads the same way (approved items sorted by (approval time, id), pub, live), so a main
   screen, a mirror and a TV show the same thing at the same instant and the room sees one flash.
   - Data: the RTDB doorbell (ES.bell.watch, wall cadence §4.20) says what changed; only then the wall reads Firestore
     deltas (media and guests with st 1, 2 or 3 and mt after its cursor, with field masks). An idle wall makes 0
     Firestore reads. Bytes go to IndexedDB (luts-es 'blobs'), state to 'cursors', so a reload starts from the cache.
   - Schedule: slot length L = 4.5 s from t0 = live.wall.t0 || pub.o. Item i (a selfie or a guest's photo, in (mt, id)
     order) enters in slot max(ceil((mt_i + 8 s − t0) / L), slot_{i−1} + 1), skipping slots that a full-screen
     announcement, the finale, the disposable reveal or the challenge's end holds. In 'mix' a slot with no entrance
     shows items[hash(seed, s) mod n_s] (n_s = items approved by t0 + s·L − 8 s). An item whose slot has passed joins
     the mosaic and the slideshow without an entrance.
   - Effects: EFX (event-fx.js) draws everything from acts with fixed ids; the flash gate keeps bright bursts to 2 a
     second, 600 ms apart. 'slides' screens never flash; 'mirror' flashes with 'main'.
   - Two windows on one machine: a Web Lock elects the one that talks to the network; it writes bytes to IndexedDB
     and posts on BroadcastChannel 'es-wall-CODE'; the others make no network requests at all.
   - All night: Wake Lock, LUTSAndroid.keepAwake, at most 150 decoded pictures (LRU, closed when dropped), the mosaic
     from one 2048² atlas of 64 px tiles, a frame watchdog (10 s), a soft reload every 3 h, token refresh, and a cached
     slideshow with a 60 s back-off on governor level 3 or a 429.
   - The packer (event-packer.js, window.ESPacker) runs on the window that holds the network, when this screen's role
     allows (host, co-host or wall); the packer itself takes the lk/pack lease.
   - Photo mosaic events (reports/Photo mosaic events design.md §5-§7, Phase 1 build plan P7): an event with
     events/{code}.mz (and its public copy es/{code}/mz/k, which wins once read) draws the true mosaic (event-mosaic-view.js,
     window.ESMV) in md 'mosaic', its default there, under every act (the EFX backdrop; the light show goes round it).
     The window that holds the network also runs the mosaic leader for roles h, c and w (event-mosaic-lead.js,
     window.ESMLead, lease lk/mz: places the photos and publishes es/{code}/mz), fed from this wall's own items; every
     other screen reads the layout when the staff bell 'z' rings (meta, then ids and a when s moved, tg once), keeps it
     in IndexedDB (`${code}/w/mz`) and posts it to the other windows. A new photo's hero slide flies into its home cell
     (more than 5 waiting: they rain into their cells), starters get none; an idle wall drifts into the guests' photos
     and pops one out; mz/rv plays the reveal (a countdown, the art completed, a zoom out from one guest's photo,
     fireworks, the title), and so does the finale there. On mosaic events one child or rude report also hides a photo.
     Without event-mosaic.js and event-mosaic-view.js (a stale cached page) the collage stays.
   Page order: event-config.js, event-wall.js (the language hooks below must exist before i18n.js), i18n.js,
   event-sky.js, tv.js, drone-show.js, event-fx.js, event-cine.js, event-book.js, event-stage.js, event-mosaic.js,
   event-mosaic-view.js, event-media.js, event-packer.js, event-mosaic-lead.js. The wall starts on DOMContentLoaded.

   Test hooks: EventWall.state(), .bursts, .denied, .setMode(), .toggleQr(), .finale(), .reveal(), .schedule(),
   .at(t), .chimes, .tune({...}), .softReload(), ._stage(), .mosaic(), .mzCam(t), .mzReveal(), ._mzView().

STRINGS:
Event Sky – big screen
Stage: {0}
Neon
Gold curtain
Laser
Prism
Royal wedding
Fairy-light garden
Festival main stage
Diwali
Winter wonderland
Cosmic dome
Night sky
Auto
Music on
Music off
Now playing
That song did not open. Try another one.
Show the screen controls
QR code to join the event
Scan to join the sky
Code {0}
Screen controls
Mode
QR
QR size
Sound
Full screen
Help
Next mode (M)
Show or hide the QR code (H)
QR size (Q)
Arrival sound (S)
Help (?)
Big screen keys
QR corner
Hide or show the QR
Next mode
Grand finale (hosts)
Arrival sound
This help
TV remote: OK shows or hides the QR, left and right change the mode, up and down change the QR size.
Keep this screen plugged in. It runs all night and recovers on its own.
Close
Waiting for the hosts…
Event code
Join
Show a PIN for this screen
Try again
1 guest
{0} guests
Opens in {0}
Photos are kept until {0}. To remove yours, use the event page or ask {1}.
the hosts
Offline – showing saved photos
Paused for a moment — we'll be right back
Mix
Fireworks
Slideshow
Mosaic
Challenge: {0}
Winner!
Revealed! See all the photos
Arrival sound on
Arrival sound off
QR code shown
QR code hidden
Only the hosts can start the finale
Only the hosts can reveal the photos
Show an event on this TV
On your phone, open Event Sky → your event → Screens → Pair a TV, and enter:
QR code to pair this screen
Show “{0}” on this TV?
Yes, show it
No
Enter the event code
It's the 6 letters and numbers under the QR code.
We couldn't find this event. Check the code on the card.
That isn't an event code.
This screen isn't linked to this event
Open the big screen from the event console (Screens → Open on another screen), or pair this screen with a PIN.
This invite link no longer works. Ask the hosts for a new one.
This event has ended. Photos were kept until {0}.
No connection. Trying again…
Something went wrong. Try again.
The big reveal
{0}% of the picture is you
Mosaic picture missing, open the host app
Only the hosts can reveal the picture
The picture is {0}% filled. Press R again to reveal it now.
*/
(function () {
  'use strict';
  if (window.EventWall) return;

  // ================================================================= prelude: runs at once, before i18n.js loads ===
  const P = new URLSearchParams(location.search);
  const LANG_CODES = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'kn', 'ml', 'pa'];
  try {
    // Event pages keep their own language choice (luts:es-lang) and dictionaries (i18n/event/), §5.2. A staff page
    // follows ?l= or else the game's language; 'auto' (when nothing was chosen on an event page) lets that win.
    window.LUTS_I18N_KEY = 'luts:es-lang';
    window.LUTS_I18N_DIR = 'i18n/event/';
    const l = String(P.get('l') || '').toLowerCase();
    let game = ''; try { game = localStorage.getItem('luts:lang') || ''; } catch (e) { game = ''; }
    window.LUTS_I18N_LANG = LANG_CODES.includes(l) ? l : (LANG_CODES.includes(game) ? game : '');
    try { if (!localStorage.getItem('luts:es-lang')) localStorage.setItem('luts:es-lang', 'auto'); } catch (e) { /* storage blocked */ }
  } catch (e) { /* the page still works in English */ }
  if (P.get('tv') === '1') document.documentElement.classList.add('tv');

  // ===================================================================================================== constants ===
  const L = 4500, LEAD = 8000, SEC = 1e3, MIN = 6e4, HOUR = 36e5;
  const REV_LEAVE = 3800, REV_DONE = 4400;               // EFX.REVEAL: the photo flies to its tile at 3.8 s, done at 4.4 s
  const FINALE_MS = 30000;                                // cdClimax timing + the drones' 12.5 s
  const DEV_MS = 9000, DEV_SLIDE = 2500, DEV_MAX = 20;    // disposable camera: developing mosaic, then a slideshow burst
  const CH_MOSAIC = 20000, WIN_MS = 5000;                 // challenge: 20 s mosaic of the tagged photos, then the winner
  const BANNER_MS = 20000;
  // Photo mosaic: the reveal sequence (mz/rv, and the finale on a mosaic event) is MZREV_MS long: a MZ_CD countdown, the
  // full frame on one guest's photo (1.5 s) and the zoom out (9 s, ESMV.camera), then fireworks at MZ_BURST and the title
  // at MZ_TITLE. More than MZ_RAIN heroes waiting: the next photos rain into their cells. A drift cut short by a new
  // entrance eases back to the whole picture over MZ_EASE.
  const MZREV_MS = 20000, MZ_CD = 3000, MZ_BURST = 13700, MZ_TITLE = 15200, MZ_RAIN = 5, MZ_EASE = 1200;
  const MODES = ['mix', 'reveal', 'slide', 'mosaic', 'book'];
  const MODE_NAMES = { mix: 'Mix', reveal: 'Fireworks', slide: 'Slideshow', mosaic: 'Mosaic', book: 'Love Book' };
  const LOVE_TPL = ['proposal', 'anniversary', 'valentine'];
  const QS = ['s', 'm', 'l'], QP = ['br', 'bl', 'tl', 'tr'];
  const ROLES = ['main', 'slides', 'mirror'];
  const SEL = {
    media: ['s', 'k', 'kd', 'd', 't', 'w', 'h', 'du', 'fn', 'm', 'cp', 'st', 'mt', 'at', 'rv', 'hl', 'by', 'xp'],
    guests: ['nm', 'wi', 'wx', 'im', 'fn', 'st', 'mt', 'at', 'xp'],
  };
  const LIMIT = { media: 20, guests: 30 };                // bytes ride in the query: keep each answer small for a TV
  const ATLAS_SIZE = 2048, CELL = 64, CELLS = (ATLAS_SIZE / CELL) * (ATLAS_SIZE / CELL);
  const KINDS = ['peony', 'chrysanthemum', 'willow', 'kamuro', 'palm', 'ring', 'heart'];
  const HUES = [42, 330, 285, 205, 140, 22, 52];
  // Timings a test may shorten (EventWall.tune); the defaults are the spec's.
  // maxBitmaps is the hard ceiling (§3.6); keepBitmaps the working set kept beyond what is on screen (a TV has little
  // memory: a 1080 px photo decodes to 3.5 MB).
  const TUNE = { quotaBackoff: 60e3, softEvery: 3 * HOUR, watchdog: 10e3, maxBitmaps: 150, keepBitmaps: P.get('tv') === '1' ? 24 : 60, saveEvery: 10e3, lazyGap: 30e3, syncGap: 1200, mzIdle: 20000 };

  // ================================================================================================= small helpers ===
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const tr = (s) => { try { const T = window.LUTSLang; return (T && typeof T.t === 'function' && T.t(s)) || s; } catch (e) { return s; } };
  const fillEn = (s, ...a) => String(s).replace(/\{(\d)\}/g, (m, i) => (a[+i] == null ? '' : String(a[+i])));
  const fill = (s, ...a) => tr(fillEn(s, ...a)); // canvas text: the filled English line, then the dictionary's pattern
  const hash = (seed, id) => (window.EFX ? window.EFX.hash(seed, id) : 0);
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const lang = () => (window.LUTSLang && window.LUTSLang.lang) || 'en';
  function fmtDate(ms, tz) {
    // (The guest's own style: India's "<lang>-IN" only in India, see i18n.js locale().)
    const l = window.LUTSLang && LUTSLang.locale ? LUTSLang.locale(lang()) : `${lang()}-IN`, o = { day: 'numeric', month: 'long', year: 'numeric' };
    try { return new Intl.DateTimeFormat(l, Object.assign({ timeZone: tz || undefined }, o)).format(new Date(ms)); } catch (e) {
      try { return new Intl.DateTimeFormat('en', o).format(new Date(ms)); } catch (x) { return new Date(ms).toDateString(); }
    }
  }
  function fmtLeft(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const p = (v) => String(v).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
  }
  const sniff = (u8) => {
    if (!u8 || u8.length < 12) return 'application/octet-stream';
    if (u8[0] === 0xff && u8[1] === 0xd8) return 'image/jpeg';
    if (u8[0] === 0x89 && u8[1] === 0x50) return 'image/png';
    if (u8[0] === 0x52 && u8[1] === 0x49 && u8[8] === 0x57) return 'image/webp';
    if (u8[4] === 0x66 && u8[5] === 0x74 && u8[6] === 0x79 && u8[7] === 0x70) return 'video/mp4';
    if (u8[0] === 0x1a && u8[1] === 0x45 && u8[2] === 0xdf && u8[3] === 0xa3) return 'video/webm';
    return 'application/octet-stream';
  };
  const isImage = (u8) => /^image\//.test(sniff(u8));
  const noop = () => {};
  const warn = (what, e) => { try { if (window.console) console.warn(`EventWall ${what}:`, (e && (e.code || e.message)) || e); } catch (x) { /* none */ } };

  // ========================================================================================================= state ===
  const S = {
    code: '', role: ROLES.includes(P.get('screen')) ? P.get('screen') : 'main', tv: P.get('tv') === '1',
    seed: '', staffRole: null, uid: null,
    pub: null, live: {}, bell: {}, wall: { md: 'mix', qs: 'm', qp: 'br', qh: false, snd: false, t0: 0, sl: 6000, fl: 'dim', sg: 'auto', ar: '' },
    items: new Map(),        // key ('g:<seat>' | 'm:<media id>') -> item metadata
    gone: new Map(),         // key -> {mt, st} of the removal (an older copy never brings it back)
    names: new Map(),        // seat -> guest name (approved selfies only)
    reports: new Map(),      // media id -> {n, at}
    cursors: { media: null, guests: null },
    winSeen: {},             // challenge id -> server time this screen first saw a winner
    autoWin: {},             // challenge id -> item key picked by reactions
    localRev: 0, localFin: 0,
    leader: false, offset: 0, running: false, ended: false,
    level: 0, offline: false, quotaUntil: 0, paused: false, linked: false,
    version: 0, planV: -1, plan: null,
    sound: false, chimes: [], lastChime: -Infinity, chimeCheck: 0,
    frames: 0, lastFrameAt: 0, watchdogFires: 0, softReloads: 0, softBy: {}, hardReloads: 0, lastSoft: 0, stallUntil: 0, saveDirty: false,
    firstSeen: new Map(),    // key -> server time this screen first knew the item (tests: "within one poll")
    errors: 0, syncs: 0, lastSync: 0,
  };
  const now = () => Date.now() + (S.leader && window.ES ? window.ES.clock.offset() : S.offset);
  const bump = () => { S.version++; };

  // ======================================================================================================== bytes ===
  const blobKey = (key) => `${S.code}/w/${key}`;
  const recent = new Map(); // a few byte records kept in memory (decode bursts)
  async function bytesOf(key) {
    if (recent.has(key)) return recent.get(key);
    let rec = null;
    try { rec = await ES.idb.get('blobs', blobKey(key)); } catch (e) { rec = null; }
    if (rec) { recent.set(key, rec); if (recent.size > 24) recent.delete(recent.keys().next().value); }
    return rec || null;
  }
  async function putBytes(key, rec) {
    recent.delete(key);
    try { await ES.idb.put('blobs', blobKey(key), rec); return true; } catch (e) {
      // Storage full: drop the oldest display copies (keep the small thumbnails), then try once more.
      warn('storage', e);
      await evictDisplay(80).catch(noop);
      try { await ES.idb.put('blobs', blobKey(key), rec); return true; } catch (x) { return false; }
    }
  }
  async function delBytes(key) { recent.delete(key); try { await ES.idb.del('blobs', blobKey(key)); } catch (e) { /* gone already */ } }
  async function evictDisplay(n) {
    const list = [...S.items.values()].filter((it) => it.hasD && it.kind !== 'g' && !it.hl).sort((a, b) => a.mt - b.mt).slice(0, n);
    for (const it of list) {
      const rec = await bytesOf(it.key);
      if (rec && rec.d) { delete rec.d; await ES.idb.put('blobs', blobKey(it.key), rec).catch(noop); }
      it.hasD = false;
    }
    bump();
  }

  // ======================================================================== decoded pictures (LRU, at most 150) ===
  const BM = new Map();      // name ('d:<key>' | 't:<key>') -> {bmp, used}
  const BM_WAIT = new Map(); // name -> Promise
  let pinned = new Set();
  function bitmapNow(name) { const r = BM.get(name); if (r) { r.used = Date.now(); return r.bmp; } return null; }
  function wantBitmap(key, which) {
    const name = `${which}:${key}`;
    if (BM.has(name) || BM_WAIT.has(name)) return;
    const p = (async () => {
      const it = S.items.get(key);
      if (!it) return null;
      const rec = await bytesOf(key);
      if (!rec) return null;
      let bytes = which === 'd' ? rec.d : rec.t;
      if (!bytes || !isImage(bytes)) bytes = (rec.t && isImage(rec.t)) ? rec.t : ((rec.d && isImage(rec.d)) ? rec.d : null); // a video's poster
      if (!bytes) return null;
      let bmp = null;
      try { bmp = await createImageBitmap(new Blob([bytes], { type: sniff(bytes) })); } catch (e) { warn('decode', e); return null; }
      if (!S.items.has(key) || !S.running) { try { bmp.close(); } catch (e) { /* closed */ } return null; } // erased meanwhile
      BM.set(name, { bmp, used: Date.now() });
      trimBitmaps();
      return bmp;
    })().catch((e) => { warn('decode', e); return null; }).finally(() => BM_WAIT.delete(name));
    BM_WAIT.set(name, p);
  }
  function dropBitmaps(key) {
    for (const w of ['d', 't']) {
      const r = BM.get(`${w}:${key}`);
      if (r) { try { r.bmp.close(); } catch (e) { /* closed */ } BM.delete(`${w}:${key}`); }
    }
  }
  function trimBitmaps() {
    const keep = Math.min(TUNE.keepBitmaps, TUNE.maxBitmaps);
    if (BM.size <= keep) return;
    const order = [...BM.entries()].sort((a, b) => a[1].used - b[1].used);
    for (const [name, r] of order) {
      if (BM.size <= keep) break;
      if (pinned.has(name)) continue;
      try { r.bmp.close(); } catch (e) { /* closed */ }
      BM.delete(name);
    }
    // Everything left is on screen right now: drop the oldest anyway rather than grow (never more than the cap).
    while (BM.size > TUNE.maxBitmaps) {
      const [name, r] = [...BM.entries()].sort((a, b) => a[1].used - b[1].used)[0];
      try { r.bmp.close(); } catch (e) { /* closed */ } BM.delete(name);
    }
  }
  function closeAllBitmaps() { for (const r of BM.values()) { try { r.bmp.close(); } catch (e) { /* closed */ } } BM.clear(); }

  // ========================================================================== the mosaic atlas (2048², 64 px) ===
  const ATLAS = { canvas: null, g: null, cells: new Map(), free: [], used: new Map(), drawing: new Set(), gen: 0 };
  function atlasReset() {
    if (ATLAS.canvas) { ATLAS.canvas.width = ATLAS.canvas.height = 1; }
    const c = document.createElement('canvas'); c.width = c.height = ATLAS_SIZE;
    ATLAS.canvas = c; ATLAS.g = c.getContext('2d'); ATLAS.gen++;
    ATLAS.cells.clear(); ATLAS.used.clear(); ATLAS.drawing.clear();
    ATLAS.free = Array.from({ length: CELLS }, (_, i) => CELLS - 1 - i);
  }
  const cellXY = (i) => [(i % (ATLAS_SIZE / CELL)) * CELL, Math.floor(i / (ATLAS_SIZE / CELL)) * CELL];
  // The cell of an item (reserved now, drawn when its thumbnail decodes). Returns {sx, sy} or null when full.
  function cellFor(key, keep) {
    let i = ATLAS.cells.get(key);
    if (i === undefined) {
      if (!ATLAS.free.length) { // reuse the least recently used cell that no current mosaic needs
        const old = [...ATLAS.used.entries()].filter(([k]) => !keep.has(k)).sort((a, b) => a[1] - b[1])[0];
        if (!old) return null;
        clearCell(old[0]);
      }
      i = ATLAS.free.pop();
      ATLAS.cells.set(key, i);
      drawCell(key, i);
    }
    ATLAS.used.set(key, Date.now());
    const [sx, sy] = cellXY(i);
    return { sx, sy };
  }
  function clearCell(key) {
    const i = ATLAS.cells.get(key);
    if (i === undefined) return;
    const [x, y] = cellXY(i);
    try { ATLAS.g.clearRect(x, y, CELL, CELL); } catch (e) { /* lost context */ }
    ATLAS.cells.delete(key); ATLAS.used.delete(key); ATLAS.free.push(i);
  }
  async function drawCell(key, i) {
    if (ATLAS.drawing.has(key)) return;
    ATLAS.drawing.add(key);
    const atlas = ATLAS.canvas;
    try {
      const rec = await bytesOf(key);
      const bytes = rec && ((rec.t && isImage(rec.t)) ? rec.t : (rec.d && isImage(rec.d) ? rec.d : null));
      if (!bytes) return;
      const bmp = await createImageBitmap(new Blob([bytes], { type: sniff(bytes) }));
      try {
        if (atlas !== ATLAS.canvas || ATLAS.cells.get(key) !== i || !S.items.has(key)) return; // reset or erased meanwhile
        const s = Math.min(bmp.width, bmp.height), [x, y] = cellXY(i);
        ATLAS.g.imageSmoothingEnabled = true; ATLAS.g.imageSmoothingQuality = 'medium';
        ATLAS.g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, x, y, CELL, CELL);
      } finally { try { bmp.close(); } catch (e) { /* closed */ } }
    } catch (e) { warn('tile', e); } finally { ATLAS.drawing.delete(key); }
  }

  // ======================================================================================================= stage ===
  let stage = null, raf = 0, lastTs = 0, markSprite = null;
  const ACTS = new Map(); // act id -> {sig, keys:[item keys], t, end, type, burstAt?, item?, bmps:[names]}
  function tier() { return S.tv ? 'tv' : undefined; }
  // On a phone held upright the QR card, the retention line and the mark take the bottom of the screen: a slide's "Photo by"
  // line is written above them (measured at most once a second; on a wide screen they sit at the sides, so nothing).
  let footAt = 0, footPx = 0;
  function footInset() {
    const now = Date.now();
    if (now - footAt < 1000) return footPx;
    footAt = now; footPx = 0;
    if (innerWidth >= innerHeight) return 0;
    let top = innerHeight;
    for (const el of document.querySelectorAll('.w-qr, #wKeep')) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity !== 0 && r.bottom > innerHeight * 0.6) top = Math.min(top, r.top);
    }
    if (markSprite && markSprite.y > innerHeight * 0.6) top = Math.min(top, markSprite.y); // the free plan's mark, above the QR
    footPx = Math.max(0, innerHeight - top + 6);
    return footPx;
  }
  // The light show under the sky (event-cine.js ESCine.live): lasers, LED lights, light leaks and glitter in the
  // occasion's colours, brighter while a guest's wish is on screen and in the finale. Still with reduced motion.
  let light = null, lightFor = '';
  // ---------- the 3D stage (event-stage.js): its look and what its LED wall shows ----------
  const STAGE_LOOKS = ['neon', 'gold', 'laser', 'prism', 'royal', 'garden', 'edm', 'diwali', 'winter', 'cosmic'];
  const LOOK_CYCLE = ['auto'].concat(STAGE_LOOKS, ['sky']);
  const LOOK_NAME = { auto: 'Auto', neon: 'Neon', gold: 'Gold curtain', laser: 'Laser', prism: 'Prism', royal: 'Royal wedding', garden: 'Fairy-light garden',
    edm: 'Festival main stage', diwali: 'Festival of lights', winter: 'Winter wonderland', cosmic: 'Cosmic dome', sky: 'Night sky' };
  // Auto starts from the occasion's look and moves to the next every 3 minutes (server time: every screen agrees).
  // Auto: the stages that suit the occasion, one after another (every screen agrees: server time).
  const AUTO = {
    wedding: ['royal', 'gold', 'garden', 'prism'], anniversary: ['royal', 'garden', 'gold', 'prism'], proposal: ['garden', 'royal', 'prism'],
    valentine: ['garden', 'prism', 'royal'], birthday: ['neon', 'edm', 'prism', 'cosmic', 'laser'], party: ['edm', 'neon', 'laser', 'cosmic', 'prism'],
    graduation: ['prism', 'cosmic', 'neon', 'laser'], corporate: ['laser', 'neon', 'cosmic', 'prism'], diwali: ['diwali', 'royal', 'gold'],
    christmas: ['winter', 'cosmic', 'gold'], newyear: ['winter', 'edm', 'cosmic', 'neon'], mothersday: ['garden', 'royal', 'prism'], fathersday: ['garden', 'laser', 'prism'],
  };
  const AUTO_DEFAULT = ['neon', 'prism', 'gold', 'garden', 'cosmic'];
  // The host's choice (live.wall.sg, set in the console's Screens or with V / Stage on any screen), shared by every screen.
  const lookPref = () => (LOOK_CYCLE.includes(S.wall.sg) ? S.wall.sg : 'auto');
  // One arena held on the wall (live.wall.ar, picked in the console's Big screen): its look, and only that painting.
  const arenaPref = () => (window.EStage && window.EStage.lookOfPic && window.EStage.lookOfPic(S.wall.ar) ? S.wall.ar : '');
  function lookAt(T) {
    if (!window.EStage || S.role === 'slides') return 'sky';
    if (arenaPref()) return window.EStage.lookOfPic(arenaPref());
    if (lookPref() !== 'auto') return lookPref();
    const list = AUTO[(S.pub && S.pub.tp) || ''] || AUTO_DEFAULT;
    return list[Math.floor(Math.max(0, T) / 180000) % list.length];
  }
  function cycleLook() {
    const sg = LOOK_CYCLE[(LOOK_CYCLE.indexOf(lookPref()) + 1) % LOOK_CYCLE.length];
    setWall({ sg, ar: null }, tr('Stage: {0}').replace('{0}', tr(LOOK_NAME[sg])));
    if (VID.key) { const it = S.items.get(VID.key); if (it) placeVideo($('wVid'), it); }
  }
  // Where a slide's photo sits: smaller and a little high on a stage, so the set shows round it (EFX slideStyle).
  // The box starts under the header (title and the faces strip) and ends above the floor of the set.
  let boxAt = 0, boxMemo = null;
  function slideBox() {
    if (lookAt(now()) === 'sky') return { bare: false, w: 0.94, h: 0.88, y: 0.5 };
    if (boxMemo && Date.now() - boxAt < 1000) return boxMemo;
    let top = 0.1;
    try { const hd = $('wHead'), H = window.innerHeight || 1; if (hd && !hd.hidden) top = clamp(hd.getBoundingClientRect().bottom / H + 0.02, 0.06, 0.42); } catch (e) { top = 0.1; }
    const bottom = 0.86, hh = clamp(bottom - top, 0.3, 0.62);
    boxMemo = { bare: true, w: 0.52, h: hh, y: top + hh / 2 }; boxAt = Date.now();
    return boxMemo;
  }
  let stF = { t: NaN };
  function stageFrame(w, h, t) {
    if (stF.t === t && stF.w === w && stF.h === h) return stF;
    let reduced = false; try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduced = false; }
    const box = slideBox();
    let boost = 0, finale = false, hole = null, photo = null, mix = 0;
    for (const a of ACTS.values()) {
      // a slide's photo (fitted into the slide box, Ken Burns up to ~8%): the light show goes round it, the LED wall shows it
      if (a.type === 'slide' && t >= a.t && t < a.end && a.item) {
        const iw = +a.item.w || 4, ih = +a.item.h || 3, k = Math.min((w * box.w) / iw, (h * box.h) / ih) * 1.08, pw = iw * k, ph = ih * k;
        hole = { x: (w - pw) / 2, y: h * box.y - ph / 2, w: pw, h: ph };
        const pic = photoOf(a.item);
        if (pic) { photo = pic; mix = clamp(Math.min((t - a.t) / 700, (a.end - t) / 700), 0, 1); }
      }
      if (a.type === 'rv' && a.item && t >= a.t && t < a.end) {
        if (a.item.kind === 'g') { const x = t - a.t - 1000, d = (a.end || a.t + REV_DONE) - a.t - 1000; if (x > 0 && x < d) boost = Math.max(boost, Math.min(1, x / 400, (d - x) / 400)); }
        const pic = photoOf(a.item);
        if (pic) { const m = clamp(Math.min((t - a.t) / 600, (a.end - t) / 600), 0, 1); if (m >= mix) { photo = pic; mix = m; } }
      } else if (a.type === 'finale' && t >= a.t && t < a.t + 20000) finale = true;
    }
    // the photo mosaic's art: the light show goes round it as round a slide's photo
    const art = mzArtAt(t) ? mzRect(w, h) : null;
    if (!hole && art) hole = { x: art.x, y: art.y, w: art.w, h: art.h };
    stF = { t, w, h, look: lookAt(t), pic: arenaPref() || undefined, seed: S.seed, boost, finale, hole, photo, mix, reduced, cy: box.y };
    if (art) stF.art = art;
    return stF;
  }
  function stageBack(ctx, w, h, t) {
    const f = stageFrame(w, h, t);
    // (a TV draws the mosaic over the plain sky: the set and the art together cost too much there)
    if (f.look !== 'sky' && !(f.art && S.tv)) window.EStage.back(ctx, w, h, t, f);
    if (f.art) mzDraw(ctx, t, f.art);
  }
  function lightShow(ctx, w, h, t) {
    if (S.role === 'slides') return;
    const f = stageFrame(w, h, t);
    if (f.look !== 'sky') { window.EStage.over(ctx, w, h, t, f); return; } // the light show goes round the photo, never over it
    if (!window.ESCine) return;
    const tp = (S.pub && S.pub.tp) || 'party', key = `${tp}|${S.seed}|${w}x${h}`;
    if (key !== lightFor) {
      lightFor = key;
      let reduced = false; try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduced = false; }
      light = window.ESCine.plan({ theme: window.ESCine.theme(tp), seed: `live:${S.seed}`, w, h, reduced });
    }
    window.ESCine.live(ctx, w, h, t, light, { boost: f.boost, finale: f.finale, hole: f.hole });
  }
  function makeStage() {
    const canvas = $('wSky');
    stage = window.EFX.stage(canvas, {
      seed: S.seed + (S.role === 'slides' ? ':slides' : ''), tier: tier(), role: S.role, dpr: S.tv ? 1 : Math.min(2, window.devicePixelRatio || 1),
      overlay: (ctx, w, h, t) => { bookOverlay(ctx, w, h, t); drawMark(ctx, w, h); }, insetBottom: footInset,
      underlay: (ctx, w, h, t) => lightShow(ctx, w, h, t),
      backdrop: (ctx, w, h, t) => stageBack(ctx, w, h, t),
      slideStyle: () => slideBox(),
    });
    ACTS.clear(); LANES.slot.clear(); LANES.ss.clear();
    S.planV = -1;
  }
  function addAct(act, info) {
    const cur = ACTS.get(act.id);
    if (cur && cur.sig === info.sig) return false;
    try { stage.add(act); } catch (e) { warn('act', e); return false; }
    ACTS.set(act.id, info);
    if (info.type === 'rv' && S.role === 'main') { try { const w = stage.when(act); info.burstAt = w && w.units[0] ? w.units[0].t : act.t + 1200; } catch (e) { info.burstAt = act.t + 1200; } }
    return true;
  }
  function dropAct(id) { if (!ACTS.has(id)) return; try { stage.remove(id); } catch (e) { /* gone */ } ACTS.delete(id); }
  // An erased or hidden item leaves at once: every entrance and slide showing it goes (mosaics are rebuilt by the
  // director on the next tick; its atlas cell is already blank).
  function removeActsWith(key) {
    for (const [id, a] of [...ACTS]) if (a.type !== 'mosaic' && a.keys.includes(key)) dropAct(id);
  }
  // Lanes: one act per slot (an entrance, a slide or an ambient burst) and one per slideshow step. When the plan
  // changes what a slot shows (an item erased, an announcement now, another mode), the old act is dropped.
  const LANES = { slot: new Map(), ss: new Map(), amb: new Map() };
  function lane(name, idx, act, info) {
    const m = LANES[name], old = m.get(idx);
    if (old && (!act || old !== act.id)) dropAct(old);
    if (!act) { m.delete(idx); return; }
    addAct(act, info);
    m.set(idx, act.id);
  }
  function laneClear(name, fromT) {
    for (const [idx, id] of [...LANES[name]]) { const a = ACTS.get(id); if (!a || a.end > fromT) { dropAct(id); LANES[name].delete(idx); } }
  }
  function lanePrune(beforeT) {
    for (const m of Object.values(LANES)) for (const [idx, id] of [...m]) { const a = ACTS.get(id); if (!a || a.end < beforeT) m.delete(idx); }
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const minGap = S.tv ? 1000 / 30 : 1000 / 60;
    if (ts - lastTs < minGap - 1.5) return;
    lastTs = ts;
    if (S.stallUntil && Date.now() < S.stallUntil) return; // EventWall.stall(): a frozen frame loop, for the watchdog test
    S.lastFrameAt = Date.now(); S.frames++;
    if (!stage) return;
    try { stage.render(now()); } catch (e) { S.errors++; if (S.errors < 5) warn('frame', e); }
  }
  function startFrames() { cancelAnimationFrame(raf); lastTs = 0; S.lastFrameAt = Date.now(); raf = requestAnimationFrame(frame); }

  // The app mark on free plans, bottom right (bottom left when the QR is there), drawn once into a sprite.
  function buildMark() {
    markSprite = null;
    if (!S.pub || !S.pub.mk || !window.EM || !window.EM.mark || !stage) return;
    try {
      const W = stage.width, H = stage.height, dpr = stage.dpr, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr));
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      // Bottom right (§4.13), stacked above whatever else lives there: the QR box, or the retention line when the QR
      // sits bottom left and the line moves right.
      const qr = $('wQr'), keep = $('wKeep');
      let lift = 0;
      const pre = document.body.classList.contains('pre'); // before opening the QR is in the middle
      if (pre) lift = 0;
      else if (qr && !qr.hidden && S.wall.qp === 'br') lift = H - qr.getBoundingClientRect().top + 6;
      else if (qr && !qr.hidden && S.wall.qp === 'bl' && keep && !keep.hidden) lift = H - keep.getBoundingClientRect().top + 4;
      const box = window.EM.mark.draw(g, W, H, { kind: 'brand', corner: 'br', scale: clamp(Math.min(W, H) / 540, 0.6, 2), bottom: Math.max(0, lift) });
      if (!box) return;
      const s = document.createElement('canvas'); s.width = Math.ceil(box.w * dpr) + 4; s.height = Math.ceil(box.h * dpr) + 4;
      s.getContext('2d').drawImage(c, Math.floor(box.x * dpr) - 2, Math.floor(box.y * dpr) - 2, s.width, s.height, 0, 0, s.width, s.height);
      c.width = c.height = 0;
      markSprite = { c: s, x: Math.floor(box.x * dpr - 2) / dpr, y: Math.floor(box.y * dpr - 2) / dpr, w: s.width / dpr, h: s.height / dpr };
    } catch (e) { warn('mark', e); markSprite = null; }
  }
  function drawMark(ctx) { if (markSprite) ctx.drawImage(markSprite.c, markSprite.x, markSprite.y, markSprite.w, markSprite.h); }

  // ========================================================================================= the photo mosaic ===
  // A photo mosaic event (reports/Photo mosaic events design.md §5-§7, build plan P7). Its layout (es/{code}/mz: ids, a,
  // n, s…) comes from the mosaic leader: this window's own (window.ESMLead, its onLayout) or another screen's, read when
  // the staff bell z rings (pullMz). It is kept in IndexedDB (`${code}/w/mz`, with the target picture tg, so a reload
  // offline draws it again) and posted to this machine's other windows, which draw it without a request. The art is
  // the EFX backdrop (stageBack), so heroes, words, fireworks and the brand mark stay on top. Every helper here does
  // nothing without window.ESM, and nothing is drawn without window.ESMV (a stale cached page keeps the collage).
  const MZ = {
    n: 0, u: null,              // the packed settings (events/{code}.mz, then mz/k) and ESM.unpackMz of them
    rec: null,                  // {v, k, s, ids, a, x, f, q, n, rv, c, tg, noTg, rvSeen}: the last layout and marks
    view: null,                 // the ESMV view: made when the art is about to show, dropped a minute after it stops
    tgFor: '', tgBmp: null,     // mz/tg decoded, and the data URL it came from
    applied: '', statSig: '', ids: [], cells: [], pct: 0, // the layout in the view; its ids; the guests' home cells; "…% is you"
    tiles: new Map(), tilesV: -1, loading: false, again: false, tileT: 0, // ESM id → 'ok' | 'none' (tried again on new data)
    lead: null, leadState: null,
    masked: new Set(), heroes: [], from: new Map(), cam: null, noTg: false, firstIn: new Map(), // id → when a layout first held it
    tgReads: new Map(),         // grid 'colsxrows' → reads of mz/tg made because the picture on hand was another size
    rectMemo: null, rectAt: 0, drawW: 0, drawH: 0, artAt: -Infinity, saveT: 0, finC: '',
    askAt: 0,                   // when R last asked "press R again" (a Reveal under 60 % filled)
  };
  const MZ_KEYS = ['k', 's', 'ids', 'a', 'x', 'f', 'q', 'n', 'rv', 'c', 'tg', 'noTg', 'rvSeen'];
  const mzLib = () => !!(window.ESM && typeof window.ESM.unpackMz === 'function' && typeof window.ESM.decodeAssignment === 'function');
  const mzRenderer = () => mzLib() && !!(window.ESMV && typeof window.ESMV.create === 'function');
  const mzOn = () => !!MZ.u && mzRenderer(); // a photo mosaic event this page can draw
  const mzSeqOf = (s) => !!s && (s.type === 'mzrev' || (s.type === 'finale' && !!s.mz)); // the reveal sequence, or the finale playing it
  const mzDims = () => (MZ.u ? ESM.gridDims(MZ.u.grid, MZ.u.portrait) : null);
  function mzSetN(n) {
    if (!mzLib()) return false;
    const u = ESM.unpackMz(+n);
    if (!u) return false;
    const old = MZ.u;
    if (old && +n === MZ.n) return true;
    MZ.n = +n; MZ.u = u;
    // another grid or orientation (Settings, before the first placement): a new view; a portrait flip keeps the count
    if (old && (old.grid !== u.grid || old.portrait !== u.portrait)) { mzDropView(); MZ.rectMemo = null; } else if (MZ.view) MZ.view.setTint(u.tint);
    bump();
    if (MZ.lead) { try { MZ.lead.update({ mz: MZ.n }); } catch (e) { warn('mosaic leader', e); } }
    return true;
  }
  // New layout or marks (from pullMz, the leader on this window, another window, or IndexedDB at boot).
  function mzMerge(patch, o) {
    if (!patch || typeof patch !== 'object' || !mzLib()) return;
    const old = MZ.rec || { v: 1 }, rec = Object.assign({}, old, { v: 1 });
    for (const k of MZ_KEYS) if (patch[k] !== undefined) rec[k] = patch[k];
    // when this screen first heard of a Reveal: heard late, it plays from the top (the finale's rule)
    if (+rec.rv > 0 && !(rec.rvSeen && +rec.rvSeen.at === +rec.rv)) rec.rvSeen = { at: +rec.rv, seen: now() };
    MZ.rec = rec;
    MZ.noTg = !!rec.noTg; // (k is set and mz/tg was absent at the last read)
    if (rec.k != null) mzSetN(rec.k);
    if (typeof rec.tg === 'string' && rec.tg && rec.tg !== MZ.tgFor) mzTarget(rec.tg);
    if (old.rv !== rec.rv || old.c !== rec.c) bump();
    mzApplyLayout();
    mzLeadStart();
    if (!(o && o.quiet) && S.leader) { post({ t: 'mz', mz: rec }); mzSave(); }
  }
  function mzSave() {
    clearTimeout(MZ.saveT);
    MZ.saveT = setTimeout(() => { if (MZ.rec && S.code && !S.ended) putBytes('mz', MZ.rec).catch(noop); }, 800);
  }
  async function mzRestore() {
    if (!mzLib() || MZ.rec) return;
    let rec = null;
    try { rec = await ES.idb.get('blobs', blobKey('mz')); } catch (e) { rec = null; }
    if (rec && typeof rec === 'object' && !MZ.rec) mzMerge(rec, { quiet: true });
  }
  async function mzTarget(tg) {
    MZ.tgFor = tg;
    let bmp = null;
    try {
      const b = atob(tg.slice(tg.indexOf(',') + 1)), u8 = new Uint8Array(b.length);
      for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i);
      bmp = await createImageBitmap(new Blob([u8], { type: sniff(u8) }));
    } catch (e) { warn('mosaic picture', e); return; }
    if (MZ.tgFor !== tg) { try { bmp.close(); } catch (e) { /* closed */ } return; }
    if (MZ.tgBmp) { try { MZ.tgBmp.close(); } catch (e) { /* closed */ } }
    MZ.tgBmp = bmp;
    if (MZ.view) MZ.view.setTarget(bmp);
  }
  // Bell z, on the window that holds the network: the marks (k, s, f, q, n, rv, c); ids and a only when s moved (and the
  // leader on this window has not just handed them over); tg once (again while it is missing or of another grid's size).
  async function pullMz() {
    const code = S.code, m = await ES.mosaic.meta(code);
    const cur = MZ.rec || {}, patch = { rv: m.rv, c: m.c };
    if (m.k != null && ESM.unpackMz(+m.k)) patch.k = +m.k;
    if (!patch.k && !MZ.u) return; // not a photo mosaic (a stray z): nothing to keep
    const mine = MZ.lead && MZ.lead.state().lead ? MZ.lead.layout() : null;
    if (m.s != null && m.s !== cur.s && !(mine && +mine.s >= +m.s)) {
      const L = await ES.mosaic.layout(code, { s: m.s });
      if (typeof L.ids === 'string' && typeof L.a === 'string') Object.assign(patch, { ids: L.ids, a: L.a, x: L.x, s: L.s, f: m.f, q: m.q, n: m.n });
    } else if (m.s != null && m.s === cur.s) Object.assign(patch, { f: m.f, q: m.q, n: m.n }); // (colour match moves q alone)
    // tg: once, again while it is missing, and again while the picture on hand is not this grid's (cols·3)×(rows·3):
    // the host's Settings changed the grid before the first placement and send the picture again at the new size
    // (at most 3 reads a grid, so a picture of another size from some other host costs nothing more)
    const k = patch.k || cur.k, u = k ? ESM.unpackMz(+k) : null;
    if (u) {
      const g = ESM.gridDims(u.grid, u.portrait), b = MZ.tgBmp, gk = `${g.cols}x${g.rows}`;
      const stale = !!cur.tg && !MZ.noTg && !(b && b.width === g.cols * 3 && b.height === g.rows * 3);
      if (!cur.tg || MZ.noTg || (stale && (MZ.tgReads.get(gk) || 0) < 3)) {
        if (stale) MZ.tgReads.set(gk, (MZ.tgReads.get(gk) || 0) + 1);
        const tg = await ES.mosaic.target(code);
        patch.noTg = !tg; // (kept in the record: the second windows and an offline reload say so too)
        if (tg) patch.tg = tg;
      }
    }
    mzMerge(patch);
    if (MZ.lead) { try { MZ.lead.update({ mz: patch.k, rv: m.rv, c: m.c }); } catch (e) { warn('mosaic leader', e); } }
  }

  // ---------- the mosaic leader (event-mosaic-lead.js): on the window that holds the network, roles h, c and w ----------
  // Its source is this wall's own items: ESM ids (g<seat> a selfie, else the media id), t = the server `at`, and every
  // removal (st 2 hidden, 3 erased). An expiry after fu (st 4) is not one; a report-hidden photo is `hidden`.
  const mzSource = {
    items() {
      const out = [];
      for (const it of S.items.values()) {
        const id = ESM.esmIdOf(it.coll, it.id);
        if (id) out.push({ id, kind: ESM.kindOfId(id).kind, seat: it.s >= 0 ? it.s : null, t: it.at, st: 1, rv: it.rv, kd: it.kind === 'v' ? 'v' : '', hidden: reportHidden(it) });
      }
      for (const [key, g] of S.gone) {
        if (g.st === 4) continue;
        const id = ESM.esmIdOf(key);
        if (id) out.push({ id, kind: ESM.kindOfId(id).kind, st: g.st, t: g.mt });
      }
      return out;
    },
    async thumb(id) {
      const key = ESM.wallKeyOf(id), r = key ? await bytesOf(key) : null;
      return r ? ((r.t && isImage(r.t)) ? r.t : ((r.d && isImage(r.d)) ? r.d : null)) : null;
    },
    on: (f) => cacheApi.on(f),
    pub: () => S.pub,
    ready: () => !!S.synced0, // the first delta sync since boot is done (a cold cache must not wipe the published art)
  };
  function mzLeadStart() {
    if (MZ.lead || !S.leader || !S.netStarted || !S.running || S.ended || !MZ.u || !mzLib()) return;
    if (!window.ESMLead || typeof window.ESMLead.start !== 'function' || !['h', 'c', 'w'].includes(S.staffRole)) return;
    const p = S.pub || {};
    try {
      MZ.lead = window.ESMLead.start(S.code, { mz: MZ.n, cap: p.cap && +p.cap.lim > 0 ? p.cap : undefined, closesAt: +p.c || 0, prio: S.role === 'main' ? 'main' : 'wall', source: mzSource,
        onState: (st) => { MZ.leadState = st; },
        onLayout: (Lt) => { if (Lt) mzMerge({ ids: Lt.ids, a: Lt.a, x: Lt.x, s: Lt.s, f: Lt.f, q: Lt.q, n: Lt.n }); } });
    } catch (e) { warn('mosaic leader', e); MZ.lead = null; }
  }
  function mzLeadStop() { const h = MZ.lead; MZ.lead = null; MZ.leadState = null; if (h) { try { h.stop().catch(noop); } catch (e) { /* stopped */ } } }

  // ---------- the view and its tiles ----------
  function mzView() {
    if (MZ.view) return MZ.view;
    if (!mzOn() || !stage || !S.running) return null;
    const g = mzDims();
    try { MZ.view = ESMV.create({ cols: g.cols, rows: g.rows, seed: S.seed, tier: S.tv ? 'tv' : undefined }); } catch (e) { warn('mosaic view', e); MZ.view = null; return null; }
    MZ.applied = ''; MZ.tiles.clear(); MZ.tilesV = -1; MZ.masked.clear(); MZ.drawW = MZ.drawH = 0;
    MZ.view.setTint(MZ.u.tint);
    if (MZ.tgBmp) MZ.view.setTarget(MZ.tgBmp);
    mzApplyLayout();
    return MZ.view;
  }
  function mzDropView() {
    if (MZ.view) { try { MZ.view.dispose(); } catch (e) { /* gone */ } }
    MZ.view = null; MZ.applied = ''; MZ.tiles.clear(); MZ.tilesV = -1; MZ.masked.clear(); MZ.cam = null; MZ.drawW = MZ.drawH = 0;
  }
  function mzApplyLayout() {
    const r = MZ.rec, v = MZ.view;
    if (!r || typeof r.ids !== 'string' || typeof r.a !== 'string') return;
    const sig = `${r.x}|${r.s}|${r.n ? `${r.n.i},${r.n.c}` : ''}|${MZ.n}`;
    if (v && sig !== MZ.applied) {
      MZ.applied = sig;
      v.setLayout({ ids: r.ids, a: r.a, n: r.n || null }); // (null for another grid's layout: placeholders until the leader re-solves)
      MZ.statSig = '';
      mzTilesSoon();
    }
    if (MZ.statSig !== `${sig}|${!!v}`) { MZ.statSig = `${sig}|${!!v}`; mzStats(v); }
  }
  // The layout's ids, the share of its cells holding the guests' photos and selfies, and the guests' home cells.
  function mzStats(v) {
    const r = MZ.rec;
    let d = null;
    try { d = ESM.decodeAssignment({ ids: r.ids, a: r.a }); } catch (e) { d = null; }
    if (!d) { MZ.ids = []; MZ.cells = []; MZ.pct = 0; return; }
    const ids = d.ids.map(String), kinds = ids.map((id) => ESM.kindOfId(id).kind), C = d.cells.length;
    let you = 0;
    for (let c = 0; c < C; c++) { const x = d.cells[c]; if (x !== ESM.EMPTY && (x >> 2) < ids.length && kinds[x >> 2] !== 's') you++; }
    MZ.ids = ids; MZ.pct = C ? Math.round((100 * you) / C) : 0;
    const t = now(), keep = new Set(ids);
    for (const id of ids) if (!MZ.firstIn.has(id)) MZ.firstIn.set(id, t);
    for (const id of [...MZ.firstIn.keys()]) if (!keep.has(id)) MZ.firstIn.delete(id);
    MZ.cells = v ? ids.filter((id, i) => kinds[i] !== 's').map((id) => v.home(id)).filter((c) => c >= 0) : [];
  }
  // Hidden, erased, or a video: never a tile on this screen (an expiry keeps it).
  function mzHiddenKey(key) {
    const g = S.gone.get(key);
    if (g && g.st !== 4) return true;
    const it = S.items.get(key);
    return !!(it && (it.kind === 'v' || reportHidden(it)));
  }
  function mzUntile(key) {
    if (!MZ.view || !mzLib()) return;
    const id = ESM.esmIdOf(key);
    if (id && MZ.tiles.get(id) === 'ok') { MZ.view.setTile(id, null); MZ.tiles.set(id, 'none'); }
  }
  function mzRetile(key) {
    if (!MZ.view || !mzLib()) return;
    const id = ESM.esmIdOf(key);
    if (id && MZ.tiles.has(id)) { MZ.tiles.delete(id); mzTilesSoon(); }
  }
  async function mzKeepThumb(key) { // a photo past its full-size window: its thumbnail stays for the mosaic, its display copy goes
    const r = await bytesOf(key);
    if (r && r.t && isImage(r.t)) { if (r.d) await putBytes(key, { t: r.t }); } else await delBytes(key);
  }
  // The next frame (a hidden page has none: a short timeout then), or at most a second.
  function nextFrame() {
    return new Promise((r) => {
      let done = false;
      const go = () => { if (!done) { done = true; r(); } };
      if (!document.hidden) { try { requestAnimationFrame(go); } catch (e) { setTimeout(go, 16); } } else setTimeout(go, 16);
      setTimeout(go, 1000);
    });
  }
  function mzTilesSoon() { if (!MZ.tileT) MZ.tileT = setTimeout(() => { MZ.tileT = 0; mzTiles().catch((e) => warn('mosaic tiles', e)); }, 50); }
  // Every source of the layout from this wall's own thumbnails (IndexedDB, decoded and closed one by one; the view keeps
  // a 64 px copy). One with no picture here yet is tried again when the wall's items change.
  async function mzTiles() {
    const v = MZ.view;
    if (!v) return;
    if (MZ.loading) { MZ.again = true; return; }
    MZ.loading = true;
    try {
      if (MZ.tilesV !== S.version) { MZ.tilesV = S.version; for (const [id, st] of [...MZ.tiles]) if (st === 'none') MZ.tiles.delete(id); }
      let t0 = performance.now();
      for (const id of MZ.ids.slice()) {
        if (MZ.view !== v || !S.running) return;
        // a few milliseconds a frame (each tile is drawn and measured on the CPU): a TV keeps its frame rate while
        // hundreds go in after a soft reload
        if (performance.now() - t0 > 6) { await nextFrame(); t0 = performance.now(); if (MZ.view !== v || !S.running) return; }
        if (MZ.tiles.has(id)) continue;
        const key = ESM.wallKeyOf(id);
        if (!key || mzHiddenKey(key)) { MZ.tiles.set(id, 'none'); continue; }
        const r = await bytesOf(key);
        const bytes = r && ((r.t && isImage(r.t)) ? r.t : ((r.d && isImage(r.d)) ? r.d : null));
        if (!bytes) { MZ.tiles.set(id, 'none'); continue; }
        let bmp = null;
        try { bmp = await createImageBitmap(new Blob([bytes], { type: sniff(bytes) })); } catch (e) { MZ.tiles.set(id, 'none'); continue; }
        try {
          if (MZ.view !== v || mzHiddenKey(key)) continue;
          if (v.setTile(id, bmp)) {
            MZ.tiles.set(id, 'ok');
            const d = MZ.lead && MZ.lead.descriptor ? MZ.lead.descriptor(id) : null; // the leader's own measure, when it has one
            if (d) v.setDescriptor(id, d);
          } else MZ.tiles.set(id, 'none');
        } finally { try { bmp.close(); } catch (e) { /* closed */ } }
      }
    } finally { MZ.loading = false; if (MZ.again) { MZ.again = false; mzTilesSoon(); } }
  }

  // ---------- the show ----------
  // The art is on screen in md 'mosaic' (under an announcement too) and during the reveal sequence in any mode.
  function mzArtAt(T) {
    if (!mzOn() || !S.pub) return false;
    const p = plan();
    let sp = null;
    for (const s of p.sp) if (s.block && s.t <= T && T < s.end) sp = s;
    if (sp) return mzSeqOf(sp) || (sp.type === 'ann' && effMode() === 'mosaic');
    return effMode() === 'mosaic';
  }
  function mzSeqAt(p, T) { let out = null; for (const s of p.sp) if (mzSeqOf(s) && s.t <= T && T < s.end) out = s; return out; }
  function mzSeqNow() { return mzOn() && !!S.pub && !!mzSeqAt(plan(), now()); }
  // The Reveal's start: mz/rv, or 1.2 s after this screen heard of it when that was late (the finale's rule).
  function mzRevAt() {
    const r = MZ.rec, rv = r ? +r.rv || 0 : 0;
    if (!rv) return 0;
    const seen = r.rvSeen && +r.rvSeen.at === rv ? +r.rvSeen.seen || 0 : 0;
    return seen > rv + 300 && seen < rv + MZREV_MS ? seen + 1200 : rv;
  }
  // Where the art goes: as big as fits under the title (the faces strip steps aside), the grid's aspect kept, with the
  // fill line under it.
  function mzRect(w, h) {
    const g = mzDims();
    if (!g || !(w > 0 && h > 0) || !window.ESMV) return null;
    const m = MZ.rectMemo;
    if (m && m.w === w && m.h === h && m.n === MZ.n && Date.now() - MZ.rectAt < 1000) return m.r;
    let top = 0.08 * h;
    try {
      const hd = $('wHead'), nm = $('wNames'), ti = $('wTitle'), el = nm && !nm.hidden && nm.textContent ? nm : ti;
      if (hd && !hd.hidden && el) top = clamp(el.getBoundingClientRect().bottom + 0.012 * h, 0.04 * h, 0.3 * h);
    } catch (e) { top = 0.08 * h; }
    // (a strip under it for the fill line)
    const pad = 0.02 * w, f = ESMV.fit(g.cols, g.rows, w - 2 * pad, h - Math.max(36, 0.055 * h) - top);
    const r = { x: pad + f.x, y: top + f.y, w: f.w, h: f.h, cw: w, ch: h };
    MZ.rectMemo = { w, h, n: MZ.n, r }; MZ.rectAt = Date.now();
    return r;
  }
  function mzDraw(ctx, t, R) {
    const v = MZ.view;
    if (!v) return;
    if (MZ.drawW !== R.w || MZ.drawH !== R.h) { MZ.drawW = R.w; MZ.drawH = R.h; try { v.resize(R.w, R.h, stage ? stage.dpr : 1); } catch (e) { warn('mosaic size', e); } }
    let cam = null;
    try { cam = mzCam(t); } catch (e) { cam = null; }
    MZ.cam = cam;
    v.draw(ctx, R, t, cam);
  }
  // The camera: a pure function of server time, the plan and the seed (ESMV.camera), so two screens in a room move together.
  // The reveal: full frame on one guest's photo, the zoom out, the pulse. Otherwise rest, then 20 s after the last
  // entrance (or reveal) the idle drift and pop-out; a new entrance that cuts a drift short eases back to the whole art.
  function mzCam(T) {
    const v = MZ.view, p = plan();
    const seq = mzSeqAt(p, T);
    if (seq) { const f = mzFrom(seq); return v.camera(T, { rv: seq.t + MZ_CD, from: f ? f.cell : -1, since: seq.t }); }
    const m = p.mzMarks || [];
    let lo = 0, hi = m.length;
    while (lo < hi) { const k = (lo + hi) >> 1; if (m[k] <= T) lo = k + 1; else hi = k; }
    const since = lo ? m[lo - 1] : 0, prev = lo > 1 ? m[lo - 2] : null;
    const cam = v.camera(T, { since, cells: MZ.cells, pulse: true, idle: TUNE.mzIdle });
    if (prev == null || T - since >= MZ_EASE) return cam;
    const c0 = v.camera(since - 1, { since: prev, cells: MZ.cells, pulse: true, idle: TUNE.mzIdle });
    if (c0.kind !== 'drift') return cam;
    const u = clamp((T - since) / MZ_EASE, 0, 1), k = u * u * (3 - 2 * u);
    return Object.assign({}, cam, { x: c0.x + (cam.x - c0.x) * k, y: c0.y + (cam.y - c0.y) * k, s: c0.s + (cam.s - c0.s) * k, kind: 'ease' });
  }
  // The photo the reveal starts on: a guest's photo (a starter only when there is none), the same on every screen. Never
  // one this screen does not show (hidden, erased, reported: mzHiddenKey, as mzTiles): after closesAt, or for a few seconds
  // after a Hide, the layout can still hold it, and its cells are placeholders.
  function mzFrom(s) {
    if (MZ.from.has(s.id)) return MZ.from.get(s.id);
    const v = MZ.view;
    if (!v || !MZ.ids.length) return null;
    const shows = (id) => { const key = ESM.wallKeyOf(id); return !!key && !mzHiddenKey(key); };
    const placed = MZ.ids.filter((id) => v.home(id) >= 0 && shows(id)), guests = placed.filter((id) => ESM.kindOfId(id).kind === 'g');
    const pool = (guests.length ? guests : placed).slice().sort(cmpStr);
    if (!pool.length) return null;
    const id = pool[hash(S.seed, `${s.id}:from`) % pool.length], r = { id, cell: v.home(id) };
    if (now() >= s.t - 1500) MZ.from.set(s.id, r); // fixed once the sequence is about to start
    return r;
  }
  // The reveal sequence (mz/rv; the finale on a mosaic event): the lights dim for 3-2-1 while the leader completes the
  // art, the camera starts full frame on one photo and zooms out to the whole picture, fireworks in the stage's show
  // burst over it (the flash gate spaces them), then the title in sparks.
  function mzSeq(s, T, need, base) {
    const g = s.id, E = window.EFX;
    addAct(E.countdown({ id: `${g}:cd`, t: s.t, endsAt: s.t + MZ_CD, label: fill('The big reveal'), style: 'full', finish: 0 }),
      Object.assign({}, base, { sig: `cd|${lang()}`, type: 'cd', end: s.t + MZ_CD + 800 }));
    const sh = showAt(s.t);
    [0.2, 0.8, 0.36, 0.64].forEach((x, i) => {
      const h = hash(S.seed, `${g}:b${i}`), at = s.t + MZ_BURST + i * 800;
      addAct(E.burst({ id: `${g}:b${i}`, t: at, x, y: 0.17 + (h % 9) / 100, kind: sh.kinds[(h >>> 8) % sh.kinds.length], hue: sh.hues[(h >>> 16) % sh.hues.length], size: 1.1, bright: true, rocket: true }),
        Object.assign({}, base, { sig: 'b', type: 'burst', t: at - 1200, end: at + 4000 }));
    });
    const title = finaleTitle();
    if (title) addAct(E.textSparks({ id: `${g}:tt`, t: s.t + MZ_TITLE, text: title, x: 0.5, y: 0.5, size: 0.1, ms: 4500 }),
      Object.assign({}, base, { sig: `${title}|${lang()}`, type: 'text', t: s.t + MZ_TITLE, end: s.t + MZ_TITLE + 4500 }));
    // the full frame needs the photo itself (the art holds 64 px of it): its display copy, while the zoom runs
    const f = MZ.view ? mzFrom(s) : null, it = f ? S.items.get(ESM.wallKeyOf(f.id)) : null;
    // (not one hidden since it was picked: a report can arrive during the sequence)
    if (it && T < s.t + MZ_CD + 10500 && !mzHiddenKey(it.key)) { const ph = photoOf(it, need); if (ph) MZ.view.setDetail(f.id, ph); }
  }
  // A hero's slot: its home cell (mz/n's cell for the newest placement, else its first), as EFX.reveal's {x, y, r}.
  function mzSlot(key) {
    const v = MZ.view;
    if (!v || !stage || !mzLib()) return null;
    const id = ESM.esmIdOf(key), home = id ? v.home(id) : -1;
    if (home < 0) return null;
    const R = mzRect(stage.width, stage.height), b = R ? v.cellBox(home, R) : null;
    return b ? { x: b.x, y: b.y, r: b.r } : null;
  }
  // Once per entrance: its cells wait for the photo to land (the flash gate may have moved the whole slide). Not a photo
  // the picture has shown for a while (its entrance waited behind a reveal or a queue): that one stays where it is.
  function mzHero(e, s, a, slot) {
    const id = mzLib() ? ESM.esmIdOf(e.key) : null, act = `rv:${e.key}:${s}`;
    if (!id) return;
    let h = MZ.heroes.find((x) => x.act === act);
    if (!h) { h = { act, key: e.key, id, t: a, slot: null, home: -1 }; MZ.heroes.push(h); if (MZ.heroes.length > 30) MZ.heroes.shift(); }
    h.slot = slot ? { x: slot.x, y: slot.y, r: slot.r } : null;
    h.home = MZ.view ? MZ.view.home(id) : -1;
    if (!MZ.view || MZ.masked.has(act) || !ACTS.has(act)) return;
    MZ.masked.add(act);
    const shown = MZ.firstIn.get(id);
    if (shown !== undefined && now() - shown > 2000) return;
    let start = a;
    try { const w = stage.when({ id: act }), u = w && w.units && w.units[0]; if (u) start = u.t - window.EFX.REVEAL.rise; } catch (x) { start = a; }
    MZ.view.mask(id, start + REV_DONE);
  }
  // Every director tick: the view while the art shows (or is about to), its tiles, and the finale's Complete.
  function mzTick(T, p, mode) {
    if (!mzOn()) { if (MZ.view) mzDropView(); return; }
    const want = mode === 'mosaic' || p.sp.some((s) => mzSeqOf(s) && s.t - 8000 <= T && T < s.end);
    if (want) MZ.artAt = T;
    if (want || (MZ.view && T - MZ.artAt < 60e3)) { if (mzView() && MZ.tilesV !== S.version) mzTilesSoon(); } else if (MZ.view) mzDropView();
    // the finale on a mosaic event completes the art, as a Reveal does (the leader on this window takes the hint)
    const fin = p.sp.find((s) => s.type === 'finale' && s.mz && s.t - 6000 <= T && T < s.end);
    if (fin && MZ.lead && MZ.finC !== fin.id) { MZ.finC = fin.id; try { MZ.lead.update({ c: fin.t }); } catch (e) { warn('mosaic leader', e); } }
  }
  // The fill line under the art, the name card during a drift, and the line when the target picture is missing.
  function mzLines(T, p) {
    const line = $('wMzLine'), card = $('wMzName');
    if (!line || !card) return;
    const art = mzArtAt(T) && MZ.view && stage ? mzRect(stage.width, stage.height) : null;
    let text = '', name = '';
    if (art && !mzSeqAt(p, T)) {
      if (MZ.noTg) text = 'Mosaic picture missing, open the host app';
      else if (MZ.pct > 0) text = fillEn('{0}% of the picture is you', MZ.pct);
      const cam = MZ.cam;
      if (cam && cam.kind === 'drift' && cam.hold && cam.cell >= 0) name = mzNameAt(cam.cell);
    }
    setText(line, text);
    if (text) line.style.top = `${Math.round(Math.max(0, Math.min(art.y + art.h + 6, innerHeight - (line.offsetHeight || 32) - 4)))}px`;
    setText(card, name);
    if (name) {
      const b = MZ.view.cellBox(MZ.cam.cell, art, MZ.cam);
      if (b) { card.style.left = `${Math.round(b.box.x + b.box.w / 2)}px`; card.style.top = `${Math.round(clamp(b.box.y + b.box.h + 8, art.y, art.y + art.h - 44))}px`; }
    }
  }
  function mzNameAt(c) {
    const at = MZ.view ? MZ.view.at(c) : null, key = at ? ESM.wallKeyOf(at.id) : null, it = key ? S.items.get(key) : null;
    if (!it) return '';
    if (it.kind === 'g') return it.nm || '';
    // (the card is data-no-i18n: the pattern is translated here and the guest's name goes in as it is, never through
    // the dictionary, which would turn a guest called "Party" into the word)
    const n = nameOf(it.s);
    return n ? fillEn(tr('Photo by {0}'), n) : '';
  }
  // The hosts' Reveal from the big screen (R): a co-host writes mz/rv; a screen asks the hosts. Under 60 % filled the
  // first R only says so, as the console asks first (design §7.2.5): a second R within 8 s reveals.
  async function mzReveal(fromKey) {
    if (!MZ.u || !window.ES || !ES.mosaic) return 'none';
    if (!canLive()) { if (fromKey) toast('Only the hosts can reveal the picture'); return 'denied'; }
    const f = MZ.rec && MZ.rec.f != null && Number.isFinite(+MZ.rec.f) ? +MZ.rec.f : 0;
    if (fromKey && f < 600 && !(MZ.askAt && Date.now() - MZ.askAt < 8000)) {
      MZ.askAt = Date.now();
      toast(fillEn('The picture is {0}% filled. Press R again to reveal it now.', Math.floor(f / 10)));
      return 'ask';
    }
    MZ.askAt = 0;
    await ES.mosaic.reveal(S.code);
    dirty.mz = true; schedSync();
    return 'live';
  }
  function mzState() {
    const r = MZ.rec || {}, v = MZ.view, T = now(), ls = MZ.lead ? MZ.lead.state() : null;
    const p = S.pub && mzOn() ? plan() : null, seq = p ? mzSeqAt(p, T) : null, shown = mzArtAt(T);
    return {
      on: mzOn(), lib: mzLib(), renderer: mzRenderer(), mz: MZ.n || 0, grid: MZ.u ? MZ.u.key : null, tint: MZ.u ? MZ.u.tint : null, selfies: MZ.u ? !!MZ.u.selfies : null,
      s: r.s == null ? null : r.s, x: r.x || null, f: r.f == null ? null : r.f, q: r.q == null ? null : r.q, n: r.n || null, rv: r.rv || null, c: r.c || null,
      target: !!MZ.tgBmp, targetSize: MZ.tgBmp ? [MZ.tgBmp.width, MZ.tgBmp.height] : null, noTarget: MZ.noTg, ids: MZ.ids.slice(), pct: MZ.pct, tiles: [...MZ.tiles.values()].filter((x) => x === 'ok').length,
      shown, art: shown && stage ? Object.assign({}, mzRect(stage.width, stage.height)) : null,
      cam: MZ.cam ? { kind: MZ.cam.kind, s: MZ.cam.s, x: MZ.cam.x, y: MZ.cam.y, cell: MZ.cam.cell, hold: !!MZ.cam.hold, pulse: MZ.cam.pulse || 0 } : null,
      view: v ? v.stats() : null, lead: ls, leading: !!(ls && ls.lead), heroes: MZ.heroes.map((h) => Object.assign({}, h, { slot: h.slot ? Object.assign({}, h.slot) : null })),
      seq: seq ? { type: seq.type, id: seq.id, t: seq.t, end: seq.end } : null, revAt: mzOn() ? mzRevAt() : 0, from: seq && MZ.from.has(seq.id) ? Object.assign({}, MZ.from.get(seq.id)) : null,
      line: $('wMzLine') && !$('wMzLine').hidden ? $('wMzLine').textContent : '', name: $('wMzName') && !$('wMzName').hidden ? $('wMzName').textContent : '',
    };
  }

  // =================================================================================================== the plan ===
  // A pure function of the data (items, pub, live, wall settings) and the seed; evaluated at a server time.
  const cmpMt = (a, b) => (a.mt0 - b.mt0) || cmpStr(a.id, b.id) || cmpStr(a.key, b.key);
  const cmpEff = (a, b) => (a._eff - b._eff) || cmpStr(a.id, b.id) || cmpStr(a.key, b.key);
  // Three reports hide a photo until a moderator decides (a decision moves mt past the reports). On a photo mosaic event
  // one child or rude report is enough (build plan Q7: a later report's reason replaces the earlier one's).
  function reportHidden(it) {
    const r = it.coll === 'media' ? S.reports.get(it.id) : null;
    if (!(r && r.at > it.mt)) return false;
    return r.n >= 3 || (!!MZ.u && (r.why === 'child' || r.why === 'rude'));
  }
  function revAt() { return Math.max((S.live.rev && +S.live.rev.at) || 0, S.localRev || 0); }
  function t0Of() { return +S.wall.t0 || (S.pub && +S.pub.o) || 0; }
  function effMode() {
    if (S.role === 'slides') return 'slide';
    if (S.paused || Date.now() < S.quotaUntil) return 'slide'; // the cached slideshow (quotaUntil is device time)
    // a love occasion opens in the Love Book until the hosts choose a mode
    if (!(S.live && S.live.wall && S.live.wall.md) && S.pub && LOVE_TPL.includes(S.pub.tp) && S.wall.md === 'mix') return 'book';
    // a photo mosaic event opens on its mosaic, too (the wizard also sets live.wall.md)
    if (!(S.live && S.live.wall && S.live.wall.md) && MZ.u && S.wall.md === 'mix') return 'mosaic';
    return MODES.includes(S.wall.md) ? S.wall.md : 'mix';
  }
  // ---------- the Love Book mode: the guests' wishes as the pages of a book (event-book.js) ----------
  const BOOK_PAGE = 7000, BOOK_TURN = 650;
  function bookOverlay(ctx, w, h, t) {
    if (!window.EBook || effMode() !== 'book') return;
    // every wish is a page: a guest's first, then their further ones (up to 10 a guest)
    const p = plan(), list = p.items.filter((it) => it.kind === 'g' && it.wi && it._join <= t).sort((a, b) => a._join - b._join || cmpStr(a.key, b.key))
      .flatMap((it) => [it.wi].concat(it.wx || []).filter(Boolean).map((wi, j) => ({ it, wi, key: `${it.key}:${j}`, _join: it._join + j })));
    const box = slideBox(), bw = w > h ? box.w : 0.88, r = { x: w * (1 - bw) / 2, y: h * box.y - (h * box.h) / 2, w: w * bw, h: h * box.h };
    const who = (S.pub && (S.pub.n || S.pub.t)) || '', base = { box: r, who, count: list.length };
    const at = (i) => { const pg = list[i]; return { n: i + 1, item: { bmp: photoOf(pg.it), nm: pg.it.nm || '', wi: pg.wi } }; };
    if (!list.length) { EBook.frame(ctx, w, h, Object.assign(base, { cur: 'cover', count: 0 })); return; }
    const newest = list.length - 1, since = t - list[newest].it._join;
    if (since < BOOK_PAGE) { // a new wish: the book turns to it
      const prev = newest ? at(newest - 1) : 'cover';
      EBook.frame(ctx, w, h, Object.assign(base, since < BOOK_TURN ? { cur: prev, next: at(newest), turn: since / BOOK_TURN } : { cur: at(newest) }));
      return;
    }
    const k = Math.floor((t - p.t0) / BOOK_PAGE), i = ((k % list.length) + list.length) % list.length, into = t - p.t0 - k * BOOK_PAGE;
    const j = (i + 1) % list.length;
    if (list.length > 1 && into > BOOK_PAGE - BOOK_TURN) EBook.frame(ctx, w, h, Object.assign(base, { cur: at(i), next: j ? at(j) : 'cover', turn: (into - (BOOK_PAGE - BOOK_TURN)) / BOOK_TURN }));
    else EBook.frame(ctx, w, h, Object.assign(base, { cur: at(i) }));
  }
  // The finale starts 5 s after the host's tap; a quiet screen polls every 20 s or so and may hear of it late. Heard
  // while it should already be playing (but within its length), it starts 1.2 s after this screen heard, from the top.
  function finAt() {
    const f = (S.live.fin && +S.live.fin.at) || 0, seen = S.finSeen && S.finSeen.at === f ? S.finSeen.seen : 0;
    const t = f && seen > f + 300 && seen < f + FINALE_MS ? seen + 1200 : f;
    return Math.max(t, S.localFin || 0);
  }
  function buildPlan() {
    const t0 = t0Of(), rev = revAt(), seed = S.seed;
    const items = [...S.items.values()].filter((it) => it.st === 1 && !reportHidden(it));
    for (const it of items) {
      // Sent while the camera was "developing": the rules set rv = dp.at (still ahead) at upload, and a reveal moves rv
      // to the reveal time, so rv > at; a photo sent after the reveal has rv <= at. Once seen held, it stays disposable.
      it._disp = it.kind !== 'g' && it.rv > 0 && (it.dp || it.rv > it.at);
      it._eff = it._disp ? ((rev && it.at <= rev + MIN) ? Math.min(it.rv, rev) : it.rv) : it.mt0;
    }
    // ---------- special sequences (they hold the sky; entrances wait) ----------
    const sp = [];
    const fin = finAt(), mzE = mzOn();
    // On a photo mosaic event the finale plays the mosaic's reveal sequence (no photo heart, no dimmed sky: Q14)
    if (fin) sp.push(mzE ? { type: 'finale', id: `fin:${fin}`, t: fin, end: fin + MZREV_MS, block: true, mosaic: true, mz: true }
      : { type: 'finale', id: `fin:${fin}`, t: fin, end: fin + FINALE_MS, block: true, mosaic: true });
    // The mosaic's Reveal (mz/rv, a co-host's tap, about 6 s ahead; it can be done again)
    const mzr = mzE ? mzRevAt() : 0;
    if (mzr) sp.push({ type: 'mzrev', id: `mzr:${mzr}`, t: mzr, end: mzr + MZREV_MS, block: true });
    const anns = new Map();
    for (const a of ((S.pub && Array.isArray(S.pub.an)) ? S.pub.an : [])) if (a && a.id && a.t) anns.set(a.id, a);
    if (S.live.ann && S.live.ann.id && S.live.ann.t) anns.set(S.live.ann.id, S.live.ann);
    for (const a of anns.values()) {
      const at = +a.at || 0;
      if (!at) continue;
      if (a.st === 'f') { const cd = Math.max(clamp(+a.cd || 0, 0, 900) * 1000, 8000); sp.push({ type: 'ann', id: `an:${a.id}`, t: at, cdEnd: at + cd, end: at + cd + 3500, block: true, text: String(a.t) }); }
      else sp.push({ type: 'banner', id: `bn:${a.id}`, t: at, end: at + BANNER_MS, block: false, text: String(a.t) });
    }
    // disposable groups: one developing reveal per reveal time
    const groups = new Map();
    for (const it of items) if (it._disp) { if (!groups.has(it._eff)) groups.set(it._eff, []); groups.get(it._eff).push(it); }
    for (const [R, list] of groups) {
      if (fin && R >= fin - 5000 && R <= fin + FINALE_MS) { list.forEach((it) => { it._join = fin + FINALE_MS; it._fin = true; }); continue; } // revealed at the finale
      list.sort((a, b) => (hash(seed, `dv${a.key}`) - hash(seed, `dv${b.key}`)) || cmpStr(a.key, b.key));
      const shows = list.filter((it) => it.kind === 'p').slice(0, DEV_MAX);
      const end = R + DEV_MS + shows.length * DEV_SLIDE + 500;
      list.forEach((it) => { it._join = end; });
      sp.push({ type: 'develop', id: `dv:${R}`, t: R, end, block: true, mosaic: true, list, shows });
    }
    // the challenge
    const ch = S.live.ch;
    if (ch && ch.id && +ch.end) {
      const at = +ch.at || +ch.end - 5 * MIN, end = +ch.end;
      sp.push({ type: 'ring', id: `ch:${ch.id}`, t: at, end, block: false, text: String(ch.t || '') });
      const tagged = items.filter((it) => it.coll === 'media' && !it._disp && (it.m === ch.id || (ch.m && it.m === ch.m && it.at >= at && it.at <= end + MIN))).sort(cmpMt);
      if (tagged.length) {
        sp.push({ type: 'chmosaic', id: `chm:${ch.id}`, t: end, end: end + CH_MOSAIC, block: true, mosaic: true, list: tagged.slice(-120), text: String(ch.t || '') });
        let W = end + 120e3, win = null;
        const seen = S.winSeen[ch.id];
        if (ch.win) { for (let j = 1; j <= 6; j++) if (seen !== undefined && seen <= end + j * CH_MOSAIC - 3000) { W = end + j * CH_MOSAIC; break; } win = tagged.find((it) => it.id === ch.win || it.key === ch.win) || null; }
        if (!win) win = (S.autoWin[ch.id] && tagged.find((it) => it.key === S.autoWin[ch.id])) || tagged.slice().sort((a, b) => (a.at - b.at) || cmpStr(a.key, b.key))[0];
        sp.push({ type: 'winner', id: `chw:${ch.id}`, t: W, end: W + WIN_MS, block: true, item: win, text: String(ch.t || '') });
      }
    }
    sp.sort((a, b) => a.t - b.t || cmpStr(a.id, b.id));
    const blocks = sp.filter((s) => s.block).map((s) => [s.t, s.end]);
    const blocked = (s) => { const a = t0 + s * L, b = a + L; for (const [x, y] of blocks) if (a < y && b > x) return true; return false; };
    // ---------- the entrance chain ----------
    const ent = items.filter((it) => !it._disp && (it.kind === 'g' || it.s >= 0)).sort(cmpMt);
    const slotOf = new Map(), bySlot = new Map();
    // The true mosaic on screen: a photo with more than MZ_RAIN heroes still waiting at its own slot rains into its cells.
    const rain = mzE && effMode() === 'mosaic', taken = [];
    let prev = -Infinity;
    for (const it of ent) {
      const own = Math.ceil((it.mt0 + LEAD - t0) / L);
      let s = Math.max(own, prev + 1);
      for (let g = 0; g < 20000 && blocked(s); g++) s++;
      if (rain) {
        let lo = 0, hi = taken.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (taken[m] < own) lo = m + 1; else hi = m; }
        if (taken.length - lo >= MZ_RAIN) continue;
        taken.push(s);
      }
      slotOf.set(it.key, s); bySlot.set(s, it); prev = s;
    }
    for (const it of items) {
      if (slotOf.has(it.key)) it._join = t0 + slotOf.get(it.key) * L + REV_LEAVE;
      else if (!it._disp) it._join = t0 + Math.ceil((it.mt0 + LEAD - t0) / L) * L;
    }
    // ---------- slideshow pool (photos and videos), mosaic order ----------
    const pool = items.filter((it) => it.kind !== 'g').sort(cmpEff);
    const poolEff = pool.map((it) => it._eff);
    const joins = items.slice().sort((a, b) => (a._join - b._join) || cmpStr(a.key, b.key));
    const mosaicEnds = sp.filter((s) => s.mosaic).map((s) => s.end).sort((a, b) => a - b);
    // the photo mosaic's idle camera starts again from each entrance and from the end of each reveal sequence
    const mzMarks = mzE ? [...bySlot.keys()].map((s) => t0 + s * L).concat(sp.filter(mzSeqOf).map((s) => s.end)).sort((a, b) => a - b) : [];
    return { t0, seed, items, sp, blocked, slotOf, bySlot, pool, poolEff, joins, mosaicEnds, last: prev, mzMarks };
  }
  function plan() { if (S.planV !== S.version || !S.plan) { S.plan = buildPlan(); S.planV = S.version; } return S.plan; }
  // How many pool items were approved by time T (binary search on the sorted effective times).
  function countBy(p, T) { let lo = 0, hi = p.poolEff.length; while (lo < hi) { const m = (lo + hi) >> 1; if (p.poolEff[m] <= T) lo = m + 1; else hi = m; } return lo; }
  function pickRaw(p, tag, idx, start) {
    const n = countBy(p, start - LEAD);
    return n ? { n, i: hash(p.seed + (S.role === 'slides' ? ':slides' : ''), `${tag}${idx}`) % n } : { n: 0, i: -1 };
  }
  function pick(p, tag, idx, start, prevStart) {
    const a = pickRaw(p, tag, idx, start);
    if (a.i < 0) return null;
    const b = pickRaw(p, tag, idx - 1, prevStart);
    const i = (a.i === b.i && a.n > 1) ? (a.i + 1) % a.n : a.i;
    return p.pool[i];
  }
  // A guest's video keeps its slide for its whole clip: it may start at every 4th slot and hold the screen for up to 4
  // slots (18 s), until an entrance or a special needs it. Every screen works this out the same way from the plan.
  const VS = 4;
  const vmod = (s) => ((s % VS) + VS) % VS;
  function vidSpan(p, s, it) {
    if (!it || it.kind !== 'v' || vmod(s)) return 1;
    const want = clamp(Math.ceil(((+it.du || 15000) + 700) / L), 1, VS);
    let n = 1;
    while (n < want && !p.blocked(s + n) && !p.bySlot.has(s + n)) n++;
    return n;
  }
  function anchorPick(p, j) {
    const a = p.t0 + j * L, it = pick(p, 'sl', j, a, a - L);
    const b = p.t0 + (j - VS) * L, before = pick(p, 'sl', j - VS, b, b - L); // the video that may have had the screen until now
    if (!it || it !== before || vidSpan(p, j - VS, before) < VS) return it;
    const r = pickRaw(p, 'sl', j, a);
    return r.n > 1 ? p.pool[(r.i + 1) % r.n] : it;
  }
  // The video slide that started at an earlier slot and still has the screen at slot s: {it, j, n}, or null.
  function vidHold(p, s) {
    const j = s - vmod(s);
    if (j === s || p.blocked(j) || p.bySlot.has(j)) return null;
    const it = anchorPick(p, j), n = vidSpan(p, j, it);
    return n > s - j ? { it, j, n } : null;
  }
  function mixPick(p, s) {
    if (!vmod(s)) return anchorPick(p, s);
    const a = p.t0 + s * L, it = pick(p, 'sl', s, a, a - L), prev = vidHold(p, s - 1);
    if (!it || !prev || it !== prev.it) return it;
    const r = pickRaw(p, 'sl', s, a);
    return r.n > 1 ? p.pool[(r.i + 1) % r.n] : it;
  }
  // What a screen shows at server time T: {slot, kind, current, item, special}.
  function at(T) {
    const p = plan(), mode = effMode(), slot = Math.floor((T - p.t0) / L);
    const spNow = p.sp.filter((s) => s.block && s.t <= T && T < s.end).pop();
    if (spNow) {
      let current = `special:${spNow.type}`, item = null;
      if (spNow.type === 'winner' && spNow.item) { item = spNow.item; current = `winner:${item.key}`; }
      if (spNow.type === 'develop' && T >= spNow.t + DEV_MS) { const i = Math.floor((T - spNow.t - DEV_MS) / DEV_SLIDE); item = spNow.shows[i] || null; }
      return { slot, kind: 'special', current, item, special: spNow.type };
    }
    if (mode === 'slide') {
      const sl = clamp(+S.wall.sl || 6000, 3000, 15000), k = Math.floor((T - p.t0) / sl);
      const it = pick(p, 'ss', k, p.t0 + k * sl, p.t0 + (k - 1) * sl);
      return { slot, kind: it ? 'slide' : 'idle', current: it ? `slide:${it.key}` : null, item: it, special: null };
    }
    // (the true photo mosaic has its heroes: a new photo's slide flies into its home cell)
    if (mode === 'mosaic' && !mzOn()) return { slot, kind: 'mosaic', current: 'mosaic', item: null, special: null };
    const e = p.bySlot.get(slot);
    if (e && T < p.t0 + slot * L + REV_DONE) return { slot, kind: 'entrance', current: e.key, item: e, special: null };
    if (e) return { slot, kind: mode === 'reveal' || mode === 'mosaic' ? 'mosaic' : 'idle', current: mode === 'reveal' || mode === 'mosaic' ? 'mosaic' : null, item: null, special: null };
    if (mode === 'mix') {
      const h = vidHold(p, slot), it = h ? h.it : mixPick(p, slot);
      return { slot, kind: it ? 'slide' : 'idle', current: it ? `slide:${it.key}` : null, item: it, special: null };
    }
    return { slot, kind: 'mosaic', current: 'mosaic', item: null, special: null };
  }

  // =============================================================================================== the director ===
  // Every 250 ms: turn the plan into acts for the next few seconds (acts have fixed ids, so adding one twice is free).
  const nameOf = (seat) => (seat >= 0 ? S.names.get(seat) || '' : '');
  const missionOf = (m) => {
    if (!m) return '';
    if (S.live.ch && S.live.ch.id === m) return String(S.live.ch.t || '');
    const ms = (S.pub && Array.isArray(S.pub.ms)) ? S.pub.ms : [];
    const f = ms.find((x) => x && x.id === m);
    return f ? String(f.t || '') : '';
  };
  function aspect() { return stage ? stage.width / Math.max(1, stage.height) : 16 / 9; }
  function maxTiles() { if (!stage) return 120; return clamp(Math.round((stage.width * stage.height) / (56 * 56 * 1.6)), 24, 400); }
  const BOX = { x0: 0.02, y0: 0.15, x1: 0.98, y1: 0.86 };
  function tilesFor(list, keep, joinAt) {
    const g = window.EFX.grid(list.length, { aspect: aspect(), box: BOX, gap: 0.08 });
    const out = [];
    list.forEach((it, i) => {
      const c = cellFor(it.key, keep);
      if (!c || !g[i]) return;
      out.push({ bitmap: ATLAS.canvas, sx: c.sx, sy: c.sy, sw: CELL, sh: CELL, x: g[i].x, y: g[i].y, r: g[i].r, id: it.key, at: joinAt ? joinAt(it) : null });
    });
    return out;
  }
  function membersAt(p, T) {
    const list = [];
    for (const it of p.joins) { if (it._join > T) break; list.push(it); }
    return list.slice(-maxTiles());
  }
  function photoOf(it, need) { // a decoded display picture (selfie / photo / a video's poster), requested when missing
    if (!it) return null;
    const which = it.kind === 'v' ? 't' : 'd';
    const b = bitmapNow(`${which}:${it.key}`);
    if (!b) wantBitmap(it.key, which);
    if (need) need.add(`${which}:${it.key}`);
    return b;
  }
  function director() {
    if (!stage || !S.running) return;
    const T = now(), p = plan(), mode = effMode(), cur = Math.floor((T - p.t0) / L);
    const need = new Set(), keepCells = new Set(), want = new Set();
    const pre = S.pub && T < +S.pub.o;
    // the true photo mosaic in this mode: its heroes fly into their home cells and the collage stays away
    const mzShow = mode === 'mosaic' && mzOn();
    mzTick(T, p, mode);
    // ---------- specials: announcements, the challenge, the disposable reveal, the finale ----------
    for (const s of p.sp) {
      if (s.end < T - 2000 || s.t > T + 6000) continue;
      want.add(s.id);
      const base = { keys: [], t: s.t, end: s.end, group: s.id };
      if (mzSeqOf(s)) mzSeq(s, T, need, base);
      else if (s.type === 'ann') addAct(window.EFX.countdown({ id: s.id, t: s.t, endsAt: s.cdEnd, label: s.text, style: 'full', finish: 3 }), Object.assign(base, { sig: `${s.cdEnd}|${s.text}`, type: 'ann' }));
      else if (s.type === 'ring') addAct(window.EFX.countdown({ id: s.id, t: s.t, endsAt: s.end, label: fill('Challenge: {0}', s.text), style: 'corner', corner: ringCorner(), finish: 0 }), Object.assign(base, { sig: `${s.end}|${s.text}|${ringCorner()}|${lang()}`, type: 'ring' }));
      else if (s.type === 'chmosaic') mosaicAct(s.id, s.t, s.list, keepCells, { ms: CH_MOSAIC, end: s.end, group: s.id });
      else if (s.type === 'winner' && s.item) {
        const ph = photoOf(s.item, need);
        if (s.t <= T + 4000 && (ph || s.t <= T + 600)) {
          addAct(window.EFX.reveal({ id: s.id, t: s.t, photo: ph, name: nameOf(s.item.s), caption: tr('Winner!'), mission: s.text }),
            Object.assign(base, { sig: `${s.item.key}|${!!ph}|${lang()}`, keys: [s.item.key], type: 'rv', item: s.item }));
        }
      } else if (s.type === 'develop') {
        mosaicAct(s.id, s.t, s.list.slice(0, 300), keepCells, { ms: DEV_MS, end: s.t + DEV_MS, develop: true, group: s.id });
        s.shows.forEach((it, i) => {
          const t = s.t + DEV_MS + i * DEV_SLIDE;
          if (t > T + 6000 || t + DEV_SLIDE < T - 1000) return;
          const ph = photoOf(it, need);
          addAct(window.EFX.slide({ id: `${s.id}:s${i}`, t, photo: ph, ms: DEV_SLIDE, seed: `${s.id}:${i}`, caption: it.cp, name: nameOf(it.s), video: it.kind === 'v' }),
            { sig: `${it.key}|${!!ph}`, keys: [it.key], t, end: t + DEV_SLIDE, type: 'slide', item: it, group: s.id });
          const h = hash(p.seed, `${s.id}:b${i}`);
          addAct(window.EFX.burst({ id: `${s.id}:b${i}`, t: t + 600, x: i % 2 ? 0.76 : 0.24, y: 0.2 + (h % 10) / 100, kind: KINDS[h % KINDS.length], hue: HUES[(h >>> 5) % HUES.length], bright: true, rocket: true }),
            { sig: 'b', keys: [], t, end: t + 4000, type: 'burst', group: s.id });
        });
      } else if (s.type === 'finale') {
        const photos = finalePhotos(p, need);
        if (s.t <= T + 1500 && !ACTS.has(s.id)) { // added once: its drone figure is built when it is added
          addAct(window.EFX.finale({ id: s.id, t: s.t, title: finaleTitle(), names: finaleNames(), date: S.pub ? fmtDate(+S.pub.o, S.pub.tz) : '', photos, end: 'kamuro', drones: true }),
            Object.assign(base, { sig: 'f', type: 'finale' }));
        }
      }
    }
    // A special that is no longer planned (an announcement replaced, a challenge cancelled) leaves the sky.
    for (const [id, a] of [...ACTS]) if (a.group && !want.has(a.group) && a.end > T) dropAct(id);
    // ---------- one act per slot: entrance, slide or an ambient burst ----------
    if (mode === 'mix' || mode === 'reveal' || mzShow) {
      laneClear('ss', T);
      for (let s = cur - VS; s <= cur + 3; s++) {
        const a = p.t0 + s * L;
        // an earlier slot matters only while a video that started there may still be playing
        if (s < cur - 1 && (mode !== 'mix' || pre || vmod(s) || p.blocked(s) || p.bySlot.has(s) || (anchorPick(p, s) || {}).kind !== 'v')) continue;
        if (p.blocked(s)) { lane('slot', s, null); continue; }
        const e = p.bySlot.get(s);
        if (e) {
          if (a + REV_DONE < T) continue;
          const ph = photoOf(e, need);
          if (!ph && a > T + 1000) continue; // its picture is decoding: added when ready, or 1 s before it starts
          let slotPos = null;
          if (mode === 'reveal') {
            const mem = membersAt(p, a + REV_LEAVE), i = mem.indexOf(e);
            if (i >= 0) { const g = window.EFX.grid(mem.length, { aspect: aspect(), box: BOX, gap: 0.08 }); slotPos = g[i] || null; }
          } else if (mzShow) slotPos = mzSlot(e.key); // its home cell (none until the layout holds it: added again then)
          const up = e.kind !== 'g';
          lane('slot', s, window.EFX.reveal({ id: `rv:${e.key}:${s}`, t: a, photo: ph, name: up ? nameOf(e.s) : e.nm, wish: up ? '' : e.wi, caption: up ? e.cp : '', mission: up ? missionOf(e.m) : '', upload: up, slot: slotPos, salute: !up }),
            { sig: `${!!ph}|${slotPos ? `${slotPos.x.toFixed(4)},${slotPos.y.toFixed(4)},${slotPos.r.toFixed(4)}` : '-'}|${nameOf(e.s)}|${lang()}`, keys: [e.key], t: a, end: a + REV_DONE, type: 'rv', item: e, slot: slotPos || undefined });
          if (mzShow) mzHero(e, s, a, slotPos);
        } else if (mode === 'mix' && !pre) {
          // fireworks keep going over the slideshow: a burst high in the sky, above the photo, most slides
          if (s >= cur - 1) for (const side of [0, 1]) { const sky = slideSkyAct(p, s, a, side); lane('amb', `${s}:${side}`, sky, sky ? { sig: 'a', keys: [], t: a, end: a + 6000, type: 'burst' } : undefined); }
          if (vidHold(p, s)) { lane('slot', s, null); continue; } // a guest's video from an earlier slot still has the screen
          const it = mixPick(p, s);
          if (!it) { lane('slot', s, null); continue; }
          const ph = photoOf(it, need), n = vidSpan(p, s, it), ms = n * L;
          lane('slot', s, window.EFX.slide({ id: `sl:${s}:${it.key}${n > 1 ? `:${n}` : ''}`, t: a, photo: ph, ms, seed: `sl:${s}`, caption: it.cp, name: nameOf(it.s), mission: missionOf(it.m), video: it.kind === 'v' }),
            { sig: `${!!ph}|${lang()}`, keys: [it.key], t: a, end: a + ms, type: 'slide', item: it });
        } else if (mode === 'reveal' || pre || mzShow) {
          const amb = ambientAct(p, s, a);
          if (amb) lane('slot', s, amb, { sig: 'a', keys: [], t: a, end: a + 6000, type: 'burst' }); else lane('slot', s, null);
        } else lane('slot', s, null);
      }
    } else {
      laneClear('slot', T); laneClear('amb', T);
      if (mode === 'slide') {
        const sl = clamp(+S.wall.sl || 6000, 3000, 15000), k = Math.floor((T - p.t0) / sl);
        for (let i = k - 1; i <= k + 2; i++) {
          const a = p.t0 + i * sl;
          const it = p.sp.some((x) => x.block && a < x.end && a + sl > x.t) ? null : pick(p, 'ss', i, a, a - sl);
          if (!it) { lane('ss', `${sl}:${i}`, null); continue; }
          const ph = photoOf(it, need);
          lane('ss', `${sl}:${i}`, window.EFX.slide({ id: `ss:${sl}:${i}:${it.key}`, t: a, photo: ph, ms: sl, seed: `ss:${i}`, caption: it.cp, name: nameOf(it.s), mission: missionOf(it.m), video: it.kind === 'v' }),
            { sig: `${!!ph}|${lang()}`, keys: [it.key], t: a, end: a + sl, type: 'slide', item: it });
        }
      } else laneClear('ss', T);
      if (mode === 'book') for (let s = cur - 1; s <= cur + 3; s++) { const amb = ambientAct(p, s, p.t0 + s * L); lane('amb', `b${s}`, amb, amb ? { sig: 'a', keys: [], t: p.t0 + s * L, end: p.t0 + s * L + 6000, type: 'burst' } : undefined); }
    }
    // ---------- the mosaic (reveal and mosaic modes): everyone who has arrived, newest last ----------
    // (a photo mosaic event draws its true mosaic instead, under every act: stageBack)
    if ((mode === 'reveal' || mode === 'mosaic') && !mzShow) {
      const T2 = T + 1500, mem = membersAt(p, T2);
      let tc = 0;
      for (const it of mem) tc = Math.max(tc, it._join);
      for (const e of p.mosaicEnds) if (e <= T2) tc = Math.max(tc, e);
      if (mem.length) {
        const id = `mo:${tc}`;
        if (mosaicAct(id, tc, mem, keepCells, { main: true, end: Infinity, joinFrom: tc - 1 })) {
          for (const [oid, a] of ACTS) if (a.main && oid !== id && a.end === Infinity) a.end = Math.max(tc, T) + 600; // superseded
        }
      }
    } else for (const [id, a] of [...ACTS]) if (a.main) dropAct(id);
    // ---------- decode ahead: the next few entrances ----------
    for (let s = cur; s <= cur + 4; s++) { const e = p.bySlot.get(s); if (e) photoOf(e, need); }
    pinned = need;
    sideEffects(T, p);
  }
  // A mosaic act from a list of items (atlas cells); rebuilt only when the plan or the screen's shape changed.
  function mosaicAct(id, t, list, keepCells, o) {
    list.forEach((it) => keepCells.add(it.key));
    const sig = `${S.version}|${list.length}|${aspect().toFixed(3)}|${ATLAS.gen}`;
    const cur = ACTS.get(id);
    if (cur && cur.sig === sig) return false;
    const tiles = tilesFor(list, keepCells, o.joinFrom !== undefined ? (it) => (it._join >= o.joinFrom ? it._join : null) : null);
    return addAct(window.EFX.mosaic({ id, t, items: tiles, ms: o.ms, develop: !!o.develop }),
      { sig, keys: list.map((it) => it.key), t, end: o.end, type: 'mosaic', main: !!o.main, group: o.group });
  }
  // two a slide, one in each half of the sky, at different moments (bright ones: the flash gate spaces them)
  function slideSkyAct(p, s, a, side) {
    const h = hash(p.seed, `sky${s}:${side}`);
    if (h % 5 === 4) return null;
    const sh = showAt(a);
    return window.EFX.burst({ id: `sky:${s}:${side}`, t: a + 500 + side * 2200 + (h >>> 8) % 1400, x: (side ? 0.56 : 0.1) + ((h >>> 4) % 34) / 100, y: 0.09 + ((h >>> 12) % 8) / 100, kind: sh.kinds[(h >>> 16) % sh.kinds.length], hue: sh.hues[(h >>> 20) % sh.hues.length], size: 0.85, bright: true, rocket: true });
  }
  function ambientAct(p, s, a) {
    const h = hash(p.seed, `amb${s}`);
    const sh = showAt(a);
    if ((h % 100) / 100 >= 0.5 * sh.busy) return null;
    return window.EFX.burst({ id: `amb:${s}`, t: a + 900 + (h >>> 8) % 1500, x: 0.15 + ((h >>> 4) % 70) / 100, y: 0.16 + ((h >>> 12) % 18) / 100, kind: sh.kinds[(h >>> 16) % sh.kinds.length], hue: sh.hues[(h >>> 20) % sh.hues.length], size: 0.8, bright: false, rocket: true });
  }
  // The stage's own firework show (event-stage.js SHOWS); the night sky keeps the full mix.
  function showAt(T) {
    const lk = lookAt(T), sh = window.EStage && window.EStage.SHOWS && window.EStage.SHOWS[lk];
    return sh || { kinds: KINDS, hues: HUES, busy: 1 };
  }
  function finalePhotos(p, need) {
    const fin = finAt();
    const list = p.items.filter((it) => it.kind !== 'g' && it._join <= fin + FINALE_MS).sort((a, b) => (b.hl - a.hl) || (b.mt0 - a.mt0) || cmpStr(a.key, b.key)).slice(0, 48);
    const out = [];
    for (const it of list) { const b = bitmapNow(`t:${it.key}`); if (b) out.push(b); else wantBitmap(it.key, 't'); need.add(`t:${it.key}`); }
    return out;
  }
  function finaleTitle() {
    const pb = S.pub || {}, n = (S.live.fin && S.live.fin.n) || pb.n || '';
    if (pb.tp === 'wedding') return 'Shubh Vivah'; // no-i18n (§4.2)
    if (pb.tp === 'birthday') return n ? fill('Happy Birthday {0}', n) : (pb.t || '');
    // an occasion: its own line with the name ("Merry Christmas, Amma"), translated (event-sky.js TEMPLATES)
    const T0 = window.ES && ES.TEMPLATES && ES.TEMPLATES[pb.tp], w = T0 && T0.finale && T0.finale.i18n && T0.finale.words[0];
    if (w && n) { // (EFX writes up to two lines of 32 letters: a long greeting breaks at the space nearest its middle)
      const g = fill(w, n);
      if (Array.from(g).length <= 32) return g;
      let at = -1;
      for (let i = g.indexOf(' '); i >= 0; i = g.indexOf(' ', i + 1)) if (at < 0 || Math.abs(i - g.length / 2) < Math.abs(at - g.length / 2)) at = i;
      return at > 0 ? `${g.slice(0, at)}\n${g.slice(at + 1)}` : g;
    }
    return pb.t || '';
  }
  function finaleNames() { const pb = S.pub || {}; return String((S.live.fin && S.live.fin.n) || pb.n || ''); }
  // The challenge ring sits in a top corner away from the QR (the guest counter is top left).
  function ringCorner() { return !S.wall.qh && S.wall.qp === 'tr' ? 'tl' : 'tr'; }

  // Chimes, the video layer, banners, counters and status lines: things that follow the plan but are not EFX acts.
  function sideEffects(T, p) {
    // arrival chime: main screen only, sound on, at most one every 5 s
    if (S.role === 'main' && S.sound) {
      for (const a of ACTS.values()) if (a.type === 'rv' && a.burstAt > S.chimeCheck && a.burstAt <= T) chime();
    }
    S.chimeCheck = T;
    videoLayer(T);
    renderFaces(T);
    if (S.role === 'main' && MU.on && !MU.src && !MU.busy) musicStart(); else musicTick();
    // banners from live.ann / pub.an (style 'b'): a gold ticker for 20 s
    const banner = p.sp.filter((s) => s.type === 'banner' && s.t <= T && T < s.end).pop();
    showBanner(banner);
    // special captions
    const spNow = p.sp.filter((s) => s.block && s.t <= T && T < s.end).pop();
    let line = '';
    if (spNow && spNow.type === 'chmosaic') line = fillEn('Challenge: {0}', spNow.text);
    else if (spNow && spNow.type === 'develop') line = 'Revealed! See all the photos';
    setText($('wSpecial'), line);
    if (spNow && spNow.type === 'ann' && S.annSaid !== spNow.id) { S.annSaid = spNow.id; setText($('wLive'), spNow.text); }
    // before the event opens
    const pre = S.pub && T < +S.pub.o;
    if (document.body.classList.contains('pre') !== !!pre) { document.body.classList.toggle('pre', !!pre); buildMark(); }
    const opens = $('wOpens');
    if (pre) { opens.hidden = false; setText(opens, fillEn('Opens in {0}', fmtLeft(+S.pub.o - T))); } else opens.hidden = true;
    statusLine();
    mzLines(T, p);
    if (S.countV !== S.version) { S.countV = S.version; renderCount(); }
  }

  // ==================================================================================================== video ===
  const VID = { key: null, url: null, start: 0, loading: false };
  const flashTodo = [];
  // fl: 0 calm (checked), 1 flashy, 2 the check failed, null not checked yet. Only a checked calm clip plays at full
  // brightness; 'skip' leaves out the clips found flashy.
  const dimmed = (fl) => fl !== 0;
  function queueFlash(key) {
    if (!flashTodo.includes(key)) flashTodo.push(key);
    setTimeout(flashWork, 3000);
  }
  function videoLayer(T) {
    const v = $('wVid');
    if (!v) return;
    let cur = null;
    for (const a of ACTS.values()) if (a.type === 'slide' && a.item && a.t <= T && T < a.end - 300 && (!cur || a.t > cur.t)) cur = a;
    const it0 = cur && cur.item && cur.item.kind === 'v' ? cur.item : null;
    const it = it0 ? (S.items.get(it0.key) || it0) : null; // the latest copy: its flash check may have finished meanwhile
    const skip = it && it.fl === 1 && S.wall.fl === 'skip';
    if (!it || skip) { stopVideo(); return; }
    if (VID.key === it.key && VID.start === cur.t) { v.classList.toggle('dim', dimmed(it.fl)); placeVideo(v, it); return; }
    stopVideo();
    VID.key = it.key; VID.start = cur.t; VID.loading = true;
    bytesOf(it.key).then((rec) => {
      if (VID.key !== it.key || VID.start !== cur.t) return;
      const b = rec && rec.d;
      if (!b || isImage(b)) { VID.loading = false; return; }
      VID.url = URL.createObjectURL(new Blob([b], { type: sniff(b) }));
      v.src = VID.url; v.hidden = false; v.classList.toggle('dim', dimmed((S.items.get(it.key) || it).fl));
      placeVideo(v, it);
      const off = Math.max(0, (now() - cur.t) / 1000);
      v.addEventListener('loadedmetadata', () => { try { if (off < (v.duration || 0)) v.currentTime = off; } catch (e) { /* not seekable */ } }, { once: true });
      v.play().then(() => v.classList.add('on')).catch(() => { v.classList.add('on'); });
      VID.loading = false;
    }).catch(() => { VID.loading = false; });
  }
  function placeVideo(v, it) {
    if (!stage) return;
    const box = slideBox(), W = stage.width, H = stage.height, w = it.w || 640, h = it.h || 360, k = Math.min((W * box.w) / w, (H * box.h) / h);
    const vw = Math.round(w * k), vh = Math.round(h * k);
    v.style.width = `${vw}px`; v.style.height = `${vh}px`; v.style.left = `${Math.round((W - vw) / 2)}px`; v.style.top = `${Math.round(H * box.y - vh / 2)}px`;
  }
  function stopVideo() {
    const v = $('wVid');
    if (!VID.key || !v) return;
    VID.key = null; VID.start = 0;
    v.classList.remove('on');
    try { v.pause(); } catch (e) { /* none */ }
    const url = VID.url; VID.url = null;
    setTimeout(() => { if (!VID.key) { v.removeAttribute('src'); try { v.load(); } catch (e) { /* none */ } v.hidden = true; } if (url) URL.revokeObjectURL(url); }, 700);
  }
  // Flash analysis on the wall too (§4.24): one video at a time, in the background, on the window that owns the data.
  async function flashWork() {
    if (flashWork.busy || !S.leader) return;
    flashWork.busy = true;
    try {
      while (flashTodo.length) {
        const key = flashTodo.shift(), it = S.items.get(key);
        if (!it || it.kind !== 'v' || it.fl != null) continue;
        let fl = 2; // a failed check is not a calm clip: it stays dimmed
        try {
          const rec = await bytesOf(key);
          if (!rec || !rec.d) fl = null; // not downloaded yet: checked when it is (ingest, restore)
          else if (window.EM && window.EM.video && window.EM.video.flashScore) fl = (await window.EM.video.flashScore(new Blob([rec.d], { type: sniff(rec.d) }), { maxMs: 16000 })).flashy ? 1 : 0;
        } catch (e) { fl = 2; }
        if (fl === null) { await sleep(500); continue; }
        const cur = S.items.get(key);
        if (cur) { cur.fl = fl; post({ t: 'items', items: [cur] }); saveSoon(); }
        await sleep(500);
      }
    } finally { flashWork.busy = false; }
  }

  // ==================================================================================================== sound ===
  let audio = null;
  function audioCtx() {
    try { if (!audio) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = new A(); } if (audio.state === 'suspended') audio.resume().catch(noop); } catch (e) { audio = null; }
    return audio;
  }
  // Two sine partials with an ADSR envelope, volume 0.4, at most one every 5 s.
  function chime() {
    const t = Date.now();
    if (t - S.lastChime < 5000) return false;
    const ac = audioCtx();
    if (!ac || ac.state !== 'running') return false;
    S.lastChime = t;
    try {
      const c = ac.currentTime, out = ac.createGain(); out.gain.value = 0.4; out.connect(ac.destination);
      for (const [f, a] of [[880, 0.8], [1320, 0.4]]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, c); g.gain.linearRampToValueAtTime(a, c + 0.02); g.gain.linearRampToValueAtTime(a * 0.55, c + 0.22);
        g.gain.setValueAtTime(a * 0.55, c + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, c + 1.7);
        o.connect(g); g.connect(out); o.start(c); o.stop(c + 1.8);
      }
      setTimeout(() => { try { out.disconnect(); } catch (e) { /* gone */ } }, 2200);
    } catch (e) { return false; }
    S.chimes.push(t); if (S.chimes.length > 50) S.chimes.shift();
    return true;
  }

  // ===================================================================================================== DOM bits ===
  function setText(el, s) { if (!el) return; if (!s) { if (!el.hidden) el.hidden = true; return; } if (el.textContent !== s) el.textContent = s; el.hidden = false; }
  let toastT = 0;
  function toast(s) { const el = $('wToast'); setText(el, s); clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }
  function showBanner(b) {
    const el = $('wTicker'), span = $('wTickerText');
    if (!b) { if (!el.hidden) el.hidden = true; S.bannerId = null; return; }
    if (S.bannerId === b.id) return;
    S.bannerId = b.id;
    span.textContent = b.text; el.classList.add('short'); el.hidden = false;
    requestAnimationFrame(() => { el.classList.toggle('short', span.scrollWidth <= el.clientWidth - 24); });
    setText($('wLive'), b.text);
  }
  function statusLine() {
    let s = '';
    if (S.paused || Date.now() < S.quotaUntil) s = "Paused for a moment — we'll be right back";
    else if (S.offline) s = 'Offline – showing saved photos';
    setText($('wStatus'), s);
  }
  function renderPub() {
    const p = S.pub;
    if (!p) return;
    $('wHead').hidden = false;
    $('wTitle').textContent = p.t || '';
    // (no names line when the title already says them: "Happy Birthday, Amma" over "Amma")
    const names = p.n && !String(p.t || '').toLocaleLowerCase().includes(String(p.n).toLocaleLowerCase().trim()) ? p.n : '';
    $('wNames').textContent = names; $('wNames').hidden = !names;
    document.title = p.t ? `${p.t} – Event Sky` : document.title;
    const world = (window.ES && Array.isArray(ES.WORLDS) && ES.WORLDS.includes(p.w)) ? p.w : 'golden-manor';
    $('wBg').style.backgroundImage = `url("assets/worlds/scenes/${world}.jpg")`;
    renderQr();
    const who = p.ct || 'the hosts';
    setText($('wKeep'), fillEn('Photos are kept until {0}. To remove yours, use the event page or ask {1}.', fmtDate(+p.x, p.tz), who));
    renderCount();
    buildMark();
  }
  // Approved check-ins this screen holds (not the doorbell counter, which any phone can push up).
  function renderCount() {
    let n = 0;
    for (const it of S.items.values()) if (it.kind === 'g') n++;
    setText($('wCount'), n === 1 ? '1 guest' : (n ? fillEn('{0} guests', n) : ''));
  }
  let qrFor = '';
  function renderQr() {
    const box = $('wQr');
    if (!S.pub || !S.code) { box.hidden = true; return; }
    const url = ES.urls.guest(S.code, { lang: S.pub.l && S.pub.l !== 'en' ? S.pub.l : undefined });
    if (qrFor !== url) { try { ES.QR.draw($('wQrCanvas'), url, 6); qrFor = url; } catch (e) { warn('qr', e); } }
    $('wCode').textContent = fillEn('Code {0}', S.code);
    box.className = `w-qr ${QP.includes(S.wall.qp) ? S.wall.qp : 'br'} ${QS.includes(S.wall.qs) ? S.wall.qs : 'm'}`;
    box.hidden = !!S.wall.qh;
  }

  // ================================================================================================ wall settings ===
  function applyWall(w) {
    if (!w || typeof w !== 'object') return;
    const prev = JSON.stringify(S.wall);
    const n = Object.assign({}, S.wall);
    if (MODES.includes(w.md)) n.md = w.md;
    if (QS.includes(w.qs)) n.qs = w.qs;
    if (QP.includes(w.qp)) n.qp = w.qp;
    if (typeof w.qh === 'boolean') n.qh = w.qh;
    if (typeof w.snd === 'boolean') n.snd = w.snd;
    if (Number.isFinite(+w.t0) && +w.t0 > 0) n.t0 = +w.t0;
    if (Number.isFinite(+w.sl) && +w.sl >= 3000 && +w.sl <= 15000) n.sl = +w.sl;
    if (w.fl === 'dim' || w.fl === 'skip') n.fl = w.fl;
    if (LOOK_CYCLE.includes(w.sg)) n.sg = w.sg;
    if (w.ar === null || w.ar === undefined || w.ar === '') n.ar = ''; // (absent on the server: no arena held)
    else if (/^[a-z]+-[cde]$/.test(w.ar)) { n.ar = w.ar; if (window.EStage && window.EStage.load) window.EStage.load(w.ar); }
    S.wall = n;
    { const b = $('wBtnStage'); if (b) b.setAttribute('aria-pressed', String(n.sg !== 'sky')); }
    if (prev !== JSON.stringify(n)) { boxMemo = null; if (VID.key) { const it = S.items.get(VID.key); if (it) placeVideo($('wVid'), it); } }
    if (JSON.stringify(n) === prev) return;
    S.sound = !!n.snd;
    if (S.sound) audioCtx();
    const b = $('wBtnSound'); if (b) b.setAttribute('aria-pressed', String(S.sound));
    renderQr(); buildMark(); bump();
  }
  function setWall(patch, say) {
    applyWall(Object.assign({}, S.wall, patch));
    if (say) toast(say);
    post({ t: 'wall', wall: S.wall });
    saveSoon();
    if (S.linked && S.code) ES.live.set(S.code, { wall: patch }).catch((e) => warn('settings', e));
  }
  function nextMode(d) { const i = MODES.indexOf(S.wall.md); const md = MODES[(i + (d || 1) + MODES.length) % MODES.length]; setWall({ md }, MODE_NAMES[md]); }
  function setMode(md) { if (MODES.includes(md)) setWall({ md }, MODE_NAMES[md]); return S.wall.md; }
  function cycleSize(d) {
    const i = QS.indexOf(S.wall.qs);
    const j = d === 0 ? (i + 1) % QS.length : clamp(i + d, 0, QS.length - 1);
    setWall({ qs: QS[j], qh: false });
  }
  function cycleCorner() { const i = QP.indexOf(S.wall.qp); setWall({ qp: QP[(i + 1) % QP.length], qh: false }); }
  function toggleQr() { const qh = !S.wall.qh; setWall({ qh }, qh ? 'QR code hidden' : 'QR code shown'); return !qh; }
  // ---------- background music (the main screen only, so mirrored screens don't play it twice) ----------
  // The occasion's tune (event-cine.js: Happy Birthday for a birthday, else the celebration tune) loops by default; the
  // Song button plays a song from this device instead (kept until the page reloads). Louder in the finale. A browser
  // allows sound only after a tap: until then a "Tap for music" chip shows. The choice is kept per event on this device.
  const MU = { on: true, file: null, name: '', src: null, gain: null, loopBuf: null, loopKind: '', busy: false, asked: false };
  const muKey = () => `luts:es-wall-music:${S.code}`;
  function musicPref() { try { const v = JSON.parse(localStorage.getItem(muKey()) || 'null'); if (v && typeof v.on === 'boolean') MU.on = v.on; } catch (e) { /* defaults */ } }
  function musicSave() { try { localStorage.setItem(muKey(), JSON.stringify({ on: MU.on })); } catch (e) { /* storage full */ } }
  const musicLevel = () => (finAt() && now() >= finAt() && now() < finAt() + FINALE_MS ? 0.55 : (mzSeqNow() ? 0.55 : 0.3));
  function musicButtons() { const b = $('wBtnMusic'); if (b) b.setAttribute('aria-pressed', String(MU.on)); }
  async function musicStart() {
    if (S.role !== 'main' || !MU.on || MU.src || MU.busy || !S.running) return;
    const ac = audioCtx();
    if (!ac) return;
    if (ac.state !== 'running') { $('wMusicHint').hidden = false; return; }
    $('wMusicHint').hidden = true;
    MU.busy = true;
    try {
      let buf = null;
      if (MU.file) {
        try { buf = await ac.decodeAudioData(await MU.file.arrayBuffer()); } catch (e) { MU.file = null; MU.name = ''; toast('That song did not open. Try another one.'); }
      }
      if (!buf && window.ESCine && ESCine.loop) {
        const kind = (S.pub && S.pub.tp) === 'birthday' ? 'birthday' : 'tune';
        if (MU.loopKind !== kind || !MU.loopBuf) { const l = await ESCine.loop(kind); MU.loopBuf = l && l.buffer; MU.loopKind = kind; }
        buf = MU.loopBuf;
      }
      if (!buf || !MU.on || MU.src) return;
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buf; src.loop = true;
      g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(musicLevel(), ac.currentTime + 1.5);
      src.connect(g); g.connect(ac.destination); src.start();
      MU.src = src; MU.gain = g;
    } catch (e) { warn('music', e); } finally { MU.busy = false; }
  }
  function musicStop() {
    const s = MU.src, g = MU.gain;
    MU.src = null; MU.gain = null;
    if (!s) return;
    try { g.gain.setTargetAtTime(0, audio.currentTime, 0.25); } catch (e) { /* closed */ }
    setTimeout(() => { try { s.stop(); s.disconnect(); } catch (e) { /* stopped */ } }, 1400);
  }
  function toggleMusic() {
    MU.on = !MU.on; musicSave(); musicButtons();
    if (MU.on) { musicStart(); toast('Music on'); } else { musicStop(); $('wMusicHint').hidden = true; toast('Music off'); }
  }
  function pickSong(f) {
    if (!f) return;
    MU.file = f; MU.name = f.name.replace(/\.[^.]+$/, ''); MU.on = true; musicSave(); musicButtons();
    musicStop(); setTimeout(() => { musicStart(); }, 300);
    toast(`${tr('Now playing')}: ${MU.name}`);
  }
  function musicTick() {
    if (!MU.gain || !audio) return;
    try { MU.gain.gain.setTargetAtTime(musicLevel(), audio.currentTime, 0.6); } catch (e) { /* closed */ }
  }

  // ---------- the guests' faces along the top ----------
  // Everyone who checked in, oldest first, as round photos with their names, sliding to the end of the row and back
  // when they don't all fit (never a second copy of anyone); still with reduced motion, or when they all fit. The newest
  // glows for a few seconds. Hidden in the finale, which writes in that part of the sky.
  let facesSig = '';
  function renderFaces(T) {
    const box = $('wFaces'), track = $('wFacesTrack');
    if (!box) return;
    const fin = finAt(), inFinale = fin && T >= fin - 500 && T < fin + FINALE_MS;
    const list = [...S.items.values()].filter((it) => it.kind === 'g' && it.st === 1 && !reportHidden(it) && it.mt0 <= T).sort((a, b) => a.mt0 - b.mt0);
    const ready = list.map((it) => { const b = bitmapNow(`t:${it.key}`); if (!b) wantBitmap(it.key, 't'); return b; });
    const newest = list.length ? list[list.length - 1] : null, glow = newest && T - newest.mt0 < 8000 ? newest.key : '';
    box.classList.toggle('away', !!inFinale || mzArtAt(T)); // (the true mosaic takes that part of the screen)
    const sig = `${list.map((it, i) => `${it.key}:${!!ready[i]}:${it.nm || ''}`).join('|')}|${glow}`;
    if (sig === facesSig) return;
    facesSig = sig;
    box.hidden = !list.length || S.role === 'slides';
    if (box.hidden) return;
    const chip = (it, b) => {
      const d = document.createElement('span'); d.className = `w-face${it.key === glow ? ' new' : ''}`;
      const Z = 256, c = document.createElement('canvas'); c.width = c.height = Z; // (sharp up to 190 CSS px on a 1.35x screen)
      const g = c.getContext('2d');
      g.beginPath(); g.arc(Z / 2, Z / 2, Z / 2 - 2, 0, Math.PI * 2); g.closePath(); g.save(); g.clip();
      let drawn = false;
      if (b) { try { const s = Math.max(Z / (b.width || Z), Z / (b.height || Z)), w = (b.width || Z) * s, h = (b.height || Z) * s; g.drawImage(b, (Z - w) / 2, (Z - h) / 2, w, h); drawn = true; } catch (e) { drawn = false; } } // (closed meanwhile: a soft reload)
      if (!drawn) { g.fillStyle = '#2a1f4d'; g.fillRect(0, 0, Z, Z); g.fillStyle = '#ffe2a6'; g.font = `700 ${Z * 0.46}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Array.from(String(it.nm || '?'))[0].toUpperCase(), Z / 2, Z * 0.54); }
      g.restore();
      const n = document.createElement('span'); n.className = 'w-face-name'; n.textContent = String(it.nm || '');
      d.append(c, n);
      return d;
    };
    track.textContent = '';
    list.forEach((it, i) => track.append(chip(it, ready[i])));
    // When the row is wider than the screen it slides to its end and back, so everyone is seen and each face is there
    // once. (It used to loop with a second copy of the row: with four to eight guests on a phone both copies were on
    // screen together, and a host saw every guest twice: the owner, 5 Dec 2026.)
    requestAnimationFrame(() => {
      const over = track.scrollWidth - box.clientWidth;
      let reduce = false; try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduce = false; }
      const move = over > 4 && !reduce;
      box.classList.toggle('moving', move);
      if (move) {
        track.style.setProperty('--w-faces-shift', `${-Math.round(over)}px`);
        track.style.setProperty('--w-faces-dur', `${Math.max(8, Math.round(over / 45))}s`); // about 45 px a second, each way
      }
    });
  }

  function toggleSound() { const snd = !S.wall.snd; if (snd) audioCtx(); setWall({ snd }, snd ? 'Arrival sound on' : 'Arrival sound off'); return snd; }
  const canLive = () => S.staffRole === 'h' || S.staffRole === 'c';
  async function finale(fromKey) {
    if (canLive()) { await ES.live.finale(S.code); markLive(); return 'live'; }
    if (fromKey) { toast('Only the hosts can start the finale'); return 'denied'; }
    S.localFin = now() + 5000; bump(); post({ t: 'local', localFin: S.localFin }); return 'local';
  }
  async function reveal(fromKey) {
    if (canLive()) { await ES.live.reveal(S.code); markLive(); return 'live'; }
    if (fromKey) { toast('Only the hosts can reveal the photos'); return 'denied'; }
    S.localRev = now(); bump(); post({ t: 'local', localRev: S.localRev }); return 'local';
  }
  function markLive() { dirty.live = true; dirty.media = 'now'; schedSync(); }

  // =========================================================================================== network (leader) ===
  const dirty = { pub: false, live: false, media: false, guests: false, reports: false, key: false, mz: false };
  let watcher = null, syncTimer = 0, packer = null, galleryKey = '';
  function onBell(changed, b, info) {
    S.bell = b || {}; renderCount();
    post({ t: 'bell', bell: S.bell });
    S.offline = false;
    const first = info && info.first;
    if (first) { Object.assign(dirty, { pub: true, live: true, media: 'now', guests: 'now', reports: true, key: !!packer }); S.bellFirst = true; if (MZ.u) dirty.mz = true; }
    const ap = !!(S.pub && S.pub.ap);
    for (const k of changed) {
      if (k === 'o' || k === 'g' || k === 'e') { dirty.media = 'now'; }
      if (k === 'g' || k === 'e' || (k === 'a' && !ap)) dirty.guests = 'now';
      if (k === 'q' && !dirty.media) dirty.media = 'lazy'; // a photographer's photos are shown at once even on approval events
      if (k === 'r') dirty.reports = true;
      if (k === 's') { dirty.pub = true; dirty.key = !!packer; }
      if (k === 'l' || k === 'w') dirty.live = true;
      if (k === 'z') dirty.mz = true; // the photo mosaic moved (a publish, Reveal, Complete, new settings)
    }
    schedSync();
  }
  function schedSync(delay) {
    if (!S.leader) return;
    clearTimeout(syncTimer);
    const t = Date.now();
    let wait = delay || 0;
    if (t < S.quotaUntil) wait = Math.max(wait, S.quotaUntil - t);
    if (S.level === 2) wait = Math.max(wait, S.lastSync + 30e3 - t); // governor level 2: arrivals in batches every 30 s
    if (S.paused) wait = Math.max(wait, S.lastSync + 60e3 - t);      // es_cfg.pause: the cached slideshow, a look a minute
    const urgent = dirty.pub || dirty.live || dirty.media === 'now' || dirty.guests === 'now' || dirty.reports || dirty.key || dirty.mz;
    if (!urgent && (dirty.media === 'lazy' || dirty.guests === 'lazy')) wait = Math.max(wait, S.lastSync + TUNE.lazyGap - t);
    else wait = Math.max(wait, S.lastSync + TUNE.syncGap - t);
    syncTimer = setTimeout(sync, Math.max(0, wait));
  }
  let syncing = null;
  async function sync() {
    if (syncing) { S.resync = true; return syncing; }
    syncing = (async () => {
      const code = S.code;
      S.lastSync = Date.now(); S.syncs++;
      try {
        if (dirty.pub) { const p = await ES.pub.get(code); dirty.pub = false; if (p) setPub(p); else if (S.linked) S.pubMissing = true; }
        if (dirty.live) { const l = await ES.live.get(code); dirty.live = false; setLive(l); }
        if (dirty.key && packer) {
          const k = await ES.gallery.key.get(code); dirty.key = false;
          if (k && k !== galleryKey) { galleryKey = k; try { packer.setKey(k); } catch (e) { warn('packer key', e); } }
        }
        if (dirty.media) { const was = dirty.media; dirty.media = false; try { await pull('media'); } catch (e) { dirty.media = was; throw e; } }
        if (dirty.guests) { const was = dirty.guests; dirty.guests = false; try { await pull('guests'); } catch (e) { dirty.guests = was; throw e; } }
        if (dirty.reports) { // reports only hide items; a failure here never holds up the photos
          try { await pullReports(); dirty.reports = false; } catch (e) { if (e && e.code === 'DENIED') dirty.reports = false; else throw e; }
        }
        if (dirty.mz) { // the photo mosaic (RTDB only; refused before its rules are published: then nothing to show)
          if (!mzLib() || !ES.mosaic) dirty.mz = false;
          else { try { await pullMz(); dirty.mz = false; } catch (e) { if (e && e.code === 'DENIED') dirty.mz = false; else throw e; } }
        }
        if (S.bellFirst && !dirty.media && !dirty.guests) S.synced0 = true; // caught up since boot (the mosaic leader's ready())
        if (S.quotaUntil) { S.quotaUntil = 0; ES.gov.refresh().catch(noop); bump(); }
        S.offline = false;
        postNet();
      } catch (e) { onNetError(e); }
    })().finally(() => { syncing = null; if (S.resync) { S.resync = false; schedSync(); } });
    return syncing;
  }
  function onNetError(e) {
    const c = e && e.code;
    if (c === 'QUOTA') {
      S.quotaUntil = Date.now() + TUNE.quotaBackoff; bump(); schedSync(TUNE.quotaBackoff + 50);
      // ES holds governor level 3 for 60 s after a 429 (and the doorbell at 60 s): ask it again once that has passed.
      clearTimeout(S.govT); S.govT = setTimeout(() => { ES.gov.refresh().then(() => postNet()).catch(noop); }, 61e3);
    }
    else if (c === 'OFFLINE') { S.offline = true; S.offlineAt = Date.now(); schedSync(15e3); }
    else if (c === 'DENIED') { if (!S.items.size && !S.everSynced) notLinked(); else schedSync(60e3); }
    else { warn('sync', e); schedSync(10e3); }
    postNet();
  }
  function postNet() { S.level = ES.gov.state().level; S.paused = !!ES.cfg.cached().pause; post({ t: 'net', offline: S.offline, quotaUntil: S.quotaUntil, level: S.level, paused: S.paused, offset: ES.clock.offset() }); }
  async function pull(coll) {
    const api = coll === 'media' ? ES.media : ES.guests;
    for (let guard = 0; guard < 500; guard++) {
      const r = await api.changes(S.code, { cursor: S.cursors[coll], st: [1, 2, 3], select: SEL[coll], limit: LIMIT[coll] });
      const upd = [], gone = [];
      for (const d of r.items) {
        const res = await ingest(coll, d);
        if (res === 'gone') gone.push(keyOf(coll, d._id)); else if (res) upd.push(res);
      }
      S.cursors[coll] = r.cursor || S.cursors[coll];
      S.everSynced = true;
      if (upd.length) post({ t: 'items', items: upd });
      if (gone.length) post({ t: 'gone', keys: gone, sts: gone.map((k) => (S.gone.get(k) || {}).st || 2) });
      if (upd.length || gone.length) { bump(); saveSoon(); notifyPacker(); }
      if (r.items.length < LIMIT[coll]) break;
    }
  }
  const keyOf = (coll, id) => `${coll === 'guests' ? 'g' : 'm'}:${id}`;
  async function ingest(coll, d) {
    const key = keyOf(coll, d._id), mt = +d.mt || 0;
    const g = S.gone.get(key);
    if (g && g.mt >= mt) return null;                           // an older copy of something already removed
    if (d.st !== 1) { removeItem(key, mt, d.st === 3 ? 3 : 2); return 'gone'; }
    if (d.xp && +d.xp < now() && !d.hl) { removeItem(key, mt, 4); return 'gone'; } // past its full-size window
    S.gone.delete(key);
    const prev = S.items.get(key);
    const it = {
      key, coll, id: String(d._id), kind: coll === 'guests' ? 'g' : (d.kd === 'v' ? 'v' : 'p'),
      s: coll === 'guests' ? (+d._id) : (Number.isInteger(d.s) ? d.s : -1), k: +d.k || 0, fn: String(d.fn || ''), m: String(d.m || ''), cp: String(d.cp || ''),
      w: +d.w || 0, h: +d.h || 0, du: +d.du || 0, mt, mt0: prev && prev.mt0 ? prev.mt0 : mt, at: +d.at || mt, st: 1, rv: +d.rv || 0, hl: !!d.hl, xp: +d.xp || 0,
      by: String(d.by || ''), nm: coll === 'guests' ? String(d.nm || '') : '', wi: coll === 'guests' ? String(d.wi || '') : '', wx: coll === 'guests' && Array.isArray(d.wx) ? d.wx.map(String).slice(0, 9) : [], fl: prev ? prev.fl : null,
      dp: !!((prev && prev.dp) || (coll === 'media' && +d.rv > 0 && +d.rv > (+d.at || mt))),
      hasD: false, hasT: false,
    };
    const rec = coll === 'guests' ? { d: d.im, t: d.im } : { d: d.d, t: d.t };
    it.hasD = !!(rec.d && rec.d.length); it.hasT = !!(rec.t && rec.t.length);
    if (it.hasD || it.hasT) await putBytes(key, rec);
    if (prev) { if (prev.hasD && !it.hasD) it.hasD = prev.hasD; if (prev.hasT && !it.hasT) it.hasT = prev.hasT; }
    S.items.set(key, it);
    if (coll === 'guests') { if (it.nm) S.names.set(it.s, it.nm); }
    if (!S.firstSeen.has(key)) S.firstSeen.set(key, now());
    if (it.kind === 'v' && it.fl == null) queueFlash(key);
    if (prev) { dropBitmaps(key); clearCell(key); mzRetile(key); } // a changed copy (a purge, a re-show): draw it afresh
    return it;
  }
  function removeItem(key, mt, st) {
    S.gone.set(key, { mt: mt || now(), st: st === 3 || st === 4 ? st : 2 }); // 4: expired here, still in the gallery
    if (S.gone.size > 4000) S.gone.delete(S.gone.keys().next().value);
    const it = S.items.get(key);
    if (it && it.coll === 'guests') S.names.delete(it.s);
    S.items.delete(key);
    dropBitmaps(key); clearCell(key);
    if (stage) removeActsWith(key);
    if (VID.key === key) stopVideo();
    // A photo mosaic keeps a photo past its full-size window (st 4 is no removal there): its thumbnail stays for the art.
    // Hidden or erased (st 2, 3): out of the picture on this screen at once, before the leader's next layout.
    if (S.leader) { if (st === 4 && MZ.u) mzKeepThumb(key); else delBytes(key); }
    if (st !== 4) mzUntile(key);
    S.firstSeen.delete(key);
    bump();
  }
  async function pullReports() {
    // On a photo mosaic event one child or rude report hides a photo (Q7), so every report is read, with its reason.
    const mz = !!MZ.u;
    const docs = await ES.fs.query(`events/${S.code}`, { from: 'reports', where: [['n', '>=', mz ? 1 : 3]], select: mz ? ['n', 'at', 'why'] : ['n', 'at'], limit: 300, auth: true });
    S.reports = new Map(docs.map((d) => [d._id, mz ? { n: +d.n || 0, at: +d.at || 0, why: String(d.why || '') } : { n: +d.n || 0, at: +d.at || 0 }]));
    post({ t: 'reports', reports: [...S.reports] }); bump(); saveSoon();
    hideReported();
    if (mz) notifyPacker(); // the mosaic leader takes a hidden photo out of the picture
  }
  // Three reports hide a photo here until a moderator decides (§4.12): every act showing it leaves the stage now.
  function hideReported() {
    if (MZ.view) for (const it of S.items.values()) if (reportHidden(it)) mzUntile(it.key);
    if (!stage) return;
    for (const it of S.items.values()) if (reportHidden(it)) { removeActsWith(it.key); if (VID.key === it.key) stopVideo(); }
  }
  function setPub(p) {
    const prevX = S.pub && S.pub.x;
    S.pub = p; renderPub(); bump(); post({ t: 'pub', pub: p }); saveSoon();
    if (watcher && watcher.setOpensAt) watcher.setOpensAt(+p.o);
    if (prevX && prevX !== p.x && packer && packer.poke) packer.poke();
    if (MZ.lead) { try { MZ.lead.update({ cap: p.cap && +p.cap.lim > 0 ? p.cap : undefined, closesAt: +p.c || 0 }); } catch (e) { warn('mosaic leader', e); } }
    checkEnded();
  }
  function setLive(l) {
    l = l || {};
    const ch = l.ch;
    if (ch && ch.id && ch.win && S.winSeen[ch.id] === undefined) S.winSeen[ch.id] = (S.live.ch && S.live.ch.id === ch.id) ? now() : (+ch.end || now()) - 60e3;
    if (l.fin && +l.fin.at && !(S.finSeen && S.finSeen.at === +l.fin.at)) S.finSeen = { at: +l.fin.at, seen: now() };
    S.live = l; if (l.wall) applyWall(l.wall);
    bump(); post({ t: 'live', live: l, winSeen: S.winSeen, finSeen: S.finSeen }); saveSoon();
    autoWinner();
  }
  // No winner picked by the hosts within 2 minutes: the most reactions wins, the earliest photo breaks a tie.
  async function autoWinner() {
    const ch = S.live.ch;
    if (!S.leader || !ch || !ch.id || ch.win || S.autoWin[ch.id] || autoWinner.busy) return;
    const wait = +ch.end + 120e3 - 9000 - now();
    if (wait > 0) { clearTimeout(autoWinner.t); autoWinner.t = setTimeout(autoWinner, Math.min(wait, 10 * MIN)); return; }
    if (now() > +ch.end + 120e3) return;
    autoWinner.busy = true;
    try {
      const p = plan(), sp = p.sp.find((s) => s.type === 'chmosaic' && s.id === `chm:${ch.id}`);
      if (!sp) return;
      const gi = await giMap(sp.list.map((it) => it.id));
      const rx = gi.size ? ((await ES.reactions(S.code)) || {}) : {};
      let best = null, bs = -1;
      for (const it of sp.list.slice().sort((a, b) => (a.at - b.at) || cmpStr(a.key, b.key))) {
        const g = gi.get(it.id), r = g !== undefined ? rx[g] || {} : {}, sc = (+r.h || 0) + (+r.f || 0) + (+r.w || 0) + (+r.c || 0);
        if (sc > bs) { bs = sc; best = it; }
      }
      if (best) { S.autoWin[ch.id] = best.key; bump(); post({ t: 'autowin', id: ch.id, key: best.key }); }
    } catch (e) { warn('winner', e); } finally { autoWinner.busy = false; }
  }
  // Gallery indexes for media ids: from this device's packer, else from the newest gallery pages (staff have the key).
  async function giMap(ids) {
    const out = new Map(), want = new Set(ids);
    if (packer && packer.giOf) { for (const id of ids) { const g = packer.giOf(id); if (g !== undefined && g !== null) out.set(id, g); } if (out.size) return out; }
    try {
      const m = await ES.gallery.manifest(S.code, { maxAge: 30e3 });
      if (!m || !m.pc) return out;
      const key = ES.b64u.dec(galleryKey || await ES.gallery.key.get(S.code));
      for (let n = m.pc - 1; n >= Math.max(0, m.pc - 3) && want.size; n--) {
        const items = await ES.gallery.page(S.code, n, key, { vr: m.vr });
        for (const x of items) if (want.has(x.id)) { out.set(x.id, x.gi); want.delete(x.id); }
      }
    } catch (e) { warn('gallery index', e); }
    return out;
  }
  function checkEnded() {
    if (!S.pub || S.ended) return false;
    if (now() <= +S.pub.x) return false;
    S.ended = true;
    endShow();
    purgeCache().catch(noop);
    card({ title: S.pub.t || '', text: fillEn('This event has ended. Photos were kept until {0}.', fmtDate(+S.pub.x, S.pub.tz)) });
    return true;
  }

  // ============================================================================================ state in IndexedDB ===
  // At most one save every 10 s, and only when something changed (an 8 h night of arrivals must not write constantly).
  let saveT = 0;
  function saveSoon() {
    if (!S.leader) return;
    S.saveDirty = true;
    if (!saveT) saveT = setTimeout(() => { saveT = 0; if (S.saveDirty) saveState().catch(noop); }, TUNE.saveEvery);
  }
  function snapshot() {
    return {
      v: 1, code: S.code, at: Date.now(), cursors: S.cursors, items: [...S.items.values()].map(meta), gone: [...S.gone].slice(-1500),
      names: [...S.names], reports: [...S.reports], wall: S.wall, pub: S.pub, live: S.live, bell: S.bell, winSeen: S.winSeen, autoWin: S.autoWin,
      staffRole: S.staffRole, offset: now() - Date.now(), offline: S.offline, quotaUntil: S.quotaUntil, level: S.level, paused: S.paused,
    };
  }
  function meta(it) { const o = {}; for (const k of Object.keys(it)) if (k[0] !== '_') o[k] = it[k]; return o; }
  async function saveState() { if (!S.code || S.ended) return; S.saveDirty = false; await ES.idb.put('cursors', `wall/${S.code}`, snapshot()); }
  function absorb(s, all) {
    if (!s || s.code !== S.code) return false;
    if (s.cursors) S.cursors = s.cursors;
    if (Array.isArray(s.items)) {
      S.items = new Map(s.items.filter((it) => it && it.key).map((it) => [it.key, Object.assign({}, it)]));
      for (const it of S.items.values()) if (it.kind === 'v' && it.fl == null) queueFlash(it.key); // restored before its check ran
    }
    if (Array.isArray(s.gone)) S.gone = new Map(s.gone.map(([k, v]) => [k, typeof v === 'number' ? { mt: v, st: 2 } : v]));
    if (Array.isArray(s.names)) S.names = new Map(s.names);
    if (Array.isArray(s.reports)) S.reports = new Map(s.reports);
    if (s.wall) applyWall(s.wall);
    if (s.winSeen) S.winSeen = Object.assign({}, s.winSeen, S.winSeen);
    if (s.autoWin) S.autoWin = Object.assign({}, s.autoWin, S.autoWin);
    if (all) {
      if (s.pub) { S.pub = s.pub; renderPub(); }
      if (s.live) S.live = s.live;
      if (s.bell) { S.bell = s.bell; renderCount(); }
      if (s.staffRole) S.staffRole = s.staffRole;
      if (Number.isFinite(+s.offset)) S.offset = +s.offset;
      S.offline = !!s.offline; S.quotaUntil = +s.quotaUntil || 0; S.level = +s.level || 0; S.paused = !!s.paused;
    }
    bump();
    return true;
  }
  async function restoreState(all) {
    try { const s = await ES.idb.get('cursors', `wall/${S.code}`); return absorb(s, all); } catch (e) { return false; }
  }
  async function purgeCache() {
    try { for (const x of await ES.idb.list('blobs', `${S.code}/w/`)) await ES.idb.del('blobs', x.key); } catch (e) { /* best effort */ }
    try { await ES.idb.del('cursors', `wall/${S.code}`); } catch (e) { /* best effort */ }
  }

  // =================================================================== two windows on one machine (BroadcastChannel) ===
  let bc = null;
  function post(m) { if (bc && S.leader) { try { bc.postMessage(m); } catch (e) { /* closed */ } } }
  function onMessage(ev) {
    const m = ev.data || {};
    if (m.t === 'hello') { if (S.leader) { try { bc.postMessage({ t: 'snap', snap: snapshot() }); if (MZ.rec) bc.postMessage({ t: 'mz', mz: MZ.rec }); } catch (e) { /* closed */ } } return; }
    if (S.leader) { if (m.t === 'wallset' && m.patch) setWall(m.patch); return; }
    switch (m.t) {
      case 'snap': absorb(m.snap, true); S.gotSnap = true; startShow(); break;
      case 'items': for (const it of m.items || []) { const prev = S.items.get(it.key); S.items.set(it.key, Object.assign({}, it)); if (it.coll === 'guests' && it.nm) S.names.set(it.s, it.nm); if (!S.firstSeen.has(it.key)) S.firstSeen.set(it.key, now()); if (prev && prev.mt !== it.mt) { dropBitmaps(it.key); clearCell(it.key); recent.delete(it.key); mzRetile(it.key); } } bump(); break;
      case 'gone': (m.keys || []).forEach((k, i) => removeItem(k, now(), (m.sts || [])[i])); break;
      case 'mz': mzMerge(m.mz, { quiet: true }); break;
      case 'pub': S.pub = m.pub; renderPub(); bump(); checkEnded(); break;
      case 'live': S.live = m.live || {}; if (m.winSeen) S.winSeen = m.winSeen; if (m.finSeen) S.finSeen = m.finSeen; if (S.live.wall) applyWall(S.live.wall); bump(); break;
      case 'wall': applyWall(m.wall); break;
      case 'bell': S.bell = m.bell || {}; renderCount(); break;
      case 'reports': S.reports = new Map(m.reports || []); bump(); hideReported(); break;
      case 'net': S.offline = !!m.offline; S.quotaUntil = +m.quotaUntil || 0; S.level = +m.level || 0; S.paused = !!m.paused; if (Number.isFinite(+m.offset)) S.offset = +m.offset; bump(); break;
      case 'autowin': S.autoWin[m.id] = m.key; bump(); break;
      case 'local': if (m.localFin) S.localFin = m.localFin; if (m.localRev) S.localRev = m.localRev; bump(); break;
      default: break;
    }
  }
  // Resolves true when this window holds the network (the Web Lock), false when another window does.
  function elect() {
    const name = `es-wall-fetch-${S.code}`;
    if (!(navigator.locks && typeof navigator.locks.request === 'function') || typeof BroadcastChannel === 'undefined') return Promise.resolve(true);
    try { bc = new BroadcastChannel(`es-wall-${S.code}`); bc.onmessage = onMessage; } catch (e) { return Promise.resolve(true); }
    return new Promise((resolve) => {
      navigator.locks.request(name, { ifAvailable: true }, (lock) => {
        if (!lock) { resolve(false); return undefined; }
        resolve(true);
        return new Promise((release) => { S.releaseLead = release; });
      }).catch(() => resolve(true));
    });
  }
  function waitForLead() {
    navigator.locks.request(`es-wall-fetch-${S.code}`, () => {
      if (S.ended) return undefined;
      becomeLeader().catch((e) => warn('lead', e));
      return new Promise((release) => { S.releaseLead = release; });
    }).catch(noop);
  }

  // ===================================================================================================== boot ===
  async function boot() {
    wireUi();
    if (!window.ES || !window.EFX) { card({ title: 'Something went wrong. Try again.', retry: true }); return; }
    if (P.get('host') === '1') { const c = ES.events.normCode(P.get('e') || ''); location.replace(`event-host.html${ES.CODE_RE.test(c) ? `?e=${c}` : ''}`); return; }
    if (P.get('pair') === '1') { pairing(); return; }
    const code = ES.events.normCode(P.get('e') || '');
    if (!ES.CODE_RE.test(code)) { codeEntry(''); return; }
    S.code = code; S.seed = code; musicPref(); musicButtons();
    const j = P.get('j');
    if (j) {
      stripParam('j');
      const dot = j.indexOf('.'), role = dot > 0 ? j.slice(0, dot) : 'w', secret = dot > 0 ? j.slice(dot + 1) : '';
      try { await ES.roles.join(code, role, secret); } catch (e) {
        if (e && e.code === 'OFFLINE') { card({ title: 'No connection. Trying again…', retry: true }); return; }
        card({ title: 'This invite link no longer works. Ask the hosts for a new one.', pair: true }); return;
      }
    }
    atlasReset();
    const lead = await elect();
    if (!lead) {
      // Another window of this browser already shows this event: take everything from it, ask for nothing.
      S.leader = false;
      await restoreState(true);
      await mzRestore();
      if (S.pub) renderPub();
      try { bc.postMessage({ t: 'hello' }); } catch (e) { /* closed */ }
      setTimeout(() => { if (!S.running && S.pub) startShow(); }, 2500);
      waitForLead();
      return;
    }
    await becomeLeader();
  }
  async function becomeLeader() {
    if (S.leader && S.netStarted) return;
    S.leader = true;
    const code = S.code;
    const had = S.gotSnap ? true : await restoreState(!S.pub);
    await mzRestore();
    let pub = null;
    try { pub = await ES.pub.get(code); } catch (e) {
      if (!(e && e.code === 'OFFLINE')) warn('pub', e);
      if (!S.pub) { card({ title: 'No connection. Trying again…', retry: true }); setTimeout(() => location.reload(), 30e3); return; }
      S.offline = true;
    }
    if (pub) S.pub = pub;
    if (!S.pub) { codeEntry('We couldn\'t find this event. Check the code on the card.'); return; }
    renderPub();
    if (checkEnded()) return;
    if (!ES.staff.uid()) { notLinked(); return; }
    try {
      const ev = await ES.events.get(code), uid = ES.staff.uid();
      S.uid = uid; S.staffRole = ev.host === uid ? 'h' : ((ev.roles || {})[uid] || null);
      // a photo mosaic event (events/{code}.mz; es/{code}/mz/k wins once pullMz has read it)
      if (ev && ev.mz && mzSetN(ev.mz) && !(MZ.rec && MZ.rec.k)) mzMerge({ k: MZ.n });
    } catch (e) { if (e && e.code === 'DENIED') S.staffRole = null; else if (!had) warn('event', e); }
    if (!S.staffRole || !['h', 'c', 'm', 'w'].includes(S.staffRole)) { if (!(S.offline && had && S.staffRole)) { notLinked(); return; } }
    // After the role check: the server-time probe (es/{code}/sync/{uid}) is refused for anyone outside the team, so an
    // account that is not linked to this event (Sky Duel shares luts:fb) would only log a 401.
    await ES.clock.sync(code).catch(noop);
    S.linked = true;
    hideCard();
    S.netStarted = true;
    startShow();
    watcher = ES.bell.watch(code, { mode: 'wall', opensAt: +S.pub.o, onChange: onBell,
      onError: (e) => { if (e && e.code === 'OFFLINE') { S.offline = true; S.offlineAt = Date.now(); postNet(); } else if (e && e.code === 'QUOTA') onNetError(e); },
      // a doorbell that answers again: a sync (its success clears "Offline"; before the opening nothing else would), but
      // never sooner than the 15 s an OFFLINE sync waits: Firestore can fail (5xx) while the doorbell's RTDB answers
      onOk: () => { if (S.offline && !syncing && Date.now() - (S.offlineAt || 0) >= 15e3) schedSync(0); },
      onGov: (lvl) => { S.level = lvl; postNet(); bump(); } });
    window.addEventListener('es:gov', (e) => { S.level = (e.detail && e.detail.level) || 0; S.paused = !!ES.cfg.cached().pause; bump(); });
    window.addEventListener('online', () => { if (watcher) watcher.poke(); });
    startPacker().catch((e) => warn('packer', e));
    mzLeadStart();
    try { bc && bc.postMessage({ t: 'snap', snap: snapshot() }); if (bc && MZ.rec) bc.postMessage({ t: 'mz', mz: MZ.rec }); } catch (e) { /* closed */ }
    setInterval(() => { ES.staff.token().catch(noop); }, 45 * MIN);                                  // keep the sign-in fresh
    setInterval(() => { ES.clock.sync(code).then(() => postNet()).catch(noop); }, 30 * MIN);        // clocks drift
  }
  async function startPacker() {
    if (!window.ESPacker || !['h', 'c', 'w'].includes(S.staffRole)) return;
    try { galleryKey = await ES.gallery.key.get(S.code); } catch (e) { warn('gallery key', e); return; }
    packer = window.ESPacker.start(S.code, { key: galleryKey, prio: S.role === 'main' ? 'main' : 'wall', wallCache: cacheApi });
  }
  const cacheSubs = new Set();
  function notifyPacker() { for (const f of cacheSubs) { try { f(); } catch (e) { /* the packer's */ } } }
  // What the packer reads from this wall: items it can index, thumbnails, names, and when each shows on screen.
  const cacheApi = {
    items() {
      const out = [];
      for (const it of S.items.values()) out.push({ coll: it.coll, id: it.id, s: it.s, k: it.k, kd: it.kind === 'g' ? '' : it.kind, fn: it.fn, m: it.m, cp: it.cp, w: it.w, h: it.h, du: it.du, mt: it.mt, at: it.at, st: 1, rv: it.rv, hl: it.hl, xp: it.xp, by: it.by, nm: it.nm });
      for (const [key, g] of S.gone) { if (g.st === 4) continue; const c = key[0] === 'g' ? 'guests' : 'media'; out.push({ coll: c, id: key.slice(2), st: g.st, mt: g.mt, s: c === 'guests' ? +key.slice(2) : (/^\d+-/.test(key.slice(2)) ? +key.slice(2).split('-')[0] : -1), k: c === 'media' ? +(key.slice(2).split('-')[1] || 0) : 0 }); }
      return out;
    },
    async thumb(coll, id) { const r = await bytesOf(keyOf(coll, id)); return (r && r.t && isImage(r.t)) ? r.t : null; },
    name: (seat) => nameOf(seat),
    showAt(coll, id) {
      const p = plan(), key = keyOf(coll, id), s = p.slotOf.get(key);
      if (s !== undefined) return p.t0 + s * L;
      const it = S.items.get(key);
      return it && it._join ? it._join : null;
    },
    pub: () => S.pub,
    on(f) { cacheSubs.add(f); return () => cacheSubs.delete(f); },
  };

  // ======================================================================================================= show ===
  function startShow() {
    if (S.running || S.ended || !S.pub) return;
    S.running = true;
    hideCard();
    renderPub();
    makeStage();
    buildMark();
    const fontsReady = (window.EFX.ready ? window.EFX.ready() : Promise.resolve()).catch(noop);
    const markReady = (window.EM && window.EM.mark && window.EM.mark.ready ? window.EM.mark.ready() : Promise.resolve()).catch(noop);
    Promise.all([fontsReady, markReady]).then(() => { buildMark(); });
    fontsReady.then(() => { if (S.running) startFrames(); });
    setTimeout(() => { if (S.running && !S.frames) startFrames(); }, 3000); // fonts slow: draw anyway
    clearInterval(S.dirT); S.dirT = setInterval(() => { try { director(); } catch (e) { S.errors++; if (S.errors < 8) warn('director', e); } }, 250);
    clearInterval(S.houseT); S.houseT = setInterval(housekeeping, 30e3);
    clearInterval(S.dogT); S.dogT = setInterval(watchdog, 2000);
    S.lastSoft = Date.now();
    wake();
  }
  function endShow() {
    S.running = false;
    clearInterval(S.dirT); clearInterval(S.houseT); clearInterval(S.dogT);
    cancelAnimationFrame(raf);
    stopVideo();
    if (watcher) { watcher.stop(); watcher = null; }
    if (packer) { try { packer.stop(); } catch (e) { /* stopped */ } packer = null; }
    mzLeadStop();
    mzDropView();
    if (stage) { stage.dispose(); stage = null; }
    closeAllBitmaps();
    if (S.releaseLead) S.releaseLead();
  }
  function housekeeping() {
    if (!stage) return;
    const T = now();
    try { stage.clearBefore(T - 60e3); } catch (e) { warn('clear', e); }
    for (const [id, a] of ACTS) if (a.end < T - 60e3) ACTS.delete(id);
    lanePrune(T - 60e3);
    // Full-size copies past their window leave this screen too (the server deletes them at xp).
    for (const it of [...S.items.values()]) if (it.xp && it.xp < T && !it.hl) removeItem(it.key, T, 4);
    trimBitmaps();
    if (checkEnded()) return;
    if (S.leader && S.saveDirty) saveState().catch(noop);
    // A soft reload every 3 h, when no entrance is on screen.
    if (Date.now() - S.lastSoft >= TUNE.softEvery && !entranceOn(T)) softReload('timer');
  }
  function entranceOn(T) { for (const a of ACTS.values()) if (a.type === 'rv' && a.t - 500 <= T && T < a.end) return true; return false; }
  // No frame for 10 s while visible: rebuild the stage from the cache; if that does not help, reload the page.
  function watchdog() {
    if (!S.running || document.hidden) { S.lastFrameAt = Date.now(); return; }
    // a soft reload under way is the recovery itself (it waits for IndexedDB with no frames): its time does not count,
    // unless it hangs
    if (softReload.busy && Date.now() - (softReload.at || 0) < TUNE.watchdog * 4) { S.lastFrameAt = Date.now(); return; }
    if (Date.now() - S.lastFrameAt <= TUNE.watchdog) return;
    S.watchdogFires++;
    if (S.lastDog && Date.now() - S.lastDog < TUNE.watchdog * 4) { S.hardReloads++; saveState().catch(noop).then(() => location.reload()); return; }
    S.lastDog = Date.now();
    softReload('watchdog');
  }
  // Drops everything drawn (stage, pictures, atlas) and rebuilds it from the state saved in IndexedDB.
  async function softReload(why) {
    if (!S.running || softReload.busy) return;
    softReload.busy = true; softReload.at = Date.now();
    try {
      S.softReloads++; S.lastSoft = Date.now(); S.lastSoftWhy = why; S.softBy[why] = (S.softBy[why] || 0) + 1;
      cancelAnimationFrame(raf);
      stopVideo();
      if (stage) { stage.dispose(); stage = null; }
      mzDropView(); // drawn again from the layout and the cached thumbnails
      ACTS.clear(); LANES.slot.clear(); LANES.ss.clear(); closeAllBitmaps(); recent.clear(); atlasReset();
      // The window that owns the data saves and reads it back; another window keeps what its leader sent it.
      if (S.leader) { await saveState().catch(noop); await restoreState(false); }
      makeStage(); buildMark(); bump();
      startFrames();
    } finally { softReload.busy = false; }
  }
  async function wake() {
    try { if (navigator.wakeLock && !document.hidden && (!S.wl || S.wl.released)) S.wl = await navigator.wakeLock.request('screen'); } catch (e) { /* not allowed here */ }
    try { if (window.LUTSAndroid && typeof window.LUTSAndroid.keepAwake === 'function') window.LUTSAndroid.keepAwake(true); } catch (e) { /* old app */ }
  }

  // ======================================================================================================= cards ===
  function card(o) {
    const c = $('wCard');
    setText($('wCardTitle'), o.title || '');
    setText($('wCardText'), o.text || '');
    setText($('wCardSmall'), o.small || '');
    $('wPin').hidden = true; $('wPinWait').hidden = true;
    $('wCodeForm').hidden = !o.form;
    $('wCardPair').hidden = !o.pair;
    $('wCardRetry').hidden = !o.retry;
    c.hidden = false;
    const f = o.form ? $('wCodeInput') : (o.pair ? $('wCardPair') : (o.retry ? $('wCardRetry') : null));
    if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (e) { /* none */ } }, 50);
  }
  function hideCard() { $('wCard').hidden = true; }
  function notLinked() {
    S.linked = false;
    if (watcher) { watcher.stop(); watcher = null; }
    card({ title: "This screen isn't linked to this event", text: 'Open the big screen from the event console (Screens → Open on another screen), or pair this screen with a PIN.', pair: true });
  }
  function codeEntry(err) {
    card({ title: 'Enter the event code', text: "It's the 6 letters and numbers under the QR code.", form: true, pair: true });
    setText($('wCodeErr'), err || '');
  }
  async function pairing() {
    card({ title: 'Show an event on this TV', text: 'On your phone, open Event Sky → your event → Screens → Pair a TV, and enter:' });
    const pin = $('wPin'), waitEl = $('wPinWait'), qr = $('wPinQr'), ask = $('wPairAsk');
    // The code as text (ABCDE-FGHJK) and as a QR that opens the host console with it filled in.
    const show = (p, text, url) => {
      const t = String(text || (p && ES.pair.format ? ES.pair.format(p) : p) || '');
      pin.textContent = t; pin.setAttribute('aria-label', t.replace(/-/g, '').split('').join(' ')); pin.hidden = !t;
      const u = url || (p && ES.urls.pair ? ES.urls.pair(p) : '');
      if (u && qr && qr.dataset.url !== u) { try { ES.QR.draw(qr, u, 4); qr.dataset.url = u; qr.hidden = false; } catch (e) { qr.hidden = true; } }
    };
    // A host paired this TV: it shows the event only after a yes here (OK on the remote), so a stray code is refused.
    const confirm = ({ code, title }) => new Promise((resolve) => {
      setText($('wPairTitle'), fill('Show “{0}” on this TV?', title || code));
      ask.hidden = false; waitEl.hidden = true;
      const done = (v) => { ask.hidden = true; waitEl.hidden = false; $('wPairYes').onclick = null; $('wPairNo').onclick = null; resolve(v); };
      $('wPairYes').onclick = () => done(true); $('wPairNo').onclick = () => done(false);
      setTimeout(() => { try { $('wPairYes').focus(); } catch (e) { /* none */ } }, 30);
    });
    try { await ES.staff.token(); } catch (e) {
      setText($('wCardSmall'), 'No connection. Trying again…'); $('wCardRetry').hidden = false;
      setTimeout(() => { if (!$('wCard').hidden) location.reload(); }, 20e3); return;
    }
    let h;
    try { h = ES.pair.show({ onPin: show, confirm }); } catch (e) { setText($('wCardSmall'), 'Something went wrong. Try again.'); $('wCardRetry').hidden = false; return; }
    S.pairing = h;
    show(h.pin, h.text, h.url); waitEl.hidden = false;
    h.ready.then((p) => show(p, h.text, h.url)).catch(noop);
    try {
      const code = await h.wait();
      const q = new URLSearchParams({ e: code, tv: '1', screen: 'main' });
      if (P.get('l')) q.set('l', P.get('l'));
      location.replace(`event-wall.html?${q.toString()}`);
    } catch (e) {
      if (e && e.code === 'CLOSED') return;
      setText($('wCardSmall'), e && e.code === 'OFFLINE' ? 'No connection. Trying again…' : 'Something went wrong. Try again.');
      $('wCardRetry').hidden = false; waitEl.hidden = true;
    }
  }
  function stripParam(name) {
    try { const u = new URL(location.href); u.searchParams.delete(name); history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash); } catch (e) { /* old browser */ }
  }
  function leave() {
    // opened from the host's dashboard (event-host.js wallHere): back to that event
    if (P.get('back') === 'host' && S.code) { location.replace(`event-host.html?e=${S.code}`); return; }
    if (window.LUTSNative) { location.replace('index.html'); return; }
    if (history.length > 1) history.back(); else location.replace('index.html');
  }

  // ========================================================================================== keys, remote, touch ===
  const overlayOpen = () => !$('wHelp').hidden || !$('wCard').hidden || !$('wBar').hidden;
  function openHelp() { { const r = $('wHelpMz'); if (r) r.hidden = !MZ.u; } $('wHelp').hidden = false; hideBar(); setTimeout(() => { try { $('wHelpClose').focus(); } catch (e) { /* none */ } }, 30); }
  function closeHelp() { $('wHelp').hidden = true; }
  let barT = 0;
  function showBar() { $('wBar').hidden = false; clearTimeout(barT); barT = setTimeout(hideBar, 6000); }
  function hideBar() { $('wBar').hidden = true; clearTimeout(barT); }
  function dpad(d) {
    if (d === 'left') nextMode(-1);
    else if (d === 'right') nextMode(1);
    else if (d === 'up') cycleSize(1);
    else if (d === 'down') cycleSize(-1);
  }
  function wrapTv() {
    const T = window.LUTSTv;
    if (!T || T.__wall) return;
    const nav = T.nav, ok = T.ok;
    // TvRemote.kt calls these: on the running show the remote drives the wall; on a card it moves focus as usual.
    T.nav = (d) => { if (S.running && !overlayOpen()) { dpad(d); return 'moved'; } return nav(d); };
    T.ok = () => { if (S.running && !overlayOpen()) { toggleQr(); return 'pressed'; } return ok(); };
    T.__wall = true;
  }
  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tgt = e.target;
    if (tgt && tgt.matches && tgt.matches('input, textarea, select')) return;
    const k = e.key;
    if (!$('wHelp').hidden) { if (k === 'Escape' || k === '?') { closeHelp(); e.preventDefault(); } return; }
    if (!$('wCard').hidden) return;
    if (!S.running) return;
    const onButton = tgt && tgt.matches && tgt.matches('button') && !$('wBar').hidden;
    switch (k) {
      case '?': openHelp(); break;
      case 'q': case 'Q': if (e.shiftKey) cycleCorner(); else cycleSize(0); break;
      case 'h': case 'H': toggleQr(); break;
      case 'm': case 'M': nextMode(1); break;
      case 'f': case 'F': finale(true).catch((x) => warn('finale', x)); break;
      case 's': case 'S': toggleSound(); break;
      case 'u': case 'U': toggleMusic(); break;
      case 'v': case 'V': cycleLook(); break;
      case 'r': case 'R': if (!MZ.u) return; mzReveal(true).catch((x) => warn('reveal', x)); break; // photo mosaic: the hosts' Reveal
      case 'ArrowLeft': if (onButton) return; dpad('left'); break;
      case 'ArrowRight': if (onButton) return; dpad('right'); break;
      case 'ArrowUp': if (onButton) return; dpad('up'); break;
      case 'ArrowDown': if (onButton) return; dpad('down'); break;
      case 'Enter': if (onButton) return; toggleQr(); break;
      case 'Escape': hideBar(); break;
      default: return;
    }
    e.preventDefault();
  }
  function wireUi() {
    window.addEventListener('keydown', onKey);
    window.LUTSBack = () => {
      if (!$('wHelp').hidden) { closeHelp(); return true; }
      if (!$('wBar').hidden) { hideBar(); return true; }
      if (S.pairing) { try { S.pairing.cancel(); } catch (e) { /* cancelled */ } }
      leave();
      return true;
    };
    wrapTv();
    $('wTap').addEventListener('click', () => { if (S.running) { if ($('wBar').hidden) showBar(); else hideBar(); } audioCtx(); });
    $('wBtnMode').addEventListener('click', () => { nextMode(1); showBar(); });
    $('wBtnQr').addEventListener('click', () => { toggleQr(); showBar(); });
    $('wBtnSize').addEventListener('click', () => { cycleSize(0); showBar(); });
    $('wBtnSound').addEventListener('click', () => { toggleSound(); showBar(); });
    $('wBtnMusic').addEventListener('click', () => { toggleMusic(); showBar(); });
    $('wBtnStage').addEventListener('click', () => { cycleLook(); showBar(); });
    $('wBtnSong').addEventListener('click', () => { $('wSongIn').click(); showBar(); });
    $('wSongIn').addEventListener('change', () => { const f = $('wSongIn').files && $('wSongIn').files[0]; pickSong(f); $('wSongIn').value = ''; });
    $('wMusicHint').addEventListener('click', () => { audioCtx(); setTimeout(() => { musicStart(); }, 50); });
    // the first tap or key anywhere lets the browser play sound: start the music then
    const unlock = () => { const ac = audioCtx(); if (ac && MU.on && S.role === 'main') setTimeout(() => { musicStart(); }, 50); };
    window.addEventListener('pointerdown', unlock, { passive: true }); window.addEventListener('keydown', unlock);
    $('wBtnFull').addEventListener('click', () => {
      try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(noop); } catch (e) { /* not allowed */ }
      showBar();
    });
    $('wBtnHelp').addEventListener('click', openHelp);
    $('wHelpClose').addEventListener('click', closeHelp);
    $('wCardPair').addEventListener('click', () => { const q = new URLSearchParams({ pair: '1' }); if (S.tv) q.set('tv', '1'); if (P.get('l')) q.set('l', P.get('l')); location.href = `event-wall.html?${q.toString()}`; });
    $('wCardRetry').addEventListener('click', () => location.reload());
    $('wCodeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = window.ES ? ES.events.normCode($('wCodeInput').value) : '';
      if (!window.ES || !ES.CODE_RE.test(c)) { setText($('wCodeErr'), "That isn't an event code."); return; }
      const q = new URLSearchParams({ e: c }); if (S.tv) q.set('tv', '1'); if (P.get('screen')) q.set('screen', P.get('screen')); if (P.get('l')) q.set('l', P.get('l'));
      location.href = `event-wall.html?${q.toString()}`;
    });
    window.addEventListener('resize', () => { MZ.rectMemo = null; facesSig = ''; /* (the faces strip's slide is measured again) */ if (stage) { stage.resize(); buildMark(); bump(); if (VID.key) { const it = S.items.get(VID.key); if (it) placeVideo($('wVid'), it); } } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); S.lastFrameAt = Date.now(); } });
    window.addEventListener('pagehide', () => { if (S.leader) saveState().catch(noop); mzLeadStop(); }); // (hands the lk/mz lease back)
    window.addEventListener('pageshow', (e) => { if (e.persisted) mzLeadStart(); });
  }

  // ================================================================================================= test hooks ===
  window.EventWall = {
    state() {
      const T = now(), a = S.running && S.pub ? at(T) : { slot: 0, kind: 'idle', current: null, special: null };
      const p = S.pub ? plan() : null;
      let queue = 0;
      if (p) for (const [s] of p.bySlot) if (p.t0 + s * L > T) queue++;
      return {
        mode: effMode(), md: S.wall.md, look: lookAt(now()), sg: lookPref(), ar: arenaPref(), role: S.role, slot: a.slot, current: a.current, kind: a.kind, special: a.special, count: p ? p.items.length : 0, queue,
        qr: { s: S.wall.qs, p: S.wall.qp, h: !!S.wall.qh }, level: S.level, offset: S.leader ? ES.clock.offset() : S.offset, now: T,
        phase: p ? (T - p.t0) - a.slot * L : 0, t0: p ? p.t0 : 0, leader: S.leader, linked: S.linked, running: S.running, staffRole: S.staffRole,
        cached: S.paused || Date.now() < S.quotaUntil, offline: S.offline, paused: S.paused, quotaUntil: S.quotaUntil, sound: S.sound, chimes: S.chimes.slice(),
        bitmaps: BM.size, cells: ATLAS.cells.size, acts: ACTS.size, frames: S.frames, lastFrameAt: S.lastFrameAt, watchdog: S.watchdogFires,
        softReloads: S.softReloads, softBy: Object.assign({}, S.softBy), hardReloads: S.hardReloads, syncs: S.syncs, held: p ? p.items.filter((it) => it._disp && it._eff > T).length : 0,
        items: [...S.items.keys()], mark: !!markSprite, ended: S.ended, packer: packer && packer.state ? packer.state() : null, audio: audio ? audio.state : 'none', music: { on: MU.on, playing: !!MU.src, song: MU.name, hint: !$('wMusicHint').hidden }, faces: $('wFacesTrack') ? $('wFacesTrack').children.length : 0,
      };
    },
    get bursts() { return stage ? stage.stats().bright : []; },
    get denied() { return stage ? stage.stats().denied : 0; },
    get chimes() { return S.chimes.slice(); },
    setMode, toggleQr, nextMode, toggleSound,
    finale: () => finale(false),
    reveal: () => reveal(false),
    schedule() { const p = plan(); return [...p.slotOf.entries()].map(([key, slot]) => ({ key, slot, at: p.t0 + slot * L, mt: (S.items.get(key) || {}).mt0, seen: S.firstSeen.get(key) || null })).sort((a, b) => a.slot - b.slot); },
    at: (t) => { const a = at(t); return { slot: a.slot, kind: a.kind, current: a.current, special: a.special }; },
    specials() { return plan().sp.map((s) => ({ type: s.type, id: s.id, t: s.t, end: s.end, n: s.list ? s.list.length : undefined, item: s.item ? s.item.key : undefined })); },
    tune(o) { Object.assign(TUNE, o || {}); return Object.assign({}, TUNE); },
    softReload: () => softReload('hook'),
    stall(ms) { S.stallUntil = Date.now() + (+ms || 0); return S.stallUntil; },
    item(key) { const it = S.items.get(key); return it ? meta(it) : null; },
    flashQueue: () => flashTodo.slice(),
    _dimmed: dimmed,
    _absorb: (s, all) => absorb(s, all),
    _snapshot: () => snapshot(),
    sync: () => sync(),
    _stage: () => stage,
    _acts: () => [...ACTS.entries()].map(([id, a]) => ({ id, type: a.type, t: a.t, end: a.end, keys: a.keys, slot: a.slot || null })),
    mosaic: () => mzState(),
    mzCam(t) { if (!MZ.view || !S.pub) return null; const c = mzCam(+t); return c ? { kind: c.kind, x: c.x, y: c.y, s: c.s, cell: c.cell, hold: !!c.hold } : null; },
    mzReveal: () => mzReveal(false),
    _mzView: () => MZ.view,
  };

  document.addEventListener('DOMContentLoaded', () => { boot().catch((e) => { warn('boot', e); try { card({ title: 'Something went wrong. Try again.', retry: true }); } catch (x) { /* no page */ } }); });
})();
