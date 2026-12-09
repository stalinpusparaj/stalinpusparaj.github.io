// Gift Glow: an endless slicing game. Glowing gift boxes are tossed up from below the night sky; swipe across one and it
// bursts open: its light spills out, and gold coins and gems spring up and fly into the counters. A gift that falls
// back down unopened costs a heart (one for a whole missed volley), and so does a cut bomb (on Expert a cut bomb ends the round). It keeps getting
// faster for as long as the hearts last: a wave every 25 seconds brings a newcomer (crystal gifts full of gems, big gifts
// that need two cuts, bombs in pairs, zigzagging gifts), and every 40 seconds a Gift Frenzy throws a stream of gold.
// Slicing gifts in a row without a miss builds a streak (coins count ×2 at 10, up to ×5 at 100); three or more in one
// swipe is a multi-slice with a bonus. A heart gift gives a heart back, a clock gift slows time. Four difficulties
// (Easy, Normal, Hard, Expert) change the hearts, the pace, the volleys, the bombs and the size of the gifts; the best
// score is kept for each. A challenge link (#ggvs=) opens the same difficulty for a friend with your score to beat.
// The gifts' light is the sky's own: soft light sprites added with 'lighter' over painted boxes (the beats of the
// pixelfx collect burst and coin collect, told in smooth light, not pixel art). The pace and scoring rules have no DOM,
// so a Node test can load this file too.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const WAVE_SECS = 25;
  const FRENZY = { first: 30, every: 40, lasts: 5 };
  // hearts; size of the gifts; speed of the tosses; gap between volleys; the most gifts in a volley; the chance a
  // tossed thing is a bomb (from bombFrom seconds, rising from the first number to the second over the first two
  // minutes); big: the share of big two-cut gifts once they join; ends: a cut bomb ends the round.
  const DIFFS = {
    easy: { hearts: 5, size: 1.22, speed: 0.86, gap: 1.3, volley: 3, bomb: [0.03, 0.09], bombFrom: 14, big: 0.05, pairs: false, zig: false, ends: false },
    normal: { hearts: 3, size: 1, speed: 1, gap: 1, volley: 4, bomb: [0.06, 0.15], bombFrom: 7, big: 0.08, pairs: true, zig: false, ends: false },
    hard: { hearts: 3, size: 0.86, speed: 1.12, gap: 0.84, volley: 5, bomb: [0.1, 0.2], bombFrom: 3, big: 0.11, pairs: true, zig: true, ends: false },
    expert: { hearts: 3, size: 0.74, speed: 1.24, gap: 0.72, volley: 6, bomb: [0.13, 0.24], bombFrom: 1, big: 0.14, pairs: true, zig: true, ends: true },
  };
  const ORDER = ['easy', 'normal', 'hard', 'expert'];
  const LABEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' };
  const RULE = {
    easy: 'Five hearts, bigger gifts and a gentle start',
    normal: 'Three hearts: a dropped gift or a cut bomb costs one',
    hard: 'Smaller, faster gifts and more bombs',
    expert: 'The fastest gifts. One cut bomb ends the round',
  };
  // What a wave brings, the first time it comes (each wave is faster as well).
  const NEWS = { 2: 'Crystal gifts are full of gems', 3: 'Big gifts: cut them twice', 4: 'Bombs come in pairs', 5: 'Gifts zigzag' };
  const STREAK = [[100, 5], [50, 4], [25, 3], [10, 2]];
  // What a gift holds: coins (1 point each) and gems (5 points each), times the streak's multiplier (and ×2 in a Frenzy).
  const LOOT = { gift: [3, 0], gold: [8, 1], crystal: [2, 3], big: [10, 2], heart: [2, 0], slow: [2, 0] };
  const GEM_POINTS = 5;

  // ---------- The rules (no DOM) ----------
  // The pace at t seconds into a round: it builds over the first two minutes, then keeps creeping up for five more.
  function pace(t, d) {
    const k = Math.min(1, t / 110), over = Math.max(0, Math.min(1, (t - 110) / 300));
    return {
      gap: Math.max(0.32, (1.25 - 0.62 * k - 0.12 * over) * d.gap),
      volley: Math.max(1, Math.min(d.volley, 1 + Math.floor(k * d.volley + over))),
      speed: d.speed * (1 + 0.22 * k + 0.14 * over),
      bomb: t < d.bombFrom ? 0 : d.bomb[0] + (d.bomb[1] - d.bomb[0]) * k,
      wave: 1 + Math.floor(t / WAVE_SECS),
    };
  }
  const inFrenzy = (t) => t >= FRENZY.first && (t - FRENZY.first) % FRENZY.every < FRENZY.lasts;
  const multFor = (streak) => { for (const [n, m] of STREAK) if (streak >= n) return m; return 1; };
  // A multi-slice of n gifts in one swipe: 30 for three, 60 for four, 100 for five…
  const sliceBonus = (n) => (n >= 3 ? 5 * n * (n - 1) : 0);
  // What one tossed thing is, from a roll of the dice (r: 0-1 random numbers).
  function roll(r, t, d, p, hurt) {
    if (hurt && t > 15 && r() < 0.03) return 'heart';
    if (p.wave >= 3 && r() < 0.016) return 'slow';
    if (r() < p.bomb) return 'bomb';
    const x = r();
    if (p.wave >= 3 && x < d.big) return 'big';
    if (p.wave >= 2 && x < d.big + 0.08) return 'crystal';
    if (x < d.big + 0.19) return 'gold';
    return 'gift';
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let u = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    return Math.hypot(ax + dx * u - px, ay + dy * u - py);
  }
  function mulberry32(a) {
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rules = { DIFFS, ORDER, WAVE_SECS, FRENZY, STREAK, LOOT, GEM_POINTS, pace, inFrenzy, multFor, sliceBonus, roll, segDist, mulberry32 };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined') module.exports = rules; return; }

  // ---------- The page ----------
  const KEY = 'luts:giftglow';
  const $ = (s) => document.querySelector(s);
  const game = () => root.LUTSGame || null;
  const t = (s) => (root.LUTSLang && root.LUTSLang.t ? root.LUTSLang.t(s) : s);
  const tf = (s, ...a) => t(s).replace(/\{(\d+)\}/g, (m, i) => (a[i] !== undefined ? a[i] : m));
  const num = (n) => (root.LUTSCountry ? root.LUTSCountry.num(Math.round(n)) : Math.round(n).toLocaleString('en-IN'));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const reduceMotion = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || false;
  // The particle budget: a low-memory phone's (the game's Q().maxStars on a low phone), or a normal phone's. A phone
  // that can't hold 60 fps (frames over 22 ms for two seconds) drops to the low budget and a sharpness of 1 for good.
  const BUDGET = { low: { cap: 220, dpr: 1 }, normal: { cap: 480, dpr: 2 } };
  let tier = lowEnd ? 'low' : 'normal';

  function load() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { v = null; }
    if (!v || typeof v !== 'object') v = {};
    v.best = v.best && typeof v.best === 'object' ? v.best : {};
    if (!ORDER.includes(v.diff)) v.diff = 'normal';
    v.plays = Number.isFinite(v.plays) ? v.plays : 0;
    return v;
  }
  let prog = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) { /* storage full: the best stays for this visit */ } };

  // ---------- Light sprites: a white-hot head, a 4-ray glint and a soft glow per colour (as the sky's SPR atlas) ----------
  const CELL = 32, HEAD = 0, GLINT = 1, SOFT = 2;
  const glows = new Map();
  const rgbOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const tint = (hex, k) => { const c = mix(rgbOf(hex), [255, 255, 255], k); return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; };
  function glow(hex) {
    let cv = glows.get(hex);
    if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = CELL * 3; cv.height = CELL;
    const g = cv.getContext('2d'), c = rgbOf(hex), W1 = [255, 255, 255], R = CELL / 2 - 1;
    const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    let x = CELL / 2, y = CELL / 2, gr = g.createRadialGradient(x, y, 0, x, y, R);
    for (const s of [0, 0.04, 0.08, 0.13, 0.19, 0.27, 0.37, 0.5, 0.65, 0.82, 1]) {
      const a = Math.min(1, Math.exp(-((s / 0.1) ** 2)) + 0.7 * Math.exp(-((s / 0.24) ** 2)) + 0.2 * Math.exp(-((s / 0.55) ** 2))) * (1 - s ** 3);
      gr.addColorStop(s, css(mix(c, W1, 1 - sstep(0.04, 0.26, s)), a));
    }
    g.fillStyle = gr; g.fillRect(0, 0, CELL, CELL);
    x = CELL * 1.5;
    g.globalCompositeOperation = 'lighter';
    for (const v of [0, 1]) {
      const lg = v ? g.createLinearGradient(x, y - R, x, y + R) : g.createLinearGradient(x - R, y, x + R, y);
      lg.addColorStop(0, css(c, 0)); lg.addColorStop(0.35, css(c, 0.35)); lg.addColorStop(0.5, css(W1, 1)); lg.addColorStop(0.65, css(c, 0.35)); lg.addColorStop(1, css(c, 0));
      g.fillStyle = lg;
      if (v) g.fillRect(x - 0.9, y - R, 1.8, 2 * R); else g.fillRect(x - R, y - 0.9, 2 * R, 1.8);
    }
    gr = g.createRadialGradient(x, y, 0, x, y, 6);
    gr.addColorStop(0, css(W1, 0.9)); gr.addColorStop(0.4, css(mix(c, W1, 0.5), 0.5)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.fillRect(x - 6, y - 6, 12, 12);
    g.globalCompositeOperation = 'source-over';
    x = CELL * 2.5; gr = g.createRadialGradient(x, y, 0, x, y, R);
    for (const s of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) gr.addColorStop(s, css(c, Math.exp(-((s / 0.45) ** 2)) * (1 - s * s)));
    g.fillStyle = gr; g.fillRect(CELL * 2, 0, CELL, CELL);
    glows.set(hex, cv);
    return cv;
  }
  const spr = (g, hex, kind, x, y, r) => g.drawImage(glow(hex), kind * CELL, 0, CELL, CELL, x - r, y - r, r * 2, r * 2);

  // ---------- The gifts' wrapping ----------
  const WRAPS = [
    { box: '#ff3d6e', deep: '#9e1240', rib: '#ffd36b', glow: '#ff7a9c' }, // ruby, gold ribbon
    { box: '#2f9bff', deep: '#0c47a6', rib: '#f4f8ff', glow: '#7cc8ff' }, // sapphire, silver ribbon
    { box: '#1fd38c', deep: '#07704b', rib: '#ffd36b', glow: '#6ff5bd' }, // emerald, gold ribbon
    { box: '#a66bff', deep: '#5420b3', rib: '#ffa3d8', glow: '#c9a2ff' }, // violet, pink ribbon
    { box: '#ff8a2a', deep: '#ad410a', rib: '#fff1c4', glow: '#ffbb73' }, // saffron, cream ribbon
  ];
  const SPECIAL = {
    gold: { box: '#ffd24a', deep: '#b97d00', rib: '#ff3d6e', glow: '#ffe58a' },
    crystal: { box: '#8beaff', deep: '#3b4fd6', rib: '#ffffff', glow: '#a8f2ff', crystal: true },
    heart: { box: '#ff5fa8', deep: '#a80f57', rib: '#ffffff', glow: '#ff92c8', emblem: 'heart' },
    slow: { box: '#55c8ff', deep: '#164f9e', rib: '#e8fbff', glow: '#93e4ff', emblem: 'clock' },
  };
  const GEM_COLS = ['#7fe8ff', '#c08cff', '#ff7ab8', '#6dffb0'];
  const TRAIL = { 1: '#ffd36b', 2: '#ffab5a', 3: '#ff7ab8', 4: '#8fe9ff', 5: '#d9b8ff' };

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function heartPath(g, x, y, s) {
    g.beginPath(); g.moveTo(x, y + s * 0.35);
    g.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.45, y - s * 0.95, x, y - s * 0.45);
    g.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
    g.closePath();
  }
  // A gift box drawn round (0, 0) at radius r: a box lit from inside, its lid, a ribbon and a bow; light leaks along the
  // lid's seam. Box from -0.3r to 0.95r, lid from -0.72r, the bow up to about -1.2r. two: a second ribbon (a big gift).
  function paintGift(g, r, w, two) {
    const bw = 1.7 * r, bh = 1.25 * r, by = -0.3 * r, lw = 1.9 * r, lh = 0.44 * r, ly = -0.74 * r;
    // the box
    let gr = g.createLinearGradient(0, by, 0, by + bh);
    gr.addColorStop(0, tint(w.box, 0.18)); gr.addColorStop(0.45, w.box); gr.addColorStop(1, w.deep);
    g.save();
    roundRect(g, -bw / 2, by, bw, bh, r * 0.12);
    g.fillStyle = gr; g.fill();
    g.clip();
    // its light from within: a warm bloom in the middle, brightest just under the lid
    g.globalCompositeOperation = 'lighter';
    gr = g.createRadialGradient(0, by + bh * 0.18, 0, 0, by + bh * 0.3, r * 1.15);
    gr.addColorStop(0, css(rgbOf(w.glow), w.crystal ? 0.75 : 0.5)); gr.addColorStop(0.5, css(rgbOf(w.glow), 0.16)); gr.addColorStop(1, css(rgbOf(w.glow), 0));
    g.fillStyle = gr; g.fillRect(-bw, by, bw * 2, bh);
    g.globalCompositeOperation = 'source-over';
    if (w.crystal) { // facets
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, r * 0.04);
      g.beginPath();
      for (const [ax, ay, bx2, by2] of [[-0.85, 0, 0, 0.95], [0, 0.95, 0.85, 0], [-0.85, 0.5, 0.3, -0.3], [0.85, 0.55, -0.2, -0.3]]) { g.moveTo(ax * r, ay * r); g.lineTo(bx2 * r, by2 * r); }
      g.stroke();
    } else { // little four-point stars on the paper
      g.fillStyle = css(mix(rgbOf(w.box), [255, 255, 255], 0.55), 0.55);
      for (const [sx, sy, ss] of [[-0.58, 0.05, 0.1], [-0.42, 0.62, 0.08], [0.5, 0.2, 0.09], [0.62, 0.72, 0.07], [-0.66, 0.4, 0.06], [0.36, 0.52, 0.06]]) {
        const x = sx * r, y = sy * r, s = ss * r;
        g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
      }
    }
    // the ribbon down the front (two on a big gift)
    const rw = r * 0.27;
    for (const cx of two ? [-0.36 * r, 0.36 * r] : [0]) {
      gr = g.createLinearGradient(cx - rw / 2, 0, cx + rw / 2, 0);
      gr.addColorStop(0, tint(w.rib, 0)); gr.addColorStop(0.45, tint(w.rib, 0.55)); gr.addColorStop(1, css(mix(rgbOf(w.rib), [0, 0, 0], 0.25), 1));
      g.fillStyle = gr; g.fillRect(cx - rw / 2, by, rw, bh);
    }
    g.restore();
    // an emblem on the front
    if (w.emblem === 'heart') {
      g.save(); g.shadowColor = '#fff'; g.shadowBlur = r * 0.35; heartPath(g, 0, 0.38 * r, 0.42 * r); g.fillStyle = '#fff'; g.fill(); g.restore();
    } else if (w.emblem === 'clock') {
      g.save(); g.shadowColor = '#fff'; g.shadowBlur = r * 0.3; g.strokeStyle = '#fff'; g.lineWidth = r * 0.09; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0.35 * r, 0.33 * r, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(0, 0.35 * r); g.lineTo(0, 0.15 * r); g.moveTo(0, 0.35 * r); g.lineTo(0.15 * r, 0.42 * r); g.stroke(); g.restore();
    }
    // the box's rim light, top-left
    g.save(); roundRect(g, -bw / 2, by, bw, bh, r * 0.12); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1, r * 0.05); g.stroke(); g.restore();
    // the lid
    gr = g.createLinearGradient(0, ly, 0, ly + lh);
    gr.addColorStop(0, tint(w.box, 0.38)); gr.addColorStop(1, tint(w.box, 0.04));
    g.save();
    roundRect(g, -lw / 2, ly, lw, lh, r * 0.1);
    g.fillStyle = gr; g.fill(); g.clip();
    for (const cx of two ? [-0.36 * r, 0.36 * r] : [0]) {
      const lg = g.createLinearGradient(cx - rw / 2, 0, cx + rw / 2, 0);
      lg.addColorStop(0, tint(w.rib, 0.1)); lg.addColorStop(0.45, tint(w.rib, 0.7)); lg.addColorStop(1, tint(w.rib, 0));
      g.fillStyle = lg; g.fillRect(cx - rw / 2, ly, rw, lh);
    }
    g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(-lw / 2, ly, lw, lh * 0.22);
    g.restore();
    // the seam: light escaping between lid and box
    g.save(); g.globalCompositeOperation = 'lighter'; g.shadowColor = w.glow; g.shadowBlur = r * 0.45;
    g.strokeStyle = css(mix(rgbOf(w.glow), [255, 255, 255], 0.6), 0.95); g.lineWidth = Math.max(1.2, r * 0.07);
    g.beginPath(); g.moveTo(-bw / 2 + r * 0.06, by + r * 0.01); g.lineTo(bw / 2 - r * 0.06, by + r * 0.01); g.stroke(); g.restore();
    // the bow: two loops and a knot
    const top = ly;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(0, top);
      g.bezierCurveTo(side * 0.62 * r, top - 0.62 * r, side * 0.95 * r, top - 0.02 * r, 0, top);
      gr = g.createLinearGradient(0, top - 0.5 * r, 0, top);
      gr.addColorStop(0, tint(w.rib, 0.55)); gr.addColorStop(1, css(mix(rgbOf(w.rib), [0, 0, 0], 0.2), 1));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = css(mix(rgbOf(w.rib), [0, 0, 0], 0.35), 0.8); g.lineWidth = Math.max(1, r * 0.04); g.stroke();
      g.beginPath(); g.moveTo(0, top + 0.02 * r); g.quadraticCurveTo(side * 0.28 * r, top + 0.2 * r, side * 0.34 * r, top + 0.36 * r);
      g.lineWidth = r * 0.12; g.strokeStyle = tint(w.rib, 0.15); g.lineCap = 'round'; g.stroke();
    }
    g.beginPath(); g.ellipse(0, top - 0.02 * r, 0.15 * r, 0.12 * r, 0, 0, TAU); g.fillStyle = tint(w.rib, 0.35); g.fill();
  }
  // A cracker bomb: a dark round shell with a red band, lit from the fuse.
  function paintBomb(g, r) {
    let gr = g.createRadialGradient(-0.3 * r, -0.35 * r, r * 0.1, 0, 0, r);
    gr.addColorStop(0, '#5b5f7a'); gr.addColorStop(0.45, '#23253a'); gr.addColorStop(1, '#07070f');
    g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.fillStyle = gr; g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.clip();
    g.fillStyle = '#c8102e'; g.fillRect(-r, -0.12 * r, 2 * r, 0.26 * r);
    g.fillStyle = 'rgba(255,220,120,.9)'; g.font = `900 ${Math.round(r * 0.22)}px Outfit, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('★ ★ ★', 0, 0.01 * r);
    g.restore();
    g.strokeStyle = 'rgba(255,90,70,.55)'; g.lineWidth = Math.max(1, r * 0.06); g.beginPath(); g.arc(0, 0, r * 0.86, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
    g.fillStyle = '#3a3c52'; g.fillRect(-0.16 * r, -1.0 * r, 0.32 * r, 0.22 * r);
    g.strokeStyle = '#c9a36a'; g.lineWidth = Math.max(1.5, r * 0.08); g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -0.98 * r); g.quadraticCurveTo(0.25 * r, -1.25 * r, 0.42 * r, -1.18 * r); g.stroke();
  }
  function paintCoin(g, R) {
    let gr = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    gr.addColorStop(0, '#fff7cf'); gr.addColorStop(0.35, '#ffd65a'); gr.addColorStop(0.85, '#e09a00'); gr.addColorStop(1, '#9c6300');
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = gr; g.fill();
    g.beginPath(); g.arc(0, 0, R * 0.72, 0, TAU); g.strokeStyle = 'rgba(150,90,0,.65)'; g.lineWidth = R * 0.09; g.stroke();
    g.fillStyle = 'rgba(255,246,200,.95)';
    const s = R * 0.42; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(0, 0, s, 0); g.quadraticCurveTo(0, 0, 0, s); g.quadraticCurveTo(0, 0, -s, 0); g.quadraticCurveTo(0, 0, 0, -s); g.fill();
  }
  function paintGem(g, R, hex) {
    const c = rgbOf(hex), L = (k) => css(mix(c, [255, 255, 255], k), 1), D = (k) => css(mix(c, [0, 0, 0], k), 1);
    const top = -R * 0.55, mid = -R * 0.12, bot = R * 0.95, w = R * 0.95, tw = R * 0.5;
    const face = (pts, col) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = col; g.fill(); };
    face([-tw, top, tw, top, w, mid, -w, mid], L(0.45));
    face([-tw, top, 0, mid, -w, mid], L(0.2)); face([tw, top, 0, mid, w, mid], L(0.62));
    face([-w, mid, 0, mid, 0, bot], D(0.05)); face([0, mid, w, mid, 0, bot], D(0.35));
    face([-w * 0.45, mid, w * 0.15, mid, 0, bot], L(0.1));
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, R * 0.05); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-tw, top); g.lineTo(tw, top); g.lineTo(w, mid); g.lineTo(0, bot); g.lineTo(-w, mid); g.closePath(); g.stroke();
  }

  // ---------- State ----------
  let el = null, raf = 0, last = 0, phase = 'closed'; // closed | start | play | pause | ending | over
  const view = { W: 0, H: 0, dpr: 1, top: 0, r: 30, cap: 220 };
  let run = null; // the round being played (see reset)
  let vs = null; // a friend's challenge: { n, s, d }
  let attractT = 0, slowFrames = 0, frameMs = 16;
  const gifts = [], halves = [], parts = [];
  const pointers = new Map();
  const sprites = new Map();
  let bankAt = { coin: [0, 0], gem: [0, 0] };
  // In the app, while a round is in play, swipes from the side edges slice rather than go Back (LUTSAndroid.gestureShield).
  let shielded = false;
  function shield(on) {
    if (on === shielded) return;
    shielded = on;
    try { if (root.LUTSAndroid && typeof root.LUTSAndroid.gestureShield === 'function') root.LUTSAndroid.gestureShield(on); } catch (e) { /* an older app */ }
  }

  function sprite(key, size, paint) {
    const k = `${key}:${size}:${view.dpr}`;
    let c = sprites.get(k);
    if (c) return c;
    c = document.createElement('canvas');
    const px = Math.ceil(size * 2 * view.dpr);
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.setTransform(view.dpr, 0, 0, view.dpr, px / 2, px / 2);
    paint(g);
    sprites.set(k, c);
    return c;
  }
  const giftSprite = (gf) => sprite(`g:${gf.kind}:${gf.wi}`, Math.ceil(gf.r * 1.32), (g) => paintGift(g, gf.r, gf.wrap, gf.kind === 'big'));
  const bombSprite = (r) => sprite('bomb', Math.ceil(r * 1.4), (g) => paintBomb(g, r));
  const coinSprite = () => sprite('coin', 14, (g) => paintCoin(g, 13));
  const gemSprite = (hex) => sprite(`gem:${hex}`, 14, (g) => paintGem(g, 12.5, hex));

  // ---------- Sounds: soft synth voices on the game's own audio (its volume and mute) ----------
  let noiseBuf = null, coinRun = 0, coinRunAt = 0, lastCoinSnd = 0;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
  function au() { const g = game(); return g && g.audio ? g.audio() : null; }
  function tone(f, dur, o = {}) {
    const A = au(); if (!A) return;
    try {
      const c = A.ctx, at = c.currentTime + (o.delay || 0), osc = c.createOscillator(), gn = c.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, at);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
      gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(o.v || 0.06, at + (o.attack || 0.008)); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(gn); gn.connect(A.out); osc.start(at); osc.stop(at + dur + 0.05);
    } catch (e) { /* audio is never needed */ }
  }
  function noise(dur, o = {}) {
    const A = au(); if (!A) return;
    try {
      const c = A.ctx;
      if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
        noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const at = c.currentTime + (o.delay || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), gn = c.createGain();
      s.buffer = noiseBuf; f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.f || 1800, at); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + dur); f.Q.value = o.q || 0.9;
      gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(o.v || 0.05, at + (o.attack || 0.01)); gn.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      s.connect(f); f.connect(gn); gn.connect(A.out); s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05);
    } catch (e) { /* audio is never needed */ }
  }
  const sfx = {
    swish: (k) => noise(0.16, { f: 900, to: 2800 + 1600 * k, v: 0.035 + 0.04 * k, q: 1.2 }),
    open: (big) => {
      tone(big ? 300 : 420, 0.14, { to: big ? 110 : 160, v: 0.1 });
      noise(0.09, { filter: 'highpass', f: 2500, v: 0.05 });
      for (let i = 0; i < (big ? 4 : 2); i++) tone(pick(PENTA) * 2, 0.22, { type: 'triangle', v: 0.022, delay: 0.03 + i * 0.045 });
      if (big) { const g = game(); if (g && g.sounds) g.sounds.burst(0.35, 0, 0); }
    },
    coin: () => {
      const now = performance.now();
      if (now - lastCoinSnd < 32) return;
      lastCoinSnd = now;
      coinRun = now - coinRunAt > 420 ? 0 : coinRun + 1; coinRunAt = now;
      const f = PENTA[Math.min(PENTA.length - 1, coinRun)];
      tone(f * 2, 0.09, { type: 'triangle', v: 0.04 }); tone(f * 3, 0.12, { v: 0.018, delay: 0.035 });
    },
    gem: () => { tone(1567.98, 0.5, { v: 0.04 }); tone(2349.3, 0.6, { v: 0.03, delay: 0.06 }); tone(3135.9, 0.4, { v: 0.015, delay: 0.12 }); },
    crack: () => { tone(170, 0.16, { to: 90, v: 0.12 }); noise(0.12, { filter: 'lowpass', f: 900, v: 0.08 }); },
    bomb: () => {
      const g = game(); if (g && g.sounds) { g.sounds.burst(1.1, 0, 0); g.sounds.crackle(0); }
      tone(80, 0.6, { to: 38, v: 0.22 }); noise(0.5, { filter: 'lowpass', f: 700, to: 120, v: 0.2 });
    },
    fuse: () => noise(0.25, { filter: 'highpass', f: 5200, v: 0.018 }),
    heartLost: () => { tone(440, 0.3, { type: 'triangle', to: 220, v: 0.07 }); tone(330, 0.35, { type: 'triangle', to: 160, v: 0.05, delay: 0.1 }); },
    heartUp: () => [659.25, 880, 1318.51].forEach((f, i) => tone(f, 0.3, { type: 'triangle', v: 0.05, delay: i * 0.08 })),
    multi: (n) => [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].slice(0, Math.min(6, n)).forEach((f, i) => tone(f, 0.3, { type: 'triangle', v: 0.045, delay: i * 0.05 })),
    streak: (m) => [0, 4, 7, 12].forEach((s, i) => tone(523.25 * 2 ** ((s + m * 2) / 12), 0.26, { type: 'triangle', v: 0.045, delay: i * 0.06 })),
    frenzy: () => { noise(0.6, { f: 400, to: 4000, v: 0.04 }); PENTA.slice(0, 8).forEach((f, i) => tone(f, 0.2, { type: 'triangle', v: 0.035, delay: 0.1 + i * 0.05 })); },
    wave: () => { tone(300, 0.4, { to: 900, v: 0.04 }); noise(0.3, { f: 600, to: 3000, v: 0.025 }); },
    slow: () => { tone(900, 0.7, { to: 280, v: 0.06 }); tone(1350, 0.7, { to: 420, v: 0.03 }); },
    best: () => { [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => tone(f, 0.34, { type: 'triangle', v: 0.06, delay: i * 0.1 })); const g = game(); if (g && g.sounds) g.sounds.burst(0.6, 0, 0.35); },
    over: () => [523.25, 440, 349.23].forEach((f, i) => tone(f, 0.36, { type: 'triangle', v: 0.06, delay: i * 0.16 })),
  };

  // ---------- Building the screen ----------
  function build() {
    const s = document.createElement('section');
    s.className = 'gg'; s.id = 'giftGlow'; s.hidden = true;
    s.setAttribute('aria-label', 'Gift Glow');
    const chips = ORDER.map((d) => `<button type="button" class="gg-diff" data-diff="${d}" role="radio" aria-checked="false"><b>${LABEL[d]}</b><small></small></button>`).join('');
    s.innerHTML = `
      <canvas class="gg-bg" id="ggBg"></canvas>
      <canvas class="gg-cv" id="ggCv"></canvas>
      <div class="gg-vig" id="ggVig" aria-hidden="true"></div>
      <header class="gg-hud">
        <button class="gg-ico" id="ggClose" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <button class="gg-ico" id="ggPauseBtn" type="button" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>
        <div class="gg-score"><b id="ggScore">0</b><small id="ggBest"></small></div>
        <div class="gg-bank"><span class="gg-count" id="ggCoins"><i class="gg-coin-ico" aria-hidden="true"></i><b>0</b></span><span class="gg-count" id="ggGems"><i class="gg-gem-ico" aria-hidden="true"></i><b>0</b></span></div>
      </header>
      <div class="gg-sub"><span class="gg-hearts" id="ggHearts" role="img"></span><span class="gg-mult" id="ggMult" hidden></span><span class="gg-wave" id="ggWave"></span></div>
      <p class="gg-target" id="ggTarget" hidden></p>
      <div class="gg-banner" id="ggBanner" aria-live="polite"><b></b><small></small></div>
      <p class="gg-tip" id="ggTip" hidden>Swipe across a gift to slice it</p>
      <div class="gg-sheet" id="ggStart">
        <h2 class="gg-title">Gift Glow</h2>
        <p class="gg-lead">Slice the glowing gifts: gold coins and gems spill out. Don’t cut the bombs!</p>
        <p class="gg-vs" id="ggVsLine" hidden></p>
        <div class="gg-diffs" role="radiogroup" aria-label="Difficulty">${chips}</div>
        <p class="gg-rule" id="ggRule"></p>
        <button class="btn primary gg-play" id="ggPlay" type="button">Play</button>
      </div>
      <div class="gg-sheet" id="ggPaused" hidden>
        <h2 class="gg-title">Paused</h2>
        <button class="btn primary gg-play" id="ggResume" type="button">Resume</button>
        <button class="btn ghost" id="ggQuit" type="button">End the round</button>
      </div>
      <div class="gg-sheet gg-over" id="ggOver" hidden>
        <p class="gg-kick" id="ggOverKick"></p>
        <b class="gg-big" id="ggOverScore">0</b>
        <p class="gg-newbest" id="ggNewBest" hidden>New best score! ✨</p>
        <p class="gg-line" id="ggOverLine"></p>
        <p class="gg-near" id="ggNear" hidden></p>
        <button class="btn primary gg-play" id="ggAgain" type="button">Play again</button>
        <button class="btn gg-share" id="ggShare" type="button"><span aria-hidden="true">🎁</span> <span id="ggShareLabel">Challenge a friend</span></button>
        <div class="gg-diffs small" role="radiogroup" aria-label="Difficulty">${chips}</div>
        <button class="btn ghost" id="ggHome" type="button">Home</button>
      </div>`;
    document.body.append(s);
    el = {
      root: s, bg: $('#ggBg'), cv: $('#ggCv'), vig: $('#ggVig'), score: $('#ggScore'), best: $('#ggBest'), coins: $('#ggCoins'), gems: $('#ggGems'),
      hearts: $('#ggHearts'), mult: $('#ggMult'), wave: $('#ggWave'), target: $('#ggTarget'), banner: $('#ggBanner'), tip: $('#ggTip'),
      start: $('#ggStart'), paused: $('#ggPaused'), over: $('#ggOver'), rule: $('#ggRule'), vsLine: $('#ggVsLine'),
    };
    el.g = el.cv.getContext('2d');
    el.coins.querySelector('i').style.backgroundImage = `url(${iconURL('coin')})`;
    el.gems.querySelector('i').style.backgroundImage = `url(${iconURL('gem')})`;
    $('#ggClose').addEventListener('click', close);
    $('#ggPauseBtn').addEventListener('click', () => (phase === 'play' ? pause() : phase === 'pause' ? resume() : null));
    $('#ggPlay').addEventListener('click', () => start(prog.diff));
    $('#ggResume').addEventListener('click', resume);
    $('#ggQuit').addEventListener('click', () => { if (run) finish('quit'); });
    $('#ggAgain').addEventListener('click', () => start(prog.diff));
    $('#ggShare').addEventListener('click', shareChallenge);
    $('#ggHome').addEventListener('click', close);
    s.querySelectorAll('.gg-diff').forEach((b) => b.addEventListener('click', () => choose(b.dataset.diff)));
    const cv = el.cv;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    s.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('resize', () => { if (el && !el.root.hidden) layout(); });
    document.addEventListener('keydown', (e) => {
      if (!el || el.root.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); api.back(); } else if (e.key === ' ' && (phase === 'play' || phase === 'pause')) { e.preventDefault(); phase === 'play' ? pause() : resume(); }
    });
  }
  function iconURL(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d'); g.translate(24, 24);
    g.globalCompositeOperation = 'lighter'; spr(g, kind === 'coin' ? '#ffd36b' : '#9fe8ff', SOFT, 0, 0, 23); g.globalCompositeOperation = 'source-over';
    if (kind === 'coin') paintCoin(g, 15); else paintGem(g, 15, '#7fe8ff');
    return c.toDataURL();
  }

  // ----- Layout: the canvas fills the screen; the gifts' size follows the screen and the difficulty -----
  function layout() {
    const W = el.root.clientWidth, H = el.root.clientHeight;
    if (W < 10 || H < 10) return;
    const dpr = Math.min(root.devicePixelRatio || 1, BUDGET[tier].dpr);
    const hud = el.root.querySelector('.gg-sub').getBoundingClientRect(), box = el.root.getBoundingClientRect();
    const d = DIFFS[(run && run.diff) || prog.diff];
    Object.assign(view, { W, H, dpr, top: hud.bottom - box.top + 6, cap: BUDGET[tier].cap, r: clamp(Math.min(W, H) * 0.085, 26, 50) * d.size });
    el.cv.width = Math.round(W * dpr); el.cv.height = Math.round(H * dpr);
    const bdpr = Math.min(dpr, 1.5);
    el.bg.width = Math.round(W * bdpr); el.bg.height = Math.round(H * bdpr);
    sprites.clear();
    drawSky(bdpr);
    for (const [k, id] of [['coin', el.coins], ['gem', el.gems]]) {
      const r = id.querySelector('i').getBoundingClientRect();
      bankAt[k] = [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
    }
  }
  // The night: a deep gradient, stars, warm lights of a festival far below and the glow of a horizon (once per size).
  function drawSky(k) {
    const g = el.bg.getContext('2d'), { W, H } = view;
    g.setTransform(k, 0, 0, k, 0, 0);
    let gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#05061a'); gr.addColorStop(0.5, '#160c38'); gr.addColorStop(0.82, '#3a1446'); gr.addColorStop(1, '#5c2135');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let seed = 9;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < (tier === 'low' ? 140 : 240); i++) {
      const x = rnd() * W, y = rnd() * H * 0.8, s = 0.3 + rnd() * rnd() * 1.4;
      g.fillStyle = `rgba(255,${230 + rnd() * 25 | 0},${200 + rnd() * 55 | 0},${(0.25 + rnd() * 0.6) * (1 - y / H * 0.6)})`;
      g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'lighter';
    gr = g.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, H * 0.55);
    gr.addColorStop(0, 'rgba(255,150,80,.35)'); gr.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = gr; g.fillRect(0, H * 0.4, W, H * 0.6);
    for (let i = 0; i < 26; i++) { // far festival lights: soft warm bokeh low on the screen
      const x = rnd() * W, y = H * (0.78 + rnd() * 0.22), r = 6 + rnd() * 18;
      spr(g, pick(['#ffb347', '#ff7a9c', '#ffd36b', '#ff9a5a']), SOFT, x, y, r);
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(8,4,20,.9)'; // rooftops
    g.beginPath(); g.moveTo(0, H);
    let x = 0;
    while (x < W) { const w = 26 + rnd() * 50, h = H * (0.05 + rnd() * 0.07); g.lineTo(x, H - h); g.lineTo(x + w, H - h); x += w; }
    g.lineTo(W, H); g.closePath(); g.fill();
    for (let i = 0; i < 40; i++) { g.fillStyle = pick(['rgba(255,200,110,.8)', 'rgba(255,150,90,.7)', 'rgba(255,230,170,.75)']); g.fillRect(rnd() * W, H - rnd() * H * 0.1, 2, 2); }
  }

  // ---------- A round ----------
  function reset(diff) {
    const d = DIFFS[diff];
    run = { diff, d, t: 0, score: 0, coins: 0, gems: 0, shown: { coins: 0, gems: 0 }, hearts: d.hearts, max: d.hearts, streak: 0, bestStreak: 0, mult: 1, sliced: 0,
      next: 0.6, wave: 1, waves: {}, frenzy: false, fNext: 0, side: 0, slowUntil: 0, shake: 0, best: prog.best[diff] || 0, beatBest: false, beatVs: false, lastDrop: -9, ended: '', endAt: 0, r: mulberry32((Math.random() * 2147483647) | 0) };
    gifts.length = 0; halves.length = 0; parts.length = 0;
  }
  function choose(diff) {
    if (!ORDER.includes(diff)) return;
    if (vs && vs.d !== diff) { vs = null; } // another difficulty is no longer the friend's challenge
    prog.diff = diff; save();
    syncSheets();
    if (phase === 'over') start(diff);
  }
  function start(diff) {
    if (!ORDER.includes(diff)) diff = 'normal';
    prog.diff = diff; prog.plays++; save();
    reset(diff);
    layout();
    phase = 'play';
    for (const sh of [el.start, el.paused, el.over]) sh.hidden = true;
    el.root.classList.add('playing');
    el.tip.hidden = !!prog.tip;
    syncHud(true);
    shield(true);
    if (root.LUTSTrack) root.LUTSTrack('gift_glow_start', { diff, vs: vs ? 1 : 0 });
    kick();
  }
  function pause() {
    if (phase !== 'play') return;
    phase = 'pause';
    el.paused.hidden = false;
    pointers.clear();
    shield(false);
  }
  function resume() {
    if (phase !== 'pause') return;
    phase = 'play'; el.paused.hidden = true; last = 0; shield(true); kick();
  }
  // The round is over: out of hearts, a bomb on Expert, or ended from the pause sheet. A moment of slow motion first.
  function finish(why) {
    if (!run || run.ended) return;
    run.ended = why; run.endAt = run.t;
    phase = 'ending';
    shield(false);
    el.paused.hidden = true;
    el.root.classList.remove('playing');
    sfx.over();
    kick();
    setTimeout(showOver, why === 'quit' ? 50 : 1100);
  }
  function showOver() {
    if (!run || phase !== 'ending') return;
    phase = 'over';
    const r = run, newBest = r.score > (prog.best[r.diff] || 0);
    if (newBest) { prog.best[r.diff] = r.score; save(); }
    $('#ggOverKick').textContent = `${t(LABEL[r.diff])} · ${tf('Wave {0}', r.wave)}`;
    $('#ggOverScore').textContent = num(r.score);
    $('#ggNewBest').hidden = !newBest || r.score <= 0;
    $('#ggOverLine').textContent = tf('{0} gifts · {1} coins · {2} gems', num(r.sliced), num(r.coins), num(r.gems));
    const near = $('#ggNear');
    near.hidden = true;
    if (vs && vs.d === r.diff) {
      near.hidden = false;
      near.textContent = r.score > vs.s ? tf('You beat {0} by {1}!', vs.n || t('your friend'), num(r.score - vs.s)) : tf('{0} more to beat {1}', num(vs.s - r.score + 1), vs.n || t('your friend'));
    } else if (!newBest && r.best > 0 && r.best - r.score <= Math.max(20, r.best * 0.15)) {
      near.hidden = false; near.textContent = tf('Only {0} short of your best!', num(r.best - r.score));
    }
    $('#ggShareLabel').textContent = t(vs && r.score > vs.s ? 'Send it back' : 'Challenge a friend');
    $('#ggShare').hidden = r.score <= 0;
    el.over.hidden = false;
    syncSheets();
    if (root.LUTSTrack) root.LUTSTrack('gift_glow_end', { diff: r.diff, score: r.score, wave: r.wave, secs: Math.round(r.endAt), best: newBest ? 1 : 0, why: r.ended });
    if (newBest && r.score > 0) burstPillar(view.W / 2, view.H * 0.38);
  }
  // The start and end sheets' difficulty chips: the choice and each one's best.
  function syncSheets() {
    if (!el) return;
    el.root.querySelectorAll('.gg-diff').forEach((b) => {
      const on = b.dataset.diff === prog.diff, best = prog.best[b.dataset.diff] || 0;
      b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
      b.querySelector('small').textContent = best ? tf('Best {0}', num(best)) : '—';
    });
    el.rule.textContent = t(RULE[prog.diff]);
    el.vsLine.hidden = !vs;
    if (vs) el.vsLine.textContent = tf('Beat {0}’s {1} on {2}', vs.n || t('your friend'), num(vs.s), t(LABEL[vs.d]));
  }

  // ----- The HUD: written only when something changed -----
  const hudWas = {};
  function syncHud(force) {
    if (!run) return;
    const r = run, set = (k, v, fn) => { if (force || hudWas[k] !== v) { hudWas[k] = v; fn(v); } };
    set('score', r.score, (v) => { el.score.textContent = num(v); });
    set('best', r.best ? Math.max(r.best, r.score) : 0, (v) => { el.best.textContent = v ? tf('Best {0}', num(v)) : ''; });
    set('coins', r.shown.coins, (v) => { el.coins.querySelector('b').textContent = num(v); });
    set('gems', r.shown.gems, (v) => { el.gems.querySelector('b').textContent = num(v); });
    set('hearts', `${r.hearts}/${r.max}`, () => {
      el.hearts.innerHTML = '';
      for (let i = 0; i < r.max; i++) { const h = document.createElement('i'); h.className = i < r.hearts ? 'on' : 'off'; el.hearts.append(h); }
      el.hearts.setAttribute('aria-label', tf('{0} hearts', r.hearts));
    });
    set('mult', r.mult, (v) => { el.mult.hidden = v < 2; el.mult.textContent = `×${v}`; el.mult.style.setProperty('--c', TRAIL[v] || TRAIL[1]); });
    set('wave', r.wave, (v) => { el.wave.textContent = tf('Wave {0}', v); });
    const target = vs && vs.d === r.diff ? (r.score > vs.s ? tf('You beat {0} by {1}!', vs.n || t('your friend'), num(r.score - vs.s)) : tf('Beat {0}: {1} points', vs.n || t('your friend'), num(vs.s))) : '';
    set('target', target, (v) => { el.target.hidden = !v; el.target.textContent = v; el.target.classList.toggle('won', !!(vs && r.score > vs.s)); });
  }
  const bump = (e, cls = 'bump') => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
  let bannerTimer = 0, bannerPri = 0;
  // A line across the middle of the sky for a moment. pri: a lesser one doesn't cut a greater one short.
  function banner(big, small = '', pri = 1, cls = '') {
    if (pri < bannerPri) return;
    bannerPri = pri;
    const b = el.banner;
    b.querySelector('b').textContent = big; b.querySelector('small').textContent = small;
    b.className = `gg-banner ${cls}`;
    bump(b, 'show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.classList.remove('show'); bannerPri = 0; }, 1500);
  }
  function vignette(cls, ms) { el.vig.classList.remove('hurt', 'frenzy', 'slow'); if (cls) { void el.vig.offsetWidth; el.vig.classList.add(cls); } if (ms) setTimeout(() => el.vig.classList.remove(cls), ms); }

  // ----- Tossing -----
  function toss(kind, o = {}) {
    const { W, H, top } = view, r0 = view.r, d = run ? run.d : DIFFS.normal, R = run ? run.r : Math.random;
    const big = kind === 'big', r = big ? r0 * 1.32 : kind === 'bomb' ? r0 * 0.92 : r0;
    const x = o.x ?? (0.12 + R() * 0.76) * W, to = o.to ?? (0.16 + R() * 0.68) * W;
    const apex = o.apex ?? top + r * 1.3 + R() * Math.max(10, (H - top) * 0.34);
    const T = (o.T ?? (0.95 + R() * 0.25)) / (o.speed || (run ? pace(run.t, d).speed : 0.8));
    const y0 = H + r * 1.4, g = (2 * (y0 - apex)) / (T * T);
    const wi = (R() * WRAPS.length) | 0;
    const wrap = SPECIAL[kind] || WRAPS[wi];
    const gf = { kind, wi: SPECIAL[kind] ? 0 : wi, wrap, r, x, y: y0, vx: (to - x) / (2 * T), vy: -g * T, g, rot: (R() - 0.5) * 0.6, vr: (R() - 0.5) * 1.6, age: 0, ph: R() * TAU,
      hp: big ? 2 : 1, hitAt: -9, hitBy: null, frenzy: !!o.frenzy, zig: !!o.zig, idle: !!o.idle, still: !!o.still, cracks: null };
    if (o.y !== undefined) { gf.y = o.y; gf.vx = 0; gf.vy = 0; }
    gifts.push(gf);
    if (kind === 'bomb' && !gf.idle) sfx.fuse();
    return gf;
  }
  function spawn(dt) {
    const r = run, d = r.d, p = pace(r.t, d);
    if (p.wave !== r.wave) {
      r.wave = p.wave;
      const news = NEWS[p.wave] && (p.wave !== 4 || d.pairs) && (p.wave !== 5 || d.zig) ? NEWS[p.wave] : '';
      banner(tf('Wave {0}', p.wave), t(news || 'Faster!'), 1);
      sfx.wave();
    }
    const fr = inFrenzy(r.t);
    if (fr !== r.frenzy) {
      r.frenzy = fr;
      if (fr) { banner(t('Gift Frenzy!'), t('Double coins, and nothing costs a heart'), 3, 'gold'); vignette('frenzy'); sfx.frenzy(); r.fNext = 0; } else vignette('');
    }
    if (fr) {
      r.fNext -= dt;
      if (r.fNext <= 0) {
        r.side = 1 - r.side;
        const W = view.W;
        toss(r.r() < 0.3 ? 'gold' : 'gift', { x: r.side ? (0.08 + r.r() * 0.2) * W : (0.72 + r.r() * 0.2) * W, to: (0.3 + r.r() * 0.4) * W, T: 0.85, frenzy: true });
        r.fNext = 0.17;
      }
      return;
    }
    r.next -= dt;
    if (r.next > 0) return;
    const n = r.t < 6 ? 1 : Math.max(1, Math.min(p.volley, 1 + Math.floor(r.r() * (p.volley + 0.6))));
    const hurt = r.hearts < r.max;
    let bombs = 0;
    for (let i = 0; i < n; i++) {
      let kind = roll(r.r, r.t, d, p, hurt && i === 0);
      if (kind === 'bomb' && (bombs >= Math.ceil(n / 2) || (n === 1 && r.t < 20))) kind = 'gift'; // never a volley of bombs alone early on
      if (kind === 'bomb') bombs++;
      const zig = d.zig && p.wave >= 5 && kind !== 'bomb' && r.r() < 0.35;
      setTimeout(() => { if (run === r && phase === 'play') toss(kind, { zig }); }, i * 90);
    }
    if (d.pairs && p.wave >= 4 && bombs === 1 && r.r() < 0.4) setTimeout(() => { if (run === r && phase === 'play') toss('bomb'); }, n * 90 + 60);
    r.next = p.gap * (0.8 + r.r() * 0.4) + (n - 1) * 0.12;
  }

  // ----- Slicing -----
  function pos(e) { const b = el.cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  function onDown(e) {
    if (phase !== 'play') return;
    e.preventDefault();
    try { el.cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    const [x, y] = pos(e), now = e.timeStamp || performance.now();
    pointers.set(e.pointerId, { lx: x, ly: y, lt: now, trail: [{ x, y, t: now }], cuts: 0, lastCut: 0, swished: false, id: e.pointerId });
    const g = game(); if (g && g.resume) g.resume();
  }
  function onMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p || phase !== 'play') return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (list && list.length > 1) for (const c of list) slashTo(p, ...pos(c), c.timeStamp || performance.now()); else slashTo(p, ...pos(e), e.timeStamp || performance.now());
  }
  function onUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    slashEnd(p);
    p.up = performance.now();
    pointers.delete(e.pointerId);
    fading.push(p); // its trail fades out
  }
  const fading = [];
  // A move of the finger, at the time its event was made (several can arrive in one frame). Its speed is measured over
  // the last 40 ms of its path, so a finger resting with a tremble cuts nothing however its events are bunched.
  function slashTo(p, x, y, at) {
    const now = Math.max(at, p.lt), ax = p.lx, ay = p.ly;
    p.lx = x; p.ly = y; p.lt = now;
    p.trail.push({ x, y, t: now });
    if (p.trail.length > 24) p.trail.shift();
    const len = Math.hypot(x - ax, y - ay);
    if (len < 0.5) return;
    let o = p.trail[0];
    for (let i = p.trail.length - 2; i >= 0; i--) if (now - p.trail[i].t >= 40) { o = p.trail[i]; break; }
    const speed = (Math.hypot(x - o.x, y - o.y) / Math.max(40, now - o.t)) * 1000, min = Math.min(view.W, view.H) * 0.25;
    if (speed < min) return; // a finger that has all but stopped cuts nothing
    if (!p.swished && len > 4) { p.swished = true; sfx.swish(clamp(speed / (min * 6), 0, 1)); }
    // sparks thrown off the sparkler's trail
    const col = TRAIL[run ? run.mult : 1];
    for (let i = 0, n = Math.min(2, 1 + len / 30); i < n && room(1); i++) { const k = Math.random(); part({ k: 'spark', x: ax + (x - ax) * k, y: ay + (y - ay) * k, vx: rand(-60, 60), vy: rand(-40, 80), drag: 3, grav: 120, life: rand(0.2, 0.45), r: rand(3, 5.5), col }); }
    if (p.cuts && now - p.lastCut > 500) slashEnd(p);
    const reach = Math.max(8, view.W * 0.018), ang = Math.atan2(y - ay, x - ax);
    for (let i = gifts.length - 1; i >= 0; i--) {
      const gf = gifts[i];
      if (gf.idle || gf.y > view.H + gf.r * 0.5) continue;
      if (segDist(gf.x, gf.y - gf.r * 0.15, ax, ay, x, y) > gf.r * 1.02 + reach) continue;
      if (gf.hitBy === p && now - gf.hitAt < 260) continue; // (one sweep cracks a big gift once)
      cut(gf, ang, p, now);
    }
  }
  function slashEnd(p) {
    const n = p.cuts;
    p.cuts = 0;
    if (n >= 3 && run && phase === 'play') {
      const bonus = sliceBonus(n);
      run.score += bonus;
      banner(tf('{0} gift slice!', n), `+${num(bonus)}`, 2, 'multi');
      ring(p.lx, p.ly, 70, '#ffe29a', 18);
      sfx.multi(n);
      checkScore();
    }
  }
  function cut(gf, ang, p, now) {
    const r = run;
    if (gf.kind === 'bomb') return explode(gf);
    if (gf.hp > 1) { // a big gift: the first cut cracks it, light leaking from the cracks
      gf.hp--; gf.hitAt = now; gf.hitBy = p;
      gf.cracks = [ang, ang + rand(0.6, 1.2), ang - rand(0.5, 1.1)];
      gf.vy = Math.min(gf.vy, -gf.g * 0.32); gf.vr += rand(-3, 3);
      pop(gf.x, gf.y, gf.r * 2.2, gf.wrap.glow, 0.3);
      for (let i = 0; i < 10 && room(1); i++) { const a = rand(0, TAU), v = rand(120, 260); part({ k: 'spark', x: gf.x, y: gf.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4, grav: 200, life: rand(0.3, 0.6), r: rand(4, 7), col: gf.wrap.glow }); }
      sfx.crack();
      r.shake = Math.max(r.shake, 4);
      return;
    }
    gifts.splice(gifts.indexOf(gf), 1);
    if (!prog.tip) { prog.tip = 1; save(); el.tip.hidden = true; }
    r.sliced++; r.streak++; r.bestStreak = Math.max(r.bestStreak, r.streak);
    const m = multFor(r.streak);
    if (m !== r.mult) { r.mult = m; if (m > 1) { banner(tf('Streak ×{0}', m), tf('{0} in a row!', r.streak), 2, 'streak'); sfx.streak(m); bump(el.mult); } }
    if (p) { p.cuts++; p.lastCut = now; }
    burst(gf, ang);
  }
  // A gift bursts open: the halves fall apart along the cut, its light flares, coins and gems spring out.
  function burst(gf, ang) {
    const r = run, w = gf.wrap, k = gf.kind, special = k !== 'gift';
    for (const side of [-1, 1]) {
      const nx = -Math.sin(ang) * side, ny = Math.cos(ang) * side, v = 120 + Math.random() * 60;
      halves.push({ spr: giftSprite(gf), size: Math.ceil(gf.r * 1.32), x: gf.x, y: gf.y, vx: gf.vx * 0.4 + nx * v, vy: Math.min(0, gf.vy) * 0.25 + ny * v - 90, rot: gf.rot, vr: side * rand(2.5, 5), ang, side, age: 0, glow: w.glow, r: gf.r });
    }
    pop(gf.x, gf.y, gf.r * (special ? 3.4 : 2.6), w.glow, 0.42);
    cross(gf.x, gf.y, gf.r * 2.2, ang, mixHex(w.glow));
    ring(gf.x, gf.y, gf.r * 2, w.glow, special ? 18 : 12);
    if (special) for (let i = 0; i < 7 && room(1); i++) part({ k: 'ray', x: gf.x, y: gf.y, life: rand(0.7, 1.1), a: -Math.PI / 2 + (i - 3) * 0.32 + rand(-0.06, 0.06), len: gf.r * rand(2.6, 4), w: gf.r * rand(0.25, 0.4), ph: rand(0, TAU), col: i % 2 ? w.glow : '#fff3c4' });
    for (let i = 0, n = special ? 16 : 10; i < n && room(1); i++) { // ribbon and paper bits, glowing
      const a = rand(0, TAU), v = rand(140, 340);
      part({ k: 'conf', x: gf.x, y: gf.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, drag: 1.6, grav: 520, life: rand(0.8, 1.3), r: rand(3, 6), rot: rand(0, TAU), vr: rand(-12, 12), col: i % 3 ? w.box : w.rib });
    }
    for (let i = 0; i < 8 && room(1); i++) { const a = rand(0, TAU), v = rand(160, 320); part({ k: 'tw', x: gf.x, y: gf.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4.2, swirl: rand(1.6, 3) * (i % 2 ? 1 : -1), grav: 30, life: rand(0.6, 1.1), r: rand(5, 9), col: pick([w.glow, '#fff3c4', '#ffffff']) }); }
    // the loot
    const [c0, g0] = LOOT[k] || LOOT.gift, coins = k === 'gift' ? c0 + ((r.r() * 3) | 0) : c0, gems = g0;
    const each = r.mult * (r.frenzy ? 2 : 1), pts = (coins + gems * GEM_POINTS) * each;
    r.score += pts; r.coins += coins; r.gems += gems;
    spill(gf.x, gf.y, coins, gems, each);
    text(gf.x, gf.y - gf.r * 1.2, `+${num(pts)}`, k === 'gold' || r.frenzy ? '#ffe27a' : '#ffffff', special ? 1.15 : 1);
    sfx.open(special);
    if (gems) setTimeout(sfx.gem, 60);
    if (k === 'heart') {
      if (r.hearts < r.max) { r.hearts++; banner(t('A heart back!'), '', 2, 'heart'); bump(el.hearts); }
      sfx.heartUp();
      for (let i = 0; i < 6 && room(1); i++) part({ k: 'heart', x: gf.x, y: gf.y, vx: rand(-120, 120), vy: rand(-260, -120), drag: 1.5, grav: 160, life: rand(0.8, 1.2), r: rand(7, 11), col: '#ff8cc4' });
    } else if (k === 'slow') {
      r.slowUntil = performance.now() + 4500;
      banner(t('Slow motion!'), '', 2, 'slow'); vignette('slow', 4500); sfx.slow();
    }
    r.shake = Math.max(r.shake, special ? 5 : 2.5);
    checkScore();
  }
  const mixHex = (hex) => { const c = mix(rgbOf(hex), [255, 255, 255], 0.55); return `#${c.map((v) => (v | 0).toString(16).padStart(2, '0')).join('')}`; };
  // Coins and gems spring up out of the gift, hang a moment, then fly into their counters.
  function spill(x, y, coins, gems, each) {
    // Short of room, fewer coins fly, each carrying more (they may take 40 more than the budget: they are the point);
    // with none at all, the counters take it at once.
    const n = coins + gems, show = Math.max(0, Math.min(n, view.cap + 40 - parts.length));
    if (!show) { if (run) { run.shown.coins += coins; run.shown.gems += gems; } return; }
    let gShow = gems ? Math.max(1, Math.round((show * gems) / n)) : 0, cShow = coins ? Math.max(0, show - gShow) : 0;
    if (gShow > show) gShow = show;
    if (coins && !cShow) { if (run) run.shown.coins += coins; }
    const put = (kind, count, total) => {
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + rand(-1.15, 1.15), v = rand(220, 420), carry = Math.floor(total / count) + (i < total % count ? 1 : 0);
        part({ k: kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, home: 0.42 + i * 0.045 + rand(0, 0.08), life: 0, fly: rand(0.36, 0.5), spin: rand(0, TAU), vs: rand(9, 16), col: kind === 'gem' ? pick(GEM_COLS) : '#ffd36b', carry, each });
      }
    };
    put('coin', cShow, coins); put('gem', gShow, gems);
  }
  function explode(gf) {
    const r = run;
    gifts.splice(gifts.indexOf(gf), 1);
    r.streak = 0; r.mult = 1;
    sfx.bomb();
    const g = game(); if (g && g.buzz) g.buzz(r.d.ends ? 160 : 70);
    pop(gf.x, gf.y, gf.r * 5, '#ffb347', 0.5);
    pop(gf.x, gf.y, gf.r * 2.2, '#ffffff', 0.25);
    part({ k: 'shock', x: gf.x, y: gf.y, life: 0.55, R: Math.max(view.W, view.H) * 0.5, col: '#ff8a3d' });
    for (let i = 0; i < 26 && room(1); i++) { const a = rand(0, TAU), v = rand(200, 560); part({ k: 'spark', x: gf.x, y: gf.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.4, grav: 260, life: rand(0.4, 0.9), r: rand(5, 9), col: pick(['#ffb347', '#ff6a3d', '#ffe27a', '#ffffff']) }); }
    for (let i = 0; i < 7 && room(1); i++) part({ k: 'smoke', x: gf.x + rand(-10, 10), y: gf.y + rand(-10, 10), vx: rand(-50, 50), vy: rand(-70, -20), life: rand(1, 1.6), r: gf.r * rand(1, 1.6) });
    r.shake = reduceMotion() ? 0 : 16;
    vignette('hurt');
    if (r.d.ends) { banner(t('Boom!'), t('A cut bomb ends the round on Expert'), 4, 'bad'); finish('bomb'); return; }
    loseHeart(t('Bomb!'));
  }
  function loseHeart(why) {
    const r = run;
    r.hearts = Math.max(0, r.hearts - 1);
    r.streak = 0; r.mult = 1;
    sfx.heartLost();
    bump(el.hearts, 'hurt');
    if (why) banner(why, '', 2, 'bad');
    if (r.hearts <= 0) finish('hearts');
  }
  function checkScore() {
    const r = run;
    if (!r.beatBest && r.best > 0 && r.score > r.best) {
      r.beatBest = true;
      banner(t('New best score! ✨'), '', 5, 'gold');
      burstPillar(view.W / 2, view.H * 0.55);
      sfx.best();
    }
    if (vs && vs.d === r.diff && !r.beatVs && r.score > vs.s) {
      r.beatVs = true;
      banner(tf('You beat {0} by {1}!', vs.n || t('your friend'), num(r.score - vs.s)), '', 5, 'gold');
      burstPillar(view.W / 2, view.H * 0.5);
      sfx.best();
    }
  }

  // ---------- Particles (the budget: view.cap) ----------
  const room = (n) => parts.length + n <= view.cap;
  function part(p) { p.age = 0; parts.push(p); return p; }
  const pop = (x, y, R, col, life) => room(1) && part({ k: 'pop', x, y, life, R, col });
  const cross = (x, y, R, ang, col) => room(1) && part({ k: 'cross', x, y, life: 0.36, R, tilt: ang, col });
  const ring = (x, y, R, col, n) => room(4) && part({ k: 'ring', x, y, life: 0.45, R, n: tier === 'low' ? Math.ceil(n * 0.6) : n, col });
  const text = (x, y, s, col, k = 1) => room(1) && part({ k: 'text', x: clamp(x, 34, view.W - 34), y, life: 0.9, s, col, sz: k });
  function burstPillar(x, y) {
    const h = Math.min(view.H * 0.5, 300);
    part({ k: 'column', x, y, life: 1.6, h, w: 110, col: '#ffd27a' });
    pop(x, y, 100, '#fff3c4', 0.45);
    for (let i = 0; i < 26 && room(1); i++) part({ k: 'rise', x: x + rand(-40, 40), y: y + rand(-6, 10), vy: -rand(80, 190), ph: rand(0, TAU), delay: rand(0, 0.5), life: rand(1.1, 1.6), r: rand(5, 9), col: pick(['#ffd27a', '#fff3c4', '#ffe29a', '#ffffff']) });
  }

  // ---------- The frame ----------
  function kick() { if (!raf && el && !el.root.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (!el || el.root.hidden) return;
    const real = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    // a phone that can't keep up: the low budget, for good
    frameMs = frameMs * 0.95 + real * 1000 * 0.05;
    if (tier !== 'low' && phase === 'play') { slowFrames = frameMs > 22 ? slowFrames + real : 0; if (slowFrames > 2) { tier = 'low'; layout(); } }
    let dt = real;
    if (run && phase === 'play') {
      if (performance.now() < run.slowUntil) dt *= 0.5;
      run.t += dt;
      spawn(dt);
    } else if (phase === 'ending') dt *= 0.35;
    else if (phase === 'start' || phase === 'over') attract(real);
    if (phase !== 'pause') step(dt, real);
    draw(now);
    if (run && (phase === 'play' || phase === 'ending')) syncHud(false);
    if (phase !== 'pause') raf = requestAnimationFrame(frame);
  }
  // Behind the start and end sheets: a few gifts float up, slowly, for the look of it.
  function attract(dt) {
    attractT -= dt;
    if (attractT > 0 || gifts.length > 6) return;
    attractT = rand(0.55, 1.1);
    toss(Math.random() < 0.2 ? 'gold' : Math.random() < 0.1 ? 'crystal' : 'gift', { idle: true, speed: 0.62 });
  }
  function step(dt, real) {
    const { W, H } = view, r = run;
    for (let i = gifts.length - 1; i >= 0; i--) {
      const gf = gifts[i];
      gf.age += dt;
      if (!gf.still) {
        gf.vy += gf.g * dt; gf.x += gf.vx * dt; gf.y += gf.vy * dt; gf.rot += gf.vr * dt;
        if (gf.zig) gf.x += Math.cos(gf.age * 5 + gf.ph) * view.W * 0.35 * dt;
        if (gf.x < gf.r) { gf.x = gf.r; gf.vx = Math.abs(gf.vx); } else if (gf.x > W - gf.r) { gf.x = W - gf.r; gf.vx = -Math.abs(gf.vx); }
      }
      if (gf.kind === 'bomb' && Math.random() < dt * 14 && room(1)) { // the fuse throws sparks
        const fx = gf.x + Math.cos(gf.rot - 1.2) * gf.r * 1.2, fy = gf.y + Math.sin(gf.rot - 1.2) * gf.r * 1.2;
        part({ k: 'spark', x: fx, y: fy, vx: rand(-80, 80), vy: rand(-120, 0), drag: 3, grav: 200, life: rand(0.2, 0.4), r: rand(3, 5), col: pick(['#ffd36b', '#ff8a3d', '#ffffff']) });
      }
      if (gf.vy > 0 && gf.y - gf.r * 1.3 > H) { // fell back down unopened
        gifts.splice(i, 1);
        if (r && phase === 'play' && !gf.idle && !gf.frenzy && gf.kind !== 'bomb' && gf.kind !== 'heart' && gf.kind !== 'slow') {
          if (room(1)) part({ k: 'pop', x: clamp(gf.x, 20, W - 20), y: H - 4, life: 0.5, R: 80, col: '#ff4d6d' });
          // a missed volley costs one heart, not one for each gift in it; the streak ends either way
          if (r.t - r.lastDrop > 0.8) { r.lastDrop = r.t; loseHeart(t('Dropped!')); } else { r.streak = 0; r.mult = 1; }
        }
      }
    }
    for (let i = halves.length - 1; i >= 0; i--) {
      const h = halves[i];
      h.age += dt; h.vy += 900 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt;
      if (h.age > 1.4 || h.y > H + 120) { halves[i] = halves[halves.length - 1]; halves.pop(); }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += (p.k === 'coin' || p.k === 'gem') ? real : dt; // (coins fly home at full speed, even in slow motion)
      if (stepPart(p, p.k === 'coin' || p.k === 'gem' ? real : dt)) { parts[i] = parts[parts.length - 1]; parts.pop(); }
    }
    for (let i = fading.length - 1; i >= 0; i--) if (performance.now() - fading[i].up > 260) fading.splice(i, 1);
    if (r) r.shake = Math.max(0, r.shake - real * 40);
  }
  // Moves one particle on; true once it is done.
  function stepPart(p, dt) {
    switch (p.k) {
      case 'coin': case 'gem': {
        if (p.age < p.home) { const e = Math.exp(-2.6 * dt); p.vx *= e; p.vy = p.vy * e + 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.hx = p.x; p.hy = p.y; p.spin += p.vs * dt; return false; }
        const [tx, ty] = bankAt[p.k], u = Math.min(1, (p.age - p.home) / p.fly), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        const cx = (p.hx + tx) / 2, cy = Math.min(p.hy, ty) - 80;
        p.px = p.x; p.py = p.y;
        p.x = (1 - e) ** 2 * p.hx + 2 * (1 - e) * e * cx + e * e * tx; p.y = (1 - e) ** 2 * p.hy + 2 * (1 - e) * e * cy + e * e * ty; p.spin += p.vs * 1.6 * dt;
        if (u >= 1) { landed(p); return true; }
        return false;
      }
      case 'spark': case 'conf': case 'heart': {
        const e = Math.exp(-(p.drag || 0) * dt);
        p.vx *= e; p.vy = p.vy * e + (p.grav || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.vr) p.rot += p.vr * dt;
        return p.age >= p.life;
      }
      case 'tw': {
        const e = Math.exp(-p.drag * dt), c = Math.cos(p.swirl * dt * e), sn = Math.sin(p.swirl * dt * e);
        const vx = (p.vx * c - p.vy * sn) * e, vy = (p.vx * sn + p.vy * c) * e + p.grav * dt;
        p.vx = vx; p.vy = vy; p.x += vx * dt; p.y += vy * dt;
        return p.age >= p.life;
      }
      case 'rise':
        if (p.delay && (p.delay -= dt) > 0) { p.age -= dt; return false; }
        p.vy *= Math.exp(-0.8 * dt); p.y += p.vy * dt; p.x += Math.sin(p.age * 6 + p.ph) * 18 * dt;
        return p.age >= p.life;
      case 'smoke': p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-1.2 * dt); p.vy *= Math.exp(-1.2 * dt); return p.age >= p.life;
      case 'text': p.y -= 50 * dt; return p.age >= p.life;
      default: return p.age >= p.life;
    }
  }
  // A coin or gem reaches its counter: the counter ticks up and pops, with a small burst of light.
  function landed(p) {
    if (!run) return;
    run.shown[p.k === 'coin' ? 'coins' : 'gems'] += p.carry;
    bump(p.k === 'coin' ? el.coins : el.gems);
    if (room(1)) part({ k: 'pop', x: p.x, y: p.y, life: 0.3, R: 26, col: p.col });
    if (p.k === 'gem' && room(4)) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; part({ k: 'tw', x: p.x, y: p.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, drag: 5, swirl: 2, grav: 0, life: 0.45, r: 5, col: p.col }); }
    sfx.coin();
  }

  function draw(now) {
    const g = el.g, { W, H, dpr } = view, r = run, T = now / 1000;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, el.cv.width, el.cv.height);
    const sh = r && r.shake ? r.shake : 0;
    g.setTransform(dpr, 0, 0, dpr, sh ? rand(-sh, sh) * dpr : 0, sh ? rand(-sh, sh) * dpr : 0);
    const idleDim = phase === 'start' || phase === 'over' ? 0.8 : 1;
    // 1. the gifts' halos and the bombs' warning glow, in light
    g.globalCompositeOperation = 'lighter';
    for (const gf of gifts) {
      const pulse = 0.78 + 0.22 * Math.sin(gf.age * 4.2 + gf.ph);
      if (gf.kind === 'bomb') { g.globalAlpha = (0.45 + 0.3 * Math.sin(gf.age * 11)) * idleDim; spr(g, '#ff3b30', SOFT, gf.x, gf.y, gf.r * 2.1); continue; }
      g.globalAlpha = 0.32 * pulse * idleDim; spr(g, gf.wrap.glow, SOFT, gf.x, gf.y - gf.r * 0.1, gf.r * 3.6); // the light it throws round it
      g.globalAlpha = 0.78 * pulse * idleDim; spr(g, gf.wrap.glow, SOFT, gf.x, gf.y - gf.r * 0.1, gf.r * 2.2);
      g.globalAlpha = 0.38 * pulse * idleDim; spr(g, '#fff3c4', SOFT, gf.x, gf.y - gf.r * 0.25, gf.r * 1.25);
    }
    // 2. the halves, then the gifts themselves
    g.globalCompositeOperation = 'source-over';
    for (const h of halves) {
      const a = clamp(1.4 - h.age, 0, 1);
      if (a <= 0) continue;
      const s = h.spr, sz = h.size;
      g.save(); g.globalAlpha = a; g.translate(h.x, h.y); g.rotate(h.ang);
      g.beginPath(); g.rect(-sz * 2, h.side < 0 ? -sz * 2 : 0, sz * 4, sz * 2); g.clip();
      g.rotate(h.rot - h.ang); g.drawImage(s, -sz, -sz, sz * 2, sz * 2);
      g.restore();
    }
    for (const gf of gifts) {
      g.save(); g.globalAlpha = idleDim; g.translate(gf.x, gf.y); g.rotate(gf.rot);
      if (gf.kind === 'bomb') { const s = bombSprite(gf.r), sz = Math.ceil(gf.r * 1.4); g.drawImage(s, -sz, -sz, sz * 2, sz * 2); } else { const s = giftSprite(gf), sz = Math.ceil(gf.r * 1.32); g.drawImage(s, -sz, -sz, sz * 2, sz * 2); }
      g.restore();
    }
    // 3. light: the seam's glow and the shafts leaking from under the lid, a glint now and then, the bomb's fuse
    g.globalCompositeOperation = 'lighter';
    for (const gf of gifts) {
      g.save(); g.translate(gf.x, gf.y); g.rotate(gf.rot);
      if (gf.kind === 'bomb') {
        const fx = Math.cos(-1.2) * gf.r * 1.2, fy = Math.sin(-1.2) * gf.r * 1.2, fl = 0.7 + 0.3 * Math.sin(gf.age * 37);
        g.globalAlpha = fl * idleDim; spr(g, '#ffb347', HEAD, fx, fy, gf.r * 0.45); g.globalAlpha = 0.8 * idleDim; spr(g, '#ffffff', GLINT, fx, fy, gf.r * 0.6 * fl);
        g.restore(); continue;
      }
      const pulse = 0.7 + 0.3 * Math.sin(gf.age * 5 + gf.ph), sy = -0.3 * gf.r, col = gf.wrap.glow;
      g.globalAlpha = 0.85 * pulse * idleDim;
      g.save(); g.scale(1, 0.14); spr(g, col, SOFT, 0, sy / 0.14, gf.r * 1.25); g.restore();
      g.globalAlpha = 0.42 * pulse * idleDim;
      for (const [dx, a] of [[-0.55, -0.32], [0, 0], [0.55, 0.32]]) { // shafts of light fanning up past the lid
        g.save(); g.translate(dx * gf.r, sy); g.rotate(a); g.scale(0.16, 1); spr(g, col, SOFT, 0, -gf.r * 0.9, gf.r * 0.95); g.restore();
      }
      if (gf.cracks) { // a cracked big gift: light through the cracks
        g.globalAlpha = 0.9 * idleDim;
        for (const a of gf.cracks) { g.save(); g.rotate(a - gf.rot); g.scale(1, 0.06); spr(g, '#fff6dc', SOFT, 0, 0, gf.r * 0.95); g.restore(); }
      }
      const gl = Math.sin(gf.age * 2.3 + gf.ph * 3);
      if (gl > 0.93) { g.globalAlpha = (gl - 0.93) / 0.07 * idleDim; spr(g, '#ffffff', GLINT, gf.r * 0.7, -0.62 * gf.r, gf.r * 0.7); }
      g.restore();
    }
    // the cut edges of the halves, glowing as they fall apart
    for (const h of halves) {
      const a = clamp(1 - h.age / 0.55, 0, 1);
      if (a <= 0) continue;
      g.save(); g.translate(h.x, h.y); g.rotate(h.ang + (h.rot - h.ang) * 0.3); g.scale(1, 0.09); g.globalAlpha = a; spr(g, h.glow, SOFT, 0, 0, h.r * 1.3); g.restore();
    }
    g.globalAlpha = 1;
    drawParts(g, 'light');
    drawTrails(g, now);
    g.globalCompositeOperation = 'source-over';
    drawParts(g, 'solid');
    g.globalCompositeOperation = 'lighter';
    drawParts(g, 'top');
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  // layer: 'light' (glows under the solid things), 'solid' (coins, gems, paper, smoke, numbers), 'top' (glints on them)
  function drawParts(g, layer) {
    for (const p of parts) {
      const u = p.life ? p.age / p.life : 0;
      switch (p.k) {
        case 'pop':
          if (layer !== 'light') break;
          g.globalAlpha = Math.min(1, 1.3 * (1 - u) ** 2); spr(g, p.col, SOFT, p.x, p.y, p.R * (1 - 2 ** (-10 * u)) + 4);
          if (u < 0.25) { g.globalAlpha = 1 - u * 4; spr(g, '#ffffff', HEAD, p.x, p.y, p.R * 0.3); }
          break;
        case 'cross': {
          if (layer !== 'light') break;
          const R = p.R * (1 + u * 0.6), a = (1 - u) ** 1.5;
          g.save(); g.translate(p.x, p.y); g.rotate(p.tilt); g.globalAlpha = a;
          g.save(); g.scale(1, 0.07); spr(g, p.col, SOFT, R * 0.1, 0, R * 1.5); g.restore();
          g.save(); g.scale(0.07, 1); spr(g, p.col, SOFT, 0, 0, R * 0.8); g.restore();
          g.restore();
          break;
        }
        case 'ring': {
          if (layer !== 'light') break;
          const R = p.R * (1 - 2 ** (-10 * u)), a = (1 - u) ** 2 * 0.9;
          g.globalAlpha = a;
          for (let j = 0; j < p.n; j++) { const q = (j / p.n) * TAU + u; spr(g, p.col, HEAD, p.x + Math.cos(q) * R, p.y + Math.sin(q) * R, 4); }
          break;
        }
        case 'shock': {
          if (layer !== 'light') break;
          const R = p.R * (1 - (1 - u) ** 3);
          g.globalAlpha = (1 - u) ** 1.5 * 0.8; g.strokeStyle = p.col; g.lineWidth = 10 * (1 - u) + 2;
          g.beginPath(); g.arc(p.x, p.y, R, 0, TAU); g.stroke();
          break;
        }
        case 'ray': {
          if (layer !== 'light') break;
          const a = Math.min(1, p.age / 0.15) * (1 - u) ** 1.2 * (0.6 + 0.25 * Math.sin(p.age * 6 + p.ph)), len = p.len * (1 - (1 - Math.min(1, p.age / 0.4)) ** 4);
          g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, p.w / Math.max(1, len)); g.globalAlpha = a * 0.75; spr(g, p.col, SOFT, len * 0.55, 0, len * 0.6); g.restore();
          break;
        }
        case 'column': {
          if (layer !== 'light') break;
          const a = Math.min(1, p.age / 0.25) * (1 - u) ** 1.3, hh = p.h * (1 - (1 - Math.min(1, p.age / 0.45)) ** 4);
          g.save(); g.translate(p.x, p.y - hh / 2); g.scale(p.w / Math.max(1, hh), 1); g.globalAlpha = a * 0.9; spr(g, p.col, SOFT, 0, 0, hh * 0.62); g.restore();
          break;
        }
        case 'spark':
          if (layer !== 'light') break;
          g.globalAlpha = (1 - u) * (0.7 + 0.3 * Math.random()); spr(g, p.col, HEAD, p.x, p.y, p.r);
          break;
        case 'tw': case 'rise': {
          if (layer !== 'light' || (p.delay && p.delay > 0)) break;
          const a = Math.min(1, p.age / 0.08) * (1 - u) * (0.45 + 0.55 * Math.abs(Math.sin(p.age * 17 + (p.ph || p.r))));
          g.globalAlpha = a; spr(g, p.col, GLINT, p.x, p.y, p.r * 1.6); g.globalAlpha = a * 0.5; spr(g, p.col, HEAD, p.x, p.y, p.r);
          break;
        }
        case 'conf':
          if (layer === 'light') { g.globalAlpha = (1 - u) * 0.5; spr(g, p.col, SOFT, p.x, p.y, p.r * 2.4); } else if (layer === 'solid') {
            g.save(); g.globalAlpha = 1 - u; g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.abs(Math.cos(p.age * 9 + p.r)) + 0.15);
            g.fillStyle = p.col; g.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); g.restore();
          }
          break;
        case 'heart':
          if (layer === 'light') { g.globalAlpha = (1 - u) * 0.6; spr(g, p.col, SOFT, p.x, p.y, p.r * 2.4); } else if (layer === 'solid') { g.globalAlpha = 1 - u; heartPath(g, p.x, p.y, p.r); g.fillStyle = '#ff6fb1'; g.fill(); }
          break;
        case 'smoke':
          if (layer !== 'solid') break;
          g.globalAlpha = 0.5 * (1 - u); spr(g, '#1a1424', SOFT, p.x, p.y, p.r * (1 + u * 1.4));
          break;
        case 'coin': case 'gem': {
          const flying = p.age >= p.home, s = flying ? 10 : 12;
          if (layer === 'light') {
            g.globalAlpha = 0.55; spr(g, p.col, SOFT, p.x, p.y, s * 2.2);
            if (flying && p.px !== undefined) { g.save(); const dx = p.x - p.px, dy = p.y - p.py, l = Math.hypot(dx, dy); if (l > 1) { g.translate(p.x - dx * 1.5, p.y - dy * 1.5); g.rotate(Math.atan2(dy, dx)); g.scale(1, 0.25); g.globalAlpha = 0.6; spr(g, p.col, SOFT, 0, 0, Math.min(40, l * 2.4)); } g.restore(); }
          } else if (layer === 'solid') {
            g.globalAlpha = 1;
            if (p.k === 'coin') { const c = coinSprite(), w = Math.max(0.15, Math.abs(Math.cos(p.spin))); g.drawImage(c, p.x - s * w, p.y - s, s * 2 * w, s * 2); } else { const c = gemSprite(p.col); g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(p.spin) * 0.35); g.drawImage(c, -s, -s, s * 2, s * 2); g.restore(); }
          } else {
            const tw = Math.sin(p.spin * 1.7);
            if (tw > 0.85) { g.globalAlpha = (tw - 0.85) / 0.15; spr(g, '#ffffff', GLINT, p.x + s * 0.3, p.y - s * 0.3, s * 1.2); }
          }
          break;
        }
        case 'text':
          if (layer !== 'solid') break;
          g.globalAlpha = Math.min(1, (1 - u) * 1.6);
          g.font = `800 ${Math.round(20 * p.sz)}px Outfit, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 4; g.strokeStyle = 'rgba(20,8,40,.75)'; g.strokeText(p.s, p.x, p.y); g.fillStyle = p.col; g.fillText(p.s, p.x, p.y);
          break;
        default: break;
      }
    }
    g.globalAlpha = 1;
  }
  // The sparkler's trail: a soft wide glow in the streak's colour and a white-hot core, fading from the tail.
  function drawTrails(g, now) {
    const col = TRAIL[run ? run.mult : 1];
    const one = (p) => {
      const tr = p.trail;
      if (tr.length < 2) return;
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 1; i < tr.length; i++) {
        const a = tr[i - 1], b = tr[i], age = (now - b.t) / 180;
        if (age >= 1) continue;
        const k = (1 - age) * (i / tr.length);
        g.globalAlpha = 0.35 * k; g.strokeStyle = col; g.lineWidth = 16 * k + 4;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.globalAlpha = 0.95 * k; g.strokeStyle = '#fffaf0'; g.lineWidth = 4.5 * k + 1;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const h = tr[tr.length - 1];
      if (now - h.t < 120) { g.globalAlpha = 1; spr(g, col, HEAD, h.x, h.y, 14); }
    };
    for (const p of pointers.values()) one(p);
    for (const p of fading) one(p);
    g.globalAlpha = 1;
  }

  // ---------- Challenge a friend: a link with your score and difficulty; it opens the same difficulty for them ----------
  function snapshot() {
    try {
      const c = document.createElement('canvas'), s = 480; c.width = c.height = s;
      const g = c.getContext('2d'), { W, H } = view, side = Math.min(W, H);
      g.drawImage(el.bg, (W - side) / 2 * (el.bg.width / W), (H - side) / 2 * (el.bg.height / H), side * (el.bg.width / W), side * (el.bg.height / H), 0, 0, s, s);
      g.globalCompositeOperation = 'lighter';
      spr(g, '#ffd36b', SOFT, s / 2, s * 0.52, s * 0.42);
      g.globalCompositeOperation = 'source-over';
      g.save(); g.translate(s / 2, s * 0.56); g.rotate(-0.12); paintGift(g, s * 0.2, SPECIAL.gold, false); g.restore();
      for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.3, R = s * (0.3 + (i % 3) * 0.04); g.save(); g.translate(s / 2 + Math.cos(a) * R, s * 0.5 + Math.sin(a) * R); if (i % 3 === 1) paintGem(g, s * 0.035, GEM_COLS[i % 4]); else paintCoin(g, s * 0.035); g.restore(); }
      return c;
    } catch (e) { return null; }
  }
  function shareChallenge() {
    const D = root.LUTSDuel;
    if (!D || !run) return;
    const name = D.savedName ? D.savedName() : '', score = run.score, diff = run.diff;
    const link = D.link(`ggvs=${D.encode({ n: name, s: score, d: diff })}`);
    const text = `🎁 I scored ${num(score)} in Gift Glow on ${LABEL[diff]}. Can you beat it? Slice the glowing gifts for gold coins and gems:`;
    const blob = D.card({ art: snapshot() || 'assets/menu/thumb-giftglow.webp', kicker: name ? `${name} challenges you` : 'Gift Glow challenge', title: `Gift Glow · ${LABEL[diff]}`, big: num(score), line: 'Slice glowing gifts · gold coins and gems' });
    D.share({ title: 'Gift Glow challenge', text, url: link, blob, name: 'gift-glow-challenge.png', src: 'ggvs' });
  }
  function readVs() {
    const m = location.hash.match(/ggvs=([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try {
      let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0))));
      const s = Math.round(+v.s);
      if (!(s > 0 && s < 1e8) || !ORDER.includes(v.d)) return null;
      return { n: String(v.n || '').slice(0, 20), s, d: v.d };
    } catch (e) { return null; }
  }
  function openVs() {
    const v = readVs(), D = root.LUTSDuel;
    if (!v) return;
    if (D && D.native && !D.native()) { D.toApp('ggvs'); return; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* (a file page) */ }
    vs = v;
    prog.diff = v.d; save();
    open();
  }

  // ---------- Opening and closing ----------
  // While the screen is open, body.gg-open; the game's sky stops drawing behind it (LUTSGame.enter: puzzle mode).
  function open() {
    if (!el) build();
    const g = game();
    if (el.root.hidden) {
      if (g) { g.resume(); g.enter(); }
      el.root.hidden = false;
      document.body.classList.add('gg-open');
      if (root.LUTSTrack) root.LUTSTrack.screen('gift_glow');
    }
    run = null; gifts.length = 0; halves.length = 0; parts.length = 0;
    phase = 'start';
    for (const sh of [el.paused, el.over]) sh.hidden = true;
    el.start.hidden = false;
    el.root.classList.remove('playing');
    vignette('');
    layout();
    syncSheets();
    attractT = 0.2;
    kick();
  }
  function close() {
    if (!el || el.root.hidden) return;
    if (run && phase === 'play' && root.LUTSTrack) root.LUTSTrack('gift_glow_end', { diff: run.diff, score: run.score, wave: run.wave, secs: Math.round(run.t), best: 0, why: 'closed' });
    phase = 'closed';
    run = null; vs = null;
    pointers.clear(); fading.length = 0;
    gifts.length = 0; halves.length = 0; parts.length = 0;
    el.root.hidden = true;
    shield(false);
    document.body.classList.remove('gg-open');
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(bannerTimer);
    const g = game(); if (g) g.leave();
  }
  const api = {};
  // Android Back: a round in play pauses, and Back on the pause sheet plays on (as it closes any sheet), so a swipe
  // that strays onto the back gesture never ends a round; × or End the round leave it. From the start or end sheet,
  // Back goes Home.
  api.back = () => {
    if (!el || el.root.hidden) return false;
    if (phase === 'play') pause(); else if (phase === 'pause') resume(); else close();
    return true;
  };
  api.open = open;
  api.close = close;
  api.rules = rules;
  // For tests: the live state.
  api.state = () => ({ phase, diff: prog.diff, best: { ...prog.best }, vs: vs ? { ...vs } : null, tier, cap: view.cap, r: view.r, parts: parts.length, halves: halves.length,
    gifts: gifts.map((gf) => ({ kind: gf.kind, x: gf.x, y: gf.y, r: gf.r, hp: gf.hp, idle: gf.idle })),
    run: run ? { t: run.t, score: run.score, coins: run.coins, gems: run.gems, hearts: run.hearts, max: run.max, streak: run.streak, mult: run.mult, sliced: run.sliced, wave: run.wave, frenzy: run.frenzy, ended: run.ended } : null });
  // For tests: a gift (or bomb) held still at a point of the screen (fractions of its width and height), and the clock.
  api.debug = {
    put(kind, fx, fy) { if (!run) return null; const gf = toss(kind, { x: fx * view.W, to: fx * view.W, y: fy * view.H, still: true }); gf.vx = 0; gf.vy = 0; return gifts.length - 1; },
    hold(on) { if (run) run.next = on ? 1e9 : 0.3; if (on) gifts.length = 0; },
    setTime(s) { if (run) run.t = s; },
    drop(kind = 'gift') { if (!run) return; const gf = toss(kind, { x: view.W / 2, to: view.W / 2, y: view.H + 10 }); gf.vy = 600; gf.g = 0; },
    end: () => finish('quit'),
    // fills the particle budget, to see that it holds
    flood() { for (let i = 0; i < 40; i++) { const gf = toss('gold', { x: view.W / 2, to: view.W / 2, y: view.H / 2, still: true }); gifts.splice(gifts.indexOf(gf), 1); run.mult = 1; burst(gf, 0); } return parts.length; },
    thumb(px = 256) { // the home tile's picture (assets/menu/thumb-giftglow.webp was made with it)
      const c = document.createElement('canvas'); c.width = c.height = px;
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, px);
      gr.addColorStop(0, '#0b0826'); gr.addColorStop(1, '#3a1446'); g.fillStyle = gr; g.fillRect(0, 0, px, px);
      g.globalCompositeOperation = 'lighter';
      spr(g, '#ff7a9c', SOFT, px * 0.5, px * 0.55, px * 0.5); spr(g, '#fff3c4', SOFT, px * 0.5, px * 0.48, px * 0.26);
      g.globalCompositeOperation = 'source-over';
      g.save(); g.translate(px * 0.5, px * 0.6); g.rotate(-0.1); paintGift(g, px * 0.25, WRAPS[0], false); g.restore();
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(px * 0.5, px * 0.6); g.rotate(-0.1); g.scale(1, 0.14); spr(g, '#ff7a9c', SOFT, 0, (-0.3 * px * 0.25) / 0.14, px * 0.3); g.restore();
      for (const [x, y] of [[0.2, 0.25], [0.8, 0.3], [0.3, 0.12], [0.7, 0.12]]) spr(g, '#ffd36b', SOFT, x * px, y * px, px * 0.08);
      g.globalCompositeOperation = 'source-over';
      for (const [x, y, k] of [[0.2, 0.25, 'c'], [0.8, 0.3, 'g'], [0.3, 0.12, 'c'], [0.7, 0.12, 'c']]) { g.save(); g.translate(x * px, y * px); if (k === 'c') paintCoin(g, px * 0.055); else paintGem(g, px * 0.055, '#7fe8ff'); g.restore(); }
      return c;
    },
  };
  root.GiftGlow = api;
  document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'play') pause(); });
  // A link straight to the game: #giftglow (lightuptheskies://open?h=giftglow in the app), or a friend's #ggvs= challenge.
  const fromHash = () => {
    if (/ggvs=/.test(location.hash)) { openVs(); return; }
    if (!/^#giftglow\b/.test(location.hash)) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* (a file page) */ }
    open();
  };
  root.addEventListener('hashchange', fromHash);
  document.addEventListener('DOMContentLoaded', () => {
    const b = $('#btnGiftGlow');
    if (b) b.addEventListener('click', () => { const g = game(); if (g && g.resume) g.resume(); open(); });
    if (/ggvs=|^#giftglow\b/.test(location.hash)) { const wait = () => (root.LUTSGame && root.LUTSDuel ? fromHash() : setTimeout(wait, 300)); setTimeout(wait, 800); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
