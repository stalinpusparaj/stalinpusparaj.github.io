/* Light Up the Skies — Photo Mosaic renderer, window.ESMV (reports/Photo mosaic events design.md §7.1, §7.2, §8.1).

   Draws a published layout (mz/ids + mz/a, see ESM.decodeAssignment) on a Canvas 2D: the wall's big screen (from the
   EFX stage's backdrop, so slides, bursts, words and the brand mark stay on top), the host's Live card and explore view,
   and the exports. It never talks to the network or IndexedDB and draws no words: the caller hands it pictures,
   descriptors and layouts. Load it after event-mosaic.js (window.ESM).

   How it stays cheap enough for a TV
   - Its own fit-mode atlas. Each source's picture is drawn whole, aspect kept, long side 64 px, into one slot of a
     1024² canvas while there are at most 256 sources, 2048² past that (32 px slots past 1,024 sources; least recently
     used sources outside the layout are dropped only when even that is full). A cell's crop variant is a
     sub-rectangle of the slot, ESM.variantRect: the very square describe() measured. (The wall's own 2048² atlas keeps
     centre crops, so it cannot give variants 0 and 2.)
   - One cached art canvas, sized to the screen, never cols × 64 px: cols·cp × rows·cp, where cp is the whole device
     pixels a cell gets (at most 128, and at most 4096 px a side). A frame is one drawImage of it through the camera,
     plus the few cells that are animating. A changed cell is redrawn alone; a full redraw (resize, colour match, a new
     target) is queued and done a few milliseconds a frame (TIERS[tier]: budget ms, max cells), the old art scaled up
     meanwhile.
   - Colour match (§6.5) is baked into each cell as a per-channel gain (two blend-mode fills, no pixel readback) that
     takes the tile's mean colour to its mean shifted by ESM.shiftFor: exact at the mean, and the photo keeps its own
     contrast. Nothing from the target is ever drawn over a photo. Only the leader describes sources (§6.3), so for a
     source with no setDescriptor the view measures its own descriptor once, in setTile, from a 64 px copy on a small
     CPU canvas: follower walls, the host's card and the exports show colour match and the pulse like the leader.

   The show (§7.2)
   1. Minute 0: each placeholder cell is the target's 3×3 colours at L×0.35 and chroma×0.6, with an 8% white hairline
      on its top and left edges, and a slow diagonal shimmer over the placeholders (none under reduced motion).
   2. setLayout diffs the cells by (source id, variant), never by index (a removal shifts every index after it), and
      redraws only what changed. Changed cells pop in as a ripple from the source's home cell (mz/n when it names that
      source, else its first cell): LIMITS.ring ms per ring (Chebyshev distance), scale 0 → 1 with a small overshoot,
      and, for small changes, a white glint of alpha ≤ LIMITS.glint that fades over LIMITS.glintOut ms (≥ 300). A cell
      that becomes a placeholder fades over LIMITS.out ms. Under reduced motion every change is a plain fade, no ripple.
      Until its animation starts a cell keeps showing what it showed before; mask(id, until) holds a source back until
      a hero slide lands in its home cell (cellBox gives that slot).
   4. Idle and 5. Reveal: camera(t, plan) is a pure function of server time, the plan and the seed, so two screens in
      one room move together: the reveal's full-frame start on one photo and its log zoom out s0·(1/s0)^ease(u), the
      reveal pulse (colour match up to α 0.6 for 2 s), the idle drift into a cluster and back, and the 3× pop-out.
   Basic §8.1 level of detail: when a cell is drawn at more than 1.5× the art's own cell, the visible cells are drawn
   one by one from the atlas, or from a picture given with setDetail (an LRU of LIMITS.detail) above 64 px.

   API
   ESMV.create({cols, rows, seed, reduced?, tier?: 'tv'|'phone'|'laptop'}) → view   (reduced and tier default to the OS
       setting and a guess, as EFX does)
     view.setTarget(img | ImageData | Uint8Array(cols·rows·27) | null)   mz/tg decoded (any size: it is scaled to
       (cols·3)×(rows·3)), or ESM.describeTarget's output. Bakes the placeholder.
     view.setTile(id, img, w?, h?, nv?) → bool   a source's picture (t, im, or any copy of the same aspect). w × h is
       the size its descriptor was measured at (default: the picture's own); nv its variant count (default: the
       descriptor's, else describe()'s rule). img null drops the picture (its cells show the placeholder). The view
       draws it into the atlas at once and keeps no reference: the caller may close it.
     view.setDescriptor(id, d) → bool   describe()'s bytes (27 × nv), for colour match and the pulse. Optional: without
       it the view uses one it measured from the picture. The same bytes again change nothing.
     view.setTint(0|1|2|'off'|'light'|'strong'|{aL, aC}) → bool (false when unchanged)
     view.setLayout({ids, cells, n} | {ids, a, n}, {at?}) → {changed, anim} | null   ids an array or the comma string,
       cells a Uint16Array (source index·4 + variant; ESM.EMPTY or an index past ids is a placeholder). at: when the
       ripple starts on the draw clock (default: the next draw). null for a layout of another grid size.
     view.mask(id, until?) → [cells]   the cells that use id. With until (draw-clock ms) they keep showing what was
       there (or the placeholder) until then, then ripple in; until null releases them now. A mask set before the
       layout or the picture holds the source arrives holds its cells once they do: only time ends it. A ripple or
       mask more than LIMITS.wait ahead of the draw clock (the clock stepped back) starts at once.
     view.highlight(id | null) → [cells]   "Show all copies": a gold outline pulses on every cell of id
     view.draw(ctx, rect?, t, cam?) → {anim, pending, drawn}   rect {x, y, w, h} in ctx units (default: the canvas);
       cam {x, y, s, pulse?, pop?} (camera()'s result, or rest). The first draw with a non-empty rect sizes the art
       from rect × the ctx's scale if resize() was never called; later size changes need resize().
     view.cellBox(c, rect?, cam?) → {x, y, r, box}   x, y, r as EFX.reveal's slot (fractions of the canvas: rect.cw ×
       rect.ch when given, a rect without them taken as centred in its canvas; no rect: the last draw's rect and
       canvas); box {x, y, w, h} in ctx units
     view.cellAt(px, py, rect?, cam?) → cell | -1;  view.visible(rect?, cam?) → {cells, ids, px}
     view.camera(t, plan?) → {x, y, s, kind: 'rest'|'drift'|'pop'|'reveal', cell, u, pulse, pop, hold, until}
       plan {since (ms of the last entrance; idle starts LIMITS.idle after it), idle?, cells? (cells to drift to: e.g.
       the guests' home cells; any order, repeats ignored), pulse? (true: the 4-minute reveal pulse on the wall), rv? (ms the reveal zoom starts),
       from? (the cell it starts on), hold? (1500 ms full frame), zoom? (9000 ms), s0? (min(cols, rows))}
     view.fit(W, H, pad?) → {x, y, w, h}   the largest rect of the art's aspect, centred
     view.home(id) → cell | -1;  view.at(c) → {id, v} | null;  view.setDetail(id, img | null, w?, h?)   (kept, LRU; a
       picture that no longer draws, such as a closed ImageBitmap, is dropped and the atlas tile shows instead)
     view.resize(w, h, dpr) → bool (false when the art keeps its size);  view.flush() → cells drawn (finishes every
       queued redraw and animation now: exports, tests);  view.canvas() → the art canvas (read only)
     view.stats() → {placed, placeholders, changed, anim, pending, redrawn, fulls, art {w, h, cp}, atlas {size, slot,
       slots, used}, canvases [[w, h]…], maxSide, bytes, …};  view.anims() → [{c, id, kind, at, delay}] (tests)
     view.dispose()   frees every canvas it made (sized 0 × 0); later calls do nothing
   ESMV.camera(t, plan, {seed, cols, rows, reduced}) → the same as view.camera, for a screen without a view
   ESMV.blocks(canvas, tpImg, cols, rows, {highlight: [cells], photo?, dim?, gap? (0.08), soft?, bg?, pad?, rect?})
       → {x, y, w, h, cell, box(c)}   the guest's colour-block picture from mz/tp (one colour per cell): crisp blocks
       with dark gaps (soft: a smooth picture), the highlighted cells outlined in gold, with the guest's own photo in
       them when given, the rest darkened by dim
   ESMV.fit(cols, rows, W, H, pad?);  ESMV.stats() → {canvases, bytes, maxSide} over every live view;  ESMV.LIMITS,
   ESMV.TIERS

STRINGS:
(none: the renderer draws no words; names and cards are the caller's)
*/
(function (root) {
  'use strict';
  if (root.ESMV) return; // loaded twice: the first one stays

  // ================================================================================================== constants ===
  const MAX_SIDE = 4096;
  const ATLAS_SMALL = 1024, ATLAS_BIG = 2048, SLOT = 64, SLOT_SMALL = 32; // 1024² of 64 px slots holds 256 sources
  const CP_MAX = 128;
  const LIMITS = Object.freeze({
    side: MAX_SIDE, slot: SLOT, ring: 8, pop: 320, glint: 0.3, glintIn: 80, glintOut: 360, fade: 300, out: 400,
    detail: 20, idle: 20000, idleSlot: 15000, pulseEvery: 240000, pulse: 2000, hold: 1500, zoom: 9000, shimmer: 7000,
    // a ripple or a mask more than this ahead of the draw clock means the clock stepped back (a TV's own clock, then
    // ES.clock's server offset): it starts now rather than waiting for the old clock to come round again
    wait: 120000,
  });
  // budget: ms of queued art redraws a frame (at least `min` cells, at most `max`: canvas work runs on the GPU after
  // the call returns, so the clock alone under-counts it); anim: most cells animating from one layout (the rest are
  // drawn at once); zoomCells: most cells drawn one by one when zoomed in
  const TIERS = Object.freeze({
    tv: Object.freeze({ budget: 4, min: 64, max: 1200, anim: 400, zoomCells: 300 }),
    phone: Object.freeze({ budget: 5, min: 96, max: 2000, anim: 900, zoomCells: 700 }),
    laptop: Object.freeze({ budget: 8, min: 160, max: 6000, anim: 2400, zoomCells: 1600 }),
  });
  const PULSE_TINT = Object.freeze({ aL: 0.6, aC: 0.6 });
  const PH_FILL = '#0d0b1e', HAIR = 'rgba(255,255,255,0.08)', GOLD = '#ffd36a';

  // ==================================================================================================== helpers ===
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sm = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const back = (u) => { u = clamp(u, 0, 1) - 1; return 1 + 2.3 * u * u * u + 1.3 * u * u; }; // 0 → 1, a small overshoot
  const inOut = (u) => { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const lerp = (a, b, u) => a + (b - a) * u;
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  function engine() {
    const E = root.ESM;
    if (!E || typeof E.labToLinear !== 'function' || typeof E.variantRect !== 'function') throw new Error('ESMV needs event-mosaic.js (window.ESM) loaded first');
    return E;
  }
  const prefersReduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  function guessTier() { // as EFX guesses it
    try {
      if (document.documentElement.classList.contains('tv') || /\b(Android ?TV|GoogleTV|BRAVIA|AFT[A-Z]\w*|SMART-TV|SmartTV)\b/i.test(navigator.userAgent)) return 'tv';
      const s = Math.min(screen.width || 0, screen.height || 0);
      return s && s < 600 ? 'phone' : 'laptop';
    } catch (e) { return 'phone'; }
  }
  // FNV-1a (ESM.fnv1a) with a final avalanche, so `% n` of it uses every bit (plain FNV-1a's low bits barely mix).
  function hashOf(E, str) {
    let h = E.fnv1a(str);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }
  const devScale = (ctx) => { try { const m = ctx.getTransform(); const s = Math.hypot(m.a, m.b); return s > 0 ? s : 1; } catch (e) { return 1; } };

  // Every canvas a view makes is counted here, so a test (or a long night on a TV) can see that dispose() frees them.
  const LIVE = new Set();
  function mkCanvas(w, h) {
    const W = Math.max(1, Math.min(MAX_SIDE, Math.round(w))), H = Math.max(1, Math.min(MAX_SIDE, Math.round(h)));
    let c;
    if (typeof document !== 'undefined' && document.createElement) { c = document.createElement('canvas'); c.width = W; c.height = H; } else if (typeof OffscreenCanvas === 'function') c = new OffscreenCanvas(W, H);
    else throw new Error('ESMV: no canvas here');
    LIVE.add(c);
    return c;
  }
  function freeCanvas(c) { if (!c) return; try { c.width = 0; c.height = 0; } catch (e) { /* gone */ } LIVE.delete(c); }
  const canvasList = (set) => Array.from(set, (c) => [c.width, c.height]);
  const sizeOf = (list) => list.reduce((s, [w, h]) => ({ bytes: s.bytes + w * h * 4, maxSide: Math.max(s.maxSide, w, h) }), { bytes: 0, maxSide: 0 });

  function fit(cols, rows, W, H, pad) {
    const p = clamp(num(pad, 0), 0, 0.45), w0 = num(W, 0) * (1 - 2 * p), h0 = num(H, 0) * (1 - 2 * p);
    const k = Math.max(0, Math.min(w0 / cols, h0 / rows)), w = cols * k, h = rows * k;
    return { x: (num(W, 0) - w) / 2, y: (num(H, 0) - h) / 2, w, h };
  }

  // ==================================================================================================== colour ===
  // The mean real Lab of 9 blocks of a descriptor (or a target cell) at offset o.
  function meanLab(d, o) {
    let L = 0, a = 0, b = 0;
    for (let k = 0; k < 27; k += 3) { L += d[o + k]; a += d[o + k + 1]; b += d[o + k + 2]; }
    return [L / 9 / 2.55, a / 9 - 128, b / 9 - 128];
  }
  // The sRGB factor per channel that takes a tile's mean colour, shifted for tint `from`, to its mean shifted for tint
  // `to` (§6.5's uniform Lab shift, applied as a gain). null when it changes nothing.
  function gainOf(E, d, vo, T, co, to, from) {
    const on = (t) => t && (t.aL || t.aC);
    if (!on(to) && !on(from)) return null;
    const m = meanLab(d, vo), s1 = on(to) ? E.shiftFor(d, vo, T, co, to) : null, s0 = on(from) ? E.shiftFor(d, vo, T, co, from) : null;
    const l0 = E.labToLinear(m[0] + (s0 ? s0.dL : 0), m[1] + (s0 ? s0.da : 0), m[2] + (s0 ? s0.db : 0));
    const l1 = E.labToLinear(m[0] + (s1 ? s1.dL : 0), m[1] + (s1 ? s1.da : 0), m[2] + (s1 ? s1.db : 0));
    const f = [1, 1, 1];
    let any = false;
    for (let i = 0; i < 3; i++) {
      f[i] = clamp(Math.pow(Math.max(l1[i], 0) / Math.max(l0[i], 1e-4), 1 / 2.2), 0.25, 4);
      if (Math.abs(f[i] - 1) > 0.004) any = true;
    }
    return any ? f : null;
  }
  // multiply takes a channel down by f < 1; color-dodge with 1 − 1/f takes it up by f > 1 (cb / (1 − cs) = cb·f).
  const mulOf = (f) => f.map((v) => Math.round(255 * Math.min(v, 1)));
  const dodOf = (f) => f.map((v) => Math.round(255 * (1 - 1 / Math.max(v, 1))));
  function applyGain(g, f, x, y, w, h) {
    if (!f) return;
    const m = mulOf(f), d = dodOf(f), op = g.globalCompositeOperation;
    if (m[0] < 255 || m[1] < 255 || m[2] < 255) { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${m[0]},${m[1]},${m[2]})`; g.fillRect(x, y, w, h); }
    if (d[0] > 0 || d[1] > 0 || d[2] > 0) { g.globalCompositeOperation = 'color-dodge'; g.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; g.fillRect(x, y, w, h); }
    g.globalCompositeOperation = op;
  }

  // ==================================================================================================== camera ===
  // A pure function of (t, plan, seed, grid, reduced): every screen of the event computes the same camera.
  function pulseEnv(a) { return a < 0 || a >= LIMITS.pulse ? 0 : a < 500 ? sm(a / 500) : a < LIMITS.pulse - 500 ? 1 : 1 - sm((a - (LIMITS.pulse - 500)) / 500); }
  function camera(t, plan, env) {
    const E = engine(), p = plan || {}, e = env || {};
    const cols = e.cols | 0, rows = e.rows | 0, C = cols * rows, red = !!e.reduced, seed = e.seed == null ? '' : String(e.seed);
    if (!(cols > 0 && rows > 0)) throw new TypeError('ESMV.camera needs {cols, rows}');
    const T = num(t, 0);
    const centre = (c) => [((c % cols) + 0.5) / cols, (Math.floor(c / cols) + 0.5) / rows];
    const okCell = (c) => Number.isInteger(c) && c >= 0 && c < C;
    const out = (x, y, s, kind, cell, extra) => {
      const ss = Math.max(1, s), hw = 0.5 / ss;
      return Object.assign({ x: clamp(x, hw, 1 - hw), y: clamp(y, hw, 1 - hw), s: ss, kind, cell: okCell(cell) ? cell : -1, u: 0, pulse: 0, pop: null, hold: false, until: null }, extra);
    };
    // 5. The reveal: full frame on one photo, the log zoom out, then the reveal pulse.
    const rv = num(p.rv, NaN), hold = Math.max(0, num(p.hold, LIMITS.hold)), zoom = Math.max(1, num(p.zoom, LIMITS.zoom));
    const zEnd = rv + hold + zoom, rEnd = zEnd + LIMITS.pulse;
    if (Number.isFinite(rv) && T >= rv && T < rEnd) {
      const from = okCell(p.from) ? p.from : -1, [fx, fy] = from >= 0 ? centre(from) : [0.5, 0.5];
      const s0 = red ? 1 : Math.max(1, num(p.s0, Math.min(cols, rows))), a = T - rv;
      if (a < hold) return out(fx, fy, s0, 'reveal', from, { until: rv + hold });
      if (a < hold + zoom) { const u = (a - hold) / zoom; return out(fx, fy, s0 * Math.pow(1 / s0, inOut(u)), 'reveal', from, { u, until: zEnd }); }
      return out(0.5, 0.5, 1, 'reveal', from, { u: 1, pulse: pulseEnv(T - zEnd), until: rEnd });
    }
    // The wall's reveal pulse every 4 minutes (§6.5), on the same server-time grid everywhere.
    const pulse = p.pulse === true ? pulseEnv(((T % LIMITS.pulseEvery) + LIMITS.pulseEvery) % LIMITS.pulseEvery) : 0;
    // 4. Idle: from LIMITS.idle after the last entrance (or the end of a reveal), 15 s slots: drift, pop, drift, pop…
    const since = Math.max(num(p.since, 0), Number.isFinite(rv) && T >= rEnd ? rEnd : -Infinity);
    const a = T - since - Math.max(0, num(p.idle, LIMITS.idle));
    if (a < 0) return out(0.5, 0.5, 1, 'rest', -1, { pulse, until: T - a });
    if (red) return out(0.5, 0.5, 1, 'rest', -1, { pulse });
    const k = Math.floor(a / LIMITS.idleSlot), w = a - k * LIMITS.idleSlot, slotEnd = T - w + LIMITS.idleSlot;
    // plan.cells as a sorted set: two screens that gathered the same home cells in another order (items arrive in any
    // order) still drift to the same cell
    const h = hashOf(E, `${seed}|${since}|${k}`), list = Array.isArray(p.cells) ? Array.from(new Set(p.cells.filter(okCell))).sort((x, y) => x - y) : [];
    const cell = list.length ? list[h % list.length] : h % C;
    if ((k & 1) === 0) { // a Ken Burns drift into a cluster: 6 s in, 3 s held (the caller's name card), 3 s out
      const S = clamp(Math.min(cols, rows) / 8, 1.8, 3.5), [cx, cy] = centre(cell);
      const u = w < 6000 ? inOut(w / 6000) : w < 9000 ? 1 : w < 12000 ? 1 - inOut((w - 9000) / 3000) : 0;
      if (u <= 0) return out(0.5, 0.5, 1, 'rest', -1, { pulse, until: slotEnd });
      return out(lerp(0.5, cx, u), lerp(0.5, cy, u), 1 + (S - 1) * u, 'drift', cell, { u, pulse, hold: w >= 6000 && w < 9000, until: T - w + 12000 });
    }
    const pe = w < 400 ? sm(w / 400) : w < 2000 ? 1 : w < 2400 ? 1 - sm((w - 2000) / 400) : 0; // one tile at 3× for 2 s
    if (pe <= 0) return out(0.5, 0.5, 1, 'rest', -1, { pulse, until: slotEnd });
    return out(0.5, 0.5, 1, 'pop', cell, { u: pe, pulse, pop: { cell, k: 1 + 2 * pe, a: pe }, until: T - w + 2400 });
  }

  // ====================================================================================================== view ===
  function create(opts) {
    const E = engine(), o = opts || {};
    const cols = o.cols | 0, rows = o.rows | 0, C = cols * rows;
    if (!(cols > 0 && rows > 0) || C >= E.EMPTY) throw new TypeError('ESMV.create needs {cols, rows}');
    const seed = o.seed == null ? '' : String(o.seed);
    const tierName = TIERS[o.tier] ? o.tier : guessTier(), TK = TIERS[tierName];
    const reduced = o.reduced != null ? !!o.reduced : prefersReduced();
    const env = Object.freeze({ seed, cols, rows, reduced });
    const shimPhase = hashOf(E, `shimmer|${seed}`) % LIMITS.shimmer;
    const own = new Set();
    const mk = (w, h) => { const c = mkCanvas(w, h); own.add(c); return c; };
    const drop = (c) => { if (c) { own.delete(c); freeCanvas(c); } };
    let disposed = false;

    // ----- state -----
    let T = null, PH = null; // the target (describeTarget bytes) and its dimmed (cols·3)×(rows·3) placeholder picture
    let tint = E.tintFor(0), tintOn = false;
    const recs = new Map(); // id → {id, slot, w, h, nv, nvSet, d, kx, ky, gen, used}
    const AT = { c: null, g: null, size: 0, slot: SLOT, per: 0, slots: 0, free: [], n: 0 };
    let wantId = new Array(C).fill(null); // the layout: what each cell should show
    const wantV = new Uint8Array(C);
    let ids = [], idSet = new Set(), first = new Map(), newest = null;
    const ART = { c: null, g: null, cp: 0, w: 0, h: 0 };
    const drawnKey = new Array(C).fill(null), drawnId = new Array(C).fill(null), drawnV = new Uint8Array(C); // what the art shows
    const phFlag = new Uint8Array(C).fill(1); // 1: the art shows a placeholder there (all of it, before anything is drawn)
    let phCount = C, PHM = null, SH = null, MUL = null, DOD = null, pulseDirty = true, pulseAny = false;
    const dirty = new Uint8Array(C);
    let queue = [], qh = 0;
    const anims = new Map(), masks = new Map(), details = new Map();
    let hl = null, lastRect = null, lastT = -Infinity, useClock = 0;
    const ST = { layouts: 0, changed: 0, redrawn: 0, lastDrawn: 0, committed: 0, fulls: 0, draws: 0, bad: 0 };

    const cx = (c) => c % cols, cy = (c) => (c / cols) | 0;
    const cheb = (a, b) => Math.max(Math.abs(cx(a) - cx(b)), Math.abs(cy(a) - cy(b)));
    const vOfD = (d, v) => Math.min(v, d.length / 27 - 1);
    // The descriptor colour match and the pulse read: the caller's (describe() on the leader), else the one measured
    // here from the picture (r.auto). Only the caller's sets the variant count.
    const descOf = (r) => r.d || r.auto;

    // ----- atlas -----
    const slotXY = (i) => [(i % AT.per) * AT.slot, Math.floor(i / AT.per) * AT.slot];
    function atlasInit() {
      AT.c = mk(ATLAS_SMALL, ATLAS_SMALL); AT.g = AT.c.getContext('2d');
      AT.size = ATLAS_SMALL; AT.slot = SLOT; AT.per = ATLAS_SMALL / SLOT; AT.slots = AT.per * AT.per;
      AT.free = []; for (let i = AT.slots - 1; i >= 0; i--) AT.free.push(i);
    }
    function grow() {
      const old = AT.c, oldPer = AT.per, oldSlot = AT.slot, live = [];
      for (const r of recs.values()) if (r.slot >= 0) live.push(r);
      if (AT.size === ATLAS_SMALL) { // past 256 sources: 2048², same slots; the old atlas is the new one's top-left quarter
        const c = mk(ATLAS_BIG, ATLAS_BIG), g = c.getContext('2d');
        g.drawImage(old, 0, 0);
        AT.c = c; AT.g = g; AT.size = ATLAS_BIG; AT.per = ATLAS_BIG / AT.slot; AT.slots = AT.per * AT.per;
        for (const r of live) r.slot = Math.floor(r.slot / oldPer) * AT.per + (r.slot % oldPer);
      } else if (AT.slot === SLOT) { // past 1,024 sources: 32 px slots in the same 2048²
        const c = mk(ATLAS_BIG, ATLAS_BIG), g = c.getContext('2d');
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        AT.slot = SLOT_SMALL; AT.per = ATLAS_BIG / SLOT_SMALL; AT.slots = AT.per * AT.per;
        live.forEach((r, i) => {
          const ox = (r.slot % oldPer) * oldSlot, oy = Math.floor(r.slot / oldPer) * oldSlot;
          r.slot = i; const [nx, ny] = slotXY(i);
          g.drawImage(old, ox, oy, oldSlot, oldSlot, nx, ny, SLOT_SMALL, SLOT_SMALL);
          r.kx /= 2; r.ky /= 2;
        });
        AT.c = c; AT.g = g;
      } else return false;
      const used = new Set(live.map((r) => r.slot));
      AT.free = []; for (let i = AT.slots - 1; i >= 0; i--) if (!used.has(i)) AT.free.push(i);
      drop(old);
      return true;
    }
    function evict() { // the least recently used source that no cell shows or will show
      const busy = new Set(); for (const a of anims.values()) if (a.id != null) busy.add(a.id);
      for (const id of drawnId) if (id != null) busy.add(id);
      let best = null;
      for (const r of recs.values()) if (r.slot >= 0 && !idSet.has(r.id) && !busy.has(r.id) && (!best || r.used < best.used)) best = r;
      if (best) freeSlot(best);
    }
    function freeSlot(r) {
      if (r.slot < 0) return;
      const [x, y] = slotXY(r.slot);
      try { AT.g.clearRect(x, y, AT.slot, AT.slot); } catch (e) { /* lost */ }
      AT.free.push(r.slot); r.slot = -1; r.gen++; AT.n--;
    }
    function alloc(r) {
      if (!AT.c) atlasInit();
      if (!AT.free.length) grow();
      if (!AT.free.length) evict();
      if (!AT.free.length) return false;
      r.slot = AT.free.pop(); AT.n++;
      return true;
    }
    // The square of the atlas a cell's variant shows: describe()'s crop of the measured w × h, scaled into the slot and
    // pulled in half a pixel, so smoothing never reaches the next slot.
    function cropOf(r, v) {
      const vr = E.variantRect(r.w, r.h, v, r.nv), [x0, y0] = slotXY(r.slot);
      const w = vr.w * r.kx, h = vr.h * r.ky, ix = Math.min(0.5, w / 4), iy = Math.min(0.5, h / 4);
      return { x: x0 + vr.x * r.kx + ix, y: y0 + vr.y * r.ky + iy, w: w - 2 * ix, h: h - 2 * iy };
    }
    function rec(id) {
      let r = recs.get(id);
      if (!r) { r = { id, slot: -1, w: 0, h: 0, nv: 1, nvSet: false, d: null, auto: null, kx: 1, ky: 1, gen: 0, used: 0 }; recs.set(id, r); }
      return r;
    }
    // Only the leader describes sources (design §6.3), so a follower wall, the host's card and the exports would get no
    // descriptor and show colour match (Light is the Free default) and the reveal pulse as off. When the caller gives
    // none, setTile measures one here: the picture at the atlas size on a small CPU canvas, the same variant squares
    // the atlas crops, describe() on each. Colour match reads only a variant's mean, which a 64 px copy gives as well as
    // the leader's. → bytes (27 × variants) | null
    let SC = null, SG = null;
    function autoDesc(img, W, H, nv) {
      try {
        if (!SC) { SC = mk(SLOT, SLOT); SG = SC.getContext('2d', { willReadFrequently: true }); }
        const k = SLOT / Math.max(W, H), sw = Math.max(1, Math.round(W * k)), sh = Math.max(1, Math.round(H * k));
        SG.globalCompositeOperation = 'source-over'; SG.globalAlpha = 1;
        SG.clearRect(0, 0, SLOT, SLOT); SG.imageSmoothingEnabled = true; SG.imageSmoothingQuality = 'high';
        SG.drawImage(img, 0, 0, sw, sh);
        const px = SG.getImageData(0, 0, sw, sh).data, n = W === H || nv === 1 ? 1 : 3, out = new Uint8Array(27 * n);
        for (let v = 0; v < n; v++) {
          const vr = E.variantRect(W, H, v, n), x = Math.min(sw - 1, Math.round(vr.x * k)), y = Math.min(sh - 1, Math.round(vr.y * k));
          const s = Math.max(1, Math.min(sw - x, sh - y, Math.round(vr.w * k))), sq = new Uint8ClampedArray(s * s * 4);
          for (let yy = 0; yy < s; yy++) { const o = ((y + yy) * sw + x) * 4; sq.set(px.subarray(o, o + s * 4), yy * s * 4); }
          out.set(E.describe(sq, s, s), v * 27);
        }
        return out;
      } catch (e) { return null; } // a picture from another origin cannot be read: no colour match for it
    }

    // ----- drawing one cell -----
    const keyOf = (id, v) => {
      if (id == null) return 'p';
      const r = recs.get(id);
      return !r || r.slot < 0 ? 'p' : `${id}\u0001${v}\u0001${r.gen}`;
    };
    function drawPh(g, c, x, y, w, h, hair) {
      if (PH) { g.imageSmoothingEnabled = false; g.drawImage(PH, cx(c) * 3, cy(c) * 3, 3, 3, x, y, w, h); } else { g.fillStyle = PH_FILL; g.fillRect(x, y, w, h); }
      if (hair > 0) { g.fillStyle = HAIR; g.fillRect(x, y, w, hair); g.fillRect(x, y + hair, hair, h - hair); }
    }
    // Draws what cell c shows for (id, v) into the box: its tile with colour match, or the placeholder. → tile drawn?
    function drawContent(g, id, v, c, x, y, w, h, hair, detailOk) {
      const r = id == null ? null : recs.get(id);
      if (!r || r.slot < 0) { drawPh(g, c, x, y, w, h, hair); return false; }
      // a picture with transparent parts never shows what was under it; not under a fade (globalAlpha < 1), where a
      // black underlay at the same alpha would dim the cross-fade by a quarter half-way through
      if (g.globalAlpha >= 1) { g.fillStyle = '#000'; g.fillRect(x, y, w, h); }
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
      let D = detailOk ? details.get(id) : null;
      if (D) { // most recently used last: setDetail drops from the front
        details.delete(id);
        try {
          const vr = E.variantRect(D.w, D.h, v, r.nv);
          g.drawImage(D.img, vr.x, vr.y, vr.w, vr.h, x, y, w, h);
          details.set(id, D);
        } catch (e) { D = null; } // closed by its owner (an ImageBitmap) or broken: dropped, the atlas tile instead
      }
      if (!D) {
        try { const cr = cropOf(r, v); g.drawImage(AT.c, cr.x, cr.y, cr.w, cr.h, x, y, w, h); } catch (e) { drawPh(g, c, x, y, w, h, hair); return false; }
      }
      const d = descOf(r);
      if (tintOn && T && d) applyGain(g, gainOf(E, d, vOfD(d, v) * 27, T, c * 27, tint, null), x, y, w, h);
      r.used = ++useClock;
      return true;
    }
    function setPh(c, on) {
      if (phFlag[c] === (on ? 1 : 0)) return;
      phFlag[c] = on ? 1 : 0; phCount += on ? 1 : -1;
      if (PHM) { const g = PHM.getContext('2d'); if (on) { g.fillStyle = '#fff'; g.fillRect(cx(c), cy(c), 1, 1); } else g.clearRect(cx(c), cy(c), 1, 1); }
    }
    // Brings the art's cell c up to the layout. → redrawn?
    function artCell(c) {
      if (!ART.g) return false;
      const id = wantId[c], v = wantV[c], k = keyOf(id, v);
      if (drawnKey[c] === k) return false;
      const cp = ART.cp, real = drawContent(ART.g, id, v, c, cx(c) * cp, cy(c) * cp, cp, cp, cp >= 6 ? 1 : 0, false);
      drawnKey[c] = real ? k : 'p'; drawnId[c] = real ? id : null; drawnV[c] = v;
      setPh(c, !real);
      ST.redrawn++; ST.lastDrawn++; pulseDirty = true;
      return true;
    }
    function paintAllPh() { // the whole art as placeholders at once (minute 0, or a new target with nothing placed)
      const g = ART.g, cp = ART.cp;
      if (PH) { g.imageSmoothingEnabled = false; g.drawImage(PH, 0, 0, cols * 3, rows * 3, 0, 0, cols * cp, rows * cp); } else { g.fillStyle = PH_FILL; g.fillRect(0, 0, ART.w, ART.h); }
      if (cp >= 6) {
        g.fillStyle = HAIR;
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.fillRect(x * cp, y * cp, cp, 1); g.fillRect(x * cp, y * cp + 1, 1, cp - 1); }
      }
      for (let c = 0; c < C; c++) { drawnKey[c] = 'p'; drawnId[c] = null; setPh(c, true); }
      ST.redrawn += C; ST.lastDrawn += C; ST.fulls++; pulseDirty = true;
    }

    // ----- the redraw queue -----
    function enqueue(c) { if (!dirty[c]) { dirty[c] = 1; queue.push(c); } }
    function cellsOf(id) { const out = []; for (let c = 0; c < C; c++) if (wantId[c] === id || drawnId[c] === id) out.push(c); return out; }
    function pump(budget, all) {
      if (!ART.g) return 0;
      const t0 = clock();
      let n = 0;
      while (qh < queue.length) {
        const c = queue[qh++];
        dirty[c] = 0;
        if (anims.has(c)) continue; // its animation draws it when it ends
        if (artCell(c)) n++;
        if (!all && (n >= TK.max || (n >= TK.min && (n & 15) === 0 && clock() - t0 > budget))) break;
      }
      if (qh >= queue.length) { queue = []; qh = 0; }
      return n;
    }
    // Queues every cell that is (or will be) a placeholder and/or a tile; with nothing placed, repaints at once.
    function refresh(phCells, tileCells) {
      if (!ART.g) return;
      let empties = 0;
      for (let c = 0; c < C; c++) if (keyOf(wantId[c], wantV[c]) === 'p') empties++;
      if (phCells && empties === C && !anims.size) { paintAllPh(); return; }
      for (let c = 0; c < C; c++) {
        const isPh = keyOf(wantId[c], wantV[c]) === 'p';
        if ((isPh && phCells) || (!isPh && tileCells)) { drawnKey[c] = null; enqueue(c); }
      }
      ST.fulls++; pulseDirty = true;
    }

    // ----- small cell-sized canvases: the placeholder mask (shimmer), the shimmer, the pulse's gain maps -----
    function smallCanvases() {
      if (!PHM) {
        PHM = mk(cols, rows); const g = PHM.getContext('2d'); g.fillStyle = '#fff';
        for (let c = 0; c < C; c++) if (phFlag[c]) g.fillRect(cx(c), cy(c), 1, 1);
      }
      if (!SH) SH = mk(cols, rows);
    }
    function pulseMaps() {
      if (!T) return false;
      if (!MUL) { MUL = mk(cols, rows); DOD = mk(cols, rows); pulseDirty = true; }
      if (!pulseDirty) return pulseAny;
      const mi = MUL.getContext('2d').createImageData(cols, rows), di = DOD.getContext('2d').createImageData(cols, rows);
      pulseAny = false;
      for (let c = 0; c < C; c++) {
        const id = drawnId[c], r = id == null ? null : recs.get(id), o4 = c * 4, dd = r ? descOf(r) : null;
        const f = dd ? gainOf(E, dd, vOfD(dd, drawnV[c]) * 27, T, c * 27, PULSE_TINT, tint) : null;
        const m = f ? mulOf(f) : [255, 255, 255], d = f ? dodOf(f) : [0, 0, 0];
        if (f) pulseAny = true;
        mi.data[o4] = m[0]; mi.data[o4 + 1] = m[1]; mi.data[o4 + 2] = m[2]; mi.data[o4 + 3] = 255;
        di.data[o4] = d[0]; di.data[o4 + 1] = d[1]; di.data[o4 + 2] = d[2]; di.data[o4 + 3] = 255;
      }
      MUL.getContext('2d').putImageData(mi, 0, 0); DOD.getContext('2d').putImageData(di, 0, 0);
      pulseDirty = false;
      return pulseAny;
    }

    // ----- the art canvas -----
    function cpFor(W, H) {
      const most = Math.max(1, Math.min(CP_MAX, Math.floor(MAX_SIDE / cols), Math.floor(MAX_SIDE / rows)));
      return clamp(Math.floor(Math.min(W / cols, H / rows)) || 1, 1, most);
    }
    function resize(w, h, dpr) {
      if (disposed) return false;
      const k = num(dpr, 1) > 0 ? num(dpr, 1) : 1, cp = cpFor(num(w, 0) * k, num(h, 0) * k);
      if (ART.c && cp === ART.cp) return false;
      const old = ART.c, ow = ART.w, oh = ART.h;
      ART.c = mk(cols * cp, rows * cp); ART.g = ART.c.getContext('2d');
      ART.cp = cp; ART.w = ART.c.width; ART.h = ART.c.height;
      smallCanvases();
      drawnKey.fill(null);
      queue = []; qh = 0; dirty.fill(0);
      if (old) { // the old art scaled up meanwhile; every cell redrawn at the new size, a few ms a frame
        ART.g.imageSmoothingEnabled = true; ART.g.drawImage(old, 0, 0, ow, oh, 0, 0, ART.w, ART.h); drop(old);
        for (let c = 0; c < C; c++) enqueue(c);
        ST.fulls++;
      } else {
        paintAllPh();
        for (let c = 0; c < C; c++) if (keyOf(wantId[c], wantV[c]) !== 'p') enqueue(c);
      }
      return true;
    }

    // ----- camera geometry: the part of the art a camera shows -----
    function win(cam) {
      const s = clamp(num(cam && cam.s, 1), 1, Math.max(cols, rows) * 2), vw = 1 / s, vh = 1 / s;
      return { s, vw, vh, x0: clamp(num(cam && cam.x, 0.5) - vw / 2, 0, 1 - vw), y0: clamp(num(cam && cam.y, 0.5) - vh / 2, 0, 1 - vh) };
    }
    function boxOf(c, R, V) {
      const w = R.w / cols / V.vw, h = R.h / rows / V.vh;
      return { x: R.x + (cx(c) / cols - V.x0) / V.vw * R.w, y: R.y + (cy(c) / rows - V.y0) / V.vh * R.h, w, h };
    }
    function range(R, V) {
      return {
        c0: Math.max(0, Math.floor(V.x0 * cols)), c1: Math.min(cols - 1, Math.ceil((V.x0 + V.vw) * cols) - 1),
        r0: Math.max(0, Math.floor(V.y0 * rows)), r1: Math.min(rows - 1, Math.ceil((V.y0 + V.vh) * rows) - 1),
      };
    }
    const off = (b, R) => b.x > R.x + R.w || b.y > R.y + R.h || b.x + b.w < R.x || b.y + b.h < R.y;
    const rectOf = (rect) => (rect && Number.isFinite(rect.w) ? rect : lastRect);

    // ----- animations -----
    const durOf = (a) => (a.kind === 'out' ? LIMITS.out : a.kind === 'fade' ? LIMITS.fade : Math.max(LIMITS.pop, a.glint ? LIMITS.glintIn + LIMITS.glintOut : 0));
    function homeOf(id) { return newest && newest.id === id && wantId[newest.c] === id ? newest.c : first.has(id) ? first.get(id) : -1; }
    function drawAnims(ctx, R, V, t, hair) {
      for (const a of anims.values()) {
        const age = t - a.at;
        if (age < 0) continue;
        const b = boxOf(a.c, R, V);
        if (off(b, R)) continue;
        if (a.kind === 'out') { ctx.globalAlpha = sm(age / LIMITS.out); drawPh(ctx, a.c, b.x, b.y, b.w, b.h, hair); ctx.globalAlpha = 1; continue; }
        if (a.kind === 'fade') { ctx.globalAlpha = sm(age / LIMITS.fade); drawContent(ctx, wantId[a.c], wantV[a.c], a.c, b.x, b.y, b.w, b.h, hair, false); ctx.globalAlpha = 1; continue; }
        const k = back(age / LIMITS.pop);
        if (k <= 0.01) continue;
        const w = b.w * k, h = b.h * k, x = b.x + (b.w - w) / 2, y = b.y + (b.h - h) / 2;
        drawContent(ctx, wantId[a.c], wantV[a.c], a.c, x, y, w, h, 0, false);
        if (a.glint) {
          const ga = LIMITS.glint * sm(age / LIMITS.glintIn) * (1 - sm((age - LIMITS.glintIn) / LIMITS.glintOut));
          if (ga > 0.002) { ctx.globalAlpha = ga; ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; }
        }
      }
    }

    // ================================================================================================ the view ===
    const view = {
      cols, rows, cells: C, seed, reduced, tier: tierName,

      setTarget(src) {
        if (disposed) return false;
        let t = null;
        if (src != null) {
          if (ArrayBuffer.isView(src) && src.length === C * 27) t = Uint8Array.from(src); else {
            const w = cols * 3, h = rows * 3;
            let px = null;
            if (src.data && src.width === w && src.height === h) px = src.data; else {
              const tmp = mkCanvas(w, h), g = tmp.getContext('2d', { willReadFrequently: true });
              let raw = null; // ImageData of another size: drawImage cannot take it, a canvas holding it can
              try {
                let img = src;
                if (src.data && src.width > 0 && src.height > 0 && typeof src.getContext !== 'function') { raw = mkCanvas(src.width, src.height); raw.getContext('2d').putImageData(src, 0, 0); img = raw; }
                g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
                g.drawImage(img, 0, 0, w, h); px = g.getImageData(0, 0, w, h).data;
              } catch (e) { px = null; } finally { freeCanvas(tmp); freeCanvas(raw); }
            }
            if (!px) return false;
            t = E.describeTarget(px, cols, rows);
          }
        }
        T = t;
        if (T) {
          if (!PH) PH = mk(cols * 3, rows * 3);
          const g = PH.getContext('2d'), im = g.createImageData(cols * 3, rows * 3), d = im.data;
          for (let c = 0; c < C; c++) {
            for (let k = 0; k < 9; k++) {
              const o = c * 27 + k * 3, l = E.labToLinear((T[o] / 2.55) * 0.35, (T[o + 1] - 128) * 0.6, (T[o + 2] - 128) * 0.6);
              const p = ((cy(c) * 3 + ((k / 3) | 0)) * cols * 3 + cx(c) * 3 + (k % 3)) * 4;
              for (let i = 0; i < 3; i++) d[p + i] = Math.round(255 * E.linearToSrgb(clamp(l[i], 0, 1)));
              d[p + 3] = 255;
            }
          }
          g.putImageData(im, 0, 0);
        } else { drop(PH); PH = null; }
        refresh(true, tintOn); // placeholders always; tiles only when colour match reads the target
        return true;
      },

      setTile(id, img, w, h, nv) {
        if (disposed || id == null) return false;
        const key = String(id);
        if (img == null) {
          const r = recs.get(key);
          if (r && r.slot >= 0) { freeSlot(r); for (const c of cellsOf(key)) { drawnKey[c] = null; enqueue(c); } }
          details.delete(key);
          return true;
        }
        const W = num(w, 0) || img.naturalWidth || img.videoWidth || img.width || 0, H = num(h, 0) || img.naturalHeight || img.videoHeight || img.height || 0;
        if (!(W > 0 && H > 0)) return false;
        const r = rec(key);
        if (r.slot < 0 && !alloc(r)) return false;
        r.w = W; r.h = H;
        if (Number.isInteger(nv) && nv >= 1 && nv <= 4) { r.nv = nv; r.nvSet = true; } else if (!r.nvSet) r.nv = r.d ? r.d.length / 27 : (W === H ? 1 : 3);
        const [x0, y0] = slotXY(r.slot), S = AT.slot, k = S / Math.max(W, H);
        const dw = Math.max(1, Math.round(W * k)), dh = Math.max(1, Math.round(H * k));
        AT.g.clearRect(x0, y0, S, S);
        AT.g.imageSmoothingEnabled = true; AT.g.imageSmoothingQuality = 'high';
        try { AT.g.drawImage(img, x0, y0, dw, dh); } catch (e) { freeSlot(r); return false; }
        r.kx = dw / W; r.ky = dh / H; r.gen++; r.used = ++useClock;
        r.auto = r.d ? null : autoDesc(img, W, H, r.nv); pulseDirty = true;
        for (const c of cellsOf(key)) enqueue(c);
        // a hero's photo whose picture came after mask(): its cells are held back too (the queue skips animating cells)
        const hold = masks.get(key);
        if (hold != null && hold >= lastT) view.mask(key, hold);
        return true;
      },

      setDescriptor(id, d) {
        if (disposed || id == null) return false;
        const r = rec(String(id));
        const nd = d && typeof d.length === 'number' && d.length >= 27 && d.length <= 108 && d.length % 27 === 0 ? Uint8Array.from(d) : null;
        // the same bytes again (a caller that hands every descriptor over on each publish) redraw nothing
        if (nd && r.d && nd.length === r.d.length && nd.every((b, i) => b === r.d[i])) return true;
        if (!nd && !r.d) return false;
        r.d = nd;
        const nv0 = r.nv;
        if (!r.nvSet && r.d) r.nv = r.d.length / 27;
        // a new variant count moves the crops (variantRect), colour match reads the descriptor: redraw its cells
        if (r.slot >= 0 && (r.nv !== nv0 || (tintOn && T))) { r.gen++; for (const c of cellsOf(r.id)) enqueue(c); }
        pulseDirty = true;
        return !!r.d;
      },

      setTint(s) {
        if (disposed) return false;
        const t = s && typeof s === 'object' ? { aL: clamp(num(s.aL, 0), 0, 1), aC: clamp(num(s.aC, 0), 0, 1) } : E.tintFor(s);
        if (t.aL === tint.aL && t.aC === tint.aC) return false;
        tint = t; tintOn = !!(t.aL || t.aC);
        refresh(false, true);
        return true;
      },

      setLayout(L, opt) {
        if (disposed || !L) return null;
        let idl, cells;
        if (L.cells && typeof L.cells.length === 'number') { idl = Array.isArray(L.ids) ? L.ids.map(String) : L.ids ? String(L.ids).split(',') : []; cells = L.cells; } else {
          try { const d = E.decodeAssignment(L); idl = d.ids; cells = d.cells; } catch (e) { ST.bad++; return null; }
        }
        if (cells.length !== C) { ST.bad++; return null; }
        const nid = new Array(C), nv = new Uint8Array(C), firstNew = new Map();
        for (let c = 0; c < C; c++) {
          const val = cells[c], i = val >> 2;
          if (val === E.EMPTY || i >= idl.length) { nid[c] = null; continue; } // as adopt() reads it: past ids is a placeholder
          nid[c] = idl[i]; nv[c] = val & 3;
          if (!firstNew.has(nid[c])) firstNew.set(nid[c], c);
        }
        const n = L.n;
        newest = n && Number.isInteger(n.i) && n.i >= 0 && n.i < idl.length && Number.isInteger(n.c) && n.c >= 0 && n.c < C && nid[n.c] === idl[n.i] ? { id: idl[n.i], c: n.c } : null;
        const changed = [];
        for (let c = 0; c < C; c++) if (nid[c] !== wantId[c] || (nid[c] != null && nv[c] !== wantV[c])) changed.push(c);
        wantId = nid; wantV.set(nv); ids = idl; idSet = new Set(idl); first = firstNew;
        // A mask outlives layouts that do not hold its source yet (the hero starts before the leader publishes it, and
        // other photos' layouts come in between): only time ends it.
        for (const [id, until] of masks) if (until < lastT) masks.delete(id);
        if (hl) hl.cells = new Set(view.mask(hl.id));
        ST.layouts++; ST.changed = changed.length; pulseDirty = true;
        // The ripple: by source, the newest placement first, each from its home cell.
        const base = num(opt && opt.at, null), glint = !reduced && changed.length <= Math.max(64, C * 0.1);
        const groups = new Map();
        if (newest) groups.set(newest.id, []);
        for (const c of changed) { const k = nid[c]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
        let anim = 0;
        for (const [id, list] of groups) {
          const origin = id == null ? -1 : homeOf(id), hold = id != null && masks.has(id) ? masks.get(id) : null;
          for (const c of list) {
            const k = keyOf(id, nv[c]);
            // Before the art exists (no frame yet, or a stage not laid out) everything is drawn at once when it is
            // made, except a held source: a hero's cells must not show before its slide lands, on the first frame too.
            if (k === drawnKey[c] || (!ART.g && hold == null)) { anims.delete(c); if (k !== drawnKey[c]) enqueue(c); continue; }
            // no picture yet, or too many: drawn at once (never a held source's cells: they wait for their landing)
            if ((id != null && k === 'p') || (anim >= TK.anim && hold == null)) { anims.delete(c); enqueue(c); continue; }
            const kind = id == null ? 'out' : reduced ? 'fade' : 'in', delay = kind === 'in' && origin >= 0 ? cheb(c, origin) * LIMITS.ring : 0;
            anims.set(c, { c, id, kind, delay, at: hold != null ? hold + delay : base != null ? base + delay : null, glint: glint && kind === 'in', held: hold != null });
            anim++;
          }
        }
        return { changed: changed.length, anim };
      },

      mask(id, until) {
        const key = String(id), cells = [];
        for (let c = 0; c < C; c++) if (wantId[c] === key) cells.push(c);
        if (until === undefined || disposed) return cells;
        if (until === null || !Number.isFinite(until)) {
          masks.delete(key);
          for (const a of anims.values()) if (a.id === key && a.held) { a.at = null; a.held = false; }
          return cells;
        }
        masks.set(key, until);
        const origin = homeOf(key), hair = ART.cp >= 6 ? 1 : 0;
        for (const c of cells) {
          const delay = reduced || origin < 0 ? 0 : cheb(c, origin) * LIMITS.ring;
          let a = anims.get(c);
          if (!a) {
            if (keyOf(key, wantV[c]) === 'p') continue; // no picture yet: nothing to hold back
            if (ART.g && drawnId[c] === key) { // already shown: back to the placeholder until it lands
              const cp = ART.cp;
              drawPh(ART.g, c, cx(c) * cp, cy(c) * cp, cp, cp, hair);
              drawnKey[c] = 'p'; drawnId[c] = null; setPh(c, true); ST.redrawn++; pulseDirty = true;
            }
            a = { c, id: key, kind: reduced ? 'fade' : 'in', delay, glint: !reduced };
            anims.set(c, a);
          }
          a.delay = delay; a.at = until + delay; a.held = true;
        }
        return cells;
      },

      highlight(id) {
        if (id == null) { hl = null; return []; }
        const cells = view.mask(id);
        hl = { id: String(id), cells: new Set(cells) };
        return cells;
      },

      setDetail(id, img, w, h) {
        if (disposed || id == null) return false;
        const key = String(id);
        details.delete(key);
        if (img == null) return true;
        const W = num(w, 0) || img.naturalWidth || img.width || 0, H = num(h, 0) || img.naturalHeight || img.height || 0;
        if (!(W > 0 && H > 0)) return false;
        details.set(key, { img, w: W, h: H });
        while (details.size > LIMITS.detail) details.delete(details.keys().next().value);
        return true;
      },

      resize,
      fit: (W, H, pad) => fit(cols, rows, W, H, pad),
      camera: (t, plan) => camera(t, plan, env),
      home: (id) => homeOf(String(id)),
      at: (c) => (Number.isInteger(c) && c >= 0 && c < C && wantId[c] != null ? { id: wantId[c], v: wantV[c] } : null),
      canvas: () => ART.c,

      draw(ctx, rect, t, cam) {
        if (disposed || !ctx) return null;
        const cv = ctx.canvas || { width: 0, height: 0 }, dev = devScale(ctx);
        const R = rect && Number.isFinite(rect.w) ? rect : { x: 0, y: 0, w: cv.width / dev, h: cv.height / dev };
        const tt = num(t, 0);
        lastT = tt;
        lastRect = { x: R.x, y: R.y, w: R.w, h: R.h, cw: num(R.cw, cv.width / dev), ch: num(R.ch, cv.height / dev) };
        // The first draw with a real rect sizes the art when resize() was never called; never an empty rect (a canvas
        // not laid out yet would leave it at 1 px a cell for good). Not every draw: under a zooming stage camera the
        // ctx's scale moves every frame, and each new size is a full redraw.
        if (!ART.c && R.w > 0 && R.h > 0) resize(R.w, R.h, dev);
        if (!ART.c) return { anim: anims.size, pending: queue.length - qh, drawn: 0 };
        ST.draws++; ST.lastDrawn = 0;
        // animations: start the new ones now (or now again, when the draw clock stepped back past LIMITS.wait), finish
        // the ones that are done (drawn into the art)
        for (const [id, until] of masks) if (until - tt > LIMITS.wait) masks.delete(id);
        for (const a of anims.values()) if (a.at == null || a.at - tt > LIMITS.wait) { a.at = tt + a.delay; a.held = false; }
        for (const a of Array.from(anims.values())) if (tt - a.at >= durOf(a)) { anims.delete(a.c); artCell(a.c); ST.committed++; }
        pump(TK.budget, false);
        if (!(R.w > 0 && R.h > 0)) return { anim: anims.size, pending: queue.length - qh, drawn: ST.lastDrawn };
        const V = win(cam), hair = 1 / dev, cellDev = (R.w / cols / V.vw) * dev;
        ctx.save();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(ART.c, V.x0 * ART.w, V.y0 * ART.h, V.vw * ART.w, V.vh * ART.h, R.x, R.y, R.w, R.h);
        // §8.1 level of detail: zoomed past the art's own cell, the visible cells one by one (atlas, or setDetail's
        // picture above 64 px), showing what the art shows (an animation that has not started keeps the old cell)
        if (cellDev > ART.cp * 1.5) {
          const g = range(R, V);
          if ((g.c1 - g.c0 + 1) * (g.r1 - g.r0 + 1) <= TK.zoomCells) {
            ctx.save(); ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
            const det = cellDev > AT.slot * 1.2;
            for (let y = g.r0; y <= g.r1; y++) {
              for (let x = g.c0; x <= g.c1; x++) {
                const c = y * cols + x, b = boxOf(c, R, V);
                drawContent(ctx, drawnId[c], drawnV[c], c, b.x, b.y, b.w, b.h, drawnId[c] == null ? hair : 0, det);
              }
            }
            ctx.restore();
          }
        }
        // the reveal pulse: colour match up to α 0.6, as two cell-sized gain maps blended over the art
        const pulse = clamp(num(cam && cam.pulse, 0), 0, 1);
        if (pulse > 0.001 && pulseMaps()) {
          ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = pulse;
          const sx = V.x0 * cols, sy = V.y0 * rows, sw = V.vw * cols, sh = V.vh * rows;
          ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(MUL, sx, sy, sw, sh, R.x, R.y, R.w, R.h);
          ctx.globalCompositeOperation = 'color-dodge'; ctx.drawImage(DOD, sx, sy, sw, sh, R.x, R.y, R.w, R.h);
          ctx.restore();
        }
        // minute 0's slow shimmer, over the placeholders only
        if (!reduced && phCount > 0 && PHM && SH) {
          const g = SH.getContext('2d'), u = ((((tt + shimPhase) % LIMITS.shimmer) + LIMITS.shimmer) % LIMITS.shimmer) / LIMITS.shimmer, q = -0.35 + 1.7 * u;
          g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cols, rows);
          const gr = g.createLinearGradient((q - 0.25) * cols, (q - 0.25) * rows, (q + 0.25) * cols, (q + 0.25) * rows);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(0, 0, cols, rows);
          g.globalCompositeOperation = 'destination-in'; g.drawImage(PHM, 0, 0);
          g.globalCompositeOperation = 'source-over';
          ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.07;
          ctx.drawImage(SH, V.x0 * cols, V.y0 * rows, V.vw * cols, V.vh * rows, R.x, R.y, R.w, R.h);
          ctx.restore();
        }
        drawAnims(ctx, R, V, tt, hair);
        // the idle pop-out: one tile at up to 3×, over its neighbours
        const pop = cam && cam.pop;
        if (pop && Number.isInteger(pop.cell) && pop.cell >= 0 && pop.cell < C && drawnId[pop.cell] != null && num(pop.k, 1) > 1) {
          const b = boxOf(pop.cell, R, V), k = num(pop.k, 1), a = clamp(num(pop.a, 1), 0, 1);
          const w = b.w * k, h = b.h * k, x = clamp(b.x + (b.w - w) / 2, R.x, R.x + R.w - w), y = clamp(b.y + (b.h - h) / 2, R.y, R.y + R.h - h);
          ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = w * 0.15 * dev; ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); ctx.restore();
          drawContent(ctx, drawnId[pop.cell], drawnV[pop.cell], pop.cell, x, y, w, h, 0, w * dev > AT.slot * 1.2);
          ctx.globalAlpha = 0.6 * a; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(hair, w * 0.02); ctx.strokeRect(x, y, w, h); ctx.globalAlpha = 1;
        }
        // "Show all copies": a gold outline on every cell of the source, pulsing slowly (steady under reduced motion)
        if (hl && hl.cells.size) {
          ctx.strokeStyle = GOLD;
          ctx.globalAlpha = reduced ? 0.9 : 0.6 + 0.3 * Math.sin((tt / 1000) * Math.PI * 1.6);
          for (const c of hl.cells) {
            const b = boxOf(c, R, V);
            if (off(b, R)) continue;
            ctx.lineWidth = Math.max(1.5 * hair, b.w * 0.08);
            ctx.strokeRect(b.x + ctx.lineWidth / 2, b.y + ctx.lineWidth / 2, b.w - ctx.lineWidth, b.h - ctx.lineWidth);
          }
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        return { anim: anims.size, pending: queue.length - qh, drawn: ST.lastDrawn };
      },

      cellBox(c, rect, cam) {
        const R = rectOf(rect);
        if (!R || !Number.isInteger(c) || c < 0 || c >= C) return null;
        const b = boxOf(c, R, win(cam));
        const CW = num(R.cw, rect ? R.x * 2 + R.w : NaN), CH = num(R.ch, rect ? R.y * 2 + R.h : NaN);
        if (!(CW > 0 && CH > 0)) return null;
        return { x: (b.x + b.w / 2) / CW, y: (b.y + b.h / 2) / CH, r: Math.min(b.w, b.h) / 2 / Math.min(CW, CH), box: b };
      },
      cellAt(px, py, rect, cam) {
        const R = rectOf(rect);
        if (!R || !(R.w > 0 && R.h > 0)) return -1;
        const V = win(cam), u = V.x0 + ((num(px, NaN) - R.x) / R.w) * V.vw, v = V.y0 + ((num(py, NaN) - R.y) / R.h) * V.vh;
        if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return -1;
        return Math.floor(v * rows) * cols + Math.floor(u * cols);
      },
      visible(rect, cam) {
        const R = rectOf(rect);
        if (!R) return { cells: [], ids: [], px: 0 };
        const V = win(cam), g = range(R, V), cells = [], seen = new Set();
        for (let y = g.r0; y <= g.r1; y++) for (let x = g.c0; x <= g.c1; x++) { const c = y * cols + x; cells.push(c); if (wantId[c] != null) seen.add(wantId[c]); }
        return { cells, ids: Array.from(seen), px: R.w / cols / V.vw };
      },

      flush() {
        if (disposed || !ART.g) return 0;
        const before = ST.redrawn;
        for (const a of Array.from(anims.values())) { anims.delete(a.c); artCell(a.c); ST.committed++; }
        pump(0, true);
        return ST.redrawn - before;
      },

      anims: () => Array.from(anims.values(), (a) => ({ c: a.c, id: a.id, kind: a.kind, at: a.at, delay: a.delay, glint: !!a.glint })),

      stats() {
        let placed = 0;
        for (let c = 0; c < C; c++) if (wantId[c] != null) placed++;
        const cv = canvasList(own), sz = sizeOf(cv);
        return {
          cols, rows, cells: C, tier: tierName, reduced, disposed, placed, empty: C - placed, placeholders: phCount,
          ids: ids.length, sources: recs.size, tiles: AT.n, details: details.size, target: !!T, tint: { aL: tint.aL, aC: tint.aC },
          changed: ST.changed, layouts: ST.layouts, anim: anims.size, pending: queue.length - qh, redrawn: ST.redrawn,
          lastDrawn: ST.lastDrawn, committed: ST.committed, fulls: ST.fulls, draws: ST.draws, bad: ST.bad,
          art: { w: ART.w, h: ART.h, cp: ART.cp }, atlas: { size: AT.size, slot: AT.slot, slots: AT.slots, used: AT.n },
          canvases: cv, maxSide: sz.maxSide, bytes: sz.bytes,
        };
      },

      dispose() {
        if (disposed) return;
        disposed = true;
        for (const c of Array.from(own)) drop(c);
        recs.clear(); anims.clear(); masks.clear(); details.clear(); queue = []; qh = 0; hl = null;
        ART.c = ART.g = null; AT.c = AT.g = null; PH = PHM = SH = MUL = DOD = null; T = null;
      },
    };
    return view;
  }

  // ================================================================================== the guest's colour blocks ===
  function blocks(canvas, tp, cols, rows, opts) {
    const o = opts || {};
    if (!canvas || typeof canvas.getContext !== 'function' || !(cols > 0 && rows > 0)) throw new TypeError('ESMV.blocks needs a canvas and {cols, rows}');
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    const R = o.rect && Number.isFinite(o.rect.w) ? o.rect : fit(cols, rows, W, H, o.pad);
    const cw = R.w / cols, ch = R.h / rows, C = cols * rows;
    const box = (c) => ({ x: R.x + (c % cols) * cw, y: R.y + Math.floor(c / cols) * ch, w: cw, h: ch });
    const tw = tp ? tp.naturalWidth || tp.width || 0 : 0, th = tp ? tp.naturalHeight || tp.height || 0 : 0;
    const fromTp = (c, b) => { if (tw && th) g.drawImage(tp, ((c % cols) * tw) / cols, (Math.floor(c / cols) * th) / rows, tw / cols, th / rows, b.x, b.y, b.w, b.h); };
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (o.clear !== false) g.clearRect(0, 0, W, H);
    g.fillStyle = o.bg || '#07060f'; g.fillRect(R.x, R.y, R.w, R.h);
    if (tw && th) {
      g.imageSmoothingEnabled = !!o.soft; if (o.soft) g.imageSmoothingQuality = 'high';
      try { g.drawImage(tp, 0, 0, tw, th, R.x, R.y, R.w, R.h); } catch (e) { /* a broken picture: the background stays */ }
    }
    const gap = clamp(num(o.gap, o.soft ? 0 : 0.08), 0, 0.4);
    if (gap > 0 && Math.min(cw, ch) >= 3) { // dark gaps between the blocks
      const lw = Math.max(1, Math.min(cw, ch) * gap);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      for (let x = 0; x <= cols; x++) g.fillRect(R.x + x * cw - lw / 2, R.y, lw, R.h);
      for (let y = 0; y <= rows; y++) g.fillRect(R.x, R.y + y * ch - lw / 2, R.w, lw);
    }
    const list = o.highlight == null ? [] : Array.from(o.highlight).filter((c) => Number.isInteger(c) && c >= 0 && c < C);
    if (list.length) {
      const dim = clamp(num(o.dim, 0), 0, 0.9);
      if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(R.x, R.y, R.w, R.h); g.imageSmoothingEnabled = false; for (const c of list) fromTp(c, box(c)); }
      const ph = o.photo, pw = ph ? ph.naturalWidth || ph.videoWidth || ph.width || 0 : 0, phh = ph ? ph.naturalHeight || ph.videoHeight || ph.height || 0 : 0;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
      g.strokeStyle = GOLD; g.lineWidth = Math.max(1, Math.min(cw, ch) * 0.12);
      for (const c of list) {
        const b = box(c);
        if (pw && phh) { const s = Math.min(pw, phh); try { g.drawImage(ph, (pw - s) / 2, (phh - s) / 2, s, s, b.x, b.y, b.w, b.h); } catch (e) { /* not decoded */ } }
        g.strokeRect(b.x + g.lineWidth / 2, b.y + g.lineWidth / 2, b.w - g.lineWidth, b.h - g.lineWidth);
      }
    }
    g.restore();
    return { x: R.x, y: R.y, w: R.w, h: R.h, cols, rows, cell: cw, box };
  }

  function stats() { const cv = canvasList(LIVE), s = sizeOf(cv); return { canvases: cv.length, bytes: s.bytes, maxSide: s.maxSide }; }

  root.ESMV = Object.freeze({
    create, camera, blocks, fit, stats, LIMITS, TIERS, version: 1,
  });
})(typeof window !== 'undefined' ? window : globalThis);
