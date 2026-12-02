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

  // Six more looks, each with its own set, lasers, lights and firework show (lpat: laser pattern, light: light layer,
  // leds: LED wall patterns, show: the sky's fireworks).
  Object.assign(LOOKS, {
    royal: {
      sky: ['#140a02', '#3a2208', '#5a3a10'], led: [[255, 196, 90], [255, 150, 60], [255, 236, 190]], beam: [[255, 226, 160], [255, 200, 120]],
      laser: [[255, 200, 90], [255, 150, 70]], neon: [[255, 205, 110], [255, 120, 80]], side: 'none', stars: 0, floor: [70, 40, 10], up: 0.2,
    },
    garden: {
      sky: ['#04141a', '#0a2a30', '#183a2a'], led: [[255, 226, 180], [255, 160, 200], [170, 240, 190]], beam: [[255, 236, 200], [255, 190, 220]],
      laser: [[200, 255, 210], [255, 200, 230]], neon: [[255, 220, 170], [255, 150, 200]], side: 'none', stars: 0.6, floor: [20, 40, 24], up: 0.1,
    },
    edm: {
      sky: ['#010612', '#031a3a', '#062a40'], led: [[60, 160, 255], [180, 255, 60], [255, 255, 255]], beam: [[220, 240, 255], [150, 255, 120]],
      laser: [[120, 255, 80], [60, 200, 255], [255, 255, 255]], neon: [[60, 170, 255], [170, 255, 60]], side: 'none', stars: 0.3, floor: [6, 30, 60], up: 0.7, lasers: 2,
    },
    diwali: {
      sky: ['#140404', '#3a0e10', '#5a1a0a'], led: [[255, 150, 30], [255, 60, 150], [255, 210, 80]], beam: [[255, 200, 120], [255, 150, 90]],
      laser: [[255, 140, 30], [255, 70, 160], [255, 220, 80]], neon: [[255, 160, 40], [255, 70, 160]], side: 'none', stars: 0.3, floor: [70, 20, 10], up: 0.3,
    },
    winter: {
      sky: ['#020a1a', '#0a1e3a', '#1a3050'], led: [[170, 220, 255], [255, 255, 255], [255, 90, 90]], beam: [[210, 235, 255], [255, 255, 255]],
      laser: [[200, 235, 255], [255, 255, 255], [255, 110, 110]], neon: [[150, 210, 255], [255, 110, 110]], side: 'none', stars: 0.8, floor: [20, 40, 70], up: 0.3,
    },
    cosmic: {
      sky: ['#05021a', '#120838', '#1a0a3a'], led: [[150, 90, 255], [60, 230, 220], [255, 80, 200]], beam: [[160, 120, 255], [80, 230, 220]],
      laser: [[170, 110, 255], [60, 235, 220], [255, 90, 210]], neon: [[160, 110, 255], [60, 230, 220]], side: 'none', stars: 1, floor: [24, 10, 60], up: 0.8,
    },
  });
  const STYLE = {
    neon: { lpat: 'fan', light: 'beams', leds: ['wave', 'rings', 'chase', 'bars', 'sparkle'] },
    gold: { lpat: 'fan', light: 'beams', leds: ['rings', 'sparkle', 'wave'] },
    laser: { lpat: 'fan', light: 'beams', leds: ['bars', 'chase', 'rings'] },
    prism: { lpat: 'cross', light: 'beams', leds: ['rings', 'wave', 'sparkle'] },
    royal: { lpat: 'canopy', light: 'twinkle', leds: ['mandala', 'sparkle', 'rings'] },
    garden: { lpat: 'mist', light: 'twinkle', leds: ['sparkle', 'wave', 'mandala'] },
    edm: { lpat: 'tunnel', light: 'strobe', leds: ['bars', 'chase', 'rings'] },
    diwali: { lpat: 'fan', light: 'flicker', leds: ['mandala', 'rings', 'sparkle'] },
    winter: { lpat: 'scan', light: 'snow', leds: ['snow', 'sparkle', 'wave'] },
    cosmic: { lpat: 'web', light: 'aurora', leds: ['rings', 'wave', 'sparkle'] },
  };
  // Each stage's own firework show over it: which shells and colours (hues as event-fx.js), and how busy the sky is.
  const SHOWS = {
    neon: { kinds: ['peony', 'ring', 'chrysanthemum'], hues: [205, 285, 330], busy: 1 },
    gold: { kinds: ['kamuro', 'willow', 'peony'], hues: [42, 52, 22], busy: 1 },
    laser: { kinds: ['chrysanthemum', 'palm', 'ring'], hues: [175, 330, 22, 140], busy: 1.2 },
    prism: { kinds: ['peony', 'ring', 'heart'], hues: [285, 330, 205], busy: 1 },
    royal: { kinds: ['kamuro', 'willow', 'heart'], hues: [42, 52, 350], busy: 0.9 },
    garden: { kinds: ['peony', 'heart', 'chrysanthemum'], hues: [330, 140, 52, 175], busy: 0.8 },
    edm: { kinds: ['chrysanthemum', 'palm', 'ring'], hues: [205, 140, 175, 52], busy: 1.6 },
    diwali: { kinds: ['chrysanthemum', 'peony', 'palm', 'kamuro'], hues: [22, 42, 52, 330], busy: 1.3 },
    winter: { kinds: ['ring', 'peony', 'kamuro'], hues: [205, 175, 350, 42], busy: 1 },
    cosmic: { kinds: ['ring', 'chrysanthemum', 'willow'], hues: [285, 175, 205], busy: 1 },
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
    const list = (STYLE[o.look] && STYLE[o.look].leds) || PATTERNS;
    const P = list[(Math.floor(t / 9000) + seed) % list.length], s = t / 1000;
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
        else if (P === 'mandala') { const dx = (u - 0.5) * 2.1, dy = v - 0.5, d = Math.hypot(dx, dy), an = Math.atan2(dy, dx); b = 0.5 + 0.5 * Math.cos(an * 8 + s * 0.8) * Math.sin(d * 14 - s * 1.5); b = b > 0.55 ? b : 0.06; ci = d * 4; }
        else if (P === 'snow') { const fall = (v + s * (0.12 + (i % 5) * 0.03)) % 1; b = h01(i, Math.floor(fall * LR), 11) > 0.9 ? 1 : 0.05; ci = i % np; }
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
  // Google Flow paintings per look (assets/stages, 1280 × 714; the arenas below): the set is drawn from the picture, its dark LED
  // screen (scr: x0, y0, x1, y1 as fractions) comes alive with the LED patterns or the guest's photo, and the beams,
  // lasers and sparks are drawn round its podium (pod). Until a picture has loaded the 3D set below is drawn instead.
  const BASE = (() => { try { const s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^/]*$/, '') : ''; } catch (e) { return ''; } })();
  const PICS = {
    neon: [{ f: 'neon-a', scr: [0.305, 0.33, 0.696, 0.67], pod: [0.5, 0.73] }, { f: 'neon-b', scr: [0.27, 0.36, 0.73, 0.7], pod: [0.53, 0.76] }],
    gold: [{ f: 'gold-a', scr: [0.31, 0.3, 0.69, 0.68], pod: [0.5, 0.84] }, { f: 'gold-b', scr: [0.28, 0.25, 0.72, 0.74], pod: [0.52, 0.8] }],
    laser: [{ f: 'laser-a', scr: [0.42, 0.44, 0.65, 0.73], pod: [0.5, 0.84] }, { f: 'laser-b', scr: [0.38, 0.46, 0.62, 0.73], pod: [0.55, 0.86] }],
    prism: [{ f: 'prism-a', scr: [0.36, 0.29, 0.64, 0.57], pod: [0.45, 0.86] }, { f: 'prism-b', scr: [0.35, 0.36, 0.65, 0.64], pod: [0.5, 0.83] }],
    royal: [{ f: 'royal-a', scr: [0.359, 0.346, 0.644, 0.682], pod: [0.5, 0.822] }, { f: 'royal-b', scr: [0.37, 0.3, 0.63, 0.62], pod: [0.5, 0.76] }],
    garden: [{ f: 'garden-a', scr: [0.36, 0.36, 0.64, 0.72], pod: [0.5, 0.86] }, { f: 'garden-b', scr: [0.35, 0.318, 0.653, 0.693], pod: [0.5, 0.833] }],
    edm: [{ f: 'edm-a', scr: [0.37, 0.38, 0.63, 0.72], pod: [0.5, 0.86] }, { f: 'edm-b', scr: [0.38, 0.36, 0.62, 0.7], pod: [0.5, 0.84] }],
    diwali: [{ f: 'diwali-a', scr: [0.341, 0.302, 0.659, 0.609], pod: [0.5, 0.749] }, { f: 'diwali-b', scr: [0.359, 0.318, 0.641, 0.615], pod: [0.5, 0.755] }],
    winter: [{ f: 'winter-a', scr: [0.344, 0.335, 0.656, 0.665], pod: [0.5, 0.805] }, { f: 'winter-b', scr: [0.344, 0.358, 0.659, 0.698], pod: [0.5, 0.838] }],
    cosmic: [{ f: 'cosmic-a', scr: [0.366, 0.363, 0.634, 0.637], pod: [0.5, 0.777] }, { f: 'cosmic-b', scr: [0.369, 0.324, 0.631, 0.709], pod: [0.5, 0.849] }],
  };
  // A third painting per look (<look>-c): a game-show arena (Google Flow, after the host's reference), 1280 × 714. Nothing on it is
  // an LED screen; instead its own rig is animated where the painting has its lights: the halo ring (ring: cx, cy,
  // rx, ry as fractions) gets chasing bulbs and, where the sky shows through it (sky), small fireworks; the moving
  // heads (spots) sweep beams over the stage disc (disc); lasers and cold sparks rise from the podiums (pods).
  const ARENA = {
    neon: { ring: [0.5, 0.31, 0.13, 0.11], disc: [0.5, 0.735, 0.12, 0.06], pods: [[0.12, 0.68], [0.85, 0.68]], sky: true,
      spots: [[0.33, 0.02], [0.63, 0.03], [0.03, 0.23], [0.97, 0.23], [0.095, 0.29], [0.905, 0.29], [0.38, 0.42], [0.62, 0.42]] },
    gold: { ring: [0.5, 0.22, 0.16, 0.15], disc: [0.5, 0.81, 0.2, 0.07], pods: [[0.08, 0.72], [0.9, 0.72]], sky: true,
      spots: [[0.235, 0.1], [0.765, 0.1], [0.1, 0.34], [0.9, 0.34], [0.335, 0.41], [0.665, 0.41], [0.47, 0.48], [0.55, 0.48]] },
    laser: { ring: [0.5, 0.18, 0.17, 0.16], disc: [0.5, 0.79, 0.15, 0.05], pods: [[0.07, 0.67], [0.93, 0.67]], sky: true,
      spots: [[0.06, 0.31], [0.94, 0.31], [0.245, 0.4], [0.76, 0.4], [0.34, 0.42], [0.66, 0.42], [0.45, 0.45], [0.55, 0.45]] },
    prism: { ring: [0.5, 0.18, 0.15, 0.115], disc: [0.5, 0.81, 0.19, 0.07], pods: [[0.08, 0.68], [0.93, 0.68]], sky: true,
      spots: [[0.21, 0.04], [0.79, 0.04], [0.035, 0.22], [0.93, 0.27], [0.31, 0.42], [0.69, 0.42], [0.42, 0.46], [0.58, 0.46]] },
    royal: { ring: [0.5, 0.2, 0.17, 0.12], disc: [0.5, 0.78, 0.18, 0.06], pods: [[0.06, 0.68], [0.93, 0.68]], sky: false,
      spots: [[0.13, 0.02], [0.87, 0.02], [0.19, 0.13], [0.81, 0.13], [0.275, 0.26], [0.725, 0.26], [0.35, 0.33], [0.65, 0.33]] },
    garden: { ring: [0.5, 0.2, 0.17, 0.15], disc: [0.5, 0.77, 0.2, 0.07], pods: [[0.1, 0.7], [0.9, 0.7]], sky: true,
      spots: [[0.08, 0.19], [0.92, 0.2], [0.225, 0.36], [0.7, 0.37], [0.3, 0.38], [0.41, 0.38], [0.6, 0.38]] },
    edm: { ring: [0.5, 0.2, 0.17, 0.11], disc: [0.5, 0.78, 0.16, 0.06], pods: [[0.12, 0.68], [0.88, 0.68]], sky: false,
      spots: [[0.025, 0.64], [0.97, 0.64], [0.23, 0.47], [0.77, 0.47], [0.12, 0.29], [0.88, 0.29], [0.43, 0.42], [0.57, 0.42]] },
    diwali: { ring: [0.5, 0.18, 0.15, 0.12], disc: [0.5, 0.76, 0.18, 0.06], pods: [[0.12, 0.62], [0.88, 0.62]], sky: false,
      spots: [[0.04, 0.21], [0.95, 0.21], [0.24, 0.39], [0.76, 0.33], [0.345, 0.42], [0.545, 0.41], [0.46, 0.42], [0.66, 0.39]] },
    winter: { ring: [0.5, 0.17, 0.18, 0.12], disc: [0.5, 0.79, 0.2, 0.07], pods: [[0.1, 0.67], [0.92, 0.67]], sky: true,
      spots: [[0.17, 0.03], [0.83, 0.03], [0.265, 0.22], [0.735, 0.22], [0.25, 0.39], [0.75, 0.39], [0.435, 0.43], [0.565, 0.43]] },
    cosmic: { ring: [0.5, 0.29, 0.11, 0.09], disc: [0.5, 0.79, 0.16, 0.065], pods: [[0.1, 0.7], [0.88, 0.7]], sky: true,
      spots: [[0.225, 0.075], [0.77, 0.065], [0.04, 0.29], [0.96, 0.3], [0.15, 0.375], [0.855, 0.37], [0.37, 0.47], [0.655, 0.475]] },
  };
  // Two more arenas per look (<look>-d, <look>-e), each a different take on the theme, with its own rig.
  const ARENA_MORE = {
    'neon-d': { ring: [0.5, 0.22, 0.165, 0.155], disc: [0.5, 0.79, 0.14, 0.05], pods: [[0.105, 0.71], [0.885, 0.71]], sky: true,
      spots: [[0.224, 0.07], [0.77, 0.07], [0.04, 0.3], [0.958, 0.3], [0.219, 0.42], [0.78, 0.42], [0.37, 0.475], [0.583, 0.475]] },
    'neon-e': { ring: [0.5, 0.21, 0.23, 0.16], disc: [0.5, 0.775, 0.17, 0.055], pods: [[0.135, 0.63], [0.854, 0.63]], sky: true,
      spots: [[0.08, 0.166], [0.917, 0.166], [0.163, 0.237], [0.839, 0.237], [0.208, 0.287], [0.797, 0.287], [0.339, 0.362], [0.667, 0.362]] },
    'gold-d': { ring: [0.5, 0.18, 0.195, 0.15], disc: [0.5, 0.78, 0.17, 0.05], pods: [[0.105, 0.67], [0.885, 0.67]], sky: true,
      spots: [[0.14, 0.075], [0.86, 0.075], [0.214, 0.187], [0.786, 0.187], [0.333, 0.341], [0.667, 0.341], [0.458, 0.379], [0.542, 0.379]] },
    'gold-e': { ring: [0.5, 0.19, 0.165, 0.145], disc: [0.5, 0.77, 0.175, 0.055], pods: [[0.1, 0.67], [0.896, 0.67]], sky: true,
      spots: [[0.245, 0.097], [0.752, 0.088], [0.14, 0.315], [0.86, 0.315], [0.335, 0.39], [0.661, 0.39], [0.469, 0.424], [0.547, 0.446]] },
    'laser-d': { ring: [0.5, 0.21, 0.165, 0.15], disc: [0.5, 0.775, 0.16, 0.045], pods: [[0.135, 0.66], [0.865, 0.66]], sky: true,
      spots: [[0.047, 0.256], [0.948, 0.256], [0.156, 0.332], [0.844, 0.332], [0.307, 0.407], [0.693, 0.407], [0.45, 0.463], [0.552, 0.463]] },
    'laser-e': { ring: [0.5, 0.195, 0.195, 0.15], disc: [0.5, 0.81, 0.175, 0.05], pods: [[0.105, 0.69], [0.885, 0.69]], sky: true,
      spots: [[0.165, 0.045], [0.833, 0.045], [0.255, 0.203], [0.742, 0.203], [0.13, 0.334], [0.868, 0.334], [0.365, 0.381], [0.633, 0.381]] },
    'prism-d': { ring: [0.5, 0.2, 0.195, 0.15], disc: [0.5, 0.785, 0.2, 0.06], pods: [[0.105, 0.653], [0.885, 0.653]], sky: true,
      spots: [[0.047, 0.345], [0.953, 0.345], [0.118, 0.379], [0.88, 0.379], [0.182, 0.401], [0.818, 0.401], [0.316, 0.444], [0.684, 0.444]] },
    'prism-e': { ring: [0.5, 0.175, 0.195, 0.15], disc: [0.5, 0.775, 0.16, 0.045], pods: [[0.105, 0.67], [0.896, 0.67]], sky: true,
      spots: [[0.198, 0.063], [0.8, 0.063], [0.047, 0.306], [0.953, 0.306], [0.109, 0.287], [0.89, 0.287], [0.326, 0.396], [0.674, 0.396]] },
    'royal-d': { ring: [0.5, 0.19, 0.21, 0.16], disc: [0.5, 0.82, 0.19, 0.05], pods: [[0.105, 0.634], [0.896, 0.634]], sky: false,
      spots: [[0.242, 0.267], [0.755, 0.267], [0.31, 0.3], [0.688, 0.3], [0.394, 0.341], [0.615, 0.341], [0.458, 0.368], [0.536, 0.368]] },
    'royal-e': { ring: [0.5, 0.185, 0.18, 0.15], disc: [0.5, 0.805, 0.17, 0.05], pods: [[0.105, 0.66], [0.89, 0.66]], sky: false,
      spots: [[0.203, 0.049], [0.797, 0.049], [0.273, 0.368], [0.724, 0.368], [0.323, 0.381], [0.672, 0.381], [0.474, 0.418], [0.534, 0.418]] },
    'garden-d': { ring: [0.5, 0.24, 0.185, 0.165], disc: [0.5, 0.84, 0.18, 0.05], pods: [[0.198, 0.675], [0.792, 0.675]], sky: true,
      spots: [[0.179, 0.069], [0.828, 0.069], [0.247, 0.192], [0.757, 0.192], [0.32, 0.392], [0.677, 0.392], [0.367, 0.42], [0.627, 0.42]] },
    'garden-e': { ring: [0.5, 0.215, 0.16, 0.15], disc: [0.5, 0.8, 0.15, 0.05], pods: [[0.307, 0.651], [0.688, 0.651]], sky: true,
      spots: [[0.184, 0.035], [0.828, 0.035], [0.247, 0.134], [0.752, 0.134], [0.305, 0.414], [0.667, 0.414], [0.388, 0.418], [0.615, 0.418]] },
    'edm-d': { ring: [0.5, 0.245, 0.19, 0.17], disc: [0.5, 0.855, 0.16, 0.05], pods: [[0.125, 0.756], [0.875, 0.756]], sky: true,
      spots: [[0.245, 0.056], [0.755, 0.056], [0.177, 0.332], [0.833, 0.332], [0.385, 0.41], [0.615, 0.41], [0.45, 0.438], [0.55, 0.438]] },
    'edm-e': { ring: [0.5, 0.21, 0.23, 0.175], disc: [0.5, 0.845, 0.19, 0.055], pods: [[0.099, 0.726], [0.896, 0.726]], sky: true,
      spots: [[0.172, 0.078], [0.826, 0.078], [0.104, 0.157], [0.896, 0.157], [0.219, 0.315], [0.779, 0.315], [0.435, 0.446], [0.563, 0.446]] },
    'diwali-d': { ring: [0.5, 0.195, 0.21, 0.165], disc: [0.5, 0.775, 0.13, 0.045], pods: [[0.19, 0.66], [0.81, 0.66]], sky: true,
      spots: [[0.151, 0.071], [0.849, 0.071], [0.229, 0.192], [0.771, 0.192], [0.318, 0.382], [0.679, 0.382], [0.45, 0.435], [0.552, 0.435]] },
    'diwali-e': { ring: [0.5, 0.245, 0.195, 0.125], disc: [0.5, 0.795, 0.165, 0.045], pods: [[0.099, 0.623], [0.896, 0.623]], sky: false,
      spots: [[0.036, 0.284], [0.967, 0.284], [0.156, 0.384], [0.842, 0.384], [0.336, 0.455], [0.665, 0.455], [0.458, 0.48], [0.542, 0.48]] },
    'winter-d': { ring: [0.5, 0.22, 0.195, 0.175], disc: [0.5, 0.825, 0.18, 0.05], pods: [[0.24, 0.672], [0.75, 0.672]], sky: true,
      spots: [[0.185, 0.022], [0.818, 0.022], [0.081, 0.252], [0.917, 0.252], [0.169, 0.336], [0.83, 0.336], [0.467, 0.448], [0.533, 0.448]] },
    'winter-e': { ring: [0.5, 0.2, 0.2, 0.14], disc: [0.5, 0.815, 0.17, 0.05], pods: [[0.208, 0.679], [0.792, 0.679]], sky: true,
      spots: [[0.203, 0.06], [0.797, 0.06], [0.029, 0.269], [0.969, 0.269], [0.153, 0.347], [0.844, 0.347], [0.37, 0.418], [0.63, 0.418]] },
    'cosmic-d': { ring: [0.5, 0.18, 0.2, 0.165], disc: [0.5, 0.735, 0.15, 0.04], pods: [[0.1, 0.644], [0.896, 0.644]], sky: true,
      spots: [[0.021, 0.248], [0.979, 0.248], [0.097, 0.317], [0.903, 0.317], [0.214, 0.392], [0.783, 0.392], [0.323, 0.435], [0.677, 0.435]] },
    'cosmic-e': { ring: [0.5, 0.19, 0.175, 0.145], disc: [0.5, 0.765, 0.165, 0.055], pods: [[0.125, 0.642], [0.875, 0.642]], sky: true,
      spots: [[0.063, 0.269], [0.938, 0.269], [0.12, 0.306], [0.88, 0.306], [0.203, 0.356], [0.8, 0.356], [0.313, 0.405], [0.688, 0.405]] },
  };
  // The arenas' names, for the pickers (the game's world list, the host console's Big screen).
  const ARENA_NAMES = {
    'neon-c': 'Neon Game Show', 'neon-d': 'Synthwave Arena', 'neon-e': 'Neon City Rooftop',
    'gold-c': 'Red Curtain Show', 'gold-d': 'Art Deco Ballroom', 'gold-e': 'Ruby Showroom',
    'laser-c': 'Laser Concert', 'laser-d': 'Green Laser Tunnel', 'laser-e': 'Chrome Laser Arena',
    'prism-c': 'Prism Arena', 'prism-d': 'Crystal Prism Hall', 'prism-e': 'Holographic Arena',
    'royal-c': 'Royal Chandelier Hall', 'royal-d': 'Palace Wedding', 'royal-e': 'Ivory Ballroom',
    'garden-c': 'Flower Garden Arena', 'garden-d': 'Cherry Blossom Night', 'garden-e': 'Tropical Jungle',
    'edm-c': 'EDM Arena', 'edm-d': 'Festival Main Stage', 'edm-e': 'Underground Club',
    'diwali-c': 'Diwali Arena', 'diwali-d': 'Rangoli Night', 'diwali-e': 'Temple Lamps',
    'winter-c': 'Winter Wonderland', 'winter-d': 'Ice Palace', 'winter-e': 'Christmas Arena',
    'cosmic-c': 'Cosmic Arena', 'cosmic-d': 'Space Station', 'cosmic-e': 'Galaxy Observatory',
  };
  const arenas = Object.entries(ARENA).map(([look, a]) => [`${look}-c`, a]).concat(Object.entries(ARENA_MORE));
  for (const [f, a] of arenas) {
    // placed so the open stage between the halo and the disc sits behind the guest's photo
    PICS[f.replace(/-[a-z]$/, '')].push({ f, arena: a, scr: [0.3, a.ring[1], 0.7, a.disc[1]], pod: [a.disc[0], a.disc[1]] });
  }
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
    const all = PICS[o.look];
    if (!all) return null;
    // an arena comes round every other slot, taking turns: [c, a, d, b, e, a]
    const ars = all.filter((m) => m.arena), plain = all.filter((m) => !m.arena);
    const arr = ars.length && plain.length ? ars.flatMap((m, i) => [m, plain[i % plain.length]]) : all;
    if (o.pic) { const m = all.find((x) => x.f === o.pic), p = m && pic(m.f); if (p && p.ok) return { m, img: p.img }; } // one painting (tests, previews)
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
    if (set.m.arena) { arenaBack(g, w, h, t, o, L, q, set.m.arena); return; }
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
    const q = place(w, h, t, o, set), s = t / 1000, [px, py] = q.pod, st = STYLE[o.look] || STYLE.neon;
    g.globalCompositeOperation = 'lighter';
    if (set.m.arena) { arenaOver(g, w, h, t, o, L, q, set.m.arena, lvl, boost, st); g.globalCompositeOperation = 'source-over'; return; }
    lightLayer(g, w, h, s, L, st.light, lvl, q);
    if (st.lpat !== 'fan') { laserPattern(g, w, h, s, L, st.lpat, lvl, q, o); sparksAt(g, w, h, s, px, py, o.finale ? 1 : boost); g.globalCompositeOperation = 'source-over'; return; }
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
    sparksAt(g, w, h, s, px, py, o.finale ? 1 : boost);
    g.globalCompositeOperation = 'source-over';
  }
  // --------------------------------------------------------------------------------------- the arena's own rig ---
  // Where the arena painting's parts land on screen (fractions → pixels through place()).
  function arenaGeo(q, a) {
    const W = q.iw * q.k, H = q.ih * q.k;
    return {
      ring: { x: q.X(a.ring[0]), y: q.Y(a.ring[1]), rx: a.ring[2] * W, ry: a.ring[3] * H },
      disc: { x: q.X(a.disc[0]), y: q.Y(a.disc[1]), rx: a.disc[2] * W, ry: a.disc[3] * H },
      pods: a.pods.map(([x, y]) => [q.X(x), q.Y(y)]), spots: a.spots.map(([x, y]) => [q.X(x), q.Y(y)]),
    };
  }
  function glowDot(g, x, y, r, col, a) {
    if (a < 0.02) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r * 3);
    gr.addColorStop(0, `rgba(255,255,255,${clamp(a, 0, 1).toFixed(3)})`); gr.addColorStop(0.3, rgba(col, 0.6 * a)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  }
  // Under the photos: the halo ring's chasing bulbs and neon, fireworks in the sky inside it, the stage disc glowing.
  function arenaBack(g, w, h, t, o, L, q, a) {
    const s = t / 1000, M = Math.min(w, h), G = arenaGeo(q, a), R = G.ring, D = G.disc, lvl = o.finale ? 1 : 0.75 + 0.25 * clamp(+o.boost || 0, 0, 1);
    g.globalCompositeOperation = 'lighter';
    // fireworks in the sky that shows through the ring (small, behind its bulbs)
    if (a.sky) {
      const sh = SHOWS[o.look] || SHOWS.neon;
      g.save(); g.beginPath(); g.ellipse(R.x, R.y, R.rx * 0.82, R.ry * 0.82, 0, 0, TAU); g.clip();
      for (let j = 0; j < 3; j++) {
        const per = 2.4, u = (s + j * 0.81) / per, c = Math.floor(u), ph = u - c;
        const bx = R.x + (h01(c, j, 1) - 0.5) * R.rx * 1.0, by = R.y + (h01(c, j, 2) - 0.6) * R.ry * 0.9;
        const hue = sh.hues[(c + j) % sh.hues.length], R0 = Math.min(R.rx, R.ry) * (0.5 + 0.3 * h01(c, j, 3));
        const fade = Math.pow(1 - ph, 1.4) * lvl, n = 44, e = 1 - Math.pow(1 - ph, 3), e0 = 1 - Math.pow(1 - Math.max(0, ph - 0.06), 3), drop = ph * ph * R.ry * 0.3;
        g.lineCap = 'round'; g.lineWidth = Math.max(1, M * 0.003);
        for (let i = 0; i < n; i++) { // a peony: stars at different speeds, each with a short trail
          const an = (i / n) * TAU + h01(c, j, 4) * TAU, sp = 0.55 + 0.45 * h01(i, c, j), hh = hue + (h01(i, j, c) - 0.5) * 30;
          const x = bx + Math.cos(an) * R0 * sp * e, y = by + Math.sin(an) * R0 * sp * e + drop, x0 = bx + Math.cos(an) * R0 * sp * e0, y0 = by + Math.sin(an) * R0 * sp * e0 + drop * 0.8;
          g.strokeStyle = `hsla(${hh | 0},100%,${(60 + 30 * (1 - ph)) | 0}%,${(fade * 0.8).toFixed(3)})`;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
          if (h01(i, c, 9) < 0.3 && ph > 0.5 && Math.sin(s * 40 + i) > 0) glowDot(g, x, y, M * 0.004, [255, 240, 220], fade); // glitter
        }
        glowDot(g, bx, by, M * 0.015, [255, 230, 200], 0.6 * Math.max(0, 1 - ph * 4) * lvl);
      }
      g.restore(); g.globalCompositeOperation = 'lighter';
    }
    // the ring's neon breathing and a comet of light chasing round its bulbs
    g.beginPath(); g.ellipse(R.x, R.y, R.rx, R.ry, 0, 0, TAU);
    neonStroke(g, L.neon[0], Math.max(1, M * 0.003), (0.12 + 0.08 * Math.sin(s * 1.6)) * lvl);
    g.globalCompositeOperation = 'lighter';
    const n = 40, head = (s * 0.3) % 1, col = L.neon[1 % L.neon.length];
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU, x = R.x + Math.cos(an) * R.rx, y = R.y + Math.sin(an) * R.ry;
      const d = ((i / n - head) % 1 + 1) % 1, comet = Math.pow(Math.max(0, 1 - d * 5), 2), step = (i + Math.floor(s * 5)) % 4 === 0 ? 0.3 : 0;
      glowDot(g, x, y, M * 0.008, col, (0.12 + comet * 0.9 + step) * lvl);
    }
    // the stage disc: a soft pool that pulses, and a light running round its rim
    g.save(); g.translate(D.x, D.y); g.scale(1, D.ry / Math.max(1, D.rx));
    const pg = g.createRadialGradient(0, 0, 0, 0, 0, D.rx * 1.25), pc = L.led[Math.floor(s / 5) % L.led.length], pulse = 0.5 + 0.5 * Math.sin(s * 1.9);
    pg.addColorStop(0, `rgba(255,255,255,${(0.1 + 0.08 * pulse) * lvl})`); pg.addColorStop(0.7, rgba(pc, (0.12 + 0.1 * pulse) * lvl)); pg.addColorStop(1, rgba(pc, 0));
    g.fillStyle = pg; g.fillRect(-D.rx * 1.3, -D.rx * 1.3, D.rx * 2.6, D.rx * 2.6);
    g.restore();
    for (let k = 0; k < 2; k++) { const an = s * 1.1 + k * Math.PI; glowDot(g, D.x + Math.cos(an) * D.rx, D.y + Math.sin(an) * D.ry, M * 0.012, L.neon[k % L.neon.length], 0.8 * lvl); }
    g.globalCompositeOperation = 'source-over';
  }
  // Over the photos: beams from the painting's own moving heads sweeping the stage, lasers fanning up from the
  // podiums, cold sparks from the podiums on an entrance and in the finale, and the look's light layer.
  function arenaOver(g, w, h, t, o, L, q, a, lvl, boost, st) {
    const s = t / 1000, M = Math.min(w, h), G = arenaGeo(q, a), D = G.disc, sw = o.reduced ? 0 : s;
    G.spots.forEach(([sx, sy], i) => {
      const col = L.beam[i % L.beam.length];
      const tx = D.x + Math.sin(sw * (0.28 + 0.05 * (i % 5)) + i * 1.9) * D.rx * 2.4, ty = D.y + Math.cos(sw * (0.22 + 0.04 * (i % 4)) + i) * D.ry * 1.6;
      const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, we = M * 0.07, w0 = M * 0.006;
      const bg = g.createLinearGradient(sx, sy, tx, ty);
      bg.addColorStop(0, rgba(col, 0.34 * lvl)); bg.addColorStop(0.75, rgba(col, 0.08 * lvl)); bg.addColorStop(1, rgba(col, 0));
      g.fillStyle = bg; g.beginPath(); g.moveTo(sx + nx * w0, sy + ny * w0); g.lineTo(tx + nx * we, ty + ny * we); g.lineTo(tx - nx * we, ty - ny * we); g.lineTo(sx - nx * w0, sy - ny * w0); g.closePath(); g.fill();
      glowDot(g, sx, sy, M * 0.012, col, (0.7 + 0.3 * Math.sin(s * 2.1 + i)) * lvl);
      // where it lands on the floor
      g.save(); g.translate(tx, ty); g.scale(1, 0.32);
      const fg = g.createRadialGradient(0, 0, 0, 0, 0, we * 1.1); fg.addColorStop(0, rgba(col, 0.22 * lvl)); fg.addColorStop(1, rgba(col, 0));
      g.fillStyle = fg; g.fillRect(-we * 1.1, -we * 1.1, we * 2.2, we * 2.2); g.restore();
    });
    const sets = (L.lasers || 1) * (o.finale ? 2 : 1);
    G.pods.forEach(([ex, ey], e) => {
      const side = ex < w / 2 ? 1 : -1, n = 4 + 2 * sets, col = L.laser[e % L.laser.length];
      const base = side * 0.35 + Math.sin(sw * (0.45 + 0.08 * e) + e * 2.1) * 0.4, spread = 0.7 + 0.35 * Math.sin(sw * 0.6 + e);
      for (let k = 0; k < n; k++) {
        const an = base + (k / (n - 1) - 0.5) * spread, fx = ex + Math.sin(an) * h * 1.6, fy = ey - Math.cos(an) * h * 1.6, al = (0.5 + 0.5 * Math.sin(s * 3 + k + e)) * lvl;
        g.strokeStyle = rgba(col, 0.1 * al); g.lineWidth = Math.max(3, M * 0.006); g.beginPath(); g.moveTo(ex, ey); g.lineTo(fx, fy); g.stroke();
        g.strokeStyle = rgba(col, 0.7 * al); g.lineWidth = Math.max(1, M * 0.0016); g.stroke();
      }
      glowDot(g, ex, ey, M * 0.012, col, lvl);
    });
    const k = o.finale ? 1 : boost;
    if (k > 0) {
      g.lineCap = 'round';
      G.pods.forEach(([bx, by], side) => {
        for (let i = 0; i < 50; i++) {
          const life = 1.3, u = s / life + i / 50, cyc = Math.floor(u), ph = u - cyc, tt = ph * life, t0 = Math.max(0, tt - 0.05);
          const vx = (h01(i, side, cyc) - 0.5) * h * 0.22, vy = h * (0.75 + 0.3 * h01(i, 7, cyc)), Gv = h * 1.3;
          const x = bx + vx * tt, y = by - (vy * tt - Gv * tt * tt), x0 = bx + vx * t0, y0 = by - (vy * t0 - Gv * t0 * t0);
          if (y > by) continue;
          g.strokeStyle = `rgba(255,${(225 - 90 * ph) | 0},${(170 - 140 * ph) | 0},${((1 - ph) * k).toFixed(3)})`; g.lineWidth = Math.max(1, M * 0.003);
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
        }
      });
    }
    if (st.light !== 'beams' && st.light !== 'strobe') lightLayer(g, w, h, s, L, st.light, lvl, q);
  }
  // Cold sparks beside the podium on an entrance and in the finale (screen space).
  function sparksAt(g, w, h, s, px, py, k) {
    const M = Math.min(w, h);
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

  // The light layer over a painted set: moving heads, chandelier / fairy twinkle, a soft strobe chase, diya flicker,
  // falling snow or aurora ribbons. Kept gentle: nothing flashes the whole screen (flash safety, §4.24).
  function lightLayer(g, w, h, s, L, kind, lvl, q) {
    if (kind === 'beams' || kind === 'strobe') {
    for (let i = 0; i < 6; i++) { // moving heads above the frame
        const hx = w * (0.08 + 0.168 * i), hy = -h * 0.02, col = L.beam[i % L.beam.length];
        const an = Math.PI / 2 + Math.sin(s * (0.35 + 0.06 * i) + i * 1.3) * 0.55, len = h * 1.05;
        const tx = hx + Math.cos(an) * len, ty = hy + Math.sin(an) * len, we = h * 0.09, nx = -Math.sin(an), ny = Math.cos(an);
        const bg = g.createLinearGradient(hx, hy, tx, ty);
        bg.addColorStop(0, rgba(col, 0.32 * lvl)); bg.addColorStop(0.7, rgba(col, 0.07 * lvl)); bg.addColorStop(1, rgba(col, 0));
        g.fillStyle = bg; g.beginPath(); g.moveTo(hx + nx * 3, hy + ny * 3); g.lineTo(tx + nx * we, ty + ny * we); g.lineTo(tx - nx * we, ty - ny * we); g.lineTo(hx - nx * 3, hy - ny * 3); g.closePath(); g.fill();
      }
    }
    if (kind === 'strobe') { // white bars chasing across, at most twice a second, never brighter than a quarter
      const n = 8, ph = Math.floor(s * 2);
      for (let i = 0; i < n; i++) {
        if ((i + ph) % 4) continue;
        const x = (w * (i + 0.5)) / n, bg = g.createLinearGradient(x, 0, x, h * 0.7);
        bg.addColorStop(0, `rgba(255,255,255,${0.22 * lvl})`); bg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = bg; g.fillRect(x - w * 0.012, 0, w * 0.024, h * 0.7);
      }
    } else if (kind === 'twinkle') { // chandeliers and fairy lights: points along the top and the frame
      const n = 110, M = Math.min(w, h);
      for (let i = 0; i < n; i++) {
        const x = w * h01(i, 1, 5), y = i < 80 ? h * (0.04 + 0.38 * h01(i, 2, 5)) : q.scr[1] + (q.scr[3] - q.scr[1]) * h01(i, 3, 5);
        const xx = i < 80 ? x : (h01(i, 4, 5) < 0.5 ? q.scr[0] - M * 0.02 : q.scr[2] + M * 0.02);
        const a = Math.pow(Math.max(0, Math.sin(s * (1.2 + 2.2 * h01(i, 6, 5)) + i * 1.7)), 6) * lvl, r = M * (0.004 + 0.006 * h01(i, 7, 5));
        if (a < 0.03) continue;
        const col = L.led[i % L.led.length], gr = g.createRadialGradient(xx, y, 0, xx, y, r * 4);
        gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.3, rgba(col, 0.6 * a)); gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr; g.fillRect(xx - r * 4, y - r * 4, r * 8, r * 8);
        g.fillStyle = `rgba(255,255,255,${0.5 * a})`; g.fillRect(xx - r * 3, y - 0.5, r * 6, 1); g.fillRect(xx - 0.5, y - r * 3, 1, r * 6);
      }
    } else if (kind === 'flicker') { // diyas: warm flames along the steps that breathe and flicker
      const n = 46, M = Math.min(w, h), y0 = Math.min(h * 0.96, q.pod[1] + M * 0.02);
      for (let i = 0; i < n; i++) {
        const x = w * (0.02 + 0.96 * (i + 0.5) / n), y = y0 + M * 0.05 * h01(i, 8, 2) - M * 0.03 * (Math.abs(i / n - 0.5) < 0.2 ? 1 : 0);
        const f = 0.6 + 0.25 * Math.sin(s * (7 + 5 * h01(i, 9, 2)) + i) + 0.15 * Math.sin(s * 13.1 + i * 3), r = M * 0.018 * f;
        const gr = g.createRadialGradient(x, y, 0, x, y, r * 3);
        gr.addColorStop(0, `rgba(255,240,190,${0.9 * lvl * f})`); gr.addColorStop(0.3, `rgba(255,150,40,${0.5 * lvl * f})`); gr.addColorStop(1, 'rgba(255,90,20,0)');
        g.fillStyle = gr; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      }
    } else if (kind === 'snow') { // falling snow over the set
      const n = 140, M = Math.min(w, h);
      for (let i = 0; i < n; i++) {
        const sp = 0.05 + 0.08 * h01(i, 10, 3), y = ((h01(i, 11, 3) + s * sp) % 1) * h, x = w * h01(i, 12, 3) + Math.sin(s * 0.8 + i) * M * 0.02, r = M * (0.002 + 0.004 * h01(i, 13, 3));
        g.fillStyle = `rgba(235,245,255,${0.55 * lvl})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
    } else if (kind === 'aurora') { // ribbons of aurora across the dome
      for (let b = 0; b < 3; b++) {
        const col = L.led[b % L.led.length], base = h * (0.08 + 0.1 * b);
        g.beginPath(); g.moveTo(0, base);
        for (let x = 0; x <= w; x += w / 24) g.lineTo(x, base + Math.sin(x / w * 6 + s * (0.5 + 0.2 * b) + b) * h * 0.05);
        g.lineTo(w, base + h * 0.16); g.lineTo(0, base + h * 0.16); g.closePath();
        const ag = g.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.16);
        ag.addColorStop(0, rgba(col, 0)); ag.addColorStop(0.35, rgba(col, (0.16 + 0.06 * Math.sin(s * 0.7 + b)) * lvl)); ag.addColorStop(1, rgba(col, 0));
        g.fillStyle = ag; g.fill();
      }
    }
  }
  // Laser patterns other than the podium fans: crossing from the top corners, a canopy from the sides, a low mist
  // sheet, a rotating tunnel from the screen, scanning sheets, or a constellation web.
  function laserPattern(g, w, h, s, L, kind, lvl, q, o) {
    const M = Math.min(w, h), [px, py] = q.pod, cx = (q.scr[0] + q.scr[2]) / 2, cy = (q.scr[1] + q.scr[3]) / 2, fin = o.finale ? 1.4 : 1;
    const line = (x0, y0, x1, y1, col, a) => {
      g.strokeStyle = rgba(col, 0.1 * a); g.lineWidth = Math.max(3, M * 0.006); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = rgba(col, 0.7 * a); g.lineWidth = Math.max(1, M * 0.0016); g.stroke();
    };
    const dot = (x, y, col) => { const r = M * 0.012, eg = g.createRadialGradient(x, y, 0, x, y, r * 3); eg.addColorStop(0, `rgba(255,255,255,${lvl})`); eg.addColorStop(0.4, rgba(col, 0.6 * lvl)); eg.addColorStop(1, rgba(col, 0)); g.fillStyle = eg; g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); };
    if (kind === 'cross') {
      for (const [ex, side] of [[w * 0.04, 1], [w * 0.96, -1]]) {
        const col = L.laser[side > 0 ? 0 : 1 % L.laser.length], ey = h * 0.04, n = 9;
        for (let k = 0; k < n; k++) { const tx = px + side * (-w * 0.35 + (w * 0.7 * k) / (n - 1)) + Math.sin(s * 0.6 + k) * w * 0.05, ty = py + Math.sin(s * 0.9 + k * 0.7) * h * 0.08; line(ex, ey, tx, ty, col, (0.55 + 0.45 * Math.sin(s * 2.5 + k)) * lvl * fin); }
        dot(ex, ey, col);
      }
    } else if (kind === 'canopy') {
      for (const [ex, side] of [[0, 1], [w, -1]]) {
        const col = L.laser[side > 0 ? 0 : 1 % L.laser.length], ey = h * 0.56, n = 10, sw = Math.sin(s * 0.35) * 0.12;
        for (let k = 0; k < n; k++) { const f = (k + 0.5) / n + sw, tx = side > 0 ? w * (0.35 + 0.65 * f) : w * (0.65 - 0.65 * f), ty = h * (0.02 + 0.1 * Math.sin(f * Math.PI)); line(ex, ey, tx, ty, col, (0.5 + 0.5 * Math.sin(s * 1.6 + k)) * lvl * fin); }
        dot(ex, ey, col);
      }
    } else if (kind === 'mist') {
      for (const [ex, side] of [[0, 1], [w, -1]]) {
        const col = L.laser[side > 0 ? 0 : 1 % L.laser.length], ey = py - h * 0.02, n = 12, tilt = Math.sin(s * 0.4 + side) * 0.04;
        for (let k = 0; k < n; k++) { const tx = side > 0 ? w : 0, ty = ey + (k / (n - 1) - 0.5) * h * 0.16 + tilt * h; line(ex, ey, tx, ty, col, 0.45 * lvl * fin); }
      }
    } else if (kind === 'tunnel') {
      const n = 18, rot = s * 0.9, R = Math.hypot(w, h);
      for (let k = 0; k < n; k++) { const an = rot + (k / n) * TAU, col = L.laser[k % L.laser.length]; line(cx, cy, cx + Math.cos(an) * R, cy + Math.sin(an) * R, col, (k % 2 ? 0.5 : 0.85) * lvl * fin); }
      dot(cx, q.scr[1], L.laser[0]);
    } else if (kind === 'scan') {
      for (let k = 0; k < 4; k++) { const y = ((s * 0.18 + k / 4) % 1) * h, col = L.laser[k % L.laser.length]; line(0, y, w, y + Math.sin(s + k) * h * 0.03, col, 0.6 * lvl * fin); }
      const ex = w / 2, ey = h * 0.02;
      for (let k = 0; k < 9; k++) { const an = (k / 8 - 0.5) * 1.6 + Math.sin(s * 0.5) * 0.3; line(ex, ey, ex + Math.sin(an) * h * 1.4, ey + Math.cos(an) * h * 1.4, L.laser[k % L.laser.length], 0.5 * lvl * fin); }
      dot(ex, ey, L.laser[0]);
    } else if (kind === 'web') {
      const n = 14, pts = [];
      for (let k = 0; k < n; k++) pts.push([w * (0.08 + 0.84 * h01(k, 20, 1)) + Math.sin(s * 0.3 + k) * w * 0.03, h * (0.05 + 0.4 * h01(k, 21, 1)) + Math.cos(s * 0.25 + k * 1.3) * h * 0.03]);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const d = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
        if (d < Math.max(w, h) * 0.22) line(pts[a][0], pts[a][1], pts[b][0], pts[b][1], L.laser[(a + b) % L.laser.length], (1 - d / (Math.max(w, h) * 0.22)) * 0.8 * lvl * fin);
      }
      for (const [x, y] of pts) dot(x, y, L.laser[0]);
    }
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
    // o.behind: the beams, lasers and sparks cross the photo too (the photo sits behind the light show)
    if (o.hole) { g.save(); if (!o.behind) { g.beginPath(); g.rect(0, 0, w, h); g.rect(o.hole.x, o.hole.y, o.hole.w, o.hole.h); g.clip('evenodd'); } }
    const lvl = o.finale ? 1 : 0.7 + 0.3 * boost, set = setFor(o, t);
    if (set) overPic(g, w, h, t, o, L, set, lvl, boost);
    else {
      beams(g, P, L, s, o, lvl);
      lasers(g, P, L, s, o, lvl * (L.lasers ? 1 : 0.8));
      sparks(g, P, s, o.finale ? 1 : boost);
    }
    if (o.hole) {
      g.restore();
      // the stage lights the photo: a soft glow of the look's colour round its frame, in front of the set
      const hl = o.hole, col = L.led[Math.floor(s / 4) % L.led.length], r = Math.min(w, h) * 0.05, a = (0.32 + 0.12 * Math.sin(s * 1.3)) * lvl;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { g.strokeStyle = rgba(col, a / (i + 1.5)); g.lineWidth = r * (0.15 + 0.35 * i); g.strokeRect(hl.x - g.lineWidth / 2, hl.y - g.lineWidth / 2, hl.w + g.lineWidth, hl.h + g.lineWidth); }
      g.restore();
    }
  }

  // preload the pictures so the first look is ready (unless a page sets EStageLazy and loads one painting at a time)
  if (!window.EStageLazy) for (const arr of Object.values(PICS)) for (const m of arr) pic(m.f);
  // Every arena, in the pickers' order: {f, look, name}. Looks in LOOKS order, each look's three arenas together.
  const ARENAS = Object.freeze(Object.keys(LOOKS).flatMap((look) => (PICS[look] || []).filter((m) => m.arena).map((m) => Object.freeze({ f: m.f, look, name: ARENA_NAMES[m.f] || m.f }))));
  const lookOfPic = (f) => (typeof f === 'string' && ARENAS.some((a) => a.f === f) ? f.replace(/-[a-z]$/, '') : null);
  // Loads one painting; resolves true once it can be drawn (false if it failed or took longer than `ms`).
  function load(f, ms = 15000) {
    if (!lookOfPic(f) && !Object.values(PICS).some((arr) => arr.some((m) => m.f === f))) return Promise.resolve(false);
    const p = pic(f);
    return new Promise((res) => {
      const t0 = Date.now(), tick = () => { if (p.ok) res(true); else if (Date.now() - t0 > ms || (p.img && p.img.complete && !p.img.naturalWidth && p.img.src)) res(false); else setTimeout(tick, 80); };
      tick();
    });
  }
  // The occasion's stages, in the order Auto plays them (the big screen's list, event-wall.js AUTO)
  const AUTO = {
    wedding: ['royal', 'gold', 'garden', 'prism'], anniversary: ['royal', 'garden', 'gold', 'prism'], proposal: ['garden', 'royal', 'prism'],
    valentine: ['garden', 'prism', 'royal'], birthday: ['neon', 'edm', 'prism', 'cosmic', 'laser'], party: ['edm', 'neon', 'laser', 'cosmic', 'prism'],
    graduation: ['prism', 'cosmic', 'neon', 'laser'], corporate: ['laser', 'neon', 'cosmic', 'prism'], diwali: ['diwali', 'royal', 'gold'],
    christmas: ['winter', 'cosmic', 'gold'], newyear: ['winter', 'edm', 'cosmic', 'neon'], mothersday: ['garden', 'royal', 'prism'], fathersday: ['garden', 'laser', 'prism'],
  };
  const autoFor = (tpl) => (AUTO[tpl] || ['neon', 'prism', 'gold', 'garden', 'cosmic'])[0];
  // Resolves once one of the look's pictures has loaded (at most `ms`): a video waits for its set before the first frame.
  function ready(look, ms = 5000) {
    const arr = PICS[look] || [];
    arr.forEach((m) => pic(m.f));
    return new Promise((res) => {
      const t0 = Date.now(), tick = () => { if (arr.some((m) => pic(m.f).ok) || Date.now() - t0 > ms) res(); else setTimeout(tick, 100); };
      tick();
    });
  }
  window.EStage = Object.freeze({ LOOKS: Object.keys(LOOKS), back, over, camera, PICS, SHOWS, AUTO, autoFor, ready, ARENAS, lookOfPic, load });
})();
