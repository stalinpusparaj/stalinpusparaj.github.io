/* Light Up the Skies — Photo Mosaic matching engine, window.ESM (reports/Photo mosaic events design.md §6).

   Pure functions and one state object, no DOM: the same file runs in Node (tests), a Worker (the leader's solver) and a
   page. Only the leader wall (or the host console) solves; every other screen draws the published layout, so the solver
   may take its time, but it must give the same answer for the same inputs on every device: a takeover adopts the
   published layout and carries on, and a full replay after a removal must not depend on how fast the phone is. So:
   - every cost is an integer, and every sort breaks ties by index;
   - every random draw is mulberry32 seeded with FNV-1a of the event code;
   - the 2-opt pass stops after an evaluation count derived from the grid size, never after a wall-clock budget.

   Grids and plans (§3.2, §10.1)
     GRIDS.XS..XL {i, cols, rows} (16:9), GRID_KEYS ['XS','S','M','L','XL']
     gridDims(grid (index or key), portrait) → {key, cols, rows, cells}      portrait swaps cols and rows
     gridsFor(cap {lim, pg, pc, mk}) → ['XS','S'] … ['L','XL','M','S']        the grids a plan offers, default first
     tintDefault(cap) → 0 | 1                                                Light on Free and g10, Off above
     packMz({grid, tint, portrait, selfies, autoReveal}) → 1000 + grid·100 + tint·10 + flags   grid and tint take a key
         or an index ('M' or 2, 'light' or 1); anything else throws MosaicError 'mz/bad-input'
     unpackMz(n) → {grid, key, tint, portrait, selfies, autoReveal} | null   null for absent or invalid (§10.1 check)

   Colour (§6.3, §6.5)
     srgbToLinear(v), linearToSrgb(v)            on 0..1
     linearToLab(r, g, b) → [L, a, b]            CIE Lab, D65; labToLinear(L, a, b) → [r, g, b] (for the renderer)
     quantLab(L, a, b) → [qL, qa, qb]            uint8: L·2.55, a+128, b+128 (rounded, clamped); dequantLab(q…) back
     describe(rgba, w, h, {bg, variants}) → Uint8Array(27 · nv)
         A source's 3×3 Lab grid per variant: 1 variant for a square source, 3 square crops (start, centre, end of the
         long side) otherwise. Layout: variant-major, then block row-major (by·3 + bx), then [L, a, b].
     describeTarget(rgba, cols, rows, {bg}) → Uint8Array(cells · 27)   input is (cols·3)×(rows·3) pixels, one per block
     Averages are taken in linear RGB. Alpha is flattened onto bg ([r, g, b] 0..255, default black: the night wall) in
     sRGB, the way a canvas would draw the image over that colour. Under 3 px a side a block samples its nearest pixel.
     dist(A, ao, B, bo) → Σ 2ΔL² + Δa² + Δb² over the 27 bytes at A[ao…] and B[bo…] (an integer)
     deltaE(A, ao, B, bo) → mean CIE76 ΔE of the 9 blocks, on dequantised Lab
     TINTS, tintFor(setting 0|1|2|'off'|'light'|'strong') → {aL, aC}
     shiftFor(tile, to, cell, co, tint) → {dL, da, db}: the one uniform Lab shift a tile gets (§6.5). The renderer bakes
         it into the tile; nothing from the target is ever drawn over a photo.

   Randomness: fnv1a(str) → uint32 (plain FNV-1a), mulberry32(seed) → () → 0..1

   The solver (§6.4): create({cols, rows, target, code, lim, pg, completed}) → state
     Sources: {id, kind: 'g' guest photo | 's' starter | 'f' selfie, t (createTime ms), seat, d (from describe)}.
     Starters and selfies are the seed layer. Register only approved, visible sources (st === 1, not report-hidden).
     lim and pg (the plan caps) are required before any guest photo is registered: they set its quota.
     Every count the placement uses (n, spacing R, the seed cap) is read off the layout, never off what is registered,
     so one at a time, batch-then-place, a replay and a new leader all give the same cells.
     st.addSources(list)  register (or refresh the descriptor of) sources; places nothing. The whole batch is checked
                          first (ids, 27 × 1..4 byte descriptors, kinds, caps); a bad entry throws and registers none.
     st.solve(force)      full replay: seed layer (greedy + 2-opt, then one cell for any selfie left out), then every
                          guest photo in (t, id) order, then Complete the art again if it was done before. Used at
                          start, on removal and on a setting change. While settling it waits (force: drop stubs now).
     st.place(id) → {home, cells} | {home: -1, cells: [], deferred: true} | null
                          incremental placement of one registered source; only the cells it takes change. A selfie
                          never loses its last cell, and a late one always gets one.
     st.add(src)          addSources([src]) + place(src.id)
     st.remove(id) → bool removes a source and replays (while settling: empties its cells now, replays once settled);
                          a stub that holds no cell just leaves, with no replay (the adopted art stays as it was)
     st.complete() → n    fills every placeholder (guest photos preferred), and keeps doing so after later replays
     st.adopt({ids, a, h, n})  leader takeover: keeps the published cells (variants included) exactly and continues
                          incrementally. h (mz/h, the seat lists) gives back the home cells and n (mz/n) the newest
                          placement, so homes() and publish().n come out unchanged. Unknown ids become stubs with the
                          kind and seat their id format says; they keep their cells until their descriptor arrives
                          through addSources. Throws mz/bad-id on an empty or repeated id.
     st.settling          true while stubs hold cells: placements queue and a replay waits, and both run (queued
                          placements in call order) when the last stub gets its descriptor, so the result is what the
                          old leader would have drawn.
     st.publish() → {ids, a, x, f, q, n}   the RTDB mz children (§6.6); throws MosaicError when over §10.2 limits.
                          q is null while settling: keep the published mz/q.
     st.homes() → {seat: base64}           mz/h/{seat}: uint16 home cell, then up to 127 more cells (≤ 344 chars)
     st.quality(tint) → {de, band, photos, tiles, uses, guestPct, filled, pending}   pending = stub cells, left out of
                          de; band is 'wait' while any exist
     st.cells (Uint16Array, srcIndex·4 + variant, EMPTY for a placeholder), st.ids() → [id…], st.stats
   Renderer: a cell's variant can exceed what a device decoded for that source (another leader saw more variants):
     draw min(variant, nv − 1).
   Codec: encodeAssignment(ids, cells) → {ids, a}; decodeAssignment({ids, a}) → {ids, cells}; hashA(a) → x;
     encodeCells(list), decodeCells(str) for the seat lists. a is base64 of C × 2 bytes, little endian (low byte
     first), so a Uint16Array view on any little-endian device reads it directly.
   LIMITS {ids, a, x, h, tg, tp} are the RTDB string limits on es/{code}/mz (§10.2); MZ_MIN..MZ_MAX is mz/k's range.
   Errors: MosaicError {name: 'MosaicError', code: 'mz/ids-too-long' | 'mz/a-too-long' | 'mz/bad-id' | 'mz/bad-input'}

   Helpers for the pages around the solver (pure, no DOM)
     gridsOffered(cap) → gridsFor(cap) without XL (Phase 1), default first
     targetCheck(T) → {spread, white, faint}   T from describeTarget. spread = (p90 − p10) of the blocks' quantised L,
         in L* units (nearest rank); white = share of cells whose mean L* ≥ 90 with chroma ≤ 10; faint = spread < 35 or
         white > 0.7 (§3.1: "too faint for a mosaic")
     levels(rgba, lo = 0.02, hi = 0.98) → rgba   in-place contrast stretch ("Boost contrast"): the lo and hi quantiles
         of the luma of the visible pixels go to 0 and 255, one map for R, G and B (no colour cast); alpha is untouched
     variantRect(w, h, v, nv) → {x, y, w, h}   the square a cell's variant v shows of a w × h image: the crop describe()
         measured. nv defaults to describe's own (1 for a square, else 3; pass 1 for {variants: 1}); v is clamped to
         nv − 1, as the renderer must
     kindOfId(id) → {kind, seat}   what a published id says ('f' g<seat>, 's' x-<n>-…, else 'g' <seat>-<slot>-…)
     esmIdOf(coll, id) → ESM id | null   wall item → source id: ('guests' | 'g', '7') → 'g7', ('media' | 'm', id) → id;
         also takes one wall key ('g:7', 'm:<id>'). null for anything that cannot be a source id
     wallKeyOf(esmId) → 'g:<n>' | 'm:<id>' | null   the reverse
     byTimeId(A, B)   the (t, id) order solve() replays guest photos in; a leader places a batch in this order
     layoutStats({ids, a} | {ids, cells}) → {photos, tiles, filled, uses, guestPct}   quality()'s readout from a
         published layout, for screens that are not the leader (kinds read off the ids)
     bandOf(q10, f) → 'great' (< 100) | 'good' (≤ 200) | 'add' | null   the meter band of a published mz/q (ΔE × 10);
         null when q is absent (a settling takeover). f (mz/f), when given and 0, means nothing is placed: 'add'
     publishBody(pub, homes, prevHomes, s, prevX) → body   one multi-path PATCH of es/{code}/mz: ids, a, x, f, s, then
         q and n only when not null (a null would delete the published value); 'h/<seat>' for each seat list that differs
         from prevHomes, and 'h/<seat>': null for a seat that dropped out. body.changed (not enumerable, so JSON and a
         spread leave it out; a structured clone, postMessage from a Worker, drops it too) is true when a seat list
         changed or, when prevX is passed, when what was published differs: prevX is the last published x (null: nothing
         published yet), or better the last published {x, q, f, n} (the last body sent, or a takeover's GET), which
         also catches a colour-match change: it moves q without moving a cell. s is written as given: pass the next
         sequence number. Seats the rules would refuse (not 0..999) are skipped, so one bad seat cannot wedge every
         publish. prevHomes may be the array RTDB's REST GET returns for dense seat keys (null holes are skipped).
*/
(function (root) {
  'use strict';

  // ============================================================================================ grids and plans ===
  const GRID_KEYS = Object.freeze(['XS', 'S', 'M', 'L', 'XL']);
  const GRIDS = Object.freeze({
    XS: Object.freeze({ i: 0, cols: 32, rows: 18 }),
    S: Object.freeze({ i: 1, cols: 48, rows: 27 }),
    M: Object.freeze({ i: 2, cols: 64, rows: 36 }),
    L: Object.freeze({ i: 3, cols: 80, rows: 45 }),
    XL: Object.freeze({ i: 4, cols: 96, rows: 54 }),
  });
  function gridDims(grid, portrait) {
    const key = typeof grid === 'number' ? GRID_KEYS[grid] : grid;
    const g = GRIDS[key];
    if (!g) throw new MosaicError('mz/bad-input', `unknown grid ${grid}`);
    const cols = portrait ? g.rows : g.cols, rows = portrait ? g.cols : g.rows;
    return { key, cols, rows, cells: cols * rows };
  }

  // The §3.2 rows, keyed by the most sources a plan can bring (guest photos + selfies + starter slots). Free 25, g10 60,
  // g25 150, g50 300 and g100 700 land exactly on their rows; legacy plans land on the row of the same size (small,
  // 180 sources, gets g50's grids rather than a 3,600-cell L it could never fill), and anything bigger gets g100's.
  const PLAN_ROWS = Object.freeze([
    { max: 25, grids: ['XS', 'S'], tint: 1 },
    { max: 60, grids: ['S', 'XS'], tint: 1 },
    { max: 150, grids: ['M', 'S'], tint: 0 },
    { max: 300, grids: ['M', 'L', 'S'], tint: 0 },
    { max: Infinity, grids: ['L', 'XL', 'M', 'S'], tint: 0 },
  ]);
  const maxSources = (cap) => { const c = cap || {}; return (c.lim | 0) * (c.pg | 0) + (c.lim | 0) + (c.pc | 0); };
  const planRow = (cap) => ((cap && cap.mk) ? PLAN_ROWS[0] : PLAN_ROWS.find((r) => maxSources(cap) <= r.max));
  const gridsFor = (cap) => planRow(cap).grids.slice();
  const gridsOffered = (cap) => gridsFor(cap).filter((k) => k !== 'XL'); // XL is Phase 2 (renderer and export memory)
  const tintDefault = (cap) => planRow(cap).tint;

  // mz on events/{code}: 1000 + grid·100 + tint·10 + flags (bit 0 portrait, bit 1 selfie tiles, bit 2 auto-reveal).
  const MZ_MIN = 1000, MZ_MAX = 1499;
  function packMz(o) {
    if (!o || typeof o !== 'object') throw new MosaicError('mz/bad-input', 'packMz needs {grid, tint}');
    // Both accept a key or an index, as gridDims and tintFor do: 'light' must not quietly pack as Off ('light' | 0 is 0).
    const grid = typeof o.grid === 'string' ? GRID_KEYS.indexOf(o.grid) : o.grid;
    const tint = o.tint == null ? 0 : typeof o.tint === 'string' ? TINT_NAMES.indexOf(o.tint) : o.tint;
    if (!(Number.isInteger(grid) && grid >= 0 && grid <= 4) || !(Number.isInteger(tint) && tint >= 0 && tint <= 2)) throw new MosaicError('mz/bad-input', 'grid 0..4, tint 0..2');
    return MZ_MIN + grid * 100 + tint * 10 + (o.portrait ? 1 : 0) + (o.selfies ? 2 : 0) + (o.autoReveal ? 4 : 0);
  }
  function unpackMz(n) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < MZ_MIN || n > MZ_MAX) return null;
    const r = n - MZ_MIN, grid = Math.floor(r / 100), tint = Math.floor(r / 10) % 10, flags = r % 10;
    if (grid > 4 || tint > 2) return null;
    // Bit 3 (a flags digit of 8 or 9) is not defined yet. It is ignored rather than rejected, so a later build can add
    // one flag without this build treating the event as "not a mosaic".
    return { grid, key: GRID_KEYS[grid], tint, portrait: !!(flags & 1), selfies: !!(flags & 2), autoReveal: !!(flags & 4) };
  }

  // ==================================================================================================== errors ===
  class MosaicError extends Error {
    constructor(code, message) { super(message || code); this.name = 'MosaicError'; this.code = code; }
  }

  // ==================================================================================================== colour ===
  const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const LIN = new Float64Array(256);
  for (let i = 0; i < 256; i++) LIN[i] = srgbToLinear(i / 255);

  const XN = 0.95047, YN = 1, ZN = 1.08883; // D65 white
  const EPS = 216 / 24389, KAPPA = 24389 / 27;
  const fLab = (t) => (t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116);
  const fInv = (t) => { const t3 = t * t * t; return t3 > EPS ? t3 : (116 * t - 16) / KAPPA; };
  function linearToLab(r, g, b) {
    const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
    const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
    const fx = fLab(X / XN), fy = fLab(Y / YN), fz = fLab(Z / ZN);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function labToLinear(L, a, b) {
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const X = fInv(fx) * XN, Y = fInv(fy) * YN, Z = fInv(fz) * ZN;
    return [
      3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
      -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
      0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
    ];
  }
  const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const quantLab = (L, a, b) => [clamp8(L * 2.55), clamp8(a + 128), clamp8(b + 128)];
  const dequantLab = (qL, qa, qb) => [qL / 2.55, qa - 128, qb - 128];

  // Mean linear RGB of the pixels [x0, x1) × [y0, y1), alpha flattened onto bg in sRGB, written as quantised Lab.
  function blockLab(px, w, x0, y0, x1, y1, bg, out, o) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0, p = (y * w + x0) * 4; x < x1; x++, p += 4) {
        const al = px[p + 3];
        if (al === 255) { r += LIN[px[p]]; g += LIN[px[p + 1]]; b += LIN[px[p + 2]]; } else {
          const k = al / 255, j = 1 - k;
          r += srgbToLinear((px[p] * k + bg[0] * j) / 255);
          g += srgbToLinear((px[p + 1] * k + bg[1] * j) / 255);
          b += srgbToLinear((px[p + 2] * k + bg[2] * j) / 255);
        }
        n++;
      }
    }
    if (!n) { r = LIN[bg[0]]; g = LIN[bg[1]]; b = LIN[bg[2]]; n = 1; }
    const lab = linearToLab(r / n, g / n, b / n), q = quantLab(lab[0], lab[1], lab[2]);
    out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2];
  }
  const bgOf = (o) => (o && Array.isArray(o.bg) ? o.bg.map((v) => clamp8(v)) : [0, 0, 0]);

  function describe(rgba, w, h, opts) {
    if (!rgba || !(w > 0) || !(h > 0) || rgba.length < w * h * 4) throw new MosaicError('mz/bad-input', 'describe: pixels do not match w × h');
    const bg = bgOf(opts), side = Math.min(w, h);
    // A square source (a guest photo, already cropped square) has one variant. A selfie or starter keeps three square
    // crops, so the solver can pick the one whose light falls best (a face on the left, the middle or the right).
    const nv = w === h ? 1 : (opts && opts.variants === 1 ? 1 : 3);
    const out = new Uint8Array(27 * nv);
    for (let v = 0; v < nv; v++) {
      const r = variantRect(w, h, v, nv), ox = r.x, oy = r.y; // the renderer crops with the same function
      for (let by = 0; by < 3; by++) {
        for (let bx = 0; bx < 3; bx++) {
          // Under 3 px a side, a third of it can round to nothing: such a block samples its nearest pixel rather than
          // falling back to bg (a 2×2 white image must not come out with black blocks).
          const x0 = ox + Math.floor((bx * side) / 3), x1 = Math.max(x0 + 1, ox + Math.floor(((bx + 1) * side) / 3));
          const y0 = oy + Math.floor((by * side) / 3), y1 = Math.max(y0 + 1, oy + Math.floor(((by + 1) * side) / 3));
          blockLab(rgba, w, x0, y0, x1, y1, bg, out, v * 27 + (by * 3 + bx) * 3);
        }
      }
    }
    return out;
  }
  // The square crop variant v stands for (see describe): the start, centre or end of the long side, or the centre when
  // the source was described with one variant. Total, so a renderer can call it for an image that has not loaded yet.
  function variantRect(w, h, v, nv) {
    if (!(w > 0 && h > 0)) return { x: 0, y: 0, w: 0, h: 0 };
    const side = Math.min(w, h), long = Math.max(w, h) - side;
    const n = w === h || nv === 1 ? 1 : 3, k = Math.max(0, Math.min(n - 1, v | 0));
    const off = n === 1 || k === 1 ? long >> 1 : k === 0 ? 0 : long;
    return w > h ? { x: off, y: 0, w: side, h: side } : { x: 0, y: off, w: side, h: side };
  }

  // §3.1 target check, on describeTarget's output: is there enough light and dark in the picture for photos to draw it?
  const pctRank = (n, p) => Math.max(1, Math.ceil((n * p) / 100)); // nearest rank, p in whole percent (no float drift)
  function targetCheck(T) {
    if (!T || typeof T.length !== 'number' || !T.length || T.length % 27) throw new MosaicError('mz/bad-input', 'targetCheck needs describeTarget output');
    const cellsN = T.length / 27, blocks = cellsN * 9, hist = new Uint32Array(256);
    let white = 0;
    for (let c = 0; c < cellsN; c++) {
      let sL = 0, sa = 0, sb = 0;
      for (let k = c * 27, e = k + 27; k < e; k += 3) { hist[T[k]]++; sL += T[k]; sa += T[k + 1]; sb += T[k + 2]; }
      const L = sL / 9 / 2.55, a = sa / 9 - 128, b = sb / 9 - 128;
      if (L >= 90 && a * a + b * b <= 100) white++;
    }
    const at = (rank) => { let n = 0; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= rank) return v; } return 255; };
    const spread = (at(pctRank(blocks, 90)) - at(pctRank(blocks, 10))) / 2.55, w = white / cellsN;
    return { spread, white: w, faint: spread < 35 || w > 0.7 };
  }

  // "Boost contrast": a levels stretch on the luma of the visible pixels, the same map for R, G and B.
  function levels(rgba, lo, hi) {
    const pl = lo == null ? 0.02 : +lo, ph = hi == null ? 0.98 : +hi;
    if (!rgba || typeof rgba.length !== 'number' || rgba.length % 4) throw new MosaicError('mz/bad-input', 'levels needs RGBA pixels');
    if (!(pl >= 0 && ph <= 1 && pl < ph)) throw new MosaicError('mz/bad-input', 'levels needs 0 ≤ lo < hi ≤ 1');
    const hist = new Uint32Array(256);
    let n = 0;
    for (let p = 0; p < rgba.length; p += 4) {
      if (!rgba[p + 3]) continue; // a fully transparent pixel shows the background, not the picture
      hist[(54 * rgba[p] + 183 * rgba[p + 1] + 19 * rgba[p + 2] + 128) >> 8]++; n++; // Rec. 709 luma, integer
    }
    if (!n) return rgba;
    const at = (q) => { const rank = Math.max(1, Math.ceil(n * q - 1e-9)); let k = 0; for (let v = 0; v < 256; v++) { k += hist[v]; if (k >= rank) return v; } return 255; };
    const a = at(pl), b = at(ph);
    if (b <= a) return rgba; // one flat tone: nothing to stretch
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) lut[v] = clamp8(((v - a) * 255) / (b - a));
    for (let p = 0; p < rgba.length; p += 4) { rgba[p] = lut[rgba[p]]; rgba[p + 1] = lut[rgba[p + 1]]; rgba[p + 2] = lut[rgba[p + 2]]; }
    return rgba;
  }

  function describeTarget(rgba, cols, rows, opts) {
    const w = cols * 3, h = rows * 3;
    if (!rgba || rgba.length !== w * h * 4) throw new MosaicError('mz/bad-input', `target must be ${w}×${h} pixels`);
    const bg = bgOf(opts), out = new Uint8Array(cols * rows * 27);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const o = (cy * cols + cx) * 27;
        for (let by = 0; by < 3; by++) for (let bx = 0; bx < 3; bx++) {
          const x = cx * 3 + bx, y = cy * 3 + by;
          blockLab(rgba, w, x, y, x + 1, y + 1, bg, out, o + (by * 3 + bx) * 3);
        }
      }
    }
    return out;
  }

  function dist(A, ao, B, bo) {
    let s = 0;
    for (let k = 0; k < 27; k += 3) {
      const dL = A[ao + k] - B[bo + k], da = A[ao + k + 1] - B[bo + k + 1], db = A[ao + k + 2] - B[bo + k + 2];
      s += 2 * dL * dL + da * da + db * db;
    }
    return s;
  }
  function deltaE(A, ao, B, bo, sh) {
    let s = 0;
    const sL = sh ? sh.dL : 0, sa = sh ? sh.da : 0, sb = sh ? sh.db : 0;
    for (let k = 0; k < 27; k += 3) {
      const dL = (A[ao + k] - B[bo + k]) / 2.55 + sL, da = A[ao + k + 1] - B[bo + k + 1] + sa, db = A[ao + k + 2] - B[bo + k + 2] + sb;
      s += Math.sqrt(dL * dL + da * da + db * db);
    }
    return s / 9;
  }

  // Colour match (§6.5). Off is the "true mosaic"; Light fixes brightness and keeps skin tones; Strong shifts both.
  const TINTS = Object.freeze([Object.freeze({ aL: 0, aC: 0 }), Object.freeze({ aL: 0.5, aC: 0.15 }), Object.freeze({ aL: 0.35, aC: 0.35 })]);
  const TINT_NAMES = Object.freeze(['off', 'light', 'strong']);
  function tintFor(s) {
    const i = typeof s === 'string' ? TINT_NAMES.indexOf(s) : s;
    return TINTS[i] || TINTS[0];
  }
  // The uniform shift moves the tile's mean part of the way to the cell's mean: a fraction aL of the lightness gap and
  // aC of each chroma gap. Returned in real Lab units, added to every pixel of the tile when it is drawn.
  function shiftFor(tile, to, cell, co, tint) {
    const t = typeof tint === 'object' && tint ? tint : tintFor(tint);
    let tL = 0, ta = 0, tb = 0, cL = 0, ca = 0, cb = 0;
    for (let k = 0; k < 27; k += 3) {
      tL += tile[to + k]; ta += tile[to + k + 1]; tb += tile[to + k + 2];
      cL += cell[co + k]; ca += cell[co + k + 1]; cb += cell[co + k + 2];
    }
    return { dL: (t.aL * (cL - tL)) / 9 / 2.55, da: (t.aC * (ca - ta)) / 9, db: (t.aC * (cb - tb)) / 9 };
  }

  // ================================================================================================ randomness ===
  function fnv1a(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ===================================================================================================== codec ===
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const B64I = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) B64I[B64.charCodeAt(i)] = i;
  // Our own base64, so Node, a Worker and an old WebView give the same string without btoa or Buffer.
  function b64enc(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 3) {
      const a = u8[i], b = i + 1 < u8.length ? u8[i + 1] : 0, c = i + 2 < u8.length ? u8[i + 2] : 0;
      const n = (a << 16) | (b << 8) | c;
      s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < u8.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < u8.length ? B64[n & 63] : '=');
    }
    return s;
  }
  function b64dec(str) {
    const s = String(str || '').replace(/=+$/, '');
    const out = new Uint8Array(Math.floor((s.length * 3) / 4));
    let o = 0, acc = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i), v = c < 128 ? B64I[c] : -1;
      if (v < 0) throw new MosaicError('mz/bad-input', 'bad base64');
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return out.subarray(0, o);
  }
  function u16le(list) {
    const b = new Uint8Array(list.length * 2);
    for (let i = 0; i < list.length; i++) { b[2 * i] = list[i] & 255; b[2 * i + 1] = (list[i] >> 8) & 255; }
    return b;
  }
  const fromU16le = (b) => { const out = new Uint16Array(b.length >> 1); for (let i = 0; i < out.length; i++) out[i] = b[2 * i] | (b[2 * i + 1] << 8); return out; };

  // ids, a, x, h, tg and tp are the RTDB string limits on es/{code}/mz (§10.2; tests cross-check the rules file).
  const LIMITS = Object.freeze({ ids: 24000, a: 14000, x: 12, h: 344, tg: 32000, tp: 8000, hCells: 128, sources: 16382 });
  const EMPTY = 0xffff; // a placeholder cell; 16383 is never a source index (LIMITS.sources), so EMPTY >> 2 matches none

  function encodeAssignment(ids, cells) {
    for (const id of ids) if (typeof id !== 'string' || !id || id.indexOf(',') >= 0) throw new MosaicError('mz/bad-id', `bad source id ${id}`);
    const idStr = ids.join(',');
    if (idStr.length > LIMITS.ids) throw new MosaicError('mz/ids-too-long', `ids is ${idStr.length} chars, over ${LIMITS.ids}`);
    const a = b64enc(u16le(cells));
    if (a.length > LIMITS.a) throw new MosaicError('mz/a-too-long', `a is ${a.length} chars, over ${LIMITS.a}`);
    return { ids: idStr, a };
  }
  function decodeAssignment(p) {
    const ids = p && p.ids ? String(p.ids).split(',') : [];
    return { ids, cells: fromU16le(b64dec(p && p.a)) };
  }
  const hashA = (a) => fnv1a(a).toString(36); // at most 7 chars, under the 12 the rules allow
  const encodeCells = (list) => b64enc(u16le(list.slice(0, LIMITS.hCells)));
  const decodeCells = (s) => Array.from(fromU16le(b64dec(s)));

  // ==================================================================================================== solver ===
  const BIG = 0x3fffffff; // the weighted cost of a placeholder: any photo beats it
  const PREFILTER_ABOVE = 400, PREFILTER_K = 32;
  const WIN = 4; // the 2-opt window is 9×9
  const isSeed = (k) => k === 's' || k === 'f';
  // Spacing radius: copies of one source sit at least R+1 cells apart (Chebyshev), so repeats never touch.
  const spacingFor = (P) => Math.max(1, Math.min(4, Math.floor((Math.sqrt(0.6 * P) - 1) / 2)));
  const repeatCap = (C, P) => Math.ceil((C / Math.max(1, P)) * 1.25);
  const byTimeId = (A, B) => (A.t - B.t) || (A.id < B.id ? -1 : A.id > B.id ? 1 : 0);
  const KINDS = Object.freeze(['g', 's', 'f']);
  // What a published id says about its source (§6.6, §10.3), so a takeover stub has the right kind and seat before its
  // descriptor arrives: a selfie is g<seat>, a starter x-<n>-<token>, a guest photo <seat>-<slot>-<token>.
  function kindOfId(id) {
    let m = /^g(\d+)$/.exec(id);
    if (m) return { kind: 'f', seat: +m[1] };
    if (/^x-\d+-/.test(id)) return { kind: 's', seat: null };
    m = /^(\d+)-\d+-/.exec(id);
    return { kind: 'g', seat: m ? +m[1] : null };
  }
  // A descriptor is 1 to 4 variants of 27 bytes (the variant lives in 2 bits of a cell).
  const goodDesc = (d) => typeof d.length === 'number' && d.length >= 27 && d.length <= 108 && d.length % 27 === 0;

  // Wall item ↔ source id: the wall keys a selfie 'g:<seat>' (collection guests) and a photo 'm:<id>' (media); the
  // engine calls the selfie g<seat> (kind 'f') and keeps a media id as it is.
  function esmIdOf(coll, id) {
    let c = coll, s = id;
    if (s === undefined && typeof c === 'string' && c.indexOf(':') > 0) { s = c.slice(c.indexOf(':') + 1); c = c.slice(0, c.indexOf(':')); }
    s = s == null ? '' : String(s);
    // A seat is written without leading zeros (the rules' nat()): 'g:07' is no wall key, and 'g07' would be a second
    // source for seat 7 that wallKeyOf could not map back.
    if (c === 'guests' || c === 'g') return /^(0|[1-9][0-9]*)$/.test(s) ? `g${s}` : null;
    if (c === 'media' || c === 'm') return s && s.indexOf(',') < 0 && !/^g\d+$/.test(s) ? s : null;
    return null;
  }
  function wallKeyOf(id) {
    const s = id == null ? '' : String(id);
    if (!s) return null;
    const m = /^g(\d+)$/.exec(s);
    return m ? `g:${m[1]}` : `m:${s}`;
  }

  // The meter readout (§6.4) from a published layout, for a screen that is not the leader: the same numbers
  // st.quality() gives, with each source's kind read off its id. Throws MosaicError on a corrupt a.
  function layoutStats(p) {
    let ids, cells;
    if (p && p.cells && typeof p.cells.length === 'number') { ids = Array.isArray(p.ids) ? p.ids : (p.ids ? String(p.ids).split(',') : []); cells = p.cells; } else { const d = decodeAssignment(p); ids = d.ids; cells = d.cells; }
    const seed = ids.map((id) => isSeed(kindOfId(String(id)).kind)), used = new Set();
    let filled = 0, guest = 0;
    for (let c = 0; c < cells.length; c++) {
      const v = cells[c];
      if (v === EMPTY || (v >> 2) >= ids.length) continue; // as adopt() reads it: an index past ids is a placeholder
      filled++; used.add(v >> 2);
      if (!seed[v >> 2]) guest++;
    }
    const photos = used.size;
    return { photos, tiles: cells.length, filled, uses: photos ? Math.round(filled / photos) : 0, guestPct: filled ? Math.round((100 * guest) / filled) : 0 };
  }
  // The band of a published mz/q (ΔE × 10), as quality() bands ΔE: under 10 Great, up to 20 Good, else Add.
  function bandOf(q10, f) {
    if (typeof q10 !== 'number' || !Number.isFinite(q10) || q10 < 0) return null;
    if (f === 0) return 'add';
    return q10 < 100 ? 'great' : q10 <= 200 ? 'good' : 'add';
  }

  // One PATCH of es/{code}/mz from st.publish() and st.homes(). Nulls are left out (a null in a PATCH deletes the key:
  // q is null while a takeover settles and must keep the published value); a seat list that is gone is deleted.
  const SEAT_KEY = /^(0|[1-9][0-9]{0,2})$/; // the rules' h/$n
  function publishBody(pub, homes, prevHomes, s, prevX) {
    if (!pub || typeof pub.ids !== 'string' || typeof pub.a !== 'string' || typeof pub.x !== 'string' || !Number.isFinite(pub.f)) throw new MosaicError('mz/bad-input', 'publishBody needs st.publish()');
    if (typeof s !== 'number' || !Number.isFinite(s)) throw new MosaicError('mz/bad-input', 'publishBody needs the sequence number s');
    const body = { ids: pub.ids, a: pub.a, x: pub.x, f: pub.f, s };
    if (pub.q != null) body.q = pub.q;
    if (pub.n != null) body.n = { i: pub.n.i, c: pub.n.c };
    const cur = homes && typeof homes === 'object' ? homes : {}, prev = prevHomes && typeof prevHomes === 'object' ? prevHomes : {};
    const ok = (o, k) => SEAT_KEY.test(k) && Object.prototype.hasOwnProperty.call(o, k) && typeof o[k] === 'string' && o[k].length > 0 && o[k].length <= LIMITS.h;
    // prevX is the last published x, or the last published values ({x, q, f, n}: the last body sent, or a takeover's
    // GET). Only the second sees a change of q alone: colour match changes q but not one cell, so x stays the same.
    let changed;
    if (prevX !== null && typeof prevX === 'object') {
      const pn = prevX.n;
      changed = pub.x !== prevX.x || pub.f !== prevX.f || (pub.q != null && pub.q !== prevX.q)
        || (pub.n != null && !(pn && pn.i === pub.n.i && pn.c === pub.n.c));
    } else changed = prevX !== undefined && pub.x !== prevX;
    for (const k of Object.keys(cur)) if (ok(cur, k) && prev[k] !== cur[k]) { body[`h/${k}`] = cur[k]; changed = true; }
    for (const k of Object.keys(prev)) if (SEAT_KEY.test(k) && prev[k] != null && !ok(cur, k)) { body[`h/${k}`] = null; changed = true; }
    Object.defineProperty(body, 'changed', { value: changed, enumerable: false, writable: true, configurable: true });
    return body;
  }

  function create(opts) {
    const o = opts || {};
    const cols = o.cols | 0, rows = o.rows | 0, C = cols * rows;
    if (!(cols > 0 && rows > 0) || !o.target || o.target.length !== C * 27) throw new MosaicError('mz/bad-input', 'create needs cols, rows and a target of cols·rows·27 bytes');
    if (C > 0xfffe) throw new MosaicError('mz/bad-input', 'too many cells');
    const T = o.target, lim = +o.lim || 0, pg = +o.pg || 0;
    // Only for tests: how many sources a pool may hold before the 32-nearest prefilter starts (Infinity = exact search).
    const prefAbove = o.prefilterAbove == null ? PREFILTER_ABOVE : +o.prefilterAbove;
    const seed = fnv1a(o.code == null ? '' : o.code);

    // Per-cell sums of L, a, b over the 9 blocks: Σ(x−y)² ≥ (Σx − Σy)²/9 per channel (Cauchy–Schwarz), so the sums
    // give an exact lower bound on dist that skips most candidates without reading their 27 bytes.
    const TS = new Int32Array(C * 3);
    for (let c = 0; c < C; c++) for (let k = 0; k < 27; k += 3) { TS[c * 3] += T[c * 27 + k]; TS[c * 3 + 1] += T[c * 27 + k + 1]; TS[c * 3 + 2] += T[c * 27 + k + 2]; }

    // Important cells first: the centre of the art is where the eye goes, so the seed layer gives it the best matches.
    // The jitter only breaks ties between cells at the same distance, from the event's own seed.
    const order = (() => {
      const rnd = mulberry32(seed), key = new Float64Array(C), idx = new Array(C);
      const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
      for (let c = 0; c < C; c++) {
        const x = c % cols, y = (c / cols) | 0, dx = (x - cx) / cols, dy = (y - cy) / rows;
        key[c] = dx * dx + dy * dy + rnd() * 1e-4; idx[c] = c;
      }
      idx.sort((a, b) => key[a] - key[b] || a - b);
      return Int32Array.from(idx);
    })();

    let src = []; // {id, kind, t, seat, d, nv, sums, n (cells held), home, stub}
    const byId = new Map();
    const cells = new Uint16Array(C).fill(EMPTY);
    const cost = new Int32Array(C); // the raw dist of each cell's current tile (0 for placeholders and stubs)
    let completed = !!o.completed, newest = null;
    // A takeover is "settling" while stubs (sources adopted without a descriptor) hold cells. Their cost is unknown, so
    // anything decided now could differ from what the old leader would have done: placements wait in `queue` and a
    // replay waits in `replayDue`, and both run once the last stub has its descriptor (settle()).
    let settling = false, replayDue = false, queue = [];
    const stats = { relaxed: 0, swaps: 0, evals: 0 };

    const sumsOf = (d, nv) => {
      const s = new Int32Array(nv * 3);
      for (let v = 0; v < nv; v++) for (let k = 0; k < 27; k += 3) { s[v * 3] += d[v * 27 + k]; s[v * 3 + 1] += d[v * 27 + k + 1]; s[v * 3 + 2] += d[v * 27 + k + 2]; }
      return s;
    };
    function setDesc(S, d) {
      if (d && d.length >= 27 && d.length % 27 === 0) { S.d = d instanceof Uint8Array ? d : Uint8Array.from(d); S.nv = d.length / 27; S.sums = sumsOf(S.d, S.nv); S.stub = false; } else { S.d = null; S.nv = 0; S.sums = null; S.stub = true; }
    }

    // The variant a cell is scored with: its own, clamped to what this device decoded. The cell keeps the published
    // index (a takeover must not rewrite it); the renderer clamps the same way.
    const vOf = (S, v) => Math.min(v & 3, S.nv - 1);
    // Counts read off the layout itself, never off what happens to be registered: two leaders holding the same layout
    // must place the next photo the same way, whatever their delta queries have delivered so far.
    function holders(seedsOnly) { let k = 0; for (const S of src) if (S.n > 0 && (!seedsOnly || isSeed(S.kind))) k++; return k; }
    const guestHolders = () => { let k = 0; for (const S of src) if (S.n > 0 && !isSeed(S.kind)) k++; return k; };
    const stubCells = () => { let k = 0; for (const S of src) if (S.stub) k += S.n; return k; };
    // May a placement take a cell from its owner q? A guest photo keeps at least `keep` cells, and a selfie its last one
    // (the guest was told "your photo becomes a tile"). Starters are filler and keep nothing.
    const mayTake = (q, keep) => (q.kind === 's' ? true : q.kind === 'f' ? q.n > 1 : q.n - 1 >= Math.max(1, keep));

    // The best variant of source si at cell c, if its dist is under bound: cost·4 + variant, else −1.
    function best(si, c, bound) {
      const S = src[si];
      if (S.stub) return -1;
      const d = S.d, s = S.sums, to = c * 27, t3 = c * 3;
      let bc = bound, bv = -1;
      for (let v = 0; v < S.nv; v++) {
        const eL = s[v * 3] - TS[t3], ea = s[v * 3 + 1] - TS[t3 + 1], eb = s[v * 3 + 2] - TS[t3 + 2];
        if ((2 * eL * eL + ea * ea + eb * eb) / 9 >= bc) continue;
        let acc = 0;
        const vo = v * 27;
        for (let k = 0; k < 27; k += 3) {
          const dL = d[vo + k] - T[to + k], da = d[vo + k + 1] - T[to + k + 1], db = d[vo + k + 2] - T[to + k + 2];
          acc += 2 * dL * dL + da * da + db * db;
          if (acc >= bc) break;
        }
        if (acc < bc) { bc = acc; bv = v; }
      }
      return bv < 0 ? -1 : bc * 4 + bv;
    }
    // No copy of si within R of c (Chebyshev), not counting cell `skip`.
    function clearOf(si, c, R, skip) {
      if (R <= 0) return true;
      const x = c % cols, y = (c / cols) | 0;
      const x0 = Math.max(0, x - R), x1 = Math.min(cols - 1, x + R), y0 = Math.max(0, y - R), y1 = Math.min(rows - 1, y + R);
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0, j = yy * cols + x0; xx <= x1; xx++, j++) if (j !== skip && cells[j] !== EMPTY && cells[j] >> 2 === si) return false;
      return true;
    }
    function setCell(c, si, v, k) {
      const prev = cells[c];
      if (prev !== EMPTY) src[prev >> 2].n--;
      cells[c] = si * 4 + v; cost[c] = k; src[si].n++;
    }
    // A cell's owner cost, weighted for comparison: seeds ×1.5 (×3 against a photo's ×2), so a guest photo wins a cell
    // from a starter or selfie that matches it up to 1.5 times better.
    const ownerW = (c) => { const v = cells[c]; if (v === EMPTY) return BIG; const S = src[v >> 2]; return cost[c] * (isSeed(S.kind) ? 3 : 2); };

    // Candidates for a cell among `pool` (source indices): every one, or above PREFILTER_ABOVE only the 32 whose mean
    // Lab is nearest the cell's.
    const near = new Int32Array(PREFILTER_K), nearD = new Float64Array(PREFILTER_K);
    function poolFor(pool, c) {
      if (pool.length <= prefAbove) return pool;
      let m = 0;
      const t3 = c * 3;
      for (let i = 0; i < pool.length; i++) {
        const S = src[pool[i]];
        let lb = Infinity;
        for (let v = 0; v < S.nv; v++) {
          const eL = S.sums[v * 3] - TS[t3], ea = S.sums[v * 3 + 1] - TS[t3 + 1], eb = S.sums[v * 3 + 2] - TS[t3 + 2];
          const q = 2 * eL * eL + ea * ea + eb * eb;
          if (q < lb) lb = q;
        }
        if (m < PREFILTER_K) { let j = m++; while (j > 0 && nearD[j - 1] > lb) { nearD[j] = nearD[j - 1]; near[j] = near[j - 1]; j--; } nearD[j] = lb; near[j] = pool[i]; } else if (lb < nearD[m - 1]) {
          let j = m - 1;
          while (j > 0 && nearD[j - 1] > lb) { nearD[j] = nearD[j - 1]; near[j] = near[j - 1]; j--; }
          nearD[j] = lb; near[j] = pool[i];
        }
      }
      return near.subarray(0, m);
    }
    // The best source for cell c from pool, under a repeat cap and spacing R, weighting each by wOf(S); relaxing
    // spacing, then the cap, only when nothing fits (counted in stats.relaxed).
    function pick(c, pool, cap, R, wOf) {
      const cand = poolFor(pool, c);
      // Passes: the (prefiltered) candidates under the cap and spacing; then, if the 32 nearest are all used up, the
      // whole pool under the same rules; then without spacing; then without the cap.
      for (let pass = cand === pool ? 1 : 0; pass < 4; pass++) {
        const list = pass === 0 ? cand : pool, capP = pass < 3 ? cap : Infinity, RP = pass < 2 ? R : 0;
        let bw = Infinity, bs = -1, bv = 0, bk = 0;
        for (let i = 0; i < list.length; i++) {
          const si = list[i], S = src[si];
          if (S.n >= capP) continue;
          const w = wOf(S), r = best(si, c, bw === Infinity ? BIG : Math.ceil(bw / w));
          if (r < 0) continue;
          const k = r >> 2, wk = k * w;
          if (wk < bw && clearOf(si, c, RP, -1)) { bw = wk; bs = si; bv = r & 3; bk = k; }
        }
        if (bs >= 0) { if (pass > 1) stats.relaxed++; return [bs, bv, bk]; }
      }
      return null;
    }

    function seedLayer() {
      const seeds = [];
      for (let i = 0; i < src.length; i++) if (isSeed(src[i].kind) && !src[i].stub) seeds.push(i);
      if (!seeds.length) return;
      const P = seeds.length, cap = repeatCap(C, P), R = spacingFor(P);
      const one = () => 1;
      for (let i = 0; i < C; i++) {
        const c = order[i], p = pick(c, seeds, cap, R, one);
        if (p) setCell(c, p[0], p[1], p[2]);
      }
      twoOpt(R);
      // Every selfie gets at least one cell: the greedy pass can leave one out entirely. It takes its best-matching cell
      // from a placeholder or a seed that holds more than one (spacing cannot bind, it has no other copy). In seed order,
      // lowest cell on a tie, so every device gets the same.
      for (const i of seeds) {
        if (src[i].kind !== 'f' || src[i].n > 0) continue;
        let bc = -1, bk = BIG, bv = 0;
        for (let c = 0; c < C; c++) {
          const v = cells[c];
          if (v !== EMPTY && src[v >> 2].n <= 1) continue;
          const r = best(i, c, bk);
          if (r >= 0) { bk = r >> 2; bv = r & 3; bc = c; }
        }
        if (bc >= 0) setCell(bc, i, bv, bk);
      }
    }

    // 2-opt: swap two seed tiles within a 9×9 window when both cells end up closer. Stops after a fixed number of
    // pair evaluations (40 per cell, the whole forward half-window, at most 250,000), never on a clock, so a slow
    // phone and a fast laptop reach the same layout.
    function twoOpt(R) {
      let budget = Math.min(C * 40, 250000);
      for (let i = 0; i < C && budget > 0; i++) {
        const xi = i % cols, yi = (i / cols) | 0;
        for (let dy = 0; dy <= WIN && budget > 0; dy++) {
          const yj = yi + dy;
          if (yj >= rows) break;
          for (let dx = -WIN; dx <= WIN && budget > 0; dx++) {
            if (dy === 0 && dx <= 0) continue;
            const xj = xi + dx;
            if (xj < 0 || xj >= cols) continue;
            const j = yj * cols + xj, vi = cells[i], vj = cells[j];
            if (vi === EMPTY || vj === EMPTY) continue;
            const si = vi >> 2, sj = vj >> 2;
            if (si === sj) continue;
            budget--; stats.evals++;
            const cur = cost[i] + cost[j], a = best(sj, i, cur);
            if (a < 0) continue;
            const b = best(si, j, cur - (a >> 2));
            if (b < 0) continue;
            if (!clearOf(sj, i, R, j) || !clearOf(si, j, R, i)) continue;
            cells[i] = sj * 4 + (a & 3); cost[i] = a >> 2;
            cells[j] = si * 4 + (b & 3); cost[j] = b >> 2;
            stats.swaps++;
          }
        }
      }
    }

    // Packs (gain, cell) into one float so a typed-array sort orders by gain, highest first, then by cell.
    const keyOf = (gain, c) => (BIG * 2 - gain) * 65536 + c;
    let keys = new Float64Array(C), costs = new Int32Array(C), vars = new Uint8Array(C);

    function placeGuest(si) {
      const S = src[si];
      // n counts guest photos in the picture, this one included; R counts every source in it, this one included.
      const n = guestHolders() + 1, E = Math.max(n, (lim * pg) / 2), quota = Math.max(1, Math.floor(C / E)), keep = Math.floor(C / n);
      const R = spacingFor(holders(false) + 1);
      let m = 0;
      for (let c = 0; c < C; c++) {
        const ow = ownerW(c), v = cells[c];
        if (v !== EMPTY && v >> 2 === si) continue;
        // A tie with a seed goes to the guest photo; between guest photos the newcomer must be strictly better.
        const seedOwner = v !== EMPTY && isSeed(src[v >> 2].kind);
        const r = best(si, c, Math.floor(ow / 2) + (seedOwner || v === EMPTY ? 1 : 0));
        if (r < 0) continue;
        costs[c] = r >> 2; vars[c] = r & 3;
        keys[m++] = keyOf(ow - 2 * (r >> 2), c);
      }
      const took = [];
      const takeFrom = (n, want) => {
        const ks = keys.subarray(0, n).sort();
        for (let i = 0; i < n && took.length < want; i++) {
          const c = ks[i] % 65536, v = cells[c];
          if (v !== EMPTY && !mayTake(src[v >> 2], keep)) continue;
          if (!clearOf(si, c, R, -1)) continue;
          setCell(c, si, vars[c], costs[c]);
          took.push(c);
        }
      };
      takeFrom(m, quota);
      if (!took.length) { // nothing it may improve: it still gets its one best cell, so every approved photo is in the picture
        m = 0;
        for (let c = 0; c < C; c++) {
          const v = cells[c];
          if (v !== EMPTY && v >> 2 === si) continue;
          const r = best(si, c, BIG);
          if (r < 0) continue;
          costs[c] = r >> 2; vars[c] = r & 3;
          keys[m++] = keyOf(Math.max(-BIG, ownerW(c) - 2 * (r >> 2)), c);
        }
        takeFrom(m, 1);
      }
      S.home = took.length ? took[0] : -1;
      S.placed = true;
      if (took.length) newest = { i: si, c: took[0] };
      return took;
    }

    // A starter or selfie that arrives after the seed layer: it takes placeholders and seed cells it matches better,
    // up to the seed repeat cap, and never a guest photo's cell.
    function placeSeedLate(si) {
      const S = src[si];
      const P = holders(true) + 1, cap = repeatCap(C, P), R = spacingFor(P);
      let m = 0;
      for (let c = 0; c < C; c++) {
        const v = cells[c];
        if (v !== EMPTY && (v >> 2 === si || !isSeed(src[v >> 2].kind))) continue;
        const r = best(si, c, v === EMPTY ? BIG : cost[c]);
        if (r < 0) continue;
        costs[c] = r >> 2; vars[c] = r & 3;
        // A placeholder's cost is BIG, so its gain is BIG − cost: placeholders first, and among them the best match
        // (a flat BIG would fall back to the cell index and fill from the top-left corner, whatever the colour).
        keys[m++] = keyOf((v === EMPTY ? BIG : cost[c]) - (r >> 2), c);
      }
      const ks = keys.subarray(0, m).sort(), took = [];
      for (let i = 0; i < m && took.length < cap; i++) {
        const c = ks[i] % 65536, v = cells[c];
        if (v !== EMPTY && !mayTake(src[v >> 2], 0)) continue;
        if (!clearOf(si, c, R, -1)) continue;
        setCell(c, si, vars[c], costs[c]);
        took.push(c);
      }
      if (!took.length && S.kind === 'f') { // a late selfie still gets its one best cell, as a guest photo does
        let bc = -1, bk = BIG, bv = 0;
        for (let c = 0; c < C; c++) {
          const v = cells[c];
          if (v !== EMPTY && (v >> 2 === si || !isSeed(src[v >> 2].kind) || !mayTake(src[v >> 2], 0))) continue;
          const r = best(si, c, bk);
          if (r >= 0) { bk = r >> 2; bv = r & 3; bc = c; }
        }
        if (bc >= 0) { setCell(bc, si, bv, bk); took.push(bc); }
      }
      S.home = took.length ? took[0] : -1;
      S.placed = true;
      if (took.length) newest = { i: si, c: took[0] };
      return took;
    }


    function fillEmpty() {
      // Only sources already in the picture: one registered but not yet placed waits for its own place().
      const pool = [];
      for (let i = 0; i < src.length; i++) if (!src[i].stub && src[i].placed) pool.push(i);
      if (!pool.length) return 0;
      const P = Math.max(1, holders(false)), cap = repeatCap(C, P), R = spacingFor(P);
      const w = (S) => (isSeed(S.kind) ? 3 : 2); // guest photos first, as everywhere
      let k = 0;
      for (let i = 0; i < C; i++) {
        const c = order[i];
        if (cells[c] !== EMPTY) continue;
        const p = pick(c, pool, cap, R, w);
        if (p) { setCell(c, p[0], p[1], p[2]); k++; }
      }
      return k;
    }

    function resetCells() {
      cells.fill(EMPTY); cost.fill(0);
      for (const S of src) { S.n = 0; S.home = -1; S.placed = false; }
      newest = null; stats.relaxed = 0; stats.swaps = 0; stats.evals = 0;
    }
    function reindex() { byId.clear(); src.forEach((S, i) => byId.set(S.id, i)); }
    // The takeover is settled once no stub holds a cell: the deferred replay, or else the queued placements in the
    // order they were asked for, run now.
    function settle() {
      if (!settling || stubCells() > 0) return;
      settling = false;
      const q = queue;
      queue = [];
      if (replayDue) { replayDue = false; st.solve(); return; }
      for (const id of q) st.place(id);
      if (completed) fillEmpty();
    }

    const st = {
      cols, rows, C, cells, stats,
      get completed() { return completed; },
      ids: () => src.map((S) => S.id),
      source: (id) => { const i = byId.get(id); return i == null ? null : { ...src[i], index: i }; },
      get settling() { return settling; },
      addSources(list) {
        const xs = list == null ? [] : Array.from(list);
        // The whole batch is checked before anything changes, so one bad entry cannot leave half a delta registered.
        const fresh = new Set();
        for (const x of xs) {
          if (!x || typeof x.id !== 'string' || !x.id || x.id.indexOf(',') >= 0) throw new MosaicError('mz/bad-id', `bad source id ${x && x.id}`);
          if (x.d && !goodDesc(x.d)) throw new MosaicError('mz/bad-input', `the descriptor of ${x.id} is not 1 to 4 × 27 bytes`);
          if (x.kind != null && !KINDS.includes(x.kind)) throw new MosaicError('mz/bad-input', `unknown kind ${x.kind}`);
          const i = byId.get(x.id), kind = x.kind || (i != null ? src[i].kind : 'g');
          // Without the plan caps the first photo's quota would be the whole grid (E = 1).
          if (!isSeed(kind) && !(lim > 0 && pg > 0)) throw new MosaicError('mz/bad-input', 'guest photos need the plan caps lim and pg');
          if (i == null) fresh.add(x.id);
        }
        if (src.length + fresh.size > LIMITS.sources) throw new MosaicError('mz/bad-input', 'too many sources');
        for (const x of xs) {
          const i = byId.get(x.id), t = x.t == null ? NaN : +x.t;
          if (i != null) { // a refresh: a stub gets its descriptor, and its cells their real cost
            const S = src[i];
            if (x.kind) S.kind = x.kind;
            if (Number.isFinite(t)) S.t = t;
            if (x.seat != null) S.seat = x.seat;
            if (x.d) { setDesc(S, x.d); for (let c = 0; c < C; c++) if (cells[c] !== EMPTY && cells[c] >> 2 === i) cost[c] = dist(S.d, vOf(S, cells[c]) * 27, T, c * 27); }
            continue;
          }
          const S = { id: x.id, kind: x.kind || 'g', t: Number.isFinite(t) ? t : 0, seat: x.seat == null ? null : x.seat, n: 0, home: -1, placed: false };
          setDesc(S, x.d);
          byId.set(S.id, src.length); src.push(S);
        }
        settle();
        return st;
      },
      solve(force) {
        // Mid-takeover a replay would drop every stub and its cells: it waits for the descriptors (force: drop them now).
        if (settling && !force) { replayDue = true; return st; }
        settling = false; replayDue = false; queue = [];
        // Canonical order: seeds then guest photos, each by (createTime, id). The ids list is rebuilt in that order.
        src = src.filter((S) => !S.stub).sort((A, B) => (isSeed(B.kind) - isSeed(A.kind)) || byTimeId(A, B));
        reindex(); resetCells();
        seedLayer();
        for (const S of src) if (isSeed(S.kind)) S.placed = true;
        for (let i = 0; i < src.length; i++) if (!isSeed(src[i].kind)) placeGuest(i);
        if (completed) fillEmpty();
        return st;
      },
      place(id) {
        const i = byId.get(id);
        if (i == null || src[i].stub) return null;
        if (src[i].placed) return { home: src[i].home, cells: [] };
        if (settling) { if (!queue.includes(id)) queue.push(id); return { home: -1, cells: [], deferred: true }; }
        const took = isSeed(src[i].kind) ? placeSeedLate(i) : placeGuest(i);
        if (completed) fillEmpty();
        return { home: src[i].home, cells: took };
      },
      add(x) { st.addSources([x]); return st.place(x.id); },
      remove(id) {
        const i = byId.get(id);
        if (i == null) return false;
        // A stub that holds no cell (a published id this leader never got a descriptor for: a starter that won no cell,
        // a photo registered but not placed) took part in no decision here, and solve() drops stubs anyway: it leaves
        // without a replay, so clearing the takeover's leftovers does not reshuffle the adopted art.
        const idle = src[i].stub && src[i].n === 0;
        if (!settling && !idle) { src.splice(i, 1); reindex(); st.solve(); return true; }
        // Mid-takeover: the photo leaves its cells empty at once (a report must take it off the wall now) and the
        // replay waits for the stubs' descriptors, or runs now if this was the last stub holding cells.
        for (let c = 0; c < C; c++) {
          const v = cells[c];
          if (v === EMPTY) continue;
          if (v >> 2 === i) { cells[c] = EMPTY; cost[c] = 0; } else if (v >> 2 > i) cells[c] = v - 4;
        }
        src.splice(i, 1); reindex();
        if (newest) newest = newest.i === i ? null : newest.i > i ? { i: newest.i - 1, c: newest.c } : newest;
        queue = queue.filter((q) => q !== id);
        if (!idle) replayDue = true;
        settle();
        return true;
      },
      complete() { completed = true; return settling ? 0 : fillEmpty(); },
      adopt(pub) {
        const dec = decodeAssignment(pub);
        if (dec.cells.length !== C) throw new MosaicError('mz/bad-input', `published layout has ${dec.cells.length} cells, not ${C}`);
        if (dec.ids.length > LIMITS.sources) throw new MosaicError('mz/bad-input', 'too many sources');
        // A corrupt or truncated ids from one staff client must not wedge the next leader: an empty id would make every
        // publish throw, a repeated one could never get its descriptor.
        const seen = new Set();
        for (const id of dec.ids) {
          if (!id || seen.has(id)) throw new MosaicError('mz/bad-id', `published ids has an empty or repeated id ${JSON.stringify(id)}`);
          seen.add(id);
        }
        const old = new Map(src.map((S) => [S.id, S]));
        const next = [];
        for (const id of dec.ids) {
          let S = old.get(id);
          if (S) old.delete(id); else {
            const k = kindOfId(id);
            S = { id, kind: k.kind, t: 0, seat: k.seat, n: 0, home: -1, placed: false };
            setDesc(S, null); // a stub: it keeps its published cells until its descriptor arrives
          }
          next.push(S);
        }
        for (const S of old.values()) next.push(S); // registered but not yet in the layout: place() them next
        src = next; reindex(); resetCells();
        queue = []; replayDue = false;
        let filled = 0;
        for (let c = 0; c < C; c++) {
          const v = dec.cells[c];
          if (v === EMPTY || (v >> 2) >= dec.ids.length) continue;
          const S = src[v >> 2];
          cells[c] = v; S.n++; filled++; // the published variant, even past what this device decoded (see vOf)
          cost[c] = S.stub ? 0 : dist(S.d, vOf(S, v) * 27, T, c * 27);
        }
        for (let si = 0; si < dec.ids.length; si++) src[si].placed = src[si].n > 0 || isSeed(src[si].kind);
        // Home cells. Each seat list mz/h/{seat} starts with the homes of that seat's sources in source order, so the
        // leading run of cells whose owners rise strictly gives them back exactly (a run that reaches into the cell-order
        // tail only adds homes that homes() lists in the same place anyway).
        const h = pub && pub.h && typeof pub.h === 'object' ? pub.h : null;
        if (h) for (const k of Object.keys(h)) {
          let list;
          try { list = decodeCells(h[k]); } catch (e) { continue; }
          let prev = -1;
          for (const c of list) {
            if (!(c < C) || cells[c] === EMPTY) break;
            const si = cells[c] >> 2, S = src[si];
            if (si <= prev || S.kind === 's' || S.home >= 0 || (S.seat != null && String(S.seat) !== k)) break;
            if (S.seat == null) S.seat = /^\d+$/.test(k) ? +k : k;
            S.home = c; prev = si;
          }
        }
        // No published home: a starter, a seat missing from h, or no h at all. Its best-matching cell stands in. A source
        // whose seat list is published but does not start with it had lost its home cell to a later photo on the old
        // leader too, so it keeps none (inventing one would reorder that seat's list).
        for (let si = 0; si < dec.ids.length; si++) {
          const S = src[si];
          if (S.n === 0 || S.home >= 0) continue;
          if (h && S.kind !== 's' && S.seat != null && Object.prototype.hasOwnProperty.call(h, String(S.seat))) continue;
          let bc = -1, bk = Infinity;
          for (let c = 0; c < C; c++) if (cells[c] !== EMPTY && cells[c] >> 2 === si && cost[c] < bk) { bk = cost[c]; bc = c; }
          S.home = bc;
        }
        const pn = pub && pub.n;
        if (pn && Number.isInteger(pn.i) && Number.isInteger(pn.c) && pn.c >= 0 && pn.c < C && cells[pn.c] !== EMPTY && cells[pn.c] >> 2 === pn.i) newest = { i: pn.i, c: pn.c };
        settling = stubCells() > 0;
        return filled;
      },
      publish(tint) {
        const enc = encodeAssignment(st.ids(), cells), q = st.quality(tint);
        // q is null while stubs hold cells: their match is unknown, so the caller keeps the published mz/q.
        return { ids: enc.ids, a: enc.a, x: hashA(enc.a), f: Math.round((1000 * q.filled) / C), q: q.pending ? null : Math.round(q.de * 10), n: newest ? { ...newest } : null };
      },
      homes() {
        const by = new Map();
        for (let i = 0; i < src.length; i++) {
          const S = src[i];
          if (S.seat == null || S.kind === 's') continue;
          const k = String(S.seat);
          if (!by.has(k)) by.set(k, { homes: [], idx: new Set() });
          const e = by.get(k);
          e.idx.add(i);
          if (S.home >= 0 && cells[S.home] !== EMPTY && cells[S.home] >> 2 === i) e.homes.push(S.home);
        }
        const out = {};
        for (const [k, e] of by) {
          const list = [], seen = new Set();
          for (const c of e.homes) if (!seen.has(c)) { seen.add(c); list.push(c); }
          for (let c = 0; c < C && list.length < LIMITS.hCells; c++) if (cells[c] !== EMPTY && e.idx.has(cells[c] >> 2) && !seen.has(c)) { seen.add(c); list.push(c); }
          if (list.length) out[k] = encodeCells(list);
        }
        return out;
      },
      quality(tint) {
        const t = tintFor(tint == null ? 0 : tint), used = new Set();
        let de = 0, filled = 0, guest = 0, pending = 0;
        for (let c = 0; c < C; c++) {
          const v = cells[c];
          if (v === EMPTY) continue;
          const S = src[v >> 2];
          filled++; used.add(v >> 2);
          if (!isSeed(S.kind)) guest++;
          if (S.stub) { pending++; continue; } // a stub's match is unknown: left out of the mean, not counted as perfect
          const to = vOf(S, v) * 27, sh = t.aL || t.aC ? shiftFor(S.d, to, T, c * 27, t) : null;
          de += deltaE(S.d, to, T, c * 27, sh);
        }
        const measured = filled - pending, m = measured ? de / measured : 0, photos = used.size;
        return {
          de: m, band: pending ? 'wait' : !filled ? 'add' : m < 10 ? 'great' : m <= 20 ? 'good' : 'add', pending,
          photos, tiles: C, filled, uses: photos ? Math.round(filled / photos) : 0, guestPct: filled ? Math.round((100 * guest) / filled) : 0,
        };
      },
    };
    return st;
  }

  const api = Object.freeze({
    GRIDS, GRID_KEYS, gridDims, gridsFor, gridsOffered, tintDefault, maxSources, packMz, unpackMz, MZ_MIN, MZ_MAX,
    srgbToLinear, linearToSrgb, linearToLab, labToLinear, quantLab, dequantLab, describe, describeTarget, dist, deltaE,
    variantRect, targetCheck, levels,
    TINTS, tintFor, shiftFor, fnv1a, mulberry32,
    b64enc, b64dec, encodeAssignment, decodeAssignment, hashA, encodeCells, decodeCells,
    kindOfId, esmIdOf, wallKeyOf, byTimeId, layoutStats, bandOf, publishBody,
    spacingFor, repeatCap, create, EMPTY, LIMITS, MosaicError, version: 1,
  });
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.ESM = api;
})(typeof window !== 'undefined' ? window : globalThis);
