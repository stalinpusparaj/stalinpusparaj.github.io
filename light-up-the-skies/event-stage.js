/* Event Sky: the 3D stage behind the big screen (event-stage.js).
 *
 * A perspective set seen from a camera that drifts slowly round the podium: an LED wall (that shows the guest's photo in
 * LED pixels while it is on screen), side screens or velvet curtains, a truss of moving heads, neon podium rings, a
 * glossy floor that reflects it all, haze and stars. Over the photos: the moving heads' beams, lasers and spark
 * fountains (on a guest's entrance and in the finale). Plain 2D canvas: the LED wall is a small texture drawn with an
 * affine fit of its projected corners; everything else is projected point by point.
 *
 *   EStage.LOOKS                         ['neon', 'gold', 'laser', 'prism']
 *   EStage.back(g, w, h, t, o)           the set, under the slides and the mosaic (EFX stage option `backdrop`)
 *   EStage.over(g, w, h, t, o)           beams, lasers and sparks, over them (EFX `underlay`), round o.hole
 *   o: {look, seed, boost 0..1 (a guest's entrance), finale, photo (CanvasImageSource | null), mix 0..1 (photo on the
 *       LED wall), hole {x, y, w, h} | null, reduced (no camera drift), cy (the set's centre, a fraction of the height)}
 * Pure function of (w, h, t, o): every screen of an event draws the same set at the same server time.
 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const h01 = (a, b, c) => { let x = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(3)})`;

  // Four looks after the references: a neon TV set, a red-curtain talent show, a laser concert, a prism of spotlights.
  const LOOKS = {
    neon: {
      sky: ['#04051a', '#0a0b34', '#170a3a'], led: [[60, 120, 255], [140, 90, 255], [255, 60, 170]], beam: [[200, 215, 255], [130, 170, 255], [255, 140, 225]],
      laser: [[70, 190, 255], [255, 80, 200]], neon: [[60, 150, 255], [255, 70, 170]], side: 'screens', stars: 0.35, floor: [16, 22, 70], up: 0.6,
    },
    gold: {
      sky: ['#140202', '#3a0505', '#5a0a08'], led: [[255, 170, 60], [255, 110, 40], [255, 225, 150]], beam: [[255, 225, 160], [255, 200, 120]],
      laser: [[255, 200, 90], [255, 90, 60]], neon: [[255, 196, 90], [255, 60, 60]], side: 'curtain', stars: 0, floor: [70, 12, 10], up: 0.3, marquee: true,
    },
    laser: {
      sky: ['#01050f', '#031634', '#06284a'], led: [[0, 215, 255], [0, 130, 255], [120, 80, 255]], beam: [[160, 240, 255]],
      laser: [[0, 230, 255], [255, 70, 200], [255, 170, 40], [120, 255, 120]], neon: [[0, 225, 255], [0, 150, 255]], side: 'none', stars: 1, floor: [0, 50, 80], up: 0.2, lasers: 2,
    },
    prism: {
      sky: ['#05031a', '#140838', '#280c4c'], led: [[120, 80, 255], [255, 80, 200], [80, 215, 255]], beam: [[90, 140, 255], [90, 230, 255], [200, 90, 255], [255, 70, 190], [210, 160, 255]],
      laser: [[255, 80, 220], [120, 120, 255]], neon: [[170, 120, 255], [255, 90, 210]], side: 'none', stars: 1, floor: [36, 16, 84], up: 0.9, ring: true,
    },
  };

  // ---------------------------------------------------------------------------------------------------- camera ---
  function camera(w, h, t, o) {
    const s = o.reduced ? 0 : t / 1000;
    const yaw = 0.2 * Math.sin((s * TAU) / 47) + 0.06 * Math.sin((s * TAU) / 13);
    const R = 14 - 1.2 * Math.sin((s * TAU) / 61) - (o.finale ? 1.0 : 0);
    const T = [0.4 * Math.sin((s * TAU) / 37), 3.7, -4];
    const eye = [T[0] + R * Math.sin(yaw), 2.7 + 0.5 * Math.sin((s * TAU) / 29), T[2] + R * Math.cos(yaw)];
    let f = [T[0] - eye[0], T[1] - eye[1], T[2] - eye[2]];
    const fl = Math.hypot(f[0], f[1], f[2]); f = [f[0] / fl, f[1] / fl, f[2] / fl];
    let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]); r = [r[0] / rl, 0, r[2] / rl]; // f × up
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    // o.cy: where the photo sits (a fraction of the height); the LED wall is centred behind it
    const F = Math.max(w * 0.8, h * 0.95), cx = w / 2, cy = h * clamp(+o.cy || 0.47, 0.3, 0.7);
    const P = (x, y, z) => {
      const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
      const zc = dx * f[0] + dy * f[1] + dz * f[2];
      if (zc < 0.2) return null;
      return { x: cx + (F * (dx * r[0] + dy * r[1] + dz * r[2])) / zc, y: cy - (F * (dx * u[0] + dy * u[1] + dz * u[2])) / zc, s: F / zc };
    };
    return { P, F };
  }

  // ------------------------------------------------------------------------------------------------- LED wall ---
  const LC = 64, LR = 30, CELL = 4; // LEDs across and down; texture pixels per LED
  const DOT = [0, 0.3, 0.3, 0, 0.3, 1, 1, 0.3, 0.3, 1, 1, 0.3, 0, 0.3, 0.3, 0];
  let tex = null, texG = null, texImg = null, glow = null, glowG = null, glowImg = null;
  const photoCache = new WeakMap();
  function canvas(w, h) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function ensureTex() {
    if (tex) return;
    tex = canvas(LC * CELL, LR * CELL); texG = tex.getContext('2d'); texImg = texG.createImageData(LC * CELL, LR * CELL);
    glow = canvas(LC, LR); glowG = glow.getContext('2d'); glowImg = glowG.createImageData(LC, LR);
  }
  // The photo as LC × LR colours (cover fit), once per picture.
  function photoGrid(ph) {
    if (!ph) return null;
    let d = photoCache.get(ph);
    if (d !== undefined) return d;
    d = null;
    try {
      const c = canvas(LC, LR), g = c.getContext('2d', { willReadFrequently: true });
      const iw = ph.width || ph.videoWidth || 1, ih = ph.height || ph.videoHeight || 1, k = Math.max(LC / iw, LR / ih);
      g.fillStyle = '#000'; g.fillRect(0, 0, LC, LR);
      g.drawImage(ph, (LC - iw * k) / 2, (LR - ih * k) / 2, iw * k, ih * k);
      d = g.getImageData(0, 0, LC, LR).data;
    } catch (e) { d = null; }
    photoCache.set(ph, d);
    return d;
  }
  const PATTERNS = ['wave', 'rings', 'chase', 'bars', 'sparkle'];
  function paintLeds(t, o, L, seed) {
    ensureTex();
    const P = PATTERNS[(Math.floor(t / 9000) + seed) % PATTERNS.length], s = t / 1000;
    const px = photoGrid(o.photo), mix = px ? clamp(+o.mix || 0, 0, 1) * 0.9 : 0;
    const lvl = (o.finale ? 1 : 0.62 + 0.38 * clamp(+o.boost || 0, 0, 1)) * (L.marquee ? 0.75 : 1);
    const td = texImg.data, gd = glowImg.data, TW = LC * CELL, pal = L.led, np = pal.length;
    td.fill(0);
    for (let j = 0; j < LR; j++) {
      const v = j / (LR - 1);
      for (let i = 0; i < LC; i++) {
        const u = i / (LC - 1);
        let b, ci;
        if (P === 'wave') { b = 0.5 + 0.5 * Math.sin(u * 9 + s * 2.2) * Math.sin(v * 5 - s * 1.4); ci = (u + s * 0.05) * np; }
        else if (P === 'rings') { const d = Math.hypot((u - 0.5) * 2.1, v - 0.5); b = 0.5 + 0.5 * Math.sin(d * 22 - s * 3.2); ci = d * 3 + s * 0.2; }
        else if (P === 'chase') { b = ((u * 10 - s * 1.6) % 1 + 1) % 1 < 0.38 ? 1 : 0.06; ci = Math.floor(u * 10 - s * 1.6); }
        else if (P === 'bars') { const hgt = 0.25 + 0.7 * Math.abs(Math.sin(s * (1.3 + (i % 7) * 0.31) + i * 0.7)); b = 1 - v < hgt ? 0.9 : 0.05; ci = i / 8; }
        else { b = h01(i, j, Math.floor(s * 7)) > 0.82 ? 1 : 0.07; ci = h01(j, i, 3) * np; }
        const c0 = pal[((Math.floor(ci) % np) + np) % np];
        let r = c0[0] * b, g = c0[1] * b, bl = c0[2] * b;
        if (mix > 0) { const k = (j * LC + i) * 4; r = lerp(r, px[k] * 1.1, mix); g = lerp(g, px[k + 1] * 1.1, mix); bl = lerp(bl, px[k + 2] * 1.1, mix); }
        r *= lvl; g *= lvl; bl *= lvl;
        const gk = (j * LC + i) * 4; gd[gk] = r; gd[gk + 1] = g; gd[gk + 2] = bl; gd[gk + 3] = 255;
        for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
          const w8 = DOT[y * CELL + x];
          if (!w8) continue;
          const k = ((j * CELL + y) * TW + i * CELL + x) * 4;
          td[k] = r * w8; td[k + 1] = g * w8; td[k + 2] = bl * w8; td[k + 3] = 255;
        }
      }
    }
    texG.putImageData(texImg, 0, 0); glowG.putImageData(glowImg, 0, 0);
  }
  // A texture onto a planar quad given by three projected corners (top-left, top-right, bottom-left): an affine fit.
  function quadImage(g, img, iw, ih, a, b, c, alpha, comp) {
    if (!a || !b || !c) return;
    g.save();
    g.globalAlpha = alpha; if (comp) g.globalCompositeOperation = comp;
    g.transform((b.x - a.x) / iw, (b.y - a.y) / iw, (c.x - a.x) / ih, (c.y - a.y) / ih, a.x, a.y);
    g.drawImage(img, 0, 0, iw, ih);
    g.restore();
  }
  function poly(g, pts) {
    g.beginPath();
    let first = true;
    for (const p of pts) { if (!p) continue; if (first) { g.moveTo(p.x, p.y); first = false; } else g.lineTo(p.x, p.y); }
    g.closePath();
  }
  function ellipsePts(P, cx, y, cz, r, n = 48) {
    const out = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; out.push(P(cx + r * Math.cos(a), y, cz + r * Math.sin(a))); }
    return out;
  }
  function neonStroke(g, col, wpx, a) {
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(col, 0.18 * a); g.lineWidth = wpx * 5; g.stroke();
    g.strokeStyle = rgba(col, 0.45 * a); g.lineWidth = wpx * 2.2; g.stroke();
    g.strokeStyle = rgba([255, 255, 255], 0.85 * a); g.lineWidth = Math.max(1, wpx * 0.7); g.stroke();
    g.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------------------------------------------------ set ---
  // ------------------------------------------------------------------------------------ painted sets (Flow) ---
  // Two Google Flow paintings per look (assets/stages, 1280 × 714): the set is drawn from the picture, its dark LED
  // screen (scr: x0, y0, x1, y1 as fractions) comes alive with the LED patterns or the guest's photo, and the beams,
  // lasers and sparks are drawn round its podium (pod). Until a picture has loaded the 3D set below is drawn instead.
  const BASE = (() => { try { const s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, '') : ''; } catch (e) { return ''; } })();
  const PICS = {
    neon: [{ f: 'neon-a', scr: [0.305, 0.33, 0.696, 0.67], pod: [0.5, 0.73] }, { f: 'neon-b', scr: [0.27, 0.36, 0.73, 0.7], pod: [0.53, 0.76] }],
    gold: [{ f: 'gold-a', scr: [0.31, 0.3, 0.69, 0.68], pod: [0.5, 0.84] }, { f: 'gold-b', scr: [0.28, 0.25, 0.72, 0.74], pod: [0.52, 0.8] }],
    laser: [{ f: 'laser-a', scr: [0.42, 0.44, 0.65, 0.73], pod: [0.5, 0.84] }, { f: 'laser-b', scr: [0.38, 0.46, 0.62, 0.73], pod: [0.55, 0.86] }],
    prism: [{ f: 'prism-a', scr: [0.36, 0.29, 0.64, 0.57], pod: [0.45, 0.86] }, { f: 'prism-b', scr: [0.35, 0.36, 0.65, 0.64], pod: [0.5, 0.83] }],
  };
  const picCache = new Map();
  function pic(name) {
    let p = picCache.get(name);
    if (!p && typeof Image === 'function') {
      p = { img: new Image(), ok: false };
      p.img.decoding = 'async';
      p.img.onload = () => { p.ok = p.img.naturalWidth > 0; };
      p.img.src = `${BASE}assets/stages/${name}.webp`;
      picCache.set(name, p);
    }
    return p || { ok: false };
  }
  // The look's picture for this moment: a variant per event, swapped every 6 minutes; null while none has loaded.
  function setFor(o, t) {
    if (o.pics === false) return null;
    const arr = PICS[o.look];
    if (!arr) return null;
    const i0 = (hash(`${o.seed || ''}:${o.look}`) + Math.floor(Math.max(0, t) / 360000)) % arr.length;
    for (let j = 0; j < arr.length; j++) { const m = arr[(i0 + j) % arr.length], p = pic(m.f); if (p.ok) return { m, img: p.img }; }
    return null;
  }
  // Where the picture lands: covering the screen, its LED screen centred behind the photo (o.cy), drifting slowly.
  function place(w, h, t, o, set) {
    const im = set.img, iw = im.naturalWidth, ih = im.naturalHeight, m = set.m, s = o.reduced ? 0 : t / 1000;
    const k = Math.max(w / iw, h / ih) * (1.07 + 0.025 * Math.sin((s * TAU) / 41));
    const scx = ((m.scr[0] + m.scr[2]) / 2) * iw, scy = ((m.scr[1] + m.scr[3]) / 2) * ih, cy = h * clamp(+o.cy || 0.47, 0.3, 0.7);
    const ox = clamp(w / 2 - scx * k + w * 0.012 * Math.sin((s * TAU) / 47), w - iw * k, 0), oy = clamp(cy - scy * k, h - ih * k, 0);
    const X = (fx) => ox + fx * iw * k, Y = (fy) => oy + fy * ih * k;
    return { ox, oy, k, iw, ih, X, Y, scr: [X(m.scr[0]), Y(m.scr[1]), X(m.scr[2]), Y(m.scr[3])], pod: [X(m.pod[0]), Y(m.pod[1])] };
  }
  function backPic(g, w, h, t, o, L, set, seed) {
    const q = place(w, h, t, o, set), s = t / 1000;
    g.fillStyle = L.sky[0]; g.fillRect(0, 0, w, h);
    g.drawImage(set.img, q.ox, q.oy, q.iw * q.k, q.ih * q.k);
    // the LED screen comes alive: patterns, or the guest's photo in LED pixels
    paintLeds(t, o, L, seed);
    const [x0, y0, x1, y1] = q.scr, a = { x: x0, y: y0 }, b = { x: x1, y: y0 }, c = { x: x0, y: y1 };
    quadImage(g, tex, LC * CELL, LR * CELL, a, b, c, 0.85, 'lighter');
    quadImage(g, glow, LC, LR, a, b, c, 0.2, 'lighter');
    // haze breathing in the look's colours
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + 0.3 * i + 0.08 * Math.sin(s * 0.11 + i * 2)), y = h * (0.45 + 0.08 * Math.sin(s * 0.07 + i)), r = Math.max(w, h) * 0.3;
      const hg = g.createRadialGradient(x, y, 0, x, y, r), col = L.led[i % L.led.length];
      hg.addColorStop(0, rgba(col, 0.06 + 0.03 * Math.sin(s * 0.9 + i))); hg.addColorStop(1, rgba(col, 0));
      g.fillStyle = hg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }
  // Over the photos, on a painted set: beams from above, lasers and spark fountains from beside its podium.
  function overPic(g, w, h, t, o, L, set, lvl, boost) {
    const q = place(w, h, t, o, set), s = t / 1000, [px, py] = q.pod;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { // moving heads above the frame
      const hx = w * (0.08 + 0.168 * i), hy = -h * 0.02, col = L.beam[i % L.beam.length];
      const an = Math.PI / 2 + Math.sin(s * (0.35 + 0.06 * i) + i * 1.3) * 0.55, len = h * 1.05;
      const tx = hx + Math.cos(an) * len, ty = hy + Math.sin(an) * len, we = h * 0.09, nx = -Math.sin(an), ny = Math.cos(an);
      const bg = g.createLinearGradient(hx, hy, tx, ty);
      bg.addColorStop(0, rgba(col, 0.32 * lvl)); bg.addColorStop(0.7, rgba(col, 0.07 * lvl)); bg.addColorStop(1, rgba(col, 0));
      g.fillStyle = bg; g.beginPath(); g.moveTo(hx + nx * 3, hy + ny * 3); g.lineTo(tx + nx * we, ty + ny * we); g.lineTo(tx - nx * we, ty - ny * we); g.lineTo(hx - nx * 3, hy - ny * 3); g.closePath(); g.fill();
    }
    const sets = (L.lasers || 1) * (o.finale ? 2 : 1), M = Math.min(w, h);
    for (let e = 0; e < 2 + sets; e++) { // lasers fanning up from beside the podium
      const side = e % 2 ? 1 : -1, ex = px + side * w * (0.16 + 0.06 * Math.floor(e / 2)), ey = py, col = L.laser[e % L.laser.length];
      const n = 5 + 2 * (L.lasers || 1), spread = 0.8 + 0.4 * Math.sin(s * 0.5 + e), base = -side * 0.25 + Math.sin(s * (0.4 + 0.07 * e) + e * 1.7) * 0.45;
      for (let k2 = 0; k2 < n; k2++) {
        const an = base + (k2 / (n - 1) - 0.5) * spread, fx = ex + Math.sin(an) * h * 1.6, fy = ey - Math.cos(an) * h * 1.6;
        const a = (0.5 + 0.5 * Math.sin(s * 3 + k2 + e)) * lvl;
        g.strokeStyle = rgba(col, 0.1 * a); g.lineWidth = Math.max(3, M * 0.006); g.beginPath(); g.moveTo(ex, ey); g.lineTo(fx, fy); g.stroke();
        g.strokeStyle = rgba(col, 0.7 * a); g.lineWidth = Math.max(1, M * 0.0016); g.stroke();
      }
      const r = M * 0.012, eg = g.createRadialGradient(ex, ey, 0, ex, ey, r * 3);
      eg.addColorStop(0, `rgba(255,255,255,${lvl})`); eg.addColorStop(0.4, rgba(col, 0.6 * lvl)); eg.addColorStop(1, rgba(col, 0));
      g.fillStyle = eg; g.fillRect(ex - r * 3, ey - r * 3, r * 6, r * 6);
    }
    const k = o.finale ? 1 : boost; // cold sparks beside the podium on an entrance and in the finale
    if (k > 0) {
      g.lineCap = 'round';
      for (const side of [-1, 1]) {
        const bx = px + side * w * 0.12;
        for (let i = 0; i < 60; i++) {
          const life = 1.3, cyc = Math.floor(s / life + i / 60), ph = ((s / life + i / 60) % 1 + 1) % 1, tt = ph * life, t0 = Math.max(0, tt - 0.05);
          const vx = (h01(i, side, cyc) - 0.5) * h * 0.25, vy = h * (0.8 + 0.3 * h01(i, 7, cyc)), G = h * 1.3;
          const x = bx + vx * tt, y = py - (vy * tt - G * tt * tt), x0 = bx + vx * t0, y0 = py - (vy * t0 - G * t0 * t0);
          if (y > py) continue;
          g.strokeStyle = `rgba(255,${(225 - 90 * ph) | 0},${(170 - 140 * ph) | 0},${((1 - ph) * k).toFixed(3)})`; g.lineWidth = Math.max(1, M * 0.003);
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
        }
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  const WALL = { x0: -7.2, x1: 7.2, y0: 0.9, y1: 8.1, z: -8.5 };
  const POD = { x: 0, z: -3.2, tiers: [[3.2, 0.22], [2.4, 0.44], [1.6, 0.66]] };
  function back(g, w, h, t, o = {}) {
    const L = LOOKS[o.look] || LOOKS.neon, seed = hash(String(o.seed || '')) % 997, s = t / 1000;
    const set = setFor(o, t);
    if (set) { backPic(g, w, h, t, o, L, set, seed); return; }
    const { P } = camera(w, h, t, o);
    // night behind the set
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, L.sky[0]); sky.addColorStop(0.55, L.sky[1]); sky.addColorStop(1, L.sky[2]);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (L.stars) {
      const n = Math.round(140 * L.stars);
      for (let i = 0; i < n; i++) {
        const x = h01(i, seed, 1) * w, y = h01(i, seed, 2) * h * 0.62, tw = 0.5 + 0.5 * Math.sin(s * (1 + h01(i, 3, seed) * 3) + i);
        const r = 0.6 + h01(i, 4, seed) * 1.6;
        g.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * tw) * (0.4 + h01(i, 5, seed) * 0.6)})`;
        g.fillRect(x - r / 2, y - r / 2, r, r);
        if (r > 1.9 && tw > 0.85) { g.fillRect(x - r * 2, y - 0.4, r * 4, 0.8); g.fillRect(x - 0.4, y - r * 2, 0.8, r * 4); }
      }
    }
    // the floor: glossy and dark, fading into the distance
    const f0 = P(-16, 0, 4), f1 = P(16, 0, 4), f2 = P(16, 0, WALL.z), f3 = P(-16, 0, WALL.z);
    if (f0 && f1 && f2 && f3) {
      const fg = g.createLinearGradient(0, Math.min(f2.y, f3.y), 0, h);
      fg.addColorStop(0, rgba(L.floor, 1)); fg.addColorStop(1, '#020206');
      g.fillStyle = fg; poly(g, [f0, f1, f2, f3]); g.fill();
    }
    // the LED wall, its bloom and its reflection in the floor
    paintLeds(t, o, L, seed);
    const a = P(WALL.x0, WALL.y1, WALL.z), b = P(WALL.x1, WALL.y1, WALL.z), c = P(WALL.x0, WALL.y0, WALL.z);
    const ra = P(WALL.x0, -WALL.y1, WALL.z), rb = P(WALL.x1, -WALL.y1, WALL.z), rc = P(WALL.x0, -WALL.y0, WALL.z);
    const wb = P(WALL.x0, WALL.y0, WALL.z), wbr = P(WALL.x1, WALL.y0, WALL.z), wtr = b;
    if (a && b && c && wbr) {
      g.fillStyle = '#020208'; poly(g, [a, b, wbr, c]); g.fill();
      quadImage(g, tex, LC * CELL, LR * CELL, a, b, c, 1, null);
      // bloom: the LED colours, large and soft
      quadImage(g, glow, LC, LR, a, b, c, 0.3, 'lighter');
      // the frame: a neon edge round the wall
      poly(g, [a, b, wbr, c]); neonStroke(g, L.neon[0], Math.max(1.2, (a.s || 1) * 0.02), 0.8);
    }
    if (ra && rb && rc) quadImage(g, tex, LC * CELL, LR * CELL, rc, P(WALL.x1, -WALL.y0, WALL.z), ra, 0.22, 'lighter');
    // the marquee ring (gold look): bulbs chasing round a circle on the wall
    if (L.marquee) {
      const n = 28, R = 3.1, cx = 0, cy = 4.7, z = WALL.z + 0.05;
      for (let i = 0; i < n; i++) {
        const an = (i / n) * TAU, p = P(cx + R * Math.cos(an), cy + R * Math.sin(an), z);
        if (!p) continue;
        const on = ((i + Math.floor(s * 8)) % 3) === 0 ? 1 : 0.45, r = Math.max(2, p.s * 0.11);
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
        gr.addColorStop(0, `rgba(255,240,190,${on})`); gr.addColorStop(0.35, `rgba(255,190,70,${0.6 * on})`); gr.addColorStop(1, 'rgba(255,120,30,0)');
        g.fillStyle = gr; g.fillRect(p.x - r * 3, p.y - r * 3, r * 6, r * 6);
      }
      const ring = [];
      for (let i = 0; i <= 64; i++) { const an = (i / 64) * TAU; ring.push(P(R * 1.08 * Math.cos(an), cy + R * 1.08 * Math.sin(an), z)); }
      poly(g, ring); neonStroke(g, [255, 60, 50], Math.max(1.5, (a && a.s ? a.s : 30) * 0.03), 0.9);
    }
    // side screens (neon) on angled walls
    if (L.side === 'screens') {
      for (const sg of [-1, 1]) {
        const q0 = P(sg * 8.6, 5.6, -7.4), q1 = P(sg * 11.2, 5.6, -3.6), q2 = P(sg * 11.2, 1.6, -3.6), q3 = P(sg * 8.6, 1.6, -7.4);
        if (!q0 || !q1 || !q2 || !q3) continue;
        const col = L.neon[1], pulse = 0.6 + 0.4 * Math.sin(s * 1.7 + sg);
        g.fillStyle = rgba([col[0] * 0.18, col[1] * 0.08, col[2] * 0.16], 1); poly(g, [q0, q1, q2, q3]); g.fill();
        const cg = g.createLinearGradient(q0.x, q0.y, q2.x, q2.y);
        cg.addColorStop(0, rgba(col, 0.05)); cg.addColorStop(0.5, rgba(col, 0.32 * pulse)); cg.addColorStop(1, rgba(col, 0.05));
        g.fillStyle = cg; g.fill();
        poly(g, [q0, q1, q2, q3]); neonStroke(g, col, Math.max(1.2, q0.s * 0.035), 0.9);
        // and their glow on the floor
        const r0 = P(sg * 9.9, 0, -5.5);
        if (r0) { const rg = g.createRadialGradient(r0.x, r0.y, 0, r0.x, r0.y, r0.s * 3.5); rg.addColorStop(0, rgba(col, 0.22 * pulse)); rg.addColorStop(1, rgba(col, 0)); g.fillStyle = rg; g.globalCompositeOperation = 'lighter'; g.fillRect(r0.x - r0.s * 3.5, r0.y - r0.s * 1.4, r0.s * 7, r0.s * 2.8); g.globalCompositeOperation = 'source-over'; }
      }
    }
    // vertical neon tubes either side of the wall
    for (const sg of [-1, 1]) {
      const p0 = P(sg * 7.9, 0, WALL.z + 0.3), p1 = P(sg * 7.9, 8.4, WALL.z + 0.3);
      if (!p0 || !p1) continue;
      g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y);
      neonStroke(g, L.neon[sg < 0 ? 0 : 1 % L.neon.length], Math.max(1, p0.s * 0.05), 0.75 + 0.25 * Math.sin(s * 2.3 + sg));
    }
    // neon strips across the floor (the stage edge and lines toward the wall)
    for (const [z, k] of [[WALL.z + 0.6, 0.8], [-0.2, 1], [1.6, 0.6]]) {
      const p0 = P(-9, 0, z), p1 = P(9, 0, z);
      if (!p0 || !p1) continue;
      g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y);
      neonStroke(g, L.neon[0], Math.max(0.8, ((p0.s + p1.s) / 2) * 0.03), 0.6 * k);
    }
    // the truss and its moving heads
    trussPoints(P).forEach((row) => {
      for (let i = 0; i + 1 < row.length; i++) {
        const p = row[i].p, q = row[i + 1].p;
        if (!p || !q) continue;
        g.strokeStyle = 'rgba(150,160,190,0.35)'; g.lineWidth = Math.max(1, p.s * 0.04);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.moveTo(p.x, p.y + p.s * 0.25); g.lineTo(q.x, q.y + q.s * 0.25); g.stroke();
      }
    });
    // the podium: three neon-edged tiers
    for (const [r, top] of POD.tiers) {
      const topPts = ellipsePts(P, POD.x, top, POD.z, r), botPts = ellipsePts(P, POD.x, top - 0.22, POD.z, r);
      if (topPts.some((p) => !p)) continue;
      // the side band (front half) then the top
      g.fillStyle = '#0a0a16';
      poly(g, botPts.slice(0, 25).concat(topPts.slice(0, 25).reverse())); g.fill();
      const tg = g.createLinearGradient(0, Math.min(...topPts.map((p) => p.y)), 0, Math.max(...topPts.map((p) => p.y)));
      tg.addColorStop(0, '#1c1c34'); tg.addColorStop(1, '#0c0c1c');
      g.fillStyle = tg; poly(g, topPts); g.fill();
      poly(g, topPts); neonStroke(g, L.neon[0], Math.max(1, topPts[12].s * 0.035), 0.9);
      poly(g, botPts.slice(0, 25)); g.closePath(); // the lower edge glows fainter
      g.beginPath(); botPts.slice(0, 25).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      neonStroke(g, L.neon[1 % L.neon.length], Math.max(0.8, botPts[12].s * 0.025), 0.55);
    }
    // a ring of light round the podium on the floor (prism) or a pool under it
    {
      const p = P(POD.x, 0.01, POD.z);
      if (p) {
        const col = L.ring ? L.neon[1] : L.neon[0], rr = p.s * (L.ring ? 5.2 : 4.2);
        g.save(); g.translate(p.x, p.y); g.scale(1, 0.26);
        const rg = g.createRadialGradient(0, 0, rr * 0.55, 0, 0, rr);
        rg.addColorStop(0, rgba(col, 0)); rg.addColorStop(L.ring ? 0.82 : 0.5, rgba(col, L.ring ? 0.75 : 0.25)); rg.addColorStop(1, rgba(col, 0));
        g.globalCompositeOperation = 'lighter'; g.fillStyle = rg; g.fillRect(-rr, -rr, rr * 2, rr * 2);
        g.restore(); g.globalCompositeOperation = 'source-over';
      }
    }
    // haze drifting through the light
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + 0.3 * i + 0.08 * Math.sin(s * 0.11 + i * 2)), y = h * (0.42 + 0.06 * Math.sin(s * 0.07 + i)), r = Math.max(w, h) * 0.32;
      const hg = g.createRadialGradient(x, y, 0, x, y, r); const col = L.led[i % L.led.length];
      hg.addColorStop(0, rgba(col, 0.07)); hg.addColorStop(1, rgba(col, 0));
      g.fillStyle = hg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
    if (L.side === 'curtain') curtains(g, w, h, s);
  }
  // Red velvet at the sides and a swagged valance on top (screen space, in front of the set).
  function curtains(g, w, h, s) {
    const side = w * 0.13;
    for (const sg of [-1, 1]) {
      const x0 = sg < 0 ? 0 : w - side;
      const cg = g.createLinearGradient(x0, 0, x0 + side, 0);
      for (let i = 0; i <= 8; i++) { const k = i / 8, fold = 0.5 + 0.5 * Math.cos(k * TAU * 3 + sg * 0.6 + Math.sin(s * 0.4) * 0.15); cg.addColorStop(k, `rgb(${(70 + 120 * fold) | 0},${(4 + 14 * fold) | 0},${(6 + 12 * fold) | 0})`); }
      g.fillStyle = cg;
      g.beginPath();
      if (sg < 0) { g.moveTo(0, 0); g.lineTo(side, 0); g.quadraticCurveTo(side * 0.55, h * 0.55, side * 0.18, h); g.lineTo(0, h); }
      else { g.moveTo(w, 0); g.lineTo(w - side, 0); g.quadraticCurveTo(w - side * 0.55, h * 0.55, w - side * 0.18, h); g.lineTo(w, h); }
      g.closePath(); g.fill();
    }
    const vh = h * 0.09, vg = g.createLinearGradient(0, 0, 0, vh * 1.4);
    vg.addColorStop(0, '#5a0606'); vg.addColorStop(0.7, '#b0141a'); vg.addColorStop(1, '#5a0606');
    g.fillStyle = vg; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, vh);
    const n = 6;
    for (let i = n; i > 0; i--) { const xa = (w * i) / n, xb = (w * (i - 1)) / n; g.quadraticCurveTo((xa + xb) / 2, vh * 1.7, xb, vh); }
    g.closePath(); g.fill();
  }

  // ------------------------------------------------------------------------------------------- the light rig ---
  function trussPoints(P) {
    const rows = [];
    for (const z of [-7.4, -4.6]) {
      const row = [];
      for (let i = 0; i <= 8; i++) { const x = -8 + i * 2; row.push({ x, y: 8.6, z, p: P(x, 8.6, z) }); }
      rows.push(row);
    }
    return rows;
  }
  function beams(g, P, L, s, o, lvl) {
    const rows = trussPoints(P);
    g.globalCompositeOperation = 'lighter';
    rows.forEach((row, ri) => row.forEach((hd, i) => {
      if (!hd.p || (i + ri) % 2) return;
      const col = L.beam[(i + ri) % L.beam.length];
      const up = h01(i, ri, 9) < L.up; // some beams fan up into the air, the rest sweep the floor
      const ph = s * (0.35 + 0.1 * ((i * 3 + ri) % 4)) + i * 0.9 + ri;
      const tx = hd.x + Math.sin(ph) * (up ? 7 : 4.5), tz = up ? hd.z - 4 : POD.z + Math.cos(ph * 0.8) * 3.2, ty = up ? 22 : 0;
      const tp = P(tx, ty, tz);
      if (!tp) return;
      const wHead = Math.max(1.5, hd.p.s * 0.18), wEnd = Math.max(8, tp.s * (up ? 2.6 : 1.4));
      const dx = tp.x - hd.p.x, dy = tp.y - hd.p.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      const bg = g.createLinearGradient(hd.p.x, hd.p.y, tp.x, tp.y);
      bg.addColorStop(0, rgba(col, 0.5 * lvl)); bg.addColorStop(0.6, rgba(col, 0.16 * lvl)); bg.addColorStop(1, rgba(col, 0));
      g.fillStyle = bg;
      g.beginPath(); g.moveTo(hd.p.x + nx * wHead, hd.p.y + ny * wHead); g.lineTo(tp.x + nx * wEnd, tp.y + ny * wEnd); g.lineTo(tp.x - nx * wEnd, tp.y - ny * wEnd); g.lineTo(hd.p.x - nx * wHead, hd.p.y - ny * wHead); g.closePath(); g.fill();
      // the lens and, for a floor beam, its pool of light
      const lr = Math.max(3, hd.p.s * 0.3), lg = g.createRadialGradient(hd.p.x, hd.p.y, 0, hd.p.x, hd.p.y, lr * 3);
      lg.addColorStop(0, `rgba(255,255,255,${0.95 * lvl})`); lg.addColorStop(0.3, rgba(col, 0.7 * lvl)); lg.addColorStop(1, rgba(col, 0));
      g.fillStyle = lg; g.fillRect(hd.p.x - lr * 3, hd.p.y - lr * 3, lr * 6, lr * 6);
      if (!up) {
        g.save(); g.translate(tp.x, tp.y); g.scale(1, 0.3);
        const pr = tp.s * 1.6, pg = g.createRadialGradient(0, 0, 0, 0, 0, pr);
        pg.addColorStop(0, rgba(col, 0.45 * lvl)); pg.addColorStop(1, rgba(col, 0));
        g.fillStyle = pg; g.fillRect(-pr, -pr, pr * 2, pr * 2); g.restore();
      }
    }));
    g.globalCompositeOperation = 'source-over';
  }
  function lasers(g, P, L, s, o, lvl) {
    const sets = (L.lasers || 1) * (o.finale ? 2 : 1);
    g.globalCompositeOperation = 'lighter';
    for (let e = 0; e < 3 + sets; e++) {
      const ex = -6 + (12 * e) / (2 + sets), em = P(ex, 0.25, -0.6);
      if (!em) continue;
      const col = L.laser[e % L.laser.length], n = 5 + 2 * (L.lasers || 1), spread = 0.9 + 0.5 * Math.sin(s * 0.5 + e);
      const base = Math.sin(s * (0.4 + 0.07 * e) + e * 1.7) * 0.5;
      for (let k = 0; k < n; k++) {
        const an = base + (k / (n - 1) - 0.5) * spread, far = P(ex + Math.sin(an) * 30, 0.25 + Math.cos(an) * 30, -0.6 - 18);
        if (!far) continue;
        const a = (0.55 + 0.45 * Math.sin(s * 3 + k + e)) * lvl;
        g.strokeStyle = rgba(col, 0.12 * a); g.lineWidth = 6; g.beginPath(); g.moveTo(em.x, em.y); g.lineTo(far.x, far.y); g.stroke();
        g.strokeStyle = rgba(col, 0.75 * a); g.lineWidth = 1.4; g.stroke();
      }
      const r = Math.max(3, em.s * 0.2), eg = g.createRadialGradient(em.x, em.y, 0, em.x, em.y, r * 3);
      eg.addColorStop(0, `rgba(255,255,255,${lvl})`); eg.addColorStop(0.4, rgba(col, 0.6 * lvl)); eg.addColorStop(1, rgba(col, 0));
      g.fillStyle = eg; g.fillRect(em.x - r * 3, em.y - r * 3, r * 6, r * 6);
    }
    g.globalCompositeOperation = 'source-over';
  }
  // Cold-spark fountains either side of the podium: a function of time, no state.
  function sparks(g, P, s, k) {
    if (k <= 0) return;
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const sx of [-3.9, 3.9]) {
      const base = P(sx, 0, POD.z + 1.2);
      if (!base) continue;
      const N = 70;
      for (let i = 0; i < N; i++) {
        const life = 1.4, ph = ((s / life + i / N) % 1 + 1) % 1, seedA = h01(i, sx > 0 ? 1 : 2, Math.floor(s / life + i / N));
        const vx = (seedA - 0.5) * 1.6, vy = 5.2 + h01(i, 7, Math.floor(s / life + i / N)) * 2.2, tt = ph * life, t0 = Math.max(0, tt - 0.05);
        const p = P(sx + vx * tt, vy * tt - 4.9 * tt * tt, POD.z + 1.2), q = P(sx + vx * t0, vy * t0 - 4.9 * t0 * t0, POD.z + 1.2);
        if (!p || !q || p.y > base.y) continue;
        const a = (1 - ph) * k;
        g.strokeStyle = `rgba(255,${(225 - 90 * ph) | 0},${(170 - 140 * ph) | 0},${a.toFixed(3)})`; g.lineWidth = Math.max(1, p.s * 0.03);
        g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(p.x, p.y); g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
  function over(g, w, h, t, o = {}) {
    const L = LOOKS[o.look] || LOOKS.neon, s = t / 1000, boost = clamp(+o.boost || 0, 0, 1);
    const { P } = camera(w, h, t, o);
    if (o.hole) { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(o.hole.x, o.hole.y, o.hole.w, o.hole.h); g.clip('evenodd'); }
    const lvl = o.finale ? 1 : 0.7 + 0.3 * boost, set = setFor(o, t);
    if (set) overPic(g, w, h, t, o, L, set, lvl, boost);
    else {
      beams(g, P, L, s, o, lvl);
      lasers(g, P, L, s, o, lvl * (L.lasers ? 1 : 0.8));
      sparks(g, P, s, o.finale ? 1 : boost);
    }
    if (o.hole) g.restore();
  }

  // preload the pictures so the first look is ready
  for (const arr of Object.values(PICS)) for (const m of arr) pic(m.f);
  window.EStage = Object.freeze({ LOOKS: Object.keys(LOOKS), back, over, camera, PICS });
})();
