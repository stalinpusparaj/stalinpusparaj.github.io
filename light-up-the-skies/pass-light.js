// Pass the Light: someone hands you a small flame; carry it with one finger through a dark hillside town and light each
// neighbour's window. Every light you give makes your flame bigger (+G), a lit home's glow lights the dark homes close to
// it a moment later (a cascade), the sad one lights only if you stop and hold still beside them, and one Lost One waits
// unseen on the hill. Light every home to clear a door; the roofs then fire your route into the sky, in the order you lit
// them. Then pass the flame on: a link carries its lineage, and plain +1 counters in the Realtime Database fill your sky.
// The design is PASS-THE-LIGHT-PLAN.md. The doors (1 Dec 2026 to 6 Jan 2027) are made ahead by tools/pass-light-doors.cjs
// into assets/pass-light/doors.json; after the season "Tonight's Light" comes from the same generator and filter here.
// The rules (Night), the solver and the generator have no DOM, no Math.random and no clock, so Node loads this file too.
// The street scene is a port of the sample game "Light the Town" (https://circuits.gameanything.cc, game/main.js,
// MIT, Game-Anything contributors; see assets/pass-light/CREDITS.md): its moonlit backdrop, the three receding streets
// with their neon kerbs, the poles and lamps, the glowing wires and the fairy-light strings, here dark until lit.
(function (root) {
  'use strict';

  // ---------- The rules ----------
  // A logical portrait play area of 360 x 640 u, scaled to the screen and set on the dark hill of the background art.
  const W = 360, H = 640;
  const G = 60; // flame each light gives (a sad or lost one gives 2G)
  const LIGHT_R = 22, CASCADE_R = 52, CASCADE_DT = 0.25, HOLD_S = 0.8, HOLD_MOVE = 6, GUST = 220, LOST_R = 60, TOUCH_R = 34;
  const WIND_MUL = 2, STAR2 = 1.2, REMIX_STAR2 = 1.12, F0_MUL = 1.5, STEP = 4;
  // The three streets (ground lines), back to front; the player stands bottom left, the flame in her hand.
  const ROWS = [270, 410, 550];
  const START = { x: 70, y: 590 };
  const LOST_Y = [176, 316, 456]; // the dark hill above each street
  const EPS = 1e-6;
  const BUILDING = { grandma: 'house', tealady: 'teahouse', baker: 'bakery', chef: 'noodle', washer: 'laundry', gamer: 'arcade', singer: 'karaoke', player: 'house' };
  const KINDS = ['grandma', 'tealady', 'baker', 'chef', 'washer', 'gamer', 'singer'];
  const TABLE_KINDS = ['baker', 'chef']; // the bakery and the noodle bar share

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // The flame used as the game shows it: rounded down, as best is (so the best route really played ties best).
  const shown = (u) => Math.floor(u + 1e-9);
  // How much of segment a-b lies inside rectangle r (Liang-Barsky), in u.
  function insideLen(a, b, r) {
    const dx = b.x - a.x, dy = b.y - a.y;
    let t0 = 0, t1 = 1;
    const clip = (p, q) => {
      if (Math.abs(p) < EPS) return q >= 0;
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
      return true;
    };
    if (!clip(-dx, a.x - r.x) || !clip(dx, r.x + r.w - a.x) || !clip(-dy, a.y - r.y) || !clip(dy, r.y + r.h - a.y)) return 0;
    return Math.max(0, t1 - t0) * Math.hypot(dx, dy);
  }
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  // The flame a straight segment costs: 1 per u, 2 per u inside a wind lane.
  function segCost(a, b, wind) {
    let c = dist(a, b);
    for (const r of wind || []) c += (WIND_MUL - 1) * insideLen(a, b, r);
    return c;
  }
  // The cheapest way from a to b: straight, or around a wind lane by one or two of its corners. { cost, via: [points] }
  function travel(a, b, wind) {
    let best = { cost: segCost(a, b, wind), via: [] };
    if (!wind || !wind.length) return best;
    const corners = [];
    for (const r of wind) {
      const m = 0.01; // (just outside: the shortest way round a lane bends at its very corners)
      corners.push([{ x: r.x - m, y: r.y - m }, { x: r.x + r.w + m, y: r.y - m }, { x: r.x + r.w + m, y: r.y + r.h + m }, { x: r.x - m, y: r.y + r.h + m }]
        .map((p) => ({ x: Math.max(0, Math.min(W, p.x)), y: Math.max(0, Math.min(H, p.y)) })));
    }
    const all = corners.flat();
    for (const c of all) {
      const k = segCost(a, c, wind) + segCost(c, b, wind);
      if (k < best.cost - EPS) best = { cost: k, via: [c] };
    }
    for (const cs of corners) for (const c1 of cs) for (const c2 of cs) {
      if (c1 === c2) continue;
      const k = segCost(a, c1, wind) + segCost(c1, c2, wind) + segCost(c2, b, wind);
      if (k < best.cost - EPS) best = { cost: k, via: [c1, c2] };
    }
    return best;
  }
  const valueOf = (r) => (r.mood === 'sad' || r.lost ? 2 * G : G);
  // A light by touch (or by a hold) glows, and every dark waiting neighbour inside 52 u lights too, and glows in turn.
  // Sad and lost residents never light by cascade. Returns the indices lit (the touched one first), breadth first.
  function cascadeFrom(res, litMask, i) {
    const out = [i], seen = new Set([i]);
    for (let q = 0; q < out.length; q++) {
      const p = res[out[q]];
      res.forEach((r, j) => {
        if (seen.has(j) || (litMask >> j) & 1 || r.lost || r.mood === 'sad') return;
        if (dist(p, r) <= CASCADE_R + EPS) { seen.add(j); out.push(j); }
      });
    }
    return out;
  }

  // One door being played. Times (t, seconds) come from the caller, so the rules never read a clock.
  class Night {
    constructor(level) {
      this.level = level;
      this.res = level.residents;
      this.wind = level.wind || [];
      this.gift = !!level.gift;
      this.lostIdx = this.res.findIndex((r) => r.lost);
      this.required = this.res.reduce((m, r, i) => (r.lost ? m : m | (1 << i)), 0);
      this.reset();
    }
    reset() {
      const s = this.level.start || START;
      this.f = this.gift ? Infinity : this.level.F0;
      this.used = 0;
      this.pos = { x: s.x, y: s.y };
      this.carrying = false;
      this.mask = 0;
      this.revealed = this.res.map((r) => !r.lost);
      this.pending = []; // cascades waiting to light: { i, t, chain }
      this.order = []; // every light in order: { i, by: 'touch' | 'cascade' | 'hold', t, chain }
      this.chains = []; // the size of each chain (a touch or hold and the cascade it set off)
      this.lastLit = -1;
      this.anchor = null; // where the finger has been still since: { x, y, t }
      this.speed = 0; this.accD = 0; this.accT = 0;
      this.status = 'play'; // 'won' | 'out'
      this.trail = [[s.x, s.y]];
      this.events = [];
      this.blows = 0;
      this.calm = { x: s.x, y: s.y }; // where the flame last was outside every wind lane (a place it has really been)
    }
    lit(i) { return !!((this.mask >> i) & 1); }
    litCount() { return this.res.filter((r, i) => !r.lost && this.lit(i)).length; }
    homes() { return this.res.filter((r) => !r.lost).length; }
    left() { return this.homes() - this.litCount(); }
    tables() { return this.res.map((r, i) => i).filter((i) => this.res[i].table && this.lit(i)); }
    // Touch the resting flame, or a lit sharing table, to carry on. Lifting cost nothing; touching a lit home does nothing.
    grab(x, y, t) {
      if (this.status !== 'play' || this.carrying) return false;
      const p = { x, y };
      if (dist(p, this.pos) <= TOUCH_R) { this.carrying = true; }
      else {
        const k = this.tables().find((i) => dist(p, this.res[i]) <= TOUCH_R);
        if (k === undefined) return false;
        this.pos = { x: this.res[k].x, y: this.res[k].y };
        this.trail.push(null, [this.pos.x, this.pos.y]);
        this.events.push({ type: 'table', i: k, t, k: this.trail.length });
        this.carrying = true;
      }
      this.anchor = { x: this.pos.x, y: this.pos.y, t };
      this.speed = 0; this.accD = 0; this.accT = t;
      if (!this.windAt(this.pos)) this.calm = { x: this.pos.x, y: this.pos.y };
      return true;
    }
    release() { this.carrying = false; this.anchor = null; }
    windAt(p) { return this.wind.some((r) => inRect(p, r)); }
    // The finger moved to (x, y) at time t: the flame follows in small steps, paying for each.
    drag(x, y, t) {
      if (!this.carrying || this.status !== 'play') return false;
      x = Math.max(0, Math.min(W, x)); y = Math.max(0, Math.min(H, y));
      const to = { x, y }, total = dist(this.pos, to);
      // The speed over at least 30 ms (a phone sends many small moves at once)
      this.accD += total;
      if (t - this.accT >= 0.03) { this.speed = this.accD / (t - this.accT); this.accD = 0; this.accT = t; }
      if (total < EPS) { this.tick(t); return false; }
      const n = Math.max(1, Math.ceil(total / STEP));
      const sx = (to.x - this.pos.x) / n, sy = (to.y - this.pos.y) / n;
      for (let k = 0; k < n && this.carrying && this.status === 'play'; k++) {
        const a = this.pos, b = { x: a.x + sx, y: a.y + sy };
        const windy = this.wind.length && (this.windAt(a) || this.windAt(b) || segCost(a, b, this.wind) > dist(a, b) + EPS);
        if (windy && this.speed > GUST) { this.blow(t); break; }
        let cost = segCost(a, b, this.wind);
        if (!this.gift && cost > this.f) { // the last of the flame: as far as it reaches
          const u = this.f / cost;
          b.x = a.x + sx * u; b.y = a.y + sy * u; cost = this.f;
        }
        if (!this.gift) this.f = Math.max(0, this.f - cost);
        this.used += cost;
        this.pos = b;
        if (!this.windAt(b)) this.calm = { x: b.x, y: b.y };
        this.after(t);
        if (!this.gift && this.f <= EPS) break;
      }
      this.tick(t);
      return true;
    }
    // After each step: the trail, the Lost One seen, a waiting home touched, the still finger measured.
    after(t) {
      const p = this.pos, last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(p.x - last[0], p.y - last[1]) >= 4) this.trail.push([p.x, p.y]);
      this.res.forEach((r, i) => {
        if (r.lost && !this.revealed[i] && dist(p, r) <= LOST_R) { this.revealed[i] = true; this.events.push({ type: 'reveal', i, t, k: this.trail.length }); }
      });
      this.res.forEach((r, i) => {
        if (this.lit(i) || r.lost || r.mood === 'sad' || this.pending.some((q) => q.i === i)) return;
        if (dist(p, r) <= LIGHT_R + EPS) this.light(i, 'touch', t, -1);
      });
      if (this.anchor && dist(p, this.anchor) > HOLD_MOVE) this.anchor = { x: p.x, y: p.y, t };
    }
    // Moving too fast in a wind lane blows the flame out: it is carried back to where it entered the wind (the last place
    // it was outside every lane), and the way back is paid like any carry. So a blow-out never saves flame: the flame only
    // ever rests where it has really been, at the cost of really getting there. (Without flame for the way back it goes
    // out where it is.)
    blow(t) {
      const back = this.calm || this.level.start || START, c = segCost(this.pos, back, this.wind);
      if (this.gift || c <= this.f + EPS) {
        if (!this.gift) this.f = Math.max(0, this.f - c);
        this.used += c;
        this.pos = { x: back.x, y: back.y };
      } else { this.used += this.f; this.f = 0; }
      this.carrying = false; this.anchor = null; this.speed = 0; this.accD = 0; this.blows++;
      this.trail.push(null, [this.pos.x, this.pos.y]);
      this.events.push({ type: 'blow', t, k: this.trail.length });
    }
    // A dark sad (or found lost) resident within reach of the flame: the one a hold would light, or -1.
    holdTarget() {
      if (!this.carrying || this.status !== 'play') return -1;
      let best = -1, bd = Infinity;
      this.res.forEach((r, i) => {
        if (this.lit(i) || !(r.mood === 'sad' || (r.lost && this.revealed[i]))) return;
        const d = dist(this.pos, r);
        if (d <= LIGHT_R + EPS && d < bd) { best = i; bd = d; }
      });
      return best;
    }
    holdProgress(t) {
      const i = this.holdTarget();
      return i < 0 || !this.anchor ? 0 : Math.max(0, Math.min(1, (t - this.anchor.t) / HOLD_S));
    }
    light(i, by, t, chain) {
      if (this.lit(i)) return;
      const r = this.res[i];
      if (chain < 0) { chain = this.chains.length; this.chains.push(0); }
      this.chains[chain]++;
      this.mask |= 1 << i;
      const gain = valueOf(r);
      if (!this.gift) this.f += gain;
      this.lastLit = i;
      this.order.push({ i, by, t, chain });
      this.events.push({ type: 'light', i, by, t, gain, chain, n: this.chains[chain], k: this.trail.length }); // k: the trail so far (the share video's replay)
      this.res.forEach((q, j) => {
        if (j === i || this.lit(j) || q.lost || q.mood === 'sad' || this.pending.some((p) => p.i === j)) return;
        if (dist(r, q) <= CASCADE_R + EPS) this.pending.push({ i: j, t: t + CASCADE_DT, chain, from: i });
      });
    }
    // Time passes: cascades land, a held finger lights the sad one, and the door is won or out of flame.
    tick(t) {
      if (this.status !== 'play') return;
      this.pending.sort((a, b) => a.t - b.t);
      while (this.pending.length && this.pending[0].t <= t + EPS) {
        const p = this.pending.shift();
        if (!this.lit(p.i)) this.light(p.i, 'cascade', p.t, p.chain);
      }
      const h = this.holdTarget();
      if (h >= 0 && this.anchor && t - this.anchor.t >= HOLD_S - EPS) {
        this.light(h, 'hold', t, -1);
        this.anchor = { x: this.pos.x, y: this.pos.y, t };
      }
      if ((this.mask & this.required) === this.required) { this.status = 'won'; this.carrying = false; this.events.push({ type: 'win', t }); return; }
      if (!this.gift && this.f <= EPS && !this.pending.length && this.holdTarget() < 0) {
        this.status = 'out'; this.carrying = false; this.events.push({ type: 'out', t });
      }
    }
    // Stars: ★ everyone lit; ★ flame used within the door's limit (1.15 x best, tighter on the Twelve Days; measured
    // against the best route with the Lost One when it was found, so finding them never costs the flame star);
    // ★ the Lost One found and lit.
    starFlags() {
      if (this.status !== 'won') return [false, false, false];
      const lost = this.lostIdx >= 0 && this.lit(this.lostIdx);
      return [true, shown(this.used) <= starLimit(this.level, lost), lost];
    }
    stars() { return this.starFlags().filter(Boolean).length; }
    shownUsed() { return shown(this.used); }
    // "3 homes left, 40 flame short": how much more flame lighting the rest would need from here.
    short() { const s = need(this.level, { mask: this.mask, pos: this.pos, K: QUICK_K }); return Number.isFinite(s) ? Math.max(1, Math.ceil(s - (Number.isFinite(this.f) ? this.f : 0))) : 0; }
    // The solver's next two lights from here, as a ghost stroke: [{ x, y }, ...] (the flame's place first).
    hintRoute() {
      const r = route(this.level, { mask: this.mask, pos: this.pos, f: this.f, K: QUICK_K, sweeps: 3 });
      if (!r || !r.steps.length) return null;
      const pts = [{ x: r.steps[0].from.x, y: r.steps[0].from.y }];
      for (const s of r.steps.slice(0, 2)) {
        if (pts.length && dist(pts[pts.length - 1], s.from) > 1) pts.push(null, { x: s.from.x, y: s.from.y }); // (picked up again at a table)
        pts.push(...s.via, { x: s.at.x, y: s.at.y });
      }
      return pts;
    }
    // Drains the events the screen shows (lights, cascades, reveals, blow-outs, win, out).
    take() { const e = this.events; this.events = []; return e; }
  }

  // ---------- The solver ----------
  // The rules light a home the moment the flame comes within LIGHT_R of it, so every resident is a disc: the first point
  // where a route lights someone is on that circle. The solver walks over (lit mask, where the flame rests), with the
  // resting place one of K touch points round each disc (or the start); a move carries the flame from where it rests, or
  // from any lit sharing table, to a touch point of a dark resident (straight, round a wind lane by its corners, or
  // across it bent square like light refracting), and the cascade it sets off lights the rest. The order it finds is
  // then refined: each touch point slides round its circle (golden section) while the flame never runs dry.
  // best: the flame that route really uses, played in the rules (Night), rounded down, so a player can at most tie it.
  const R_IN = LIGHT_R - 0.05, SOLVE_K = 12, ORDER_MUL = 1.15;
  const QUICK_K = 8, FAST_K = 6; // (in play, a hint and "N flame short" search fewer touch points; FAST_K: a night searched on the phone)
  const touchAt = (r, a) => ({ x: Math.max(0, Math.min(W, r.x + R_IN * Math.cos(a))), y: Math.max(0, Math.min(H, r.y + R_IN * Math.sin(a))) });
  // Across wind lanes the cheapest way bends at their edges and crosses square (inside, each u costs WIND_MUL): the two
  // outside parts are parallel, so one rise v inside (shared by the lanes in proportion to their widths) sets the path.
  function refract(a, b, wind) {
    const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
    const lanes = wind.filter((r) => lo < r.x - EPS && hi > r.x + r.w + EPS && insideLen(a, b, r) > EPS);
    if (!lanes.length) return null;
    const dir = b.x > a.x ? 1 : -1, Wt = lanes.reduce((s, r) => s + r.w, 0), X = hi - lo, dy = b.y - a.y;
    const f = (v) => Math.hypot(X - Wt, dy - v) + WIND_MUL * Math.hypot(Wt, v);
    let l = Math.min(0, dy), h = Math.max(0, dy);
    const gr = (Math.sqrt(5) - 1) / 2;
    let x1 = h - gr * (h - l), x2 = l + gr * (h - l), f1 = f(x1), f2 = f(x2);
    for (let it = 0; it < 40; it++) { if (f1 < f2) { h = x2; x2 = x1; f2 = f1; x1 = h - gr * (h - l); f1 = f(x1); } else { l = x1; x1 = x2; f1 = f2; x2 = l + gr * (h - l); f2 = f(x2); } }
    const v = (l + h) / 2, so = (dy - v) / (X - Wt), si = v / Wt;
    lanes.sort((p, q) => dir * (p.x - q.x));
    const via = [];
    let x = a.x, y = a.y;
    for (const r of lanes) {
      const xe = dir > 0 ? r.x : r.x + r.w, xo = dir > 0 ? r.x + r.w : r.x;
      y += so * Math.abs(xe - x); x = xe; via.push({ x, y });
      y += si * r.w; x = xo; via.push({ x, y });
    }
    const pts = [a, ...via, b];
    let cost = 0;
    for (let i = 1; i < pts.length; i++) cost += segCost(pts[i - 1], pts[i], wind); // (the honest cost of the bent path)
    return { cost, via };
  }
  // The cheapest way from a to b: { cost, via }.
  function leg(a, b, wind) {
    const d = dist(a, b);
    if (!wind || !wind.length || segCost(a, b, wind) <= d + EPS) return { cost: d, via: [] };
    let best = travel(a, b, wind);
    const r = refract(a, b, wind);
    if (r && r.cost < best.cost - EPS) best = r;
    return best;
  }
  function prep(level, o = {}) {
    const res = level.residents, n = res.length, K = o.K || SOLVE_K, lost = !!o.lost, wind = level.wind || [];
    const req = res.reduce((m, r, i) => (r.lost ? (lost ? m | (1 << i) : m) : m | (1 << i)), 0);
    const homes = res.reduce((m, r, i) => (r.lost ? m : m | (1 << i)), 0);
    // nodes: 0 the start (or where the flame rests now); 1 + j K + k touch point k of j; CEN + j the centre of j (a table)
    const pts = [o.pos || level.start || START];
    for (let j = 0; j < n; j++) for (let k = 0; k < K; k++) pts.push(touchAt(res[j], 2 * Math.PI * (k + 0.5) / K));
    for (let j = 0; j < n; j++) pts.push({ x: res[j].x, y: res[j].y });
    const N = pts.length, CEN = 1 + n * K;
    const D = new Float64Array(N * N).fill(NaN);
    const dc = (a, b) => { const i = a * N + b; let v = D[i]; if (v !== v) { v = leg(pts[a], pts[b], wind).cost; D[i] = v; } return v; };
    const cas = new Map();
    const casOf = (mask, j) => {
      const key = mask * 16 + j;
      let v = cas.get(key);
      if (!v) { let m = mask, gain = 0; for (const k of cascadeFrom(res, mask, j)) { m |= 1 << k; gain += valueOf(res[k]); } v = { mask: m, gain }; cas.set(key, v); }
      return v;
    };
    const tables = res.map((r, i) => i).filter((i) => res[i].table);
    const srcs = (mask, a) => { const s = [a]; for (const t of tables) if ((mask >> t) & 1) s.push(CEN + t); return s; };
    // Can j be lit by touch from mask? (lost only when it is counted)
    const can = (mask, j) => !((mask >> j) & 1) && (!res[j].lost || lost);
    // A move that lights every home before the Lost One ends the door: no ★3 then.
    const ends = (m2) => lost && (m2 & homes) === homes && (m2 & req) !== req;
    return { res, n, K, N, CEN, pts, wind, req, homes, dc, casOf, srcs, can, ends, gift: !!level.gift };
  }
  // need(level, {mask, pos, lost}): the least flame needed from here to light everyone (Infinity: impossible). Over the
  // touch points (no refinement), so it is never less than a start flame that really works.
  function need(level, o = {}) {
    const { n, K, N, req, dc, casOf, srcs, can, ends } = prep(level, o);
    const memo = new Map();
    const h = (mask, a) => {
      if ((mask & req) === req) return 0;
      const key = mask * N + a, got = memo.get(key);
      if (got !== undefined) return got;
      let best = Infinity;
      const S = srcs(mask, a);
      for (let j = 0; j < n; j++) {
        if (!can(mask, j)) continue;
        const nx = casOf(mask, j);
        if (ends(nx.mask)) continue;
        for (let k = 0; k < K; k++) {
          const b = 1 + j * K + k;
          let c = Infinity; for (const s of S) { const v = dc(s, b); if (v < c) c = v; }
          if (c >= best) continue;
          const v = Math.max(c, c - nx.gain + h(nx.mask, b));
          if (v < best) best = v;
        }
      }
      memo.set(key, best);
      return best;
    };
    return h(o.mask || 0, 0);
  }
  // route(level, {mask, pos, f, lost, first, K}): the least-flame-used route that never runs dry with flame f (default
  // F0): { used, steps: [{ to, src (a table picked up from, or -1), from, via, at (where it lights) }] }, or null.
  function route(level, o = {}) {
    const P = prep(level, o), { res, n, K, N, CEN, wind, req, dc, casOf, srcs, can, ends, gift } = P;
    const f0 = gift ? Infinity : (o.f !== undefined ? o.f : level.F0), m0 = o.mask || 0;
    // Forward over masks (they only grow), taken by how many they hold: every way into a mask comes first.
    const best = new Map(), prev = new Map(), gainOf = new Map([[m0, 0]]);
    const arr = (m) => { let a = best.get(m); if (!a) { a = new Float64Array(N).fill(Infinity); best.set(m, a); prev.set(m, new Array(N)); } return a; };
    arr(m0)[0] = 0;
    const buckets = Array.from({ length: n + 2 }, () => []), seen = new Set([m0]);
    buckets[popcount(m0)].push(m0);
    let done = null, doneU = Infinity;
    for (let c = popcount(m0); c <= n; c++) for (let q = 0; q < buckets[c].length; q++) {
      const mask = buckets[c][q], A = best.get(mask), gm = gainOf.get(mask);
      if ((mask & req) === req) { for (let a = 0; a < N; a++) if (A[a] < doneU - EPS) { doneU = A[a]; done = [mask, a]; } continue; }
      for (let a = 0; a < N; a++) {
        const used = A[a];
        if (used === Infinity) continue;
        const flame = f0 + gm - used, S = srcs(mask, a);
        for (let j = 0; j < n; j++) {
          if (!can(mask, j) || (o.first !== undefined && mask === m0 && j !== o.first)) continue;
          const nx = casOf(mask, j);
          if (ends(nx.mask)) continue;
          let B = null, PV = null;
          for (let k = 0; k < K; k++) {
            const b = 1 + j * K + k;
            let cb = Infinity, sb = a; for (const s of S) { const v = dc(s, b); if (v < cb) { cb = v; sb = s; } }
            if (cb > flame + EPS) continue;
            if (!B) {
              B = arr(nx.mask); PV = prev.get(nx.mask);
              if (!gainOf.has(nx.mask)) gainOf.set(nx.mask, gm + nx.gain);
              if (!seen.has(nx.mask)) { seen.add(nx.mask); buckets[popcount(nx.mask)].push(nx.mask); }
            }
            if (used + cb < B[b] - EPS) { B[b] = used + cb; PV[b] = { mask, a, src: sb, j, k }; }
          }
        }
      }
    }
    if (!done) return null;
    const steps = [];
    for (let [m, a] = done; m !== m0 || a !== 0;) {
      const p = prev.get(m)[a];
      if (!p) break;
      steps.unshift({ to: p.j, src: p.src >= CEN ? p.src - CEN : -1, th: 2 * Math.PI * (p.k + 0.5) / K, gain: casOf(p.mask, p.j).gain });
      m = p.mask; a = p.a;
    }
    // Refine the touch points along this order: each slides round its circle while the flame never runs dry.
    const start = P.pts[0], th = steps.map((s) => s.th);
    const fromOf = (i, t) => (steps[i].src >= 0 ? res[steps[i].src] : i === 0 ? start : touchAt(res[steps[i - 1].to], t[i - 1]));
    const local = (i, t, x) => {
      const p = touchAt(res[steps[i].to], x);
      let c = leg(fromOf(i, t), p, wind).cost;
      if (i + 1 < steps.length && steps[i + 1].src < 0) c += leg(p, touchAt(res[steps[i + 1].to], t[i + 1]), wind).cost;
      return c;
    };
    const feasible = (t) => {
      if (f0 === Infinity) return true;
      let f = f0;
      for (let i = 0; i < steps.length; i++) { const c = leg(fromOf(i, t), touchAt(res[steps[i].to], t[i]), wind).cost; if (c > f + EPS) return false; f += steps[i].gain - c; }
      return true;
    };
    const gr = (Math.sqrt(5) - 1) / 2;
    let span = 2 * Math.PI / K;
    for (let sweep = 0; sweep < (o.sweeps || 6); sweep++) {
      for (let i = 0; i < steps.length; i++) {
        let lo = th[i] - span, hi = th[i] + span;
        let x1 = hi - gr * (hi - lo), x2 = lo + gr * (hi - lo), f1 = local(i, th, x1), f2 = local(i, th, x2);
        for (let it = 0; it < 24; it++) { if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - gr * (hi - lo); f1 = local(i, th, x1); } else { lo = x1; x1 = x2; f1 = f2; x2 = lo + gr * (hi - lo); f2 = local(i, th, x2); } }
        const x = (lo + hi) / 2;
        if (local(i, th, x) < local(i, th, th[i]) - EPS) { const old = th[i]; th[i] = x; if (!feasible(th)) th[i] = old; }
      }
      span *= 0.6;
    }
    let used = 0;
    const out = steps.map((s, i) => { const from = fromOf(i, th), at = touchAt(res[s.to], th[i]), l = leg(from, at, wind); used += l.cost; return { to: s.to, src: s.src, from: { x: from.x, y: from.y }, via: l.via, at }; });
    return { used, steps: out };
  }
  function popcount(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
  // The naive player: always the nearest dark home next (by flame, to the near edge of its circle), never a table.
  function naive(level) {
    const res = level.residents, n = res.length, wind = level.wind || [];
    let mask = 0, f = level.gift ? Infinity : level.F0, used = 0, at = level.start || START;
    const homes = res.reduce((m, r, i) => (r.lost ? m : m | (1 << i)), 0);
    while ((mask & homes) !== homes) {
      let j = -1, c = Infinity, pt = null;
      for (let k = 0; k < n; k++) {
        if ((mask >> k) & 1 || res[k].lost) continue;
        const r = res[k], d = dist(at, r);
        const q = d <= R_IN ? { x: at.x, y: at.y } : { x: r.x + (at.x - r.x) * R_IN / d, y: r.y + (at.y - r.y) * R_IN / d };
        const ck = leg(at, q, wind).cost;
        if (ck < c - EPS) { c = ck; j = k; pt = q; }
      }
      if (c > f + EPS) return { used: used + f, ok: false };
      f -= c; used += c;
      for (const k of cascadeFrom(res, mask, j)) { mask |= 1 << k; f += valueOf(res[k]); }
      at = pt;
    }
    return { used, ok: true };
  }
  // A route played in the rules themselves (100 u/s, straight to each touch point by its bends, a hold for the sad and
  // the lost, picked up again at a table): the flame it really uses, or Infinity if it fails. keep: the Night itself.
  // Where to touch a lit table to pick the flame up from it: its centre, or (when the flame rests within reach of the
  // centre, and a touch there would take the resting flame) the table's far side, still inside its reach.
  function tablePick(tb, pos) {
    const d = dist(tb, pos);
    if (d > TOUCH_R + EPS) return { x: tb.x, y: tb.y };
    const ux = d > EPS ? (tb.x - pos.x) / d : 1, uy = d > EPS ? (tb.y - pos.y) / d : 0;
    return { x: tb.x + ux * (TOUCH_R - 0.5), y: tb.y + uy * (TOUCH_R - 0.5) };
  }
  function walkRoute(level, r, keep) {
    if (!r) return keep ? null : Infinity;
    const n = new Night(level), res = level.residents;
    let t = 0;
    const go = (p) => {
      const a = { ...n.pos }, d = Math.hypot(p.x - a.x, p.y - a.y), k = Math.max(1, Math.ceil(d / 2));
      for (let i = 1; i <= k && n.status === 'play' && n.carrying; i++) { t += d / k / 100; n.drag(a.x + (p.x - a.x) * i / k, a.y + (p.y - a.y) * i / k, t); }
    };
    const settle = () => { for (let g = 0; g < 40 && n.pending.length; g++) { t += CASCADE_DT; n.tick(t); } };
    if (!n.grab(n.pos.x, n.pos.y, 0)) return keep ? null : Infinity;
    for (const s of r.steps) {
      if (n.status !== 'play') break;
      // (a home lit on the way, by passing its circle or by a cascade, is still passed through as planned: the planned
      // line may be the one that keeps clear of the wind)
      if (s.src >= 0) { n.release(); t += 0.1; const p = tablePick(res[s.src], n.pos); if (!n.grab(p.x, p.y, t)) return keep ? null : Infinity; }
      else if (!n.carrying) { t += 0.1; n.grab(n.pos.x, n.pos.y, t); }
      for (const v of s.via) go(v);
      go(s.at);
      const q = res[s.to];
      if ((q.mood === 'sad' || q.lost) && !n.lit(s.to)) { t += HOLD_S + 0.05; n.tick(t); }
      settle();
    }
    settle(); n.tick(t + 1);
    if (keep) return n;
    return n.status === 'won' && r.steps.every((st) => n.lit(st.to)) ? n.used : Infinity; // (the door ended early: not this route)
  }
  // Solve a laid-out door: F0 = the least start flame x F0_MUL (rounded); best = the flame the best route really uses with
  // that F0 (played in the rules, rounded down); bestLost = the same for the best route that also lights the Lost One.
  // polish (a door being kept): the routes are searched again on twice as many touch points, and the better one counts.
  // o.K: fewer touch points (a night searched on the phone, quicker and a little coarser).
  function solve(level, o = {}) {
    const nd = need(level, { K: o.K });
    const F0 = level.gift ? 0 : Math.round(nd * (level.fm || F0_MUL)); // (fm: a level's own, tighter factor; the doors keep F0_MUL)
    const lv = { ...level, F0 };
    const pick = (lost) => {
      let r = route(lv, { lost, K: o.K }), u = walkRoute(lv, r);
      if (o.polish && r) { const r2 = route(lv, { lost, K: 2 * SOLVE_K, sweeps: 8 }), u2 = walkRoute(lv, r2); if (u2 < u) { r = r2; u = u2; } }
      return [r, Math.floor(u)]; // (Infinity when the route can't be played as it stands: the door is refused)
    };
    const [r, bestHome] = pick(false), [all, bestLost] = pick(true);
    // (the Lost One's +2G can open a cheaper order: then the best route without them is no better than the one with)
    const best = Math.min(bestHome, bestLost);
    return { need: nd, F0, best, bestLost, route: r, lostRoute: all, star3: !!all, naive: naive(lv) };
  }
  // The flame star's limit, one whole number for the rules and the result card alike.
  function starLimit(level, lost) {
    const b = lost && Number.isFinite(level.bestLost) ? level.bestLost : level.best;
    return Math.floor((level.s2 || STAR2) * b);
  }
  // The acceptance filter: everyone can be lit with F0, the Lost One too (★3), and the order matters: the naive
  // nearest-first route runs dry or uses more than 1.15 x best. Tutorial doors (the first two, Candle Row, Gift night)
  // teach one thing in a gentle line and are exempt from "the order matters" only.
  function accept(level, s = solve(level, { polish: true })) {
    if (!s.route || !s.star3) return false;
    if (s.F0 !== level.F0 && !level.gift) return false;
    if (s.best !== level.best) return false;
    if (Number.isFinite(level.bestLost) && s.bestLost !== level.bestLost) return false;
    if (level.gentle) return true;
    return !s.naive.ok || s.naive.used > ORDER_MUL * s.best;
  }

  // ---------- The generator ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hashStr = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  // A door's layout from its spec: { n, sad, tables, wind, layout, focus, focusMood, lostKind, lostDepth, gentle, gift }.
  function layoutOf(spec, seed) {
    const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)], rand = (a, b) => a + R() * (b - a);
    const res = [], taken = ROWS.map(() => []);
    const xMin = (row) => (row === 2 ? 120 : 26), xMax = 334;
    const free = (row, x, gap = 38) => x >= xMin(row) && x <= xMax && taken[row].every((u) => Math.abs(u - x) >= gap);
    const put = (row, x, kind, extra = {}) => { taken[row].push(x); res.push({ kind, x: Math.round(x), y: ROWS[row] - 16, row, mood: 'wait', ...extra }); return res[res.length - 1]; };
    const kindFor = () => pick(KINDS);
    const tryPut = (row, x, kind, extra) => { if (!free(row, x)) return null; return put(row, x, kind, extra); };
    const lay = spec.layout || 'scatter';
    let n = spec.n;
    const cluster = (row, cx, k, gap) => { let made = 0; for (let i = 0; i < k * 3 && made < k; i++) { const x = cx + (made - (k - 1) / 2) * gap + rand(-4, 4); if (tryPut(row, x, kindFor())) made++; } return made; };
    if (lay === 'line') { // a gentle line along the front street, then up
      const row = 2; for (let i = 0; i < n; i++) { const x = 140 + i * 70; if (x <= xMax) put(row, x, kindFor()); else put(1, 334 - (x - xMax), kindFor()); }
      n = 0;
    } else if (lay === 'row') { // one long row, close enough for the cascade to run down it (Candle Row)
      let i = 0; for (const row of [2, 1, 0]) for (let x = xMin(row) + 6; x <= xMax && i < n; x += 44, i++) put(row, x, kindFor());
      n -= i;
    } else if (lay === 'street') { // a whole street of 6, then a few elsewhere
      const row = pick([0, 1]); let made = 0; for (let x = 40 + rand(0, 10); x <= xMax && made < 6; x += rand(50, 58)) { put(row, x, kindFor()); made++; }
      n -= made;
    } else if (lay === 'pair' || lay === 'clusters' || lay === 'cluster-far' || lay === 'chain') {
      const groups = lay === 'pair' ? [2] : lay === 'cluster-far' ? [Math.max(2, n - 2)] : lay === 'chain' ? [Math.min(5, n - 2)] : [Math.ceil(n / 2), Math.floor(n / 2)];
      for (const k of groups) { const row = Math.floor(R() * 3); const made = cluster(row, rand(110, 250), k, lay === 'chain' ? 46 : rand(40, 48)); n -= made; }
    }
    for (let guard = 0; n > 0 && guard < 600; guard++) { const row = Math.floor(R() * 3), x = rand(xMin(row), xMax); if (tryPut(row, x, kindFor(), {})) n--; }
    // Moods and tables, then the focus resident
    const street = res.slice();
    const order = street.map((r, i) => i); // a seeded Fisher-Yates shuffle (a random sort comparator differs by engine)
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    let sad = spec.sad || 0, tables = spec.tables || 0;
    for (const i of order) {
      if (tables && !street[i].mood.includes('sad') && i !== 0) { street[i].kind = pick(TABLE_KINDS); street[i].table = true; tables--; continue; }
      if (sad && !street[i].table) { street[i].mood = 'sad'; sad--; }
    }
    if (spec.kinds) spec.kinds.forEach((k, i) => { if (street[i]) street[i].kind = k; }); // (the tutorial's own three)
    if (spec.focus && spec.focus !== 'player' && spec.lostKind !== spec.focus) {
      const want = spec.focusMood || 'wait';
      const cand = street.filter((r) => !r.table && r.mood === want);
      const f = cand.length ? cand[Math.floor(R() * cand.length)] : street.find((r) => !r.table);
      if (f) { f.kind = spec.focus; f.focus = true; }
    }
    if (spec.you) { // "then you": the player's own house, last along the line
      const far = street.reduce((a, b) => (b.row < a.row || (b.row === a.row && b.x > a.x) ? b : a));
      far.kind = 'player'; far.focus = true; far.mood = 'wait'; delete far.table; // (your own house is the night's focus)
    }
    // The Lost One, on the dark hill
    const lostKind = spec.lostKind || pick(KINDS.filter((k) => k !== spec.focus));
    const depth = spec.lostDepth || 'near';
    for (let guard = 0; guard < 200; guard++) {
      const hill = depth === 'deep' ? 0 : Math.floor(R() * 3), x = depth === 'near' ? rand(90, 280) : pick([rand(24, 70), rand(290, 336)]);
      const p = { x: Math.round(x), y: LOST_Y[hill] };
      if (street.some((r) => dist(r, p) < 46)) continue;
      res.push({ kind: lostKind, x: p.x, y: p.y, row: hill, mood: 'wait', lost: true, focus: spec.lostKind === spec.focus && !!spec.focus });
      break;
    }
    // Wind lanes: a column of drifting mist across the streets, crossing short, the way round long
    const wind = [];
    for (let w = 0; w < (spec.wind || 0); w++) {
      for (let guard = 0; guard < 60; guard++) {
        const x = Math.round(rand(110, 270)), wd = Math.round(rand(46, 70)), y0 = pick([200, 236, 340]), y1 = pick([520, 586, 610]);
        const r = { x, y: y0, w: wd, h: y1 - y0 };
        if (wind.some((o) => !(r.x + r.w + 30 < o.x || o.x + o.w + 30 < r.x))) continue;
        if (inRect(START, r) || res.some((q) => inRect(q, { x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28 }))) continue;
        wind.push(r); break;
      }
    }
    // One of each kind on a street where there are kinds enough (two singers side by side read as one): the focus, the
    // tables and your own house keep theirs, the rest move to a kind the street doesn't have yet. No draw is taken, so the
    // layout and the solver's answer are the same as before; only who lives there changes.
    // The focus resident's kind is theirs alone in the door, so the need card's "The washer" points at one house.
    const fk = (res.find((r) => r.focus) || {}).kind;
    for (let row = 0; row < 3; row++) {
      const on = res.filter((r) => !r.lost && r.row === row).sort((a, b) => (b.focus || b.table || b.kind === 'player' ? 1 : 0) - (a.focus || a.table || a.kind === 'player' ? 1 : 0) || a.x - b.x);
      const used = new Set(fk && fk !== 'player' ? [fk] : []);
      for (const r of on) {
        if (used.has(r.kind) && !r.focus && r.kind !== 'player') {
          const pool = r.table ? TABLE_KINDS : KINDS, o = Math.floor(r.x / 7), k = pool.map((q, i) => pool[(i + o) % pool.length]).find((q) => !used.has(q));
          if (k) r.kind = k;
        }
        used.add(r.kind);
      }
    }
    res.forEach((r, i) => { r.id = i; r.b = BUILDING[r.kind]; });
    return { residents: res.map(({ id, kind, b, x, y, row, mood, lost, table, focus }) => ({ id, kind, b, x, y, row, mood, ...(lost ? { lost: true } : {}), ...(table ? { table: true } : {}), ...(focus ? { focus: true } : {}) })),
      wind, start: { ...START } };
  }
  // Each night's twist must change the answer, not just be on the board:
  //  tables: the best route picks the flame up again at a table, and without tables the door costs at least 15 more
  //    (spec.branch: without tables it cannot be won at all: "one branch cannot finish, two can");
  //  wind: the lanes cost the best route at least 15 more than a calm night (a crossing or a detour);
  //  layout 'chain': one touch sets off a cascade of 3 or more;
  //  oneFirst: only one first light can still win;
  //  stable: the focus house (the stable's doorway, or your own) lights last on the best route.
  function twistsOk(spec, lv, sol, K) {
    const r = sol.route, F0 = lv.F0;
    if (!r) return false;
    if (spec.tables) {
      let prev = -1, resumed = false;
      for (const st of r.steps) { if (st.src >= 0 && st.src !== prev) resumed = true; prev = st.to; } // (src: a table picked up from)
      const flat = { ...lv, residents: lv.residents.map(({ table, ...q }) => q) }, rt = route(flat, { f: F0, K });
      if (spec.branch ? !!rt : !resumed || (rt && rt.used < r.used + 15)) return false;
    }
    if (spec.wind && !lv.gift) {
      const calm = route({ ...lv, wind: [] }, { f: F0, K });
      if (calm && r.used < calm.used + 15) return false;
    }
    if (spec.layout === 'chain' && !lv.residents.some((q, j) => !q.lost && cascadeFrom(lv.residents, 0, j).length >= 3)) return false;
    if (spec.oneFirst) {
      let wins = 0;
      lv.residents.forEach((q, j) => { if (!q.lost && q.mood !== 'sad' && route(lv, { first: j, f: F0, K })) wins++; });
      if (wins !== 1) return false;
    }
    if (spec.stable) {
      const fi = lv.residents.findIndex((q) => q.focus && !q.lost), last = r.steps[r.steps.length - 1];
      if (fi < 0 || !last) return false;
      const before = r.steps.slice(0, -1).reduce((m, st) => { for (const k of cascadeFrom(lv.residents, m, st.to)) m |= 1 << k; return m; }, 0);
      if ((before >> fi) & 1) return false;
    }
    return true;
  }
  // A door from its spec and seed: tries seeds in turn until the solver accepts one. Deterministic. fast: searched on the
  // phone (a night past the made-ahead table): fewer touch points and no second, finer search.
  function makeDoor(spec, seed, tries = 400, fast = false) {
    const K = fast ? FAST_K : undefined;
    for (let k = 0; k < tries; k++) {
      const s = (seed + k * 7919) >>> 0, lay = layoutOf(spec, s);
      if (lay.residents.filter((r) => !r.lost).length < Math.min(4, spec.n) || !lay.residents.some((r) => r.lost)) continue;
      if (lay.residents.length > 12) continue;
      if ((spec.wind || 0) > lay.wind.length) continue;
      const base = { ...lay, gift: !!spec.gift, gentle: !!spec.gentle, ...(spec.fm ? { fm: spec.fm } : {}) };
      let sol = solve(base, { K });
      const lv = { ...base, F0: sol.F0, best: sol.best, bestLost: sol.bestLost, ...(spec.remix ? { s2: REMIX_STAR2 } : {}), seed: s };
      if (!(Number.isFinite(sol.best) && Number.isFinite(sol.bestLost) && accept(lv, sol) && (!spec.minNaive || !sol.naive.ok) && twistsOk(spec, lv, sol, K))) continue;
      if (fast) return lv;
      // kept: best and bestLost searched again more finely, so no route a player finds can beat them
      sol = solve(base, { polish: true });
      Object.assign(lv, { best: sol.best, bestLost: sol.bestLost });
      if (accept(lv, sol)) return lv;
    }
    return null;
  }
  // Tonight's Light, after the season: 5 + floor(dayIndex / 4) residents (up to 10), one twist by weekday.
  function tonightSpec(dayIndex, weekday) {
    const n = Math.min(10, 5 + Math.floor(Math.max(0, dayIndex) / 4));
    const tw = ['none', 'wind', 'sad', 'table', 'wind', 'sad', 'table'][weekday % 7];
    return { n, wind: tw === 'wind' ? 1 : 0, sad: tw === 'sad' ? 1 : 0, tables: tw === 'table' ? 1 : 0, layout: ['scatter', 'clusters', 'cluster-far'][dayIndex % 3], lostDepth: dayIndex % 2 ? 'far' : 'near' };
  }
  // row: the night's [day, seed, F0, best, bestLost] made ahead by tools/pass-light-doors.cjs (doors.json "tonight"), so
  // the phone only lays it out; without one (past the table) the night is searched here, as the tool does.
  function tonight(day, dayIndex, row, fast = false) {
    const [y, m, d] = day.split('-').map(Number), wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), spec = tonightSpec(dayIndex, wd);
    const lv = row && row[0] === day ? { ...layoutOf(spec, row[1]), gift: false, gentle: false, F0: row[2], best: row[3], bestLost: row[4], seed: row[1] }
      : makeDoor(spec, hashStr(`tonight:${day}`), 400, fast);
    return lv && { ...lv, key: `t-${day}`, date: day, tonight: true, no: dayIndex + 1, need: NEEDS_TONIGHT[dayIndex % NEEDS_TONIGHT.length], after: AFTER_TONIGHT[dayIndex % AFTER_TONIGHT.length] };
  }

  // ---------- The doors: 1 Dec 2026 to 6 Jan 2027 ----------
  // n: homes on the streets (the Lost One comes on top). The need line shows before play in both modes; the story card
  // (Christmas story mode) and the kindness note show only after a win.
  const SEASON = { from: '2026-12-01', to: '2027-01-06', christmas: '2026-12-25' };
  const DOORS = [
    { d: '2026-12-01', focus: 'grandma', kinds: ['grandma', 'tealady', 'baker'], n: 3, layout: 'line', gentle: true, lostDepth: 'near', need: 'Grandma’s lights went out on the darkest street in town', after: 'Grandma saw the light. She was never alone in the dark again.', story: ['The people who walked in darkness have seen a great light.', 'Isaiah 9:2'], kind: 'A candle loses nothing by lighting another.' },
    { d: '2026-12-02', focus: 'tealady', n: 4, layout: 'pair', gentle: true, need: 'The tea stall has run out of matches', after: 'The tea lady saw the light. Her stall was never dark again.', story: ['The light shines in the darkness, and the darkness hasn’t overcome it.', 'John 1:5'], kind: 'Light spreads when people stand close.' },
    { d: '2026-12-03', focus: 'baker', n: 5, layout: 'cluster-far', minNaive: true, need: 'The baker needs light to start tomorrow’s bread', after: 'The baker saw the light. Her ovens never went cold again.', story: ['You are the light of the world. A city located on a hill can’t be hidden.', 'Matthew 5:14'], kind: 'Light the close ones first, and you can reach the far one.' },
    { d: '2026-12-04', focus: 'washer', n: 6, layout: 'clusters', need: 'The wash house is dark across the hill', after: 'The washer saw the light across the hill. He never felt far away again.', story: ['Mary hurried over the hill country to visit Elizabeth.', 'Luke 1:39-40'], para: true, kind: 'Go the long way to be with someone.' },
    { d: '2026-12-05', focus: 'chef', lostKind: 'chef', n: 5, lostDepth: 'near', need: 'The chef went out for wood and has not come back', after: 'The chef saw the light and found his way home. He was never lost again.', story: ['A woman lights a lamp and searches carefully until she finds what was lost.', 'Luke 15:8'], para: true, kind: 'Keep looking until the lost one is found.' },
    { d: '2026-12-06', focus: 'grandma', n: 5, minNaive: true, oneFirst: true, need: 'Grandma has only two coins for the gas', after: 'Grandma saw the light. She never felt poor again.', story: ['A poor widow gave two small coins: everything she had.', 'Mark 12:42-44'], para: true, kind: 'A small gift can be everything.' },
    { d: '2026-12-07', focus: 'singer', n: 8, layout: 'street', need: 'The singer’s street goes dark before the carols', after: 'The singer saw the light. His street was never silent again.', story: ['The true light that enlightens everyone was coming into the world.', 'John 1:9'], kind: 'One street lit is a song everyone can hear.' },
    { d: '2026-12-08', focus: 'tealady', n: 6, wind: 1, need: 'Wind keeps blowing out the tea lady’s lamp', after: 'The tea lady saw the light. The wind never left her in the dark again.', story: ['The dawn from on high will visit us, to shine on those who sit in darkness.', 'Luke 1:78-79'], kind: 'Move gently, like cupping a candle.' },
    { d: '2026-12-09', focus: 'grandma', n: 6, wind: 1, need: 'Grandma is unwell and alone tonight', after: 'Grandma saw the light. She was never alone again.', story: ['I was sick and you visited me.', 'Matthew 25:36'], kind: 'A visit can be the warmest light.' },
    { d: '2026-12-10', focus: 'gamer', n: 7, wind: 1, layout: 'chain', need: 'The gamer’s friends want to light his street together', after: 'The gamer saw the light. He never played alone again.', story: ['Four people carried their friend to Jesus, and would not give up.', 'Mark 2:3-5'], para: true, kind: 'Friends pass the light along.' },
    { d: '2026-12-11', focus: 'washer', focusMood: 'sad', n: 6, sad: 1, need: 'The washer is sad and everyone hurries past', after: 'The washer saw the light. No one ever hurried past him again.', story: ['A Samaritan saw the hurt man, was moved with compassion, and stopped.', 'Luke 10:33-34'], para: true, kind: 'Stopping for one person is never a detour.' },
    { d: '2026-12-12', focus: 'singer', focusMood: 'sad', n: 6, sad: 1, need: 'The singer sits alone at the top of the hill', after: 'The singer saw the light. He was never left out again.', story: ['Zacchaeus, the one the crowd shunned, was called by name.', 'Luke 19:5-7'], para: true, kind: 'Call the left-out one by name.' },
    { d: '2026-12-13', focus: 'chef', focusMood: 'sad', n: 7, sad: 1, layout: 'clusters', need: 'The light skipped the chef’s door again', after: 'The chef saw the light. His door was never skipped again.', story: ['Being moved with compassion, he stretched out his hand, and touched him.', 'Mark 1:41'], kind: 'Some lights need a hand, not a glow.' },
    { d: '2026-12-14', focus: 'singer', focusMood: 'sad', n: 7, sad: 1, wind: 1, need: 'A new singer moved in at the windy edge of town', after: 'The new singer saw the light. He never felt like a stranger again.', story: ['I was a stranger and you took me in.', 'Matthew 25:35'], kind: 'Welcome the newest neighbour first.' },
    { d: '2026-12-15', focus: 'baker', n: 6, tables: 1, need: 'The baker has five loaves and a whole street to feed', after: 'The baker saw the light. The street never went hungry again.', story: ['There is a boy here who has five barley loaves and two fish.', 'John 6:9'], kind: 'Share a table and the light branches.' },
    { d: '2026-12-16', focus: 'chef', n: 7, tables: 1, branch: true, need: 'The noodle bar wants to feed everyone tonight', after: 'The chef saw the light. His bowls were never empty again.', story: ['They all ate and were filled.', 'Matthew 14:20'], kind: 'There is always enough when we share.' },
    { d: '2026-12-17', focus: 'washer', n: 7, tables: 1, sad: 1, need: 'Some neighbours were never invited to a feast', after: 'The washer saw the light. No one was left uninvited again.', story: ['When you make a feast, ask the poor, the maimed, the lame, or the blind.', 'Luke 14:13'], kind: 'Invite the ones who are never invited.' },
    { d: '2026-12-18', focus: 'gamer', lostKind: 'gamer', n: 7, wind: 1, lostDepth: 'far', need: 'The gamer is coming home late on the windy road', after: 'The gamer saw the light and ran home. He never lost his way again.', story: ['While he was still far off, his father saw him and ran to him.', 'Luke 15:20'], para: true, kind: 'Run to meet whoever is coming home.' },
    { d: '2026-12-19', focus: 'grandma', lostKind: 'grandma', n: 7, lostDepth: 'deep', need: 'Grandma wandered off up the dark hill', after: 'Grandma saw the light. She was never lost again.', story: ['He finds the lost sheep and carries it home on his shoulders, rejoicing.', 'Luke 15:5-6'], para: true, kind: 'Nobody is too far to reach.' },
    { d: '2026-12-20', focus: 'tealady', n: 8, tables: 1, sad: 1, need: 'The tea lady thinks nobody notices her', after: 'The tea lady saw the light. She never felt unseen again.', story: ['He has put down princes from their thrones, and has exalted the lowly.', 'Luke 1:52'], kind: 'Lift up the one who feels small.' },
    { d: '2026-12-21', focus: 'grandma', focusMood: 'sad', n: 8, tables: 1, sad: 1, wind: 1, need: 'Christmas is hard for Grandma this year', after: 'Grandma saw the light. Christmas never felt so dark again.', story: ['At a Blue Christmas service, a candle is lit for everyone who grieves.', 'A Christmas tradition'], para: true, kind: 'Even the darkest night ends in morning.' },
    { d: '2026-12-22', focus: 'washer', n: 8, wind: 2, need: 'The road across the hill is long and dark', after: 'The washer saw the light. The long road never felt so long again.', story: ['Joseph and Mary took the long road up to Bethlehem.', 'Luke 2:4-5'], para: true, kind: 'Every long road is shorter with a light.' },
    { d: '2026-12-23', focus: 'baker', n: 10, sad: 1, need: 'Every door is full; one warm doorway is left', after: 'The baker saw the light. No one was turned away again.', story: ['She laid him in a feeding trough, because there was no room for them in the inn.', 'Luke 2:7'], kind: 'Make room for one more.', stable: true },
    { d: '2026-12-24', focus: 'player', you: true, n: 11, layout: 'row', gentle: true, need: 'Christmas Eve: one candle lights the next', after: 'You saw the light pass down the row. No candle was ever left dark again.', story: ['Shepherds kept watch by night, and the glory of the Lord shone around them.', 'Luke 2:8-9'], para: true, kind: 'One candle lights the next, all down the row.', set: 'candles' },
    { d: '2026-12-25', focus: 'player', you: true, n: 11, gift: true, gentle: true, need: 'Gift night: no limit tonight, just light', after: 'Everyone saw the light. No one was left out again.', story: ['I bring you good news of great joy which will be to all the people.', 'Luke 2:10'], kind: 'Tonight, light everyone just because.', set: 'star', stable: true },
    { d: '2026-12-26', remix: 3 }, { d: '2026-12-27', remix: 8 }, { d: '2026-12-28', remix: 11 }, { d: '2026-12-29', remix: 15 }, { d: '2026-12-30', remix: 18 },
    { d: '2026-12-31', focus: 'singer', n: 11, wind: 1, sad: 1, tables: 1, need: 'Light the road into the New Year', after: 'The singer saw the light. He never feared a new year again.', story: ['His mercies don’t fail. They are new every morning. Great is your faithfulness.', 'Lamentations 3:22-23'], kind: 'Every year begins with one small light.', set: 'newyear' },
    { d: '2027-01-01', remix: 9 }, { d: '2027-01-02', remix: 12 }, { d: '2027-01-03', remix: 16 }, { d: '2027-01-04', remix: 20 }, { d: '2027-01-05', remix: 21 },
    { d: '2027-01-06', focus: 'tealady', n: 8, lostDepth: 'far', need: 'A star goes before you over the town', after: 'The tea lady saw the light. She never lost her way home again.', story: ['When they saw the star, they rejoiced with exceedingly great joy.', 'Matthew 2:10'], kind: 'Your light can show someone the way home.', set: 'epiphany', stable: true },
  ];
  // "Tonight's Light" need lines, after the season (kindness notes only).
  const NEEDS_TONIGHT = ['A whole street is waiting for one small light', 'The hill is dark and the night is long', 'Someone on this street needs a visit tonight', 'Every window here is waiting for you'];
  // Tonight's Light endings ("… saw the light … never … again"), with its need lines.
  const AFTER_TONIGHT = ['The whole street saw the light. It was never dark again.', 'The hill saw the light. The night never felt so long again.', 'Someone saw the light tonight. They were never alone again.', 'Every window saw the light. Not one was ever dark again.'];
  const KIND_TONIGHT = ['A candle loses nothing by lighting another.', 'Nobody is too far to reach.', 'Small lights add up to a bright street.', 'Share your light and it grows.'];
  // A door's spec (a remix takes its night's spec and words with a new seed).
  function specOf(i) {
    const D = DOORS[i];
    if (!D.remix) return { ...D, no: i + 1 };
    const src = DOORS[D.remix - 1];
    return { ...src, d: D.d, remix: D.remix, gentle: !!src.gentle, minNaive: false, no: i + 1 };
  }
  const doorKey = (d) => `d-${d}`;

  // ---------- The levels: 600 in 12 chapters of 50, all year round ----------
  // Each chapter brings in one thing (the glow that spreads, the order, the wind, the sad one, the table, the far hill)
  // and the ones after mix them. Inside a chapter the streets grow (n from lo to hi), and from chapter to chapter the
  // start flame gets tighter (fm: the least start flame x fm, from 1.6 down to 1.3). The last level of a chapter is a
  // whole street. A level's focus is the neighbour of its story (pass-light-stories.js), so the portrait on the need card is
  // the one the story is about: the seven take turns (every seventh level, the same one), never twice in a row.
  // Made ahead by tools/pass-light-levels.cjs into assets/pass-light/levels.json as rows [seed, F0, best, bestLost]: the
  // phone only lays a level out (layoutOf), and tests/pass-light-levels.test.cjs proves each row from the solver again.
  const PER_CHAPTER = 50;
  const CHAPTERS = [
    { id: 'first', name: 'First lights', n: [4, 6], fm: 1.6, lay: ['scatter', 'cluster-far', 'pair', 'scatter'] },
    { id: 'close', name: 'Close together', n: [5, 8], fm: 1.55, lay: ['pair', 'chain', 'clusters', 'chain'] },
    { id: 'order', name: 'The right order', n: [5, 8], fm: 1.5, lay: ['cluster-far', 'clusters', 'scatter'], minNaive: 2, oneFirst: true },
    { id: 'wind', name: 'Windy lanes', n: [5, 8], fm: 1.5, wind: 1, lay: ['scatter', 'clusters', 'cluster-far'] },
    { id: 'stop', name: 'Stop for the one', n: [5, 8], fm: 1.5, sad: 1, sadFocus: true, lay: ['scatter', 'clusters', 'pair'] },
    { id: 'table', name: 'Sharing tables', n: [6, 8], fm: 1.45, tables: 1, branch: true, lay: ['scatter', 'clusters'] },
    { id: 'hill', name: 'The far hill', n: [6, 9], fm: 1.45, wind: 'some', lost: true, lay: ['scatter', 'cluster-far', 'clusters'] },
    { id: 'storm', name: 'Wind and sorrow', n: [6, 9], fm: 1.45, wind: 1, sad: 1, sadFocus: true, lay: ['scatter', 'clusters'] },
    { id: 'feast', name: 'A table for all', n: [7, 9], fm: 1.4, tables: 1, sad: 1, wind: 'some', lay: ['scatter', 'clusters', 'chain'] },
    { id: 'gale', name: 'Two winds', n: [6, 8], fm: 1.4, wind: 2, sad: 'some', lay: ['scatter', 'clusters'] },
    { id: 'gifts', name: 'Every gift', n: [8, 10], fm: 1.35, wind: 1, sad: 1, tables: 1, lay: ['scatter', 'clusters', 'cluster-far'], minNaive: 3 },
    { id: 'town', name: 'The whole town', n: [9, 11], fm: 1.3, wind: 1, sad: 2, tables: 1, lost: true, lay: ['scatter', 'clusters', 'chain'], minNaive: 2 },
  ];
  const LEVELS = CHAPTERS.length * PER_CHAPTER;
  const levelKey = (L) => `l-${L + 1}`;
  // The focus neighbour of level L (0-based): the seven take turns.
  const focusOf = (L) => KINDS[(L * 3) % KINDS.length];
  // A level's spec (L 0-based). loose: the fallback when no seed passes the strictest checks (minNaive, oneFirst, branch
  // dropped; the "order matters" check of accept always stays).
  function levelSpec(L, loose = false) {
    const c = Math.floor(L / PER_CHAPTER), j = L % PER_CHAPTER, C = CHAPTERS[c], last = j === PER_CHAPTER - 1;
    const n = Math.round(C.n[0] + (C.n[1] - C.n[0]) * Math.min(1, j / (PER_CHAPTER - 10)));
    const some = (v, k) => (v === 'some' ? (j % k === k - 1 ? 1 : 0) : v || 0);
    const sp = { L, chapter: c, index: j, focus: focusOf(L), fm: C.fm, n: last ? Math.min(11, n + 1) : n,
      layout: last && c < 9 ? 'street' : C.lay[j % C.lay.length], wind: some(C.wind, 2), sad: some(C.sad, 3), tables: C.tables || 0,
      lostDepth: C.lost ? ['near', 'far', 'deep'][j % 3] : j % 4 === 3 ? 'far' : 'near' };
    if (c === 0 && j < 2) Object.assign(sp, { gentle: true, n: 3 + j, layout: j ? 'pair' : 'line', lostDepth: 'near' }); // (the very first two: one gentle lesson each)
    if (sp.wind === 2) sp.n = Math.min(sp.n, 8); // (two lanes leave room for 8 homes at most)
    if (C.sadFocus && j % 2 && sp.sad) sp.focusMood = 'sad'; // (the one to stop for is the story's own neighbour)
    if (!loose) {
      if (C.minNaive && j % C.minNaive === C.minNaive - 1) sp.minNaive = true;
      if (C.oneFirst && j % 10 === 9) sp.oneFirst = true;
      if (C.branch && j % 10 === 9) sp.branch = true;
    }
    return sp;
  }
  const levelSeed = (L) => hashStr(`level:${L + 1}`);
  // A level to play from its row [seed, F0, best, bestLost] (levels.json).
  function levelOf(L, row) {
    const sp = levelSpec(L);
    return { ...layoutOf(sp, row[0]), gift: false, gentle: !!sp.gentle, fm: sp.fm, F0: row[1], best: row[2], bestLost: row[3], seed: row[0],
      key: levelKey(L), level: L + 1, chapter: sp.chapter, index: sp.index };
  }
  // A layout's fingerprint: where every home and the Lost One stand, who is sad, which are tables, and the wind. Two
  // levels with the same fingerprint are the same puzzle (tests: every level and door is distinct).
  const fingerprint = (lv) => [...lv.residents.map((r) => `${r.x},${r.y},${r.mood[0]}${r.lost ? 'L' : ''}${r.table ? 'T' : ''}`).sort(), ...(lv.wind || []).map((w) => `w${w.x},${w.y},${w.w},${w.h}`)].join('|');

  const api = { Night, W, H, G, ROWS, START, LOST_Y, LIGHT_R, CASCADE_R, CASCADE_DT, HOLD_S, HOLD_MOVE, GUST, LOST_R, TOUCH_R, WIND_MUL, STAR2, F0_MUL, R_IN, ORDER_MUL,
    BUILDING, KINDS, travel, segCost, leg, cascadeFrom, need, route, naive, solve, accept, walkRoute, tablePick, starLimit, twistsOk, REMIX_STAR2, layoutOf, makeDoor, tonight, tonightSpec, rng, hashStr,
    DOORS, SEASON, specOf, doorKey, NEEDS_TONIGHT, KIND_TONIGHT, AFTER_TONIGHT,
    CHAPTERS, PER_CHAPTER, LEVELS, levelSpec, levelSeed, levelOf, levelKey, focusOf, fingerprint };

  // ---------- The flame link (pure: the payload and the lineage) ----------
  // #plf=<base64url JSON>: { v, r root id, rc root country, rd root date, g generation, p sender's flameId, n sender's first
  // name (optional, 12 letters), c sender's country, h the last 4 hands [name, cc, flameId], k skin, d { k door, s stars,
  // u used } }. Never a city, never a full name; names never go to the Realtime Database.
  const ID_RE = /^[a-z0-9]{6,10}$/;
  const CC_RE = /^[a-z]{2}$/;
  // (bidi controls and zero-width characters go too: a name can't turn the sentence round it backwards or be invisible;
  // the cut counts letters as people see them, so a name never ends in half a letter)
  const letters = (s) => { try { if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment); } catch (e) { /* the plain way */ } return [...s]; };
  const clip = (s, n) => letters(String(s || '').replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim().split(' ')[0]).slice(0, n).join('');
  const NAME_MAX = 18; // (as the Wishes name rule)
  function b64e(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return (typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64d(s) {
    let b = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    const bin = typeof atob === 'function' ? atob(b) : Buffer.from(b, 'base64').toString('binary');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
  }
  const HANDS = 4;
  function encodeFlame(me, o = {}) {
    const p = { v: 1, r: me.r, rc: me.rc, rd: me.rd, g: me.g, p: me.id, c: me.cc || '', h: (me.h || []).slice(0, HANDS) };
    const n = clip(o.name, NAME_MAX); if (n) p.n = n;
    if (o.skin) p.k = String(o.skin).slice(0, 12);
    if (o.door) p.d = { k: String(o.door.k).slice(0, 16), s: Math.max(0, Math.min(3, o.door.s | 0)), u: Math.max(0, Math.round(+o.door.u || 0)) };
    return b64e(p);
  }
  // A link's payload read carefully: null for anything that isn't one.
  function decodeFlame(s) {
    let v;
    try { v = b64d(s); } catch (e) { return null; }
    if (!v || typeof v !== 'object' || v.v !== 1 || !ID_RE.test(v.r) || !ID_RE.test(v.p)) return null;
    const g = Math.round(+v.g);
    if (!(g >= 0 && g < 1e6)) return null;
    const cc = (x) => (CC_RE.test(x) ? x : '');
    const hands = (Array.isArray(v.h) ? v.h : []).slice(0, HANDS).filter((x) => Array.isArray(x) && ID_RE.test(x[2])).map((x) => [clip(x[0], NAME_MAX), cc(x[1]), x[2]]);
    const out = { r: v.r, rc: cc(v.rc), rd: /^\d{4}-\d{2}-\d{2}$/.test(v.rd) ? v.rd : '', g, p: v.p, n: clip(v.n, NAME_MAX), c: cc(v.c), h: hands, k: typeof v.k === 'string' ? v.k.slice(0, 12) : '' };
    if (v.d && typeof v.d === 'object' && (/^(d|t)-\d{4}-\d{2}-\d{2}$/.test(v.d.k) || /^l-[1-9]\d{0,2}$/.test(v.d.k))) out.d = { k: v.d.k, s: Math.max(0, Math.min(3, v.d.s | 0)), u: Math.max(0, Math.round(+v.d.u || 0)) };
    return out;
  }
  // Receiving a link: the new hand's identity (the id is made by the caller from the parent and a random part).
  // h: the sender first, then the sender's own last hands, 4 at most (the lineage line and the descendant counters).
  function childOf(link, id, cc) {
    return { id, r: link.r, rc: link.rc, rd: link.rd, g: link.g + 1, p: link.p, cc, h: [[link.n, link.c, link.p], ...link.h].slice(0, HANDS) };
  }
  // The counters one receipt raises, as one multi-path update (server +1s and a write-once marker): never a name.
  // maxGen: the chain's depth as read just before (the chain grows one deeper when this hand is the deepest yet).
  // count (this account's receipts so far, pl/u/<uid>/n): given, the update also carries the account's receipt record
  // pl/u/<uid> = { n: count + 1, p: the parent, r: the chain, cc: the one country raised, h: the ids raised "d" }, which
  // the rules (firebase/pl-rules-phase-b.json) hold every +1 to; without it, the update build 60 (1.16.0) sends.
  const RECEIPT_CAP = 3; // = the cap in the rules' pl/u/$uid/n (tests/pl-rules-emulator.test.cjs checks both files)
  function receiptPaths(me, uid, maxGen, count) {
    const inc = { '.sv': { increment: 1 } }, out = {};
    const ids = [...new Set((me.h || []).slice(0, HANDS).map((h) => h && h[2]).filter((x) => ID_RE.test(x)))];
    out[`pl/once/${uid}/${me.p}`] = true;
    out['pl/w/lit'] = inc;
    if (CC_RE.test(me.cc)) out[`pl/w/cc/${me.cc}`] = inc;
    out[`pl/f/${me.p}/n`] = inc;
    for (const id of ids) out[`pl/f/${id}/d`] = inc;
    out[`pl/r/${me.r}/hands`] = inc;
    if (Number.isFinite(maxGen) && me.g > maxGen) out[`pl/r/${me.r}/maxGen`] = inc;
    if (Number.isFinite(count) && count >= 0) {
      const u = { n: Math.floor(count) + 1, p: me.p, r: me.r };
      if (CC_RE.test(me.cc)) u.cc = me.cc;
      if (ids.length) u.h = ids.join(',');
      out[`pl/u/${uid}`] = u;
    }
    return out;
  }
  // Sends one receipt through req(method, path, body) (a fetch Response; path '' is the root, the caller signs it in):
  // reads the account's receipt count, sends the update with the receipt record, and when the rules refuse it (rules
  // from before pl/u, or a stale count) and this account has no marker for the parent yet, sends it without the record,
  // so no hand is lost whichever rules are live. { ok: this call wrote, sent: the receipt is in (now or before) }.
  // An account at RECEIPT_CAP (the rules' cap on pl/u/<uid>/n; one device sends one receipt) sends only the old update:
  // counted while phase A is live; refused under phase B, it comes back { capped: true } and is not tried again.
  async function deliverReceipt(me, uid, req) {
    let depth = NaN, count = null;
    try { const r = await req('GET', `pl/r/${me.r}/maxGen`); if (r.ok) depth = +((await r.json()) || 0); } catch (e) { /* the depth waits for another hand */ }
    const c = await req('GET', `pl/u/${uid}/n`); // (offline: throws, tried again on the next open)
    if (c.ok) { const v = await c.json(); count = Number.isFinite(+v) && v !== null ? +v : 0; }
    const marked = async () => { try { const r = await req('GET', `pl/once/${uid}/${me.p}`); return r.ok && (await r.json()) === true; } catch (e) { return false; } };
    const send = async (body) => {
      const r = await req('PATCH', '', body);
      if (r.ok) return { ok: true, sent: true };
      return { ok: false, sent: r.status === 401 || r.status === 403 ? await marked() : false, refused: r.status === 401 || r.status === 403 };
    };
    const capped = count !== null && count >= RECEIPT_CAP;
    if (count !== null && !capped) {
      const a = await send(receiptPaths(me, uid, depth, count));
      if (a.ok || a.sent || !a.refused) return { ok: a.ok, sent: a.sent };
    }
    const b = await send(receiptPaths(me, uid, depth));
    return capped && b.refused && !b.sent ? { ok: false, sent: false, capped: true } : { ok: b.ok, sent: b.sent };
  }
  const TITLES = [[1000, 'Star of the Town'], [100, 'Lighthouse'], [10, 'Lantern'], [1, 'Spark']];
  const titleOf = (d) => (TITLES.find(([k]) => d >= k) || [0, ''])[1];
  Object.assign(api, { encodeFlame, decodeFlame, childOf, receiptPaths, deliverReceipt, RECEIPT_CAP, titleOf, ID_RE, HANDS, b64e, b64d, clip, NAME_MAX });

  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.PassLight = api;
  api.back = () => false;
  if (typeof document === 'undefined') return;
  // ---------- The screens ----------
  const $ = (s) => document.querySelector(s);
  const t = (s) => (root.LUTSLang && root.LUTSLang.t ? root.LUTSLang.t(s) : s);
  const tf = (s, ...a) => t(s).replace(/\{(\d+)\}/g, (_, i) => (a[i] === undefined ? '' : String(a[i])));
  const game = () => root.LUTSGame || null;
  const pad2 = (n) => String(n).padStart(2, '0');
  const localDay = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const today = () => (game() ? game().dayKey() : localDay());
  const numFmt = (n) => (root.LUTSCountry ? root.LUTSCountry.num(n) : Number(n).toLocaleString('en-IN'));
  // Rounded down, marked approximate: "800+", "1,200+", "41,000+".
  const approx = (n) => { n = Math.max(0, Math.round(+n || 0)); if (n < 100) return numFmt(n); const u = n < 10000 ? 100 : 1000; return `${numFmt(Math.floor(n / u) * u)}+`; };
  const dayNum = (d) => { const [y, m, dd] = d.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, dd) / 864e5); };
  const MODE = 'pass_light';
  const KEY = 'luts:pl', ID_KEY = 'luts:pl-id', ART = 'assets/pass-light/';
  const HINTS_A_DAY = 1, TOWN = 'tc2026';
  const DB = () => String(root.LUTS_RTDB || 'https://light-up-the-skies-default-rtdb.asia-southeast1.firebasedatabase.app').replace(/\/+$/, '');
  const FB = () => (root.LUTSFirebase && root.LUTSFirebase.on ? root.LUTSFirebase : null);
  const track = (name, p) => { try { if (root.LUTSTrack) root.LUTSTrack(name, p); } catch (e) { /* analytics never breaks play */ } };
  // Countries where the Christmas story is the default; elsewhere (India included) kindness notes, one tap away from it.
  const CHRISTMAS_CC = new Set(['PH', 'US', 'CA', 'MX', 'BR', 'AR', 'CO', 'CL', 'PE', 'GB', 'IE', 'DE', 'NL', 'FR', 'ES', 'IT', 'PT', 'PL', 'RU', 'UA', 'AU', 'NZ', 'NG', 'KE', 'ZA']);
  const cc = () => (root.LUTSCountry ? root.LUTSCountry.code() : 'IN');
  const NAMES = { grandma: 'Grandma', tealady: 'The tea lady', baker: 'The baker', chef: 'The chef', washer: 'The washer', gamer: 'The gamer', singer: 'The singer', player: 'You' };
  // Each building's neon, for its roof shell: house warm white, noodle bar orange, karaoke magenta, arcade cyan, bakery
  // gold, laundromat aqua, tea house jade.
  const NEON = { house: '#fff1d6', noodle: '#ff9a3c', karaoke: '#ff4fa3', arcade: '#3ff0ff', bakery: '#ffd166', laundry: '#5cf2d6', teahouse: '#3fd98a' };
  // The original's palette (style-pack tokens): the three streets' lines are cyan, magenta and amber.
  const PAL = { sky: '#101c44', surface: '#1a2858', ink: '#f2f6ff', accent: '#3ff0ff', danger: '#ff5a3c', success: '#ffb84d', mid: '#ff4fa3', night: '#0b1433', ground: '#24346e' };
  const ROW_COL = [PAL.accent, PAL.mid, PAL.success];
  const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
  // Flame skins: the candle for everyone; four earned (the Diya at 5 doors, 10, 25, the title Lantern; the Diya and the
  // star lantern open from the start in India); Epiphany gold with Premium, and all of them with Premium.
  const SKINS = [
    { id: 'candle', name: 'Candle', core: '#fffbe8', mid: '#ffd36b', edge: '#ff8a2a', glow: '#ffb84d' },
    { id: 'christingle', name: 'Christingle', core: '#fffbe8', mid: '#ffd36b', edge: '#ff5a3c', glow: '#ff8a5a', ribbon: '#e02a3a', doors: 10 },
    { id: 'peace', name: 'Peace Light', core: '#f4fbff', mid: '#bfe6ff', edge: '#5cc0f2', glow: '#7fd0ff', doors: 25 },
    { id: 'lantern', name: 'Star lantern', core: '#fffbe8', mid: '#ffe27a', edge: '#ff4fa3', glow: '#ff9ad0', star: true, title: 10, india: true },
    { id: 'diya', name: 'Diya', core: '#fffbe8', mid: '#ffc861', edge: '#ff7a1a', glow: '#ffa64d', diya: true, doors: 5, india: true },
    { id: 'gold', name: 'Epiphany gold', core: '#fffef0', mid: '#ffe9a0', edge: '#e0a82e', glow: '#ffd700' },
  ];
  const isPremium = () => !!(game() && game().premium());

  // ----- What the phone keeps -----
  function load() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { v = null; }
    if (!v || typeof v !== 'object') v = {};
    for (const k of ['stars', 'used', 'flags']) v[k] = v[k] && typeof v[k] === 'object' ? v[k] : {};
    if (!Number.isFinite(v.hints)) v.hints = HINTS_A_DAY;
    if (v.hintDay !== today()) { v.hints = Math.max(v.hints, HINTS_A_DAY); v.hintDay = today(); }
    if (!Number.isFinite(v.passed)) v.passed = 0;
    if (!Number.isFinite(v.seenD)) v.seenD = 0;
    return v;
  }
  let prog = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) { /* storage full: this visit only */ } };
  root.LUTSLightHints = (n) => { prog.hints += n; save(); }; // a bundle's hints from the gem shop
  // One flame identity per device: { id, r, rc, rd, g, p, cc, h, sent }
  let me = null;
  try { me = JSON.parse(localStorage.getItem(ID_KEY) || 'null'); } catch (e) { me = null; }
  if (me && !api.ID_RE.test(me.id)) me = null;
  const saveMe = () => { try { localStorage.setItem(ID_KEY, JSON.stringify(me)); } catch (e) { /* kept for this visit */ } };
  const storyOn = () => (prog.story === true || prog.story === false ? prog.story : CHRISTMAS_CC.has(cc()));
  const cleared = () => Object.keys(prog.stars).filter((k) => prog.stars[k] > 0).length;
  // (India lights diya from diya and Kerala and Goa hang star lanterns: both are open there from the start)
  const skinOpen = (s) => isPremium() || s.id === 'candle' || (s.india && cc() === 'IN') || (s.doors && cleared() >= s.doors) || (s.title && (prog.seenD || 0) >= s.title);
  const skin = () => { const s = SKINS.find((x) => x.id === prog.skin); return s && skinOpen(s) ? s : SKINS[0]; };

  // ----- The Realtime Database: plain +1 counters (no SDK, the game's anonymous sign-in) -----
  async function dbGet(path) {
    const r = await fetch(`${DB()}/${path}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }
  // One receipt: the write-once marker, the account's receipt record and every +1 in one multi-path update (names
  // never go there). Refused and not sent before: tried again on the next open, so no hand is lost while rules change.
  async function sendReceipt() {
    const f = FB();
    if (!me || me.sent || me.capped || !f) return false;
    try {
      const tok = await f.token(), uid = f.uid();
      if (!uid) return false;
      const req = (method, p, body) => fetch(`${DB()}/${p}.json?auth=${encodeURIComponent(tok)}`, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const r = await api.deliverReceipt(me, uid, req);
      if (r.sent) { me.sent = true; saveMe(); }
      else if (r.capped) { me.capped = true; saveMe(); } // this account's receipts are all in: not tried again
      if (r.ok) { try { me.hand = await dbGet(`pl/r/${me.r}/hands`); saveMe(); } catch (e) { /* the number shows next time */ } }
      return r.ok;
    } catch (e) { return false; } // offline: tried again on the next open
  }
  let sky = null; // { n, d, fresh }
  async function readSky() {
    if (!me) return null;
    try {
      const v = (await dbGet(`pl/f/${me.id}`)) || {};
      const d = Math.max(0, +v.d || 0), n = Math.max(0, +v.n || 0);
      sky = { n, d, fresh: Math.max(0, d - (prog.seenD || 0)) };
      if (sky.fresh || d !== prog.seenD) { const was = api.titleOf(prog.seenD || 0); prog.seenD = d; save(); sky.newTitle = api.titleOf(d) !== was ? api.titleOf(d) : ''; }
      return sky;
    } catch (e) { return null; }
  }

  // ----- The doors -----
  let data = null, loading = null;
  function doors() {
    if (data) return Promise.resolve(data);
    const get = (f) => fetch(`${ART}${f}`).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); });
    if (!loading) loading = Promise.all([get('doors.json'), get('levels.json')]).then(([d, l]) => { d.levels = l.levels; data = d; return d; }).catch((e) => { loading = null; throw e; });
    return loading;
  }
  // A door to play: its layout (doors.json) with its words (DOORS).
  function doorAt(i) {
    const L = data.doors[i], sp = api.specOf(i);
    return { ...L, key: api.doorKey(L.d), date: L.d, no: i + 1, need: sp.need, after: sp.after || '', story: sp.story, para: !!sp.para, kind: sp.kind, set: sp.set || '', stable: !!sp.stable, remix: sp.remix || 0 };
  }
  const inSeason = (d = today()) => d >= api.SEASON.from && d <= api.SEASON.to;
  const doorIndex = (d) => (data ? data.doors.findIndex((x) => x.d === d) : -1);
  // Tonight's door: the season's door of the date, else Tonight's Light from the generator.
  const tonightCache = new Map();
  function tonightDoor(d = today()) {
    const i = doorIndex(d);
    if (i >= 0) return doorAt(i);
    if (!tonightCache.has(d)) {
      const row = data && Array.isArray(data.tonight) ? data.tonight.find((x) => x[0] === d) : null; // (made ahead: the phone only lays it out)
      const lv = api.tonight(d, Math.max(0, dayNum(d) - dayNum(api.SEASON.to) - 1), row, true); // (past the table: the quick search)
      const st = lv && dailyStory(d, (lv.residents.find((r) => r.focus) || lv.residents[0]).kind);
      tonightCache.set(d, lv && { ...lv, kind: api.KIND_TONIGHT[(lv.no - 1) % api.KIND_TONIGHT.length], story: null, set: '', ...(st ? { need: st[0], after: st[1] } : {}) });
    }
    return tonightCache.get(d);
  }
  // ----- The levels: 600 in 12 chapters, open one after another -----
  // A chapter opens with two thirds of the stars of the one before (100 of 150, as Diya Path); inside it, each level
  // opens when the one before is lit. Every level is free. Progress is kept in prog.stars (key l-<n>) with the doors,
  // on the phone and in the Play Games cloud save (cloudsave.js keeps luts:pl).
  const S = () => root.LUTSPassStories || null;
  const UNLOCK = 2 / 3, unlockAt = Math.ceil(api.PER_CHAPTER * 3 * UNLOCK);
  // The kindness notes after a level: the doors' everyday ones and Tonight's Light's (all translated already).
  const NOTES = [...new Set([...api.DOORS.filter((x) => x.kind && !x.set && !x.remix).map((x) => x.kind), ...api.KIND_TONIGHT])];
  const chapterOfL = (L) => Math.floor(L / api.PER_CHAPTER);
  const chapterStars = (c) => { let n = 0; for (let L = c * api.PER_CHAPTER; L < (c + 1) * api.PER_CHAPTER; L++) n += prog.stars[api.levelKey(L)] || 0; return n; };
  const chapterOpen = (c) => c === 0 || chapterStars(c - 1) >= unlockAt;
  const levelOpen = (L) => L >= 0 && L < api.LEVELS && chapterOpen(chapterOfL(L)) && (L % api.PER_CHAPTER === 0 || (prog.stars[api.levelKey(L - 1)] || 0) > 0);
  const levelsLit = () => { let n = 0; for (let L = 0; L < api.LEVELS; L++) if (prog.stars[api.levelKey(L)]) n++; return n; };
  // A level to play: its layout (levels.json, laid out here) with its story and a kindness note.
  function levelAt(L) {
    const rows = data && data.levels;
    if (!rows || !rows[L]) return null;
    const st = S() ? S().forLevel(L) : null;
    return { ...api.levelOf(L, rows[L]), no: L + 1, need: st ? st[0] : '', after: st ? st[1] : '', kind: NOTES[L % NOTES.length], story: null, set: '' };
  }
  // The level to play next: the first one open and not yet lit.
  function firstOpenLevel() {
    for (let L = 0; L < api.LEVELS; L++) if (levelOpen(L) && !prog.stars[api.levelKey(L)]) return levelAt(L);
    return null;
  }
  // The daily's story after the season: one of the levels' stories about the neighbour on its need card, by date.
  function dailyStory(d, kind) {
    const s = S();
    if (!s) return null;
    const mine = []; for (let L = 0; L < api.LEVELS; L++) if (api.focusOf(L) === kind) mine.push(L);
    return mine.length ? s.forLevel(mine[((dayNum(d) % mine.length) + mine.length) % mine.length]) : null;
  }
  const dayAfter = (d) => new Date((dayNum(d) + 1) * 864e5).toISOString().slice(0, 10);
  // Tomorrow's door, the hook: who is waiting tomorrow (its need line), shown once tonight's is lit.
  function tomorrowLine() {
    const lv = data ? tonightDoor(dayAfter(today())) : null;
    return lv && lv.need ? `🕯️ ${tf('Tomorrow · {0}', t(lv.need))}` : '';
  }
  const doorName = (lv) => (lv.level ? tf('Level {0}', lv.level) : lv.tonight ? tf('Tonight’s Light #{0}', lv.no) : lv.remix ? tf('Door {0} · Twelve Days', lv.no) : tf('Door {0}', lv.no));
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const daysTo = (d) => dayNum(d) - dayNum(today());

  // ----- Sound -----
  const BELL = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
  function tone(freq, at, dur, vol, type = 'sine') {
    const a = game() && game().audio();
    if (!a) return;
    const c = a.ctx, t0 = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.out); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const chime = (k) => { const f = BELL[Math.min(k, BELL.length - 1)]; tone(f, 0, 1.1, 0.2); tone(f * 2, 0.01, 0.6, 0.06); };
  const double = () => { tone(659.25, 0, 0.9, 0.18); tone(987.77, 0.14, 1.2, 0.2); };
  const hush = () => tone(196, 0, 0.6, 0.08, 'triangle');
  const boom = (size, x) => { const g = game(); if (g && g.sounds) try { g.sounds.burst(size, (x / W) * 2 - 1, 0); } catch (e) { /* none */ } };
  const lift = (x) => { const g = game(); if (g && g.sounds) try { g.sounds.lift((x / W) * 2 - 1, 0.6, false); } catch (e) { /* none */ } };

  // ----- The DOM -----
  const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  let el = null;
  function build() {
    const s = document.createElement('section');
    s.className = 'pl'; s.id = 'passLight'; s.hidden = true;
    s.setAttribute('aria-label', t('Pass the Light'));
    s.innerHTML = `
      <div class="pl-heaven" id="plHeaven" role="status" hidden>
        <i class="pl-rays" aria-hidden="true"></i>
        <span class="pl-hv-falls" aria-hidden="true">${'<i></i>'.repeat(16)}</span>
        <b class="pl-heaven-line">${t('Heaven is celebrating you')}</b>
      </div>
      <div class="pl-screen pl-intro" id="plIntro" hidden>
        <canvas class="pl-hand" id="plHand" aria-hidden="true"></canvas>
        <div class="pl-intro-text">
          <p class="pl-lineage" id="plLineage"></p>
          <p class="pl-chain-line" id="plChainLine"></p>
          <p class="pl-dare" id="plIntroDare" hidden></p>
          <button class="btn primary pl-receive" id="plReceive" type="button"></button>
          <details class="pl-paste" id="plPaste"><summary>${t('Got a light link? Paste it here')}</summary>
            <div class="pl-paste-row"><input id="plPasteIn" type="url" inputmode="url" autocomplete="off" placeholder="${t('Paste your light link')}"><button class="btn ghost" id="plPasteGo" type="button">${t('Join')}</button></div>
            <button class="pl-linkbtn" id="plClip" type="button">${t('Paste from the clipboard')}</button>
          </details>
        </div>
      </div>
      <div class="pl-screen pl-doors" id="plDoors" hidden>
        <header class="diya-top">
          <button class="diya-icon" id="plHome" type="button" aria-label="${t('Home')}">${ICON_BACK}</button>
          <h2 class="diya-title">${t('Pass the Light')}</h2>
          <button class="diya-icon pl-help" id="plHelp" type="button" aria-label="${t('How to play')}">?</button>
          <span class="diya-gems" aria-label="${t('Gems')}">💎 <b data-gems></b></span>
        </header>
        <div class="diya-scroll pl-scroll">
          <div class="pl-sky" id="plSkyBox"><canvas id="plSky" aria-hidden="true"></canvas><div class="pl-sky-text"><b id="plTitle"></b><small id="plSkyLine"></small></div></div>
          <p class="pl-world" id="plWorld" hidden></p>
          <button class="pl-tonight" id="plTonight" type="button"><b id="plTonightName"></b><small id="plTonightNote"></small><span id="plTonightGo">▶</span></button>
          <p class="pl-tomorrow" id="plTomorrow" hidden></p>
          <p class="pl-count" id="plCountdown"></p>
          <button class="pl-tonight pl-cont" id="plContinue" type="button"><b id="plContName"></b><small id="plContNote"></small><span>▶</span></button>
          <div class="pl-acts">
            <button class="btn primary" id="plPassBtn" type="button">${t('Pass the light')}</button>
            <button class="btn ghost" id="plDedBtn" type="button">${t('Light a candle for someone')}</button>
          </div>
          <h3 class="pl-sec">${t('Levels')}</h3>
          <div id="plLevels"></div>
          <h3 class="pl-sec">${t('Advent doors')}</h3>
          <div id="plChapters"></div>
          <div class="pl-settings">
            <div class="diya-style-row"><b>${t('After each door')}</b><span id="plStoryPick"></span></div>
            <div class="diya-style-row"><b>${t('Flame')}</b><span id="plSkinPick"></span></div>
            <button class="btn ghost pl-howto" id="plHowTo" type="button">${t('How to play')}</button>
          </div>
        </div>
      </div>
      <div class="pl-screen pl-play" id="plPlay" hidden>
        <div class="pl-stage" id="plStage"><canvas id="plCanvas"></canvas></div>
        <header class="diya-top pl-top">
          <button class="diya-icon" id="plBack" type="button" aria-label="${t('Doors')}">${ICON_BACK}</button>
          <h2 class="diya-title" id="plName"></h2>
          <button class="diya-icon pl-hintbtn" id="plHint" type="button" aria-label="${t('Hint')}"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg><em id="plHints"></em></button>
          <button class="diya-icon" id="plRestart" type="button" aria-label="${t('Restart')}"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.6"/><path d="M4 3.5v5.1h5.1"/></svg></button>
        </header>
        <div class="pl-hud">
          <button class="pl-panel pl-flamep" id="plFlame" type="button" aria-label="${t('Flame')}"><i class="pl-candle" aria-hidden="true"><i class="pl-wax" id="plWax"><i class="pl-wick"></i></i></i><span><b id="plFlameN"></b><small>${t('Flame')}</small></span></button>
          <div class="pl-panel pl-homesp"><small>${t('Homes lit')}</small><b id="plHomes"></b><i class="pl-bar"><i id="plHomesBar"></i></i></div>
        </div>
        <div class="pl-need" id="plNeed"><img id="plFace" alt="" width="64" height="72"><div><b id="plWho"></b><span id="plNeedLine"></span><small id="plDare" hidden></small></div></div>
        <p class="pl-coach" id="plCoach" aria-live="polite"></p>
        <button class="pl-out" id="plOut" type="button" hidden><b id="plOutLine"></b><small>${t('Try again')} ↺</small></button>
        <div class="pl-tut" id="plTut" hidden role="status" aria-live="polite"><p id="plTutLine"></p><button class="pl-tut-btn" id="plTutBtn" type="button"></button></div>
      </div>
      <div class="pl-over pl-story" id="plStory" hidden>
        <div class="pl-story-box">
          <p class="pl-story-after" id="plStoryAfter" hidden></p>
          <p class="pl-story-kicker" id="plStoryKicker"></p>
          <p class="pl-story-line" id="plStoryLine"></p>
          <p class="pl-story-ref" id="plStoryRef"></p>
          <button class="btn primary" id="plStoryGo" type="button">${t('Continue')}</button>
        </div>
      </div>
      <div class="diya-result pl-result" id="plResult" hidden>
        <div class="diya-result-box">
          <button class="icon-btn diya-res-close" id="plResClose" type="button" aria-label="${t('Close')}">${ICON_X}</button>
          <p class="diya-kicker" id="plResKicker"></p>
          <h2 id="plResTitle"></h2>
          <p class="diya-res-stars" id="plResStars" aria-hidden="true"></p>
          <p class="diya-res-line" id="plResLine"></p>
          <ul class="pl-res-stars" id="plResWhy"></ul>
          <p class="diya-res-line" id="plResStreak"></p>
          <p class="diya-res-line pl-soon" id="plResSoon" hidden></p>
          <div class="diya-res-actions">
            <button class="btn primary" id="plNext" type="button">${t('Next door')}</button>
            <button class="btn primary pl-nys" id="plNewYear" type="button" hidden>${t('On to the New Year sky')}</button>
            <button class="btn primary" id="plResPass" type="button">${t('Pass the light')}</button>
            <div class="diya-res-share">
              <button class="btn ghost" id="plShare" type="button">${t('Share')}</button>
              <button class="btn ghost" id="plShareVideo" type="button">${t('Share video')}</button>
            </div>
            <button class="btn ghost" id="plDedicate" type="button">${t('Light a candle for someone')}</button>
            <div class="diya-res-share">
              <button class="btn ghost" id="plAgain" type="button">${t('Play again')}</button>
              <button class="btn ghost" id="plToDoors" type="button">${t('Doors')}</button>
            </div>
          </div>
        </div>
      </div>
      <div class="diya-result pl-pass" id="plPass" hidden>
        <div class="diya-result-box">
          <button class="icon-btn diya-res-close" id="plPassX" type="button" aria-label="${t('Close')}">${ICON_X}</button>
          <h2 id="plPassTitle"></h2>
          <p class="diya-res-line" id="plPassLine"></p>
          <p class="pl-slots" id="plSlots" aria-hidden="true"></p>
          <label class="pl-field"><span id="plNameLabel">${t('Your first name (optional)')}</span><input id="plNameIn" maxlength="40" autocomplete="given-name"></label>
          <label class="pl-field" id="plDedRow" hidden><span>${t('Tonight I light a candle for')}</span><input id="plDedIn" maxlength="24" placeholder="${t('a name')}"></label>
          <div class="diya-res-actions"><button class="btn primary" id="plPassGo" type="button">${t('Pass the light')}</button></div>
          <p class="pl-fine">${t('Your name stays on your phone and in your link. Sharing pays no gems.')}</p>
        </div>
      </div>
      <div class="diya-hintbox" id="plHintBox" hidden>
        <div class="diya-result-box">
          <button class="icon-btn diya-res-close" id="plHintX" type="button" aria-label="${t('Close')}">${ICON_X}</button>
          <h2>${t('Out of hints')}</h2>
          <p class="diya-res-line">${t('A free hint comes back every day.')}</p>
          <div class="diya-res-actions">
            <button class="btn primary diya-gem-hint" id="plHintGems" type="button"></button>
            <button class="diya-upsell" id="plHintPremium" type="button"><span aria-hidden="true">👑</span>${t('Unlimited hints with Premium')}</button>
            <button class="btn ghost" id="plHintClose" type="button">${t('Not now')}</button>
          </div>
        </div>
      </div>`;
    document.body.append(s);
    el = { root: s, heaven: $('#plHeaven'), intro: $('#plIntro'), doors: $('#plDoors'), play: $('#plPlay'), canvas: $('#plCanvas'), stage: $('#plStage'), result: $('#plResult'),
      story: $('#plStory'), pass: $('#plPass'), hintBox: $('#plHintBox'), out: $('#plOut'), tut: $('#plTut') };
    $('#plHome').addEventListener('click', close);
    $('#plBack').addEventListener('click', () => showDoors());
    $('#plRestart').addEventListener('click', restart);
    $('#plFlame').addEventListener('click', () => { if (night && night.status === 'out') restart(); });
    el.out.addEventListener('click', restart);
    $('#plHint').addEventListener('click', useHint);
    $('#plTutBtn').addEventListener('click', () => { if (tut && tut.step !== 'done') skipTut(); else hideTip(); });
    const howTo = () => { prog.tut = { done: false, tips: {} }; save(); if (data) play(inSeason() ? doorAt(0) : levelAt(0)); };
    $('#plHowTo').addEventListener('click', howTo);
    $('#plHelp').addEventListener('click', howTo);
    $('#plTonight').addEventListener('click', () => { const lv = tonightDoor(); if (lv) play(lv); });
    $('#plContinue').addEventListener('click', () => { const lv = firstOpenLevel(); if (lv) play(lv); });
    $('#plReceive').addEventListener('click', receive);
    $('#plPasteGo').addEventListener('click', () => pasted($('#plPasteIn').value));
    $('#plClip').addEventListener('click', async () => { try { const v = await navigator.clipboard.readText(); $('#plPasteIn').value = v || ''; pasted(v); } catch (e) { toast(t('Paste the link into the box')); } });
    $('#plPassBtn').addEventListener('click', () => openPass(false));
    $('#plDedBtn').addEventListener('click', () => openPass(true));
    $('#plResPass').addEventListener('click', () => openPass(false));
    $('#plDedicate').addEventListener('click', () => openPass(true));
    $('#plPassX').addEventListener('click', closePass);
    $('#plPassGo').addEventListener('click', passGo);
    $('#plNext').addEventListener('click', () => { const nx = nextDoor() || darkDoor(); if (nx) play(nx); else showDoors(); });
    $('#plAgain').addEventListener('click', () => play(current));
    $('#plToDoors').addEventListener('click', () => showDoors());
    $('#plResClose').addEventListener('click', () => { el.result.hidden = true; });
    $('#plShare').addEventListener('click', shareGrid);
    $('#plShareVideo').addEventListener('click', shareVideo);
    $('#plNewYear').addEventListener('click', () => { const g = game(); close(); if (!g || !g.newYearSky || !g.newYearSky()) toast(t('The New Year sky opens on 18 Dec')); });
    $('#plStoryGo').addEventListener('click', () => { el.story.hidden = true; showResult(); });
    el.story.addEventListener('click', (e) => { if (e.target === el.story) { el.story.hidden = true; showResult(); } });
    $('#plHintClose').addEventListener('click', () => { el.hintBox.hidden = true; });
    $('#plHintX').addEventListener('click', () => { el.hintBox.hidden = true; });
    $('#plHintGems').addEventListener('click', () => { const g = game(); el.hintBox.hidden = true; if (!g || !g.buyHint()) return; prog.hints += 1; save(); useHint(); });
    $('#plHintPremium').addEventListener('click', () => { el.hintBox.hidden = true; if (game()) game().openPremium({ hints: true }); });
    // A tap never carries through: a card that has just opened under the finger (the story card after the finale is
    // skipped, the result after Continue, the pass card after Pass the light) ignores taps for its first 450 ms.
    // (the result waits longer: Next door sits where Continue was, and a quick second tap would skip the stars and the pass)
    for (const box of [el.story, el.result, el.pass]) box.addEventListener('click', (e) => { if (performance.now() - (+box.dataset.at || 0) < (box === el.result ? 750 : 450)) { e.stopPropagation(); e.preventDefault(); } }, true);
    const cv = el.canvas;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    $('#plHand').addEventListener('click', receive);
    if (root.ResizeObserver) new ResizeObserver(() => { if (!el.play.hidden) layout(); }).observe(el.stage);
    else root.addEventListener('resize', () => { if (!el.play.hidden) layout(); });
  }
  const toast = (s) => { const g = game(); if (g) g.toast(s); };
  const showOnly = (screen) => { for (const k of ['intro', 'doors', 'play']) el[k].hidden = el[k] !== screen; el.result.hidden = true; el.story.hidden = true; el.pass.hidden = true; el.hintBox.hidden = true; endTut(); };

  // ----- The first screen: one candle in a hand. From a link, its lineage; else the Town Candle. -----
  let incoming = null; // a link being received: the decoded payload, and its kind ('flame' | 'beat')
  // A friend's light not yet received waits for this visit (Back on its screen doesn't lose it): shown again next open.
  const PENDING = 'luts:pl-pending';
  const keepPending = () => { try { if (incoming && !me) sessionStorage.setItem(PENDING, JSON.stringify(incoming)); } catch (e) { /* this visit only */ } };
  function pendingLink() {
    if (incoming || me) return;
    try { const v = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); if (v && v.link && api.ID_RE.test(v.link.p)) incoming = v; } catch (e) { /* none */ }
  }
  function lineageLine(link, hands) {
    const who = (n, c) => { const place = c && root.LUTSCountry ? root.LUTSCountry.localName(c.toUpperCase()) : ''; const nm = n || t('a friend'); return place ? `${nm} (${place})` : nm; };
    const parts = [who(link.n, link.c), ...link.h.slice(0, 2).map((h) => who(h[0], h[1]))];
    const chain = parts[0] + parts.slice(1).map((p) => `, ${tf('from {0}', p)}`).join('') + (link.h.length > 2 ? '…' : '');
    const since = link.rd ? new Date(`${link.rd}T12:00:00`).toLocaleDateString(document.documentElement.lang || 'en', { day: 'numeric', month: 'short' }) : '';
    return hands ? `${chain} · ${since ? tf('{0} hands have carried it since {1}', approx(hands), since) : tf('{0} hands have carried it', approx(hands))}` : chain;
  }
  async function showIntro() {
    showOnly(el.intro);
    el.root.classList.add('pl-dark');
    const box = $('#plLineage'), btn = $('#plReceive'), dare = $('#plIntroDare');
    $('#plPaste').hidden = !!me || !!incoming;
    dare.hidden = true;
    const chainLine = $('#plChainLine');
    chainLine.textContent = '';
    if (incoming) {
      const L = incoming.link;
      box.textContent = tf('{0} passed you this light.', lineageLine({ ...L, h: [] }));
      btn.textContent = me ? t('Carry it on') : t('Receive the light');
      if (L.d) { dare.hidden = false; dare.textContent = tf('{0} used {1} flame on {2}. Can you light everyone with less?', L.n || t('A friend'), L.d.u, doorLabel(L.d.k)); }
      chips(chainLine, L);
      dbGet(`pl/r/${L.r}/hands`).then((n) => { if (incoming && incoming.link === L && n) chips(chainLine, L, n); }).catch(() => {});
    } else {
      box.textContent = t('This is the Town Candle. Tap the wick to take its light.');
      btn.textContent = t('Receive the light');
      dbGet(`pl/r/${TOWN}/hands`).then((n) => { if (!incoming && !el.intro.hidden) box.textContent = tf('This is the Town Candle. You are hand #{0} of this season’s light.', numFmt((+n || 0) + 1)); }).catch(() => {});
    }
    startHand();
  }
  // The lineage as a short chain of flame chips, oldest first: "🕯️ Maria (Philippines) → 🕯️ Tom → 🕯️ You", and the count.
  function chips(box, link, hands) {
    box.textContent = '';
    const place = (c) => (c && root.LUTSCountry ? root.LUTSCountry.localName(c.toUpperCase()) : '');
    const people = [...link.h.slice(0, 2).reverse().map((h) => [h[0], h[1]]), [link.n, link.c]];
    if (link.h.length > 2) { const m = document.createElement('span'); m.className = 'pl-more'; m.textContent = '…'; box.append(m); }
    people.forEach(([n, c]) => {
      const b = document.createElement('span'); b.className = 'pl-chip';
      b.textContent = `🕯️ ${n || t('a friend')}${place(c) ? ` (${place(c)})` : ''}`;
      box.append(b, Object.assign(document.createElement('i'), { className: 'pl-arrow', textContent: '→' }));
    });
    const you = document.createElement('span'); you.className = 'pl-chip you'; you.textContent = `🕯️ ${t('You')}`; box.append(you);
    if (hands) { const since = link.rd ? new Date(`${link.rd}T12:00:00`).toLocaleDateString(document.documentElement.lang || 'en', { day: 'numeric', month: 'short' }) : ''; const c = document.createElement('small'); c.textContent = since ? tf('{0} hands have carried it since {1}', approx(hands), since) : tf('{0} hands have carried it', approx(hands)); box.append(c); }
  }
  const doorLabel = (k) => { const m = /^(d|t)-(\d{4}-\d{2}-\d{2})$/.exec(k); if (!m) return ''; if (m[1] === 't') return t('Tonight’s Light'); const i = data ? doorIndex(m[2]) : -1; return i >= 0 ? tf('Door {0}', i + 1) : m[2]; };
  // The hand and the candle, drawn in code over the player's portrait: the wick waits for a tap.
  let handRaf = 0, handLit = 0;
  function startHand() {
    const cv = $('#plHand'), g = cv.getContext('2d');
    const draw = (now) => {
      if (el.root.hidden || el.intro.hidden) { handRaf = 0; return; }
      handRaf = requestAnimationFrame(draw);
      const r = cv.getBoundingClientRect(), d = Math.min(2, root.devicePixelRatio || 1);
      if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height);
      const im = img('c-player-wait'), h = Math.min(r.height * 0.86, r.width * 1.1), iw = h * 252 / 300, left = r.width / 2 - iw / 2, top = r.height - h;
      if (im) g.drawImage(im, left, top, iw, h);
      // her candle, held upright in the fist of her raised hand (the portrait's fist is at 79 % across, 72 % down)
      const fx = left + iw * 0.76, base = top + h * 0.7, len = h * 0.17, fy = base - len, cw = Math.max(5, h * 0.035);
      g.save(); g.globalCompositeOperation = 'lighter';
      const pool = g.createRadialGradient(fx, fy, 4, fx, fy, h * 0.55), k = 0.8 + 0.2 * Math.sin(now / 700);
      pool.addColorStop(0, `rgba(255,184,77,${(handLit ? 0.4 : 0.22) * k})`); pool.addColorStop(1, 'rgba(255,184,77,0)');
      g.fillStyle = pool; g.fillRect(0, 0, r.width, r.height); g.restore();
      const wax = (x, y, w, l, rot) => { g.save(); g.translate(x, y); g.rotate(rot); const wg = g.createLinearGradient(-w / 2, 0, w / 2, 0); wg.addColorStop(0, '#e9d8b4'); wg.addColorStop(0.4, '#fffaf0'); wg.addColorStop(1, '#d9c69e'); g.fillStyle = wg; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.lineTo(w / 2, l); g.lineTo(-w / 2, l); g.closePath(); g.fill(); g.strokeStyle = '#2a2a2a'; g.lineWidth = Math.max(1.5, w * 0.22); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -w * 0.9); g.stroke(); g.restore(); };
      wax(fx, fy, cw, len, 0);
      // the light being handed over: the sender's (or the Town Candle's) candle, already burning, tilted in from the
      // right until its flame touches her wick; once she has the light it draws back
      const reach = handLit ? Math.max(0, 1 - (now - handLit) / 700) : 0.6 + 0.4 * Math.sin(now / 900), tilt = -0.5, fr = Math.max(11, h * 0.05);
      const tipX = fx + cw * 0.6 + (1 - reach) * h * 0.12, tipY = fy - cw * 1.6 - (1 - reach) * h * 0.05;
      const d0 = cw * 0.9, bx = tipX - d0 * Math.sin(tilt), by = tipY + d0 * Math.cos(tilt);
      wax(bx, by, cw * 1.1, len * 0.95, tilt);
      drawFlame(g, tipX, tipY, fr, now, SKINS[0]);
      if (handLit) drawFlame(g, fx, fy - cw * 0.9, fr * (0.5 + 0.5 * Math.min(1, (now - handLit) / 600)), now, skin());
      else { // her wick waits, dark, in a soft halo with a tap ring
        const a = 0.25 + 0.2 * Math.sin(now / 300), wy = fy - cw * 0.9, halo = g.createRadialGradient(fx, wy, 1, fx, wy, fr * 1.6);
        halo.addColorStop(0, `rgba(255,210,120,${a})`); halo.addColorStop(1, 'rgba(255,210,120,0)');
        g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = halo; g.beginPath(); g.arc(fx, wy, fr * 1.6, 0, Math.PI * 2); g.fill(); g.restore();
        g.save(); g.strokeStyle = `rgba(255,226,168,${0.35 + a})`; g.lineWidth = 2; g.beginPath(); g.arc(fx, wy, fr * (1.1 + 0.25 * ((now % 1400) / 1400)), 0, Math.PI * 2); g.stroke(); g.restore();
      }
    };
    if (!handRaf) handRaf = requestAnimationFrame(draw);
  }
  // Tap the wick: the flame is yours (chime and a pulse), you join the chain, and the first door opens.
  async function receive() {
    if (handLit && performance.now() - handLit < 900) return;
    handLit = performance.now();
    chime(4); if (game()) game().buzz([20, 40, 30]);
    const inc = incoming;
    incoming = null;
    if (!me) {
      const L = inc ? inc.link : { r: TOWN, rc: '', rd: api.SEASON.from, g: 0, p: TOWN, n: '', c: '', h: [] };
      const id = (api.hashStr(`${L.p}:${Math.random()}:${Date.now()}`).toString(36) + Math.floor(Math.random() * 1e9).toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 8).padEnd(8, '0');
      me = { ...api.childOf(L, id, cc().toLowerCase()), sent: false, at: today() };
      try { sessionStorage.removeItem(PENDING); } catch (e) { /* none kept */ }
      if (!inc) me.h = []; // the Town Candle is the root: no hands above it
      saveMe();
      sendReceipt();
    }
    track('pl_receive', { kind: inc ? inc.kind : 'town', gen: me.g });
    await new Promise((r) => setTimeout(r, 700));
    const dk = inc && inc.link.d && inc.link.d.k, i = dk && dk.startsWith('d-') ? doorIndex(dk.slice(2)) : -1;
    if (i >= 0 && data.doors[i].d <= today()) { dare = { n: inc.link.n, u: inc.link.d.u, key: dk }; play(doorAt(i)); }
    else if (dk && dk.startsWith('l-') && data && data.levels[+dk.slice(2) - 1]) { dare = { n: inc.link.n, u: inc.link.d.u, key: dk }; play(levelAt(+dk.slice(2) - 1)); } // (a friend's level plays even before it opens here)
    else if (dk && dk.startsWith('t-')) { const lv = tonightDoor(dk.slice(2)); if (lv) { dare = { n: inc.link.n, u: inc.link.d.u, key: dk }; play(lv); } else showDoors(); }
    else if (!cleared() && data) play(inSeason() ? doorAt(0) : levelAt(0)); // the carry-home: door 1 in the Advent season, else level 1
    else showDoors();
  }
  // A link's names pass the same rule as the name box (else they show as "a friend" and are never carried on).
  function cleanNames(link) {
    const W2 = root.LUTSWishes, bad = (n) => !!(n && W2 && W2.nameProblem && W2.nameProblem(n));
    if (bad(link.n)) link.n = '';
    link.h = link.h.map((h) => (bad(h[0]) ? ['', h[1], h[2]] : h));
    return link;
  }
  function pasted(v) {
    const m = /[#&](plf|plvs)=([A-Za-z0-9_-]+)/.exec(String(v || ''));
    const link = m && api.decodeFlame(m[2]) && cleanNames(api.decodeFlame(m[2]));
    if (!link) { toast(t('That doesn’t look like a light link')); return; }
    incoming = { link, kind: 'flame' }; keepPending(); showIntro();
  }

  // ----- The Advent doors -----
  function showDoors() {
    cancelFinale(); stopHint();
    if (!me) { showIntro(); return; }
    el.root.classList.remove('pl-dark');
    showOnly(el.doors);
    night = null; dare = null;
    const tn = tonightDoor(), d = today();
    $('#plTonightName').textContent = tn ? (tn.tonight ? tf('Tonight’s Light #{0}', tn.no) : tf('Tonight’s door: {0}', tn.no)) : t('Tonight’s door');
    const st = tn ? prog.stars[tn.key] || 0 : 0, streak = game() && game().dailyStreak ? game().dailyStreak() : 0;
    $('#plTonightNote').textContent = st ? `${starText(st)} · ${t('come back tomorrow')}` : streak ? `🔥 ${tf('{0}-day streak', streak)}` : t('A new door every night');
    $('#plTonight').classList.toggle('done', !!st);
    const tm = st ? tomorrowLine() : '';
    $('#plTomorrow').textContent = tm; $('#plTomorrow').hidden = !tm;
    const nx = firstOpenLevel(), lit = levelsLit();
    $('#plContName').textContent = nx ? `${tf('Level {0}', nx.level)} · ${t(api.CHAPTERS[nx.chapter].name)}` : t('Every level is lit');
    $('#plContNote').textContent = nx ? tf('{0} of {1} levels lit', numFmt(lit), numFmt(api.LEVELS)) : t('Thank you for every light you gave');
    $('#plContinue').disabled = !nx;
    const xmas = daysTo(api.SEASON.christmas);
    $('#plCountdown').textContent = xmas > 0 ? tf('{0} nights to Christmas', xmas) : xmas === 0 ? t('Christmas night: every door is open') : inSeason(d) ? t('The Twelve Days: every door stays open') : t('Every door stays open to play again');
    renderLevels(); renderChapters(); renderPicks(); paintSkyBox(); renderWorld();
    readSky().then(() => { if (!el.doors.hidden) paintSkyBox(true); });
    for (const x of el.root.querySelectorAll('[data-gems]')) x.textContent = game() ? numFmt(game().gems()) : '';
  }
  // The levels' chapters fold, as Diya Path's: only the chosen one shows its trail (at first the player's own chapter,
  // scrolled to the next level). A closed chapter says how many more stars open it.
  let shownLevels = null; // null: the player's own chapter; -1: all folded
  function renderLevels(scrollToNext = false) {
    const box = $('#plLevels'), Trail = root.LUTSTrail;
    box.innerHTML = '';
    if (shownLevels === null) { const nx = firstOpenLevel(); shownLevels = nx ? nx.chapter : api.CHAPTERS.length - 1; }
    let next = null;
    api.CHAPTERS.forEach((C, c) => {
      const open = chapterOpen(c), shown = c === shownLevels, from = c * api.PER_CHAPTER, sec = document.createElement('section');
      sec.className = `diya-chapter pl-lchapter${open ? '' : ' locked'}${shown ? ' shown' : ''}`;
      const head = document.createElement('button');
      head.type = 'button'; head.className = 'diya-chapter-head'; head.setAttribute('aria-expanded', String(shown && open));
      head.innerHTML = '<b></b><small></small><span></span><i aria-hidden="true"></i>';
      head.querySelector('b').textContent = `${c + 1}. ${t(C.name)}`;
      head.querySelector('small').textContent = tf('Levels {0}–{1}', from + 1, from + api.PER_CHAPTER);
      head.querySelector('span').textContent = `★ ${chapterStars(c)}/${api.PER_CHAPTER * 3}`;
      head.addEventListener('click', () => { shownLevels = shown ? -1 : c; renderLevels(!shown); });
      sec.append(head);
      if (!open) {
        const p = document.createElement('p'); p.className = 'diya-lock';
        p.textContent = `🔒 ${tf('Collect {0} more stars in {1} to open', unlockAt - chapterStars(c - 1), t(api.CHAPTERS[c - 1].name))}`;
        sec.append(p);
      }
      box.append(sec);
      if (!shown || !open) return;
      const grid = Trail ? Trail.grid(api.PER_CHAPTER, `${ART}bg-tall.webp`) : document.createElement('div');
      grid.classList.add('pl-levels');
      if (!Trail) grid.className = 'pl-grid pl-levels';
      grid.style.setProperty('--hue', `${c * 30}deg`);
      for (let j = 0; j < api.PER_CHAPTER; j++) {
        const L = from + j, st = prog.stars[api.levelKey(L)] || 0, can = levelOpen(L), b = document.createElement('button');
        b.type = 'button'; b.className = `diya-level pl-level${st ? ' won' : ''}${st === 3 ? ' gold' : ''}`;
        b.innerHTML = '<b></b><small></small>';
        b.querySelector('b').textContent = String(L + 1);
        b.querySelector('small').textContent = can ? starText(st) : '🔒';
        b.setAttribute('aria-label', tf('Level {0}', L + 1));
        if (can) b.addEventListener('click', () => play(levelAt(L)));
        else { b.setAttribute('aria-disabled', 'true'); b.classList.add('shut'); b.addEventListener('click', () => toast(tf('Light level {0} to open this one', L))); }
        if (can && !st && !next) { next = b; b.classList.add('next'); }
        if (Trail) Trail.place(grid, b, j);
        grid.append(b);
      }
      sec.append(grid);
    });
    if (scrollToNext && next) requestAnimationFrame(() => next.scrollIntoView({ block: 'center' }));
    if (Trail) Trail.pan(el.doors.querySelector('.diya-scroll'));
  }
  const CHAPTER_NAMES = ['First lights', 'The whole street', 'Stop for the one', 'The long road', 'Christmas', 'A new light'];
  const CHAPTER_OF = [6, 12, 18, 24, 30, 37]; // the last door of each
  function renderChapters() {
    const box = $('#plChapters'), d = today();
    box.innerHTML = '';
    let from = 0, next = null;
    CHAPTER_OF.forEach((to, ci) => {
      const sec = document.createElement('section');
      sec.className = 'pl-chapter';
      const h = document.createElement('h3'); h.textContent = t(CHAPTER_NAMES[ci]);
      const grid = document.createElement('div'); grid.className = 'pl-grid';
      for (let i = from; i < Math.min(to, data.doors.length); i++) {
        const L = data.doors[i], key = api.doorKey(L.d), st = prog.stars[key] || 0, open = L.d <= d, isToday = L.d === d;
        const b = document.createElement('button');
        b.type = 'button'; b.className = `pl-door${st ? ' won' : ''}${isToday ? ' today' : ''}${open ? '' : ' shut'}`;
        const dt = new Date(`${L.d}T12:00:00`);
        b.innerHTML = '<b></b><small></small><i></i>';
        b.querySelector('b').textContent = String(i + 1);
        b.querySelector('small').textContent = dt.toLocaleDateString(document.documentElement.lang || 'en', { day: 'numeric', month: 'short' });
        b.querySelector('i').textContent = open ? (st ? starText(st) : '▶') : tf('in {0} d', daysTo(L.d));
        b.setAttribute('aria-label', tf('Door {0}', i + 1));
        if (open) b.addEventListener('click', () => play(doorAt(i)));
        else { b.setAttribute('aria-disabled', 'true'); b.addEventListener('click', () => toast(tf('Door {0} opens in {1} days', i + 1, daysTo(L.d)))); }
        if (isToday && !st) next = b;
        grid.append(b);
      }
      sec.append(h, grid); box.append(sec); from = to;
    });
    // (no scroll to tonight's door: the screen opens at its top, Tonight's door and Continue, above the level map)
  }
  function renderPicks() {
    const sp = $('#plStoryPick'); sp.innerHTML = '';
    for (const [v, name] of [[false, 'Kindness notes'], [true, 'Christmas story']]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = `chip${storyOn() === v ? ' active' : ''}`; b.textContent = t(name);
      b.setAttribute('aria-pressed', String(storyOn() === v));
      b.addEventListener('click', () => { prog.story = v; save(); renderPicks(); });
      sp.append(b);
    }
    const kp = $('#plSkinPick'); kp.innerHTML = '';
    for (const s of SKINS) {
      const open = skinOpen(s), b = document.createElement('button');
      b.type = 'button'; b.className = `chip${skin().id === s.id ? ' active' : ''}${open ? '' : ' premium-only'}`;
      b.textContent = t(s.name) + (open ? '' : s.doors ? ` · ${tf('{0} doors', s.doors)}` : s.title ? ` · ${t('Lantern')}` : ' 👑');
      b.addEventListener('click', () => { if (!open) { if (!s.doors && !s.title && game()) game().openPremium({ styles: true }); else toast(s.doors ? tf('Clear {0} doors to light this flame', s.doors) : t('Reach the title Lantern to light this flame')); return; } prog.skin = s.id; save(); renderPicks(); });
      kp.append(b);
    }
  }
  // Your sky: a fixed star for every hand your light reached; new ones arrive as star shells.
  let skyRaf = 0;
  function paintSkyBox(fresh) {
    const d = sky ? sky.d : prog.seenD || 0, title = api.titleOf(d);
    $('#plTitle').textContent = title ? t(title) : t('Your sky');
    $('#plSkyLine').textContent = sky && sky.fresh && fresh ? tf('{0} new hands carried your light while you were away', sky.fresh)
      : d ? tf('{0} hands carried your light', approx(d)) : me && me.hand ? tf('You are hand #{0}', numFmt(me.hand)) : t('Pass your light on and your sky fills with stars');
    if (sky && sky.newTitle && fresh) toast(tf('New title: {0}', t(sky.newTitle)));
    const cv = $('#plSky'), g = cv.getContext('2d'), arrivals = fresh && sky ? Math.min(12, sky.fresh) : 0, t0 = performance.now();
    cancelAnimationFrame(skyRaf);
    const draw = (now) => {
      const r = cv.getBoundingClientRect(), k = Math.min(2, root.devicePixelRatio || 1);
      if (!r.width) return;
      if (cv.width !== Math.round(r.width * k) || cv.height !== Math.round(r.height * k)) { cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, r.width, r.height);
      const n = Math.min(240, d), R = api.rng(api.hashStr(me ? me.id : 'sky'));
      for (let i = 0; i < n; i++) { const x = R() * r.width, y = R() * r.height, tw = 0.6 + 0.4 * Math.sin(now / 500 + i); g.fillStyle = `rgba(255,236,190,${0.55 * tw})`; g.beginPath(); g.arc(x, y, i < 10 ? 1.6 : 1, 0, Math.PI * 2); g.fill(); }
      const age = (now - t0) / 1000;
      for (let i = 0; i < arrivals; i++) {
        const a = age - i * 0.35; if (a < 0 || a > 2) continue;
        const x = r.width * (0.15 + 0.7 * ((i * 0.618) % 1)), y = r.height * 0.45;
        for (let j = 0; j < 5; j++) { const an = -Math.PI / 2 + j * (Math.PI * 2 / 5), rr = Math.min(1, a * 1.6) * 22; g.strokeStyle = `rgba(255,226,150,${1 - a / 2})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); g.stroke(); }
      }
      if (age < arrivals * 0.35 + 2.2) skyRaf = requestAnimationFrame(draw); else skyRaf = 0;
    };
    skyRaf = requestAnimationFrame(draw);
    if (arrivals && fresh) for (let i = 0; i < arrivals; i++) setTimeout(() => boom(0.4, W / 2), i * 350);
  }
  // The world strip: the countries the light has reached ("India 41,2xx · Philippines 18,9xx").
  async function renderWorld() {
    const p = $('#plWorld');
    try {
      const v = await dbGet('pl/w');
      const top = Object.entries((v && v.cc) || {}).filter(([k, n]) => /^[a-z]{2}$/.test(k) && n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
      if (!top.length) return;
      const name = (c) => (root.LUTSCountry ? root.LUTSCountry.localName(c.toUpperCase()) : c.toUpperCase());
      p.textContent = `🌍 ${top.map(([c, n]) => `${name(c)} ${approx(n)}`).join(' · ')}${v.lit ? ` · ${tf('{0} lights passed in all', approx(v.lit))}` : ''}`;
      p.hidden = false;
    } catch (e) { /* offline: no strip */ }
  }
  // The nearest open door not yet lit (going back from today), for "one more door" after tonight's.
  function darkDoor() {
    if (!data) return null;
    const d = today();
    for (let i = data.doors.length - 1; i >= 0; i--) {
      const L = data.doors[i];
      if (L.d > d || prog.stars[api.doorKey(L.d)] || (current && current.key === api.doorKey(L.d))) continue;
      return doorAt(i);
    }
    return null;
  }
  function nextDoor() {
    if (current && current.level) return levelOpen(current.level) ? levelAt(current.level) : null; // (level is 1-based: the next one's index)
    if (!current || current.tonight) return null;
    const i = doorIndex(current.date);
    if (i < 0 || i + 1 >= data.doors.length) return null;
    return data.doors[i + 1].d <= today() ? doorAt(i + 1) : null;
  }

  // ----- Playing a door -----
  let night = null, current = null, dare = null, t0 = 0, raf = 0, finished = false, award = null;
  let tape = [], replay = null, vcap = null; // the door as played, the share video's replay of it and its story captions (below shareVideo)
  const nowS = () => (performance.now() - t0) / 1000;
  // An event's own time on the same clock (a phone's coalesced moves each keep theirs: the wind measures real speed)
  let lastEvS = 0;
  const evS = (e) => { const v = Math.max(lastEvS, ((e && e.timeStamp > 0 ? e.timeStamp : performance.now()) - t0) / 1000); lastEvS = v; return v; };
  function play(lv) {
    if (!lv) return;
    cancelFinale(); stopHint();
    current = lv; night = new api.Night(lv); finished = false; award = null;
    t0 = performance.now(); lastEvS = 0;
    litAt = {}; spanAt = {}; fx = []; shells = []; chainLabels = []; outAt = 0; lastCoach = ''; meterRun = null; hudKey = '';
    tape = []; replay = null; vcap = null;
    if (dare && dare.key !== lv.key) dare = null;
    if (root.LUTSTrack) { root.LUTSTrack.screen('pass_light'); root.LUTSTrack.level(MODE, lv.tonight ? 'tonight' : lv.key); }
    el.root.classList.remove('pl-dark', 'showing');
    showOnly(el.play);
    el.out.hidden = true;
    $('#plName').textContent = doorName(lv);
    const focus = lv.residents.find((r) => r.focus) || lv.residents[0];
    const face = focus.kind === 'player' ? 'player' : focus.kind;
    $('#plFace').src = `${ART}c-${face}-wait.webp`; // (sad or waiting, never angry: Pass the Light has no angry faces)
    $('#plFace').style.setProperty('--bld', `url("${ART}b-${api.BUILDING[face] || 'house'}.webp")`);
    $('#plWho').textContent = t(NAMES[face] || 'Grandma');
    $('#plNeedLine').textContent = t(lv.need || '');
    $('#plDare').hidden = !dare;
    if (dare) $('#plDare').textContent = tf('{0} used {1}. Can you light everyone with less?', dare.n || t('A friend'), dare.u);
    coach(firstCoach(lv));
    layout();
    startTut(lv);
    hud();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function firstCoach(lv) {
    if (lv.gift) return t('Gift night: no limit tonight, just light');
    if (lv.residents.some((r) => r.table)) return t('A lit table holds the same flame: lift, then carry on from it');
    if (lv.residents.some((r) => r.mood === 'sad')) return t('The sad one lights only if you stop: hold still beside them');
    if (lv.wind && lv.wind.length) return t('Move gently, like cupping a candle');
    if (lv.no === 1 && !lv.tonight) return t('Touch the flame and drag it to each door. Every light you give makes it bigger.');
    return t('Touch the flame and drag. Someone is hidden on the hill.');
  }
  let lastCoach = '';
  const coach = (s) => { if (replay || s === lastCoach) return; lastCoach = s; $('#plCoach').textContent = s; };
  function restart() {
    if (!current) return;
    play(current);
  }
  let hudKey = '', meterRun = null; // { from, t }: the flame number climbing after a light (+60 shows as +60)
  function meterTick(now) {
    if (!meterRun || !night) return;
    const to = Number.isFinite(night.f) ? Math.round(night.f) : null, k = still() ? 1 : Math.min(1, (now - meterRun.t) / 600);
    if (to === null) { meterRun = null; return; }
    $('#plFlameN').textContent = String(Math.round(meterRun.from + (to - meterRun.from) * k));
    if (k >= 1) meterRun = null;
  }
  function hud() {
    if (!night) return;
    const f = night.f, F = Number.isFinite(f) ? Math.round(f) : '∞', lit = night.litCount(), n = night.homes();
    const key = `${F}|${lit}|${prog.hints}|${isPremium()}`;
    if (key === hudKey) return;
    hudKey = key;
    if (!meterRun) $('#plFlameN').textContent = String(F);
    const full = Math.max(current.F0 || 1, night.level.best || 1) * 0.8;
    $('#plWax').style.height = `${Number.isFinite(f) ? Math.max(4, Math.min(100, (f / full) * 100)) : 100}%`;
    $('#plFlame').classList.toggle('low', Number.isFinite(f) && f < 40);
    $('#plHomes').textContent = `${lit} / ${n}`;
    $('#plHomesBar').style.width = `${(lit / Math.max(1, n)) * 100}%`;
    $('#plHints').textContent = isPremium() ? '∞' : prog.hints > 0 ? String(prog.hints) : `💎${game() ? game().hintCost() : 10}`;
  }

  // ----- The first-time tutorial and the one-time tips -----
  // The first door ever played teaches itself, wordless first: the town dims but for the flame and the first home, a
  // ghost hand presses on the flame and drags it along the solver's route to that home, again and again until the player
  // touches the flame. The first light pops +60 on the flame meter ("Giving light makes your flame grow"); then the meter
  // drains in sight ("Light every home. Every step uses a little flame.") and after the next home the tutorial fades.
  // Skip ends it; "How to play" on the doors screen plays it again. Each mechanic's tip shows once, the first time it
  // appears on any door: a small card and a pulsing ring on the thing it explains, pausing nothing.
  const TIPS = { cascade: 'Close homes catch the light together', sad: 'The sad one lights only if you stop: hold still beside them', wind: 'Move gently, like cupping a candle',
    table: 'A lit table holds the same flame: lift, then carry on from it', lost: 'Someone is hidden. Go near the hill to find them',
    out: 'Still waiting. Try another order: the flame grows with every light.', lift: 'Lifted? Touch the flame where it rests to carry on' };
  const still = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let tut = null, tipNow = null, tipTimer = 0, tipQueue = [], tipsOff = false;
  const tutState = () => { if (!prog.tut || typeof prog.tut !== 'object') prog.tut = { done: cleared() > 0, tips: {} }; if (!prog.tut.tips || typeof prog.tut.tips !== 'object') prog.tut.tips = {}; return prog.tut; };
  function tutCard(text, btn, kind) {
    if (tut) { clearTimeout(tut.missTimer); tut.line = ''; }
    $('#plTutLine').textContent = text;
    $('#plTutBtn').textContent = btn;
    el.tut.dataset.kind = kind;
    el.tut.hidden = false;
    el.play.classList.add('pl-tutoring');
    placeTut();
  }
  // Portrait: the card goes where it covers no home, the flame, the route to the first home or the thing a tip is about
  // (just under the panels if it can, else lower down, in a gap between the streets). Landscape: its own column (CSS).
  function placeTut() {
    const c = el.tut;
    c.classList.remove('pl-placed'); c.style.top = '';
    if (c.hidden || !L.portrait || !night) return;
    const pr = el.play.getBoundingClientRect(), cr = el.canvas.getBoundingClientRect(), b = c.getBoundingClientRect();
    if (!b.height || !pr.height) return;
    const X = (x) => cr.left - pr.left + L.ox + x * L.s, Y = (y) => cr.top - pr.top + L.oy + y * L.s;
    const keep = night.res.filter((r) => !r.lost).map((r) => ({ t: Y(ROWS_[r.row] - 56), b: Y(ROWS_[r.row] + 10), l: X(r.x - 27), r: X(r.x + 33) }));
    const ring = (p, rad) => ({ t: Y(p.y - rad), b: Y(p.y + rad), l: X(p.x - rad), r: X(p.x + rad) });
    keep.push(ring(night.pos, 34));
    if (tut && tut.path) for (const p of tut.path) keep.push(ring(p, 10));
    if (tipNow && tipNow.at) keep.push(tipNow.at.wide ? { t: Y(tipNow.at.y - 30), b: Y(tipNow.at.y + 30), l: X(W * 0.08), r: X(W * 0.92) } : ring(tipNow.at, 34));
    const top0 = b.top - pr.top, left = b.left - pr.left, h = b.height, w = b.width, bottom = pr.height - 8;
    const hits = (y) => keep.some((q) => q.b > y && q.t < y + h && q.r > left && q.l < left + w);
    if (!hits(top0)) return;
    for (let y = top0 + 6; y + h <= bottom; y += 6) if (!hits(y)) { c.classList.add('pl-placed'); c.style.top = `${Math.round(y)}px`; return; }
  }
  function startTut(lv) {
    clearTimeout(tipTimer); tipNow = null; tipQueue = []; tut = null; tipsOff = false;
    el.tut.hidden = true; el.play.classList.remove('pl-tutoring', 'pl-tut-on');
    $('#plFlame').classList.remove('pl-tut-hi');
    const st = tutState();
    if (!st.done) {
      const r = api.route(lv, { K: 8, sweeps: 3 }), s0 = r && r.steps[0];
      if (s0) {
        tut = { step: 'drag', to: s0.to, path: [s0.from, ...s0.via, s0.at], t: performance.now(), held: false, lights: 0 };
        el.play.classList.add('pl-tut-on');
        tutCard(t('Drag the flame to a dark window'), t('Skip'), 'tut');
        track('tutorial_start', { mode: MODE });
        return;
      }
    }
    doorTips(lv);
  }
  // A door's own mechanics, introduced the first time they appear (after the tutorial).
  function doorTips(lv) {
    const sad = lv.residents.find((q) => q.mood === 'sad' && !q.lost), lost = lv.residents.find((q) => q.lost);
    if (sad) tip('sad', sad);
    if (lv.wind && lv.wind.length) { const w = lv.wind[0]; tip('wind', { x: w.x + w.w / 2, y: w.y + Math.min(w.h / 2, 120) }); }
    if (lost && !lv.gift) tip('lost', { x: W / 2, y: lost.y, wide: true });
  }
  function tutLit(e, r) {
    if (replay || !tut || tut.step === 'done' || e.type !== 'light') return;
    tut.lights++;
    if (tut.step === 'drag' || tut.step === 'carry') {
      tut.step = 'grow';
      tutCard(t('Giving light makes your flame grow'), t('Skip'), 'tut');
      const fl = $('#plFlame'); fl.classList.add('pl-tut-hi');
      const pop = document.createElement('i'); pop.className = 'pl-pop'; pop.textContent = `+${e.gain}`; fl.append(pop); setTimeout(() => pop.remove(), 1600);
      clearTimeout(tut.timer);
      tut.timer = setTimeout(() => { if (!tut || tut.step !== 'grow') return; tut.step = 'drain'; tut.lights = 0; tutCard(t('Light every home. Every step uses a little flame.'), t('Skip'), 'tut'); }, 2200);
    } else if (tut.step === 'drain' && tut.lights >= 1) {
      clearTimeout(tut.timer);
      tut.timer = setTimeout(() => { if (tut && tut.step === 'drain') doneTut(); }, 1800);
      tut.step = 'fading';
    }
  }
  function endTut() { if (tut) clearTimeout(tut.timer); tut = null; clearTimeout(tipTimer); tipNow = null; tipQueue = []; if (!el) return; el.tut.hidden = true; el.play.classList.remove('pl-tutoring', 'pl-tut-on'); const fl = $('#plFlame'); if (fl) fl.classList.remove('pl-tut-hi'); }
  function doneTut() {
    if (!tut) return;
    const st = tutState(); st.done = true; save();
    track('tutorial_done', { mode: MODE });
    clearTimeout(tut.timer); tut = null;
    el.tut.hidden = true; el.play.classList.remove('pl-tutoring', 'pl-tut-on'); $('#plFlame').classList.remove('pl-tut-hi');
    hud();
    if (current && !finished) doorTips(current);
    if (!tipNow && tipQueue.length) { const n = tipQueue.shift(); tip(n.kind, n.at); }
  }
  function skipTut() {
    if (!tut) return;
    const st = tutState(); st.done = true; save();
    track('tutorial_skip', { mode: MODE, step: tut.step });
    clearTimeout(tut.timer); tut = null;
    el.tut.hidden = true; el.play.classList.remove('pl-tutoring', 'pl-tut-on'); $('#plFlame').classList.remove('pl-tut-hi');
    hud();
    // (no tip card straight after Skip, on this door: a second card where Skip was would be dismissed unread. The tips
    // wait for the next door; none is marked seen.)
    tipQueue = []; tipsOff = true;
  }
  function tip(kind, at) {
    if (replay) return;
    const st = tutState();
    if (st.tips[kind] || finished || !night || tipsOff) return;
    if (tipNow && tipNow.kind === kind) return;
    if ((tut && kind !== 'lift' && kind !== 'out') || tipNow) { if (!tipQueue.some((q) => q.kind === kind)) tipQueue.push({ kind, at }); return; }
    st.tips[kind] = 1; save();
    tipNow = { kind, at: { x: at.x, y: at.y, wide: !!at.wide }, t: performance.now() };
    if (!tut) tutCard(t(TIPS[kind]), t('Got it'), 'tip');
    else { tipNow.over = $('#plTutLine').textContent; $('#plTutLine').textContent = t(TIPS[kind]); } // (said in the tutorial's own card)
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => hideTip(), 5000);
  }
  function hideTip(all) {
    clearTimeout(tipTimer);
    const was = tipNow; tipNow = null;
    if (all) tipQueue = [];
    if (tut) { if (was && was.over) $('#plTutLine').textContent = was.over; return; }
    if (el) { el.tut.hidden = true; el.play.classList.remove('pl-tutoring'); }
    const next = tipQueue.shift();
    if (next && night && !finished) setTimeout(() => tip(next.kind, next.at), 400);
  }
  // On the canvas (world units): the dimmed town with the flame and the first home left bright, the pulsing flame, the
  // ghost hand, the soft guide line; a tip's pulsing ring.
  function drawTut(g, now) {
    if (tipNow && tipNow.at) {
      const a = tipNow.at, k = still() ? 0.6 : 0.5 + 0.5 * Math.sin((now - tipNow.t) / 260), rr = a.wide ? 60 : 26;
      g.save(); g.strokeStyle = `rgba(255,226,168,${0.5 + 0.4 * k})`; g.lineWidth = 2.5; g.setLineDash(a.wide ? [6, 6] : []);
      g.beginPath(); if (a.wide) g.ellipse(a.x, a.y, W * 0.42, 26, 0, 0, Math.PI * 2); else g.arc(a.x, a.y, rr + 6 * k, 0, Math.PI * 2); g.stroke(); g.restore();
    }
    if (!tut || !night || night.status !== 'play') return;
    const target = night.res[tut.to], home = { x: target.x, y: ROWS_[target.row] - BH * 0.55 }, f = night.pos, early = tut.step === 'drag' || tut.step === 'carry';
    if (early && !night.lit(tut.to)) {
      // the dim: everything but the flame and the first home
      g.save(); g.fillStyle = 'rgba(4,6,20,0.55)'; g.beginPath();
      g.rect(L.left - 10, (L.top || 0) - 10, L.right - L.left + 20, H - (L.top || 0) + 20);
      g.moveTo(f.x + 44, f.y); g.arc(f.x, f.y, 44, 0, Math.PI * 2, true);
      g.moveTo(home.x + 46, home.y + 8); g.arc(home.x, home.y + 8, 46, 0, Math.PI * 2, true);
      g.fill('evenodd'); g.restore();
      // the soft guide line along the route to the first home (from where the flame is now)
      const pts = [f, ...tut.path.slice(1)];
      g.save(); g.setLineDash([5, 7]); g.lineDashOffset = still() ? 0 : -now / 40; g.strokeStyle = 'rgba(255,226,168,.75)'; g.lineWidth = 2.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); g.stroke(); g.restore();
      // the flame pulses
      const k = still() ? 0.5 : 0.5 + 0.5 * Math.sin(now / 220);
      g.save(); g.strokeStyle = `rgba(255,214,140,${0.45 + 0.45 * k})`; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, 26 + 6 * k, 0, Math.PI * 2); g.stroke(); g.restore();
      if (!night.carrying) ghostHand(g, now, pts);
    }
  }
  // A ghost hand drawn in code: presses on the flame, drags it along the route to the first home, lifts, and again.
  function ghostHand(g, now, pts) {
    const segs = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); segs.push(d); total += d; }
    const T = 2600, u = still() ? 0 : ((now - tut.t) % T) / T;
    let press = 1, along = 0, fade = 1;
    if (u < 0.18) { press = 1 - (u / 0.18) * 0.25; along = 0; } else if (u < 0.82) { press = 0.75; along = (u - 0.18) / 0.64; } else { press = 0.75 + ((u - 0.82) / 0.18) * 0.25; along = 1; fade = 1 - (u - 0.82) / 0.18; }
    let d = along * total, p = pts[0];
    for (let i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) { const k = segs[i] ? Math.min(1, d / segs[i]) : 1; p = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k }; break; } d -= segs[i]; }
    g.save(); g.translate(p.x, p.y); const sc = (1 / Math.max(0.6, L.s)) * press; g.scale(sc, sc); g.globalAlpha = 0.92 * fade;
    if (u > 0.12 && u < 0.86) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke(); } // the press
    // the hand: a pointing finger down to the touch point, the palm and knuckles above and to the right
    g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(30,30,60,.55)'; g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-5, 2); g.lineTo(-5, 22); g.quadraticCurveTo(-12, 26, -12, 34); g.lineTo(-10, 46); g.quadraticCurveTo(-2, 56, 12, 54);
    g.quadraticCurveTo(22, 52, 24, 40); g.lineTo(24, 26); g.quadraticCurveTo(24, 21, 19, 21); g.quadraticCurveTo(17, 17, 12, 18); g.quadraticCurveTo(10, 14, 5, 15);
    g.lineTo(5, 2); g.quadraticCurveTo(5, -4, 0, -4); g.quadraticCurveTo(-5, -4, -5, 2); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // ----- Input -----
  let rect = null;
  const toWorld = (e) => { const r = rect || el.canvas.getBoundingClientRect(); return { x: (e.clientX - r.left - L.ox) / L.s, y: (e.clientY - r.top - L.oy) / L.s }; };
  function onDown(e) {
    if (replay) return; // (the share video's replay plays on its own)
    if (finaleTimer) { skipFinale(); return; }
    if (finished) { if (el.result.hidden && el.story.hidden) el.result.hidden = false; return; }
    if (!night) return;
    if (game()) game().resume();
    rect = el.canvas.getBoundingClientRect();
    const p = toWorld(e);
    if (night.status === 'out') { if (Math.hypot(p.x - night.pos.x, p.y - night.pos.y) < 60) restart(); return; }
    if (!night.grab(p.x, p.y, evS(e))) {
      if (tut && !tipNow) { // the tutorial: the ghost hand starts again from the flame, and the card says where to touch
        tut.t = performance.now(); tut.missAt = tut.t;
        const line = $('#plTutLine'), was = tut.line || line.textContent;
        tut.line = was; line.textContent = t('Touch the flame to carry it');
        el.tut.classList.remove('pl-nudge'); void el.tut.offsetWidth; el.tut.classList.add('pl-nudge');
        clearTimeout(tut.missTimer); tut.missTimer = setTimeout(() => { if (tut && tut.line) { if (!tipNow) line.textContent = tut.line; tut.line = ''; } }, 1800);
        return;
      }
      if (!night.tables().length) coach(t('Touch the flame to carry it'));
      else coach(t('Touch the flame, or a lit table, to carry on'));
      return;
    }
    stopHint();
    if (tut) tut.held = true;
    el.canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    drain();
  }
  function onMove(e) {
    if (replay || !night || !night.carrying) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) { const p = toWorld(ev); night.drag(p.x, p.y, evS(ev)); }
    drain();
  }
  function onUp() {
    rect = null;
    if (replay || !night || !night.carrying) return;
    night.release();
    if (tut) tut.held = false;
    drain();
    // lifted mid-route (not at a win, not out of flame): the first time, say how to carry on
    if (night && night.status === 'play' && night.used > 1) tip('lift', night.pos);
  }

  // ----- What happened: sound, light, labels -----
  let litAt = {}, spanAt = {}, chainLabels = [], outAt = 0, lightN = 0;
  function drain() {
    if (!night) return;
    for (const e of night.take()) {
      const r = e.i !== undefined ? night.res[e.i] : null, now = performance.now();
      if (!replay && e.type !== 'win' && e.type !== 'out') tape.push(e);
      if (e.type === 'light') {
        litAt[e.i] = now;
        if (Number.isFinite(night.f)) { const shownNow = +$('#plFlameN').textContent; meterRun = { from: meterRun && Number.isFinite(shownNow) ? shownNow : Math.round(night.f - e.gain), t: now }; }
        const k = spanKey(r); if (k && !spanAt[k]) spanAt[k] = now;
        lightN = night.order.length;
        if (e.by === 'hold') { double(); if (game()) game().buzz([20, 60, 20]); }
        else { chime(lightN - 1); if (game()) game().buzz(e.by === 'cascade' ? 12 : 22); }
        burst(r.x, r.y - 14, NEON[r.b] || PAL.success, e.by === 'cascade' ? 0.6 : 0.9);
        if (e.by === 'cascade') fx.push({ kind: 'arc', from: night.res[night.order.find((o) => o.chain === e.chain).i], to: r, t: now, life: 0.5 });
        tutLit(e, r);
        if (e.n >= 2) tip('cascade', r);
        if (r.table && night.status === 'play') tip('table', r);
        if (e.n >= 2) { chainLabels.push({ x: Math.max(40, Math.min(W - 40, r.x)), y: r.y - 40, text: tf('Chain ×{0}', e.n), t: now, chain: e.chain, n: e.n, col: r.lost ? '#ffe9a8' : ROW_COL[r.row] }); tone(BELL[Math.min(BELL.length - 1, 4 + e.n)], 0.08, 0.5, 0.08); }
        if (r.lost) coach(t('You found the lost one. Carried home, rejoicing.'));
        else if (r.mood === 'sad') coach(t('You stopped for them. That light counts double.'));
      } else if (e.type === 'reveal') { fx.push({ kind: 'ring', x: r.x, y: r.y, t: now, life: 0.9, col: '#ffe9a8' }); hush(); coach(t('Someone is out on the dark hill. Hold still beside them.')); }
      else if (e.type === 'blow') { hush(); if (game()) game().buzz([40, 30, 40]); coach(t('The wind blew it out. Move gently, like cupping a candle.')); fx.push({ kind: 'smoke', x: night.pos.x, y: night.pos.y, t: now, life: 1.2 }); }
      else if (e.type === 'table') coach(t('The light branches from the table'));
      else if (e.type === 'win') { if (replay) endReplay(); else finish(); }
      else if (e.type === 'out') outOfFlame();
    }
    hud();
  }
  function outOfFlame() {
    outAt = performance.now();
    if (root.LUTSTrack) root.LUTSTrack.levelEnd(MODE, 'lose');
    track('pl_door_end', { door: current.tonight ? 0 : current.no, result: 'out', stars: 0, used: night.shownUsed() });
    const left = night.left(), short = night.short();
    $('#plOutLine').textContent = tf(left === 1 ? '{0} home left, {1} flame short' : '{0} homes left, {1} flame short', left, short);
    el.out.hidden = false;
    coach(t(TIPS.out));
    tip('out', night.pos);
  }

  // ----- Hints: a 1.5 s ghost stroke along the solver's route to the next two homes -----
  let ghost = null;
  function useHint() {
    if (!night || finished || night.status !== 'play') return;
    const free = isPremium();
    if (!free && prog.hints <= 0) { openHintBox(); return; }
    const pts = night.hintRoute();
    if (!pts) { coach(t('No route from here. Tap restart to try again.')); return; }
    if (!free) { prog.hints--; save(); }
    ghost = { pts, t: performance.now() };
    track('pl_hint', { door: current.tonight ? 0 : current.no });
    hud();
  }
  const stopHint = () => { ghost = null; };
  function openHintBox() {
    const g = game();
    $('#plHintPremium').hidden = !g;
    const gb = $('#plHintGems'), cost = g ? g.hintCost() : 10, have = g ? g.gems() : 0;
    gb.hidden = !g;
    gb.textContent = have >= cost ? tf('Use 💎 {0} for a hint', cost) : tf('Buy gems · a hint is 💎 {0}', cost);
    el.hintBox.hidden = false;
  }

  // ----- A cleared door: (the stable's quiet glow,) the roofs fire your route, then the story card, then the result -----
  function finish() {
    finished = true;
    if (tut && tut.step !== 'done') doneTut(); // (the door is won: the lesson is learnt)
    hideTip(true);
    { const f = current.residents.find((r) => r.focus) || current.residents[0], k = f.kind === 'player' ? 'player' : f.kind; $('#plFace').src = `${ART}c-${k}-happy.webp`; }
    const st = night.stars(), flags = night.starFlags(), g = game(), key = current.key;
    if (root.LUTSTrack) root.LUTSTrack.levelEnd(MODE, 'win');
    track('pl_door_end', { door: current.tonight || current.level ? 0 : current.no, level: current.level || 0, result: 'win', stars: st, used: night.shownUsed() });
    const had = prog.stars[key] || 0, firstClear = cleared() === 0;
    const ch = current.level ? chapterOfL(current.level - 1) : -1, wasOpen = ch >= 0 && ch + 1 < api.CHAPTERS.length && chapterOpen(ch + 1);
    prog.stars[key] = Math.max(had, st);
    prog.flags[key] = (prog.flags[key] || [0, 0, 0]).map((v, i) => (v || flags[i] ? 1 : 0));
    if (!(prog.used[key] <= night.used)) prog.used[key] = night.shownUsed();
    save();
    const daily = current.date === today();
    const r = g ? g.reward({ stars: st, had, index: current.no || 0, daily }) : { gain: 0 };
    // Doors played on their own date keep the Daily streak; backlog doors count for stars and the town only.
    award = { stars: st, flags, had, firstClear, streak: daily && g ? g.markDaily(today(), 'light') : 0, gain: r.gain,
      opened: ch >= 0 && ch + 1 < api.CHAPTERS.length && !wasOpen && chapterOpen(ch + 1) ? ch + 1 : -1 };
    if (award.opened >= 0) { shownLevels = award.opened; track('pl_chapter_open', { chapter: award.opened + 1 }); }
    // (dailyScore: Pass the Light has no Play Games board yet, so nothing is posted; game.js dailyScore ignores 'light')
    if (g && g.quiet) g.quiet();
    tile();
    finale(st, () => showStory());
  }
  function showStory() {
    const story = current.story && storyOn() ? current.story : null, kind = current.kind, after = current.after;
    if (!story && !kind && !after) { showResult(); return; }
    // The door's ending first: the one who waited saw the light ("… never … again"), then the note or the story.
    $('#plStoryAfter').textContent = after ? t(after) : '';
    $('#plStoryAfter').hidden = !after;
    $('#plStoryKicker').textContent = story ? t('The Christmas story') : t('A kindness note');
    // A quotation (World English Bible) in quotation marks; a retelling (para) without, so the two read differently.
    $('#plStoryLine').textContent = story ? (current.para ? t(story[0]) : `“${t(story[0])}”`) : t(kind);
    $('#plStoryRef').textContent = story ? t(story[1]) : '';
    $('#plStoryRef').hidden = !story;
    el.story.dataset.at = performance.now(); el.story.hidden = false;
    $('#plStoryGo').focus();
  }
  function showResult() {
    const { stars, flags, streak, firstClear } = award;
    $('#plResKicker').textContent = doorName(current);
    $('#plResTitle').textContent = stars === 3 ? t('The whole town is glowing!') : t('Every home is lit!');
    $('#plResStars').textContent = starText(stars);
    const best = flags[2] && Number.isFinite(current.bestLost) ? current.bestLost : current.best; // (the best for the route you took: with the Lost One, or without)
    $('#plResLine').textContent = current.gift ? tf('Used {0} · no limit tonight', night.shownUsed()) : tf('Used {0} · best {1}', night.shownUsed(), best);
    if (!current.gift && night.shownUsed() < best) $('#plResLine').textContent = `${t('You found a better route than ours!')} ${tf('Used {0} · best {1}', night.shownUsed(), night.shownUsed())}`; // (never a negative gap)
    if (dare && dare.key === current.key) {
      const d = dare.u - night.shownUsed();
      $('#plResLine').textContent = d > 0 ? tf('You used {0} less than {1}!', d, dare.n || t('your friend')) : d === 0 ? tf('A tie with {0}!', dare.n || t('your friend')) : tf('{0} used {1} less. Try again!', dare.n || t('Your friend'), -d);
    }
    const why = $('#plResWhy'); why.innerHTML = '';
    [['Everyone lit', true], [tf('Used at most {0}', api.starLimit(current, flags[2])), true], ['Found the lost one', true]].forEach(([s], i) => {
      const li = document.createElement('li'); li.className = flags[i] ? 'got' : ''; li.textContent = `${flags[i] ? '★' : '☆'} ${t(s)}`; why.append(li);
    });
    $('#plResStreak').textContent = streak ? `🔥 ${tf('{0}-day streak', streak)}` : firstClear ? t('Pass it to three people who need it') : '';
    // One way on, as the one primary button: the next door, else the nearest open door still dark ("Door 10 ▶").
    const nx = nextDoor() || (current.level ? firstOpenLevel() : darkDoor());
    $('#plNext').hidden = !nx;
    $('#plNext').textContent = nx ? (nextDoor() ? (current.level ? t('Next level') : t('Next door')) : `${doorName(nx)} ▶`) : t('Next door');
    // Today's door is the newest: say when the next one opens.
    const i = current.tonight ? -1 : doorIndex(current.date), later = i >= 0 && i + 1 < data.doors.length && data.doors[i + 1].d > today();
    $('#plResSoon').hidden = !later;
    if (later) { const k = daysTo(data.doors[i + 1].d); $('#plResSoon').textContent = `🕯️ ${k <= 1 ? tf('Door {0} opens tomorrow', i + 2) : tf('Door {0} opens in {1} days', i + 2, k)}`; }
    else if (current.tonight && current.date === today()) { const tm = tomorrowLine(); $('#plResSoon').textContent = tm; $('#plResSoon').hidden = !tm; } // (tomorrow's door: who waits)
    else if (current.level) { // a chapter just opened, or how many stars open the next
      const c = chapterOfL(current.level - 1), C2 = api.CHAPTERS[c + 1];
      const line = award.opened >= 0 ? `🔓 ${tf('New chapter open: {0}', t(api.CHAPTERS[award.opened].name))}` : C2 && !chapterOpen(c + 1) ? `🔒 ${t(C2.name)} · ${tf('Collect {0} more stars in {1} to open', unlockAt - chapterStars(c), t(api.CHAPTERS[c].name))}` : '';
      $('#plResSoon').textContent = line; $('#plResSoon').hidden = !line;
    }
    $('#plNewYear').hidden = current.set !== 'newyear';
    const special = ['candles', 'star', 'newyear'].includes(current.set);
    $('#plResPass').classList.toggle('primary', !nx && !special);
    $('#plResPass').classList.toggle('ghost', !!nx || special);
    $('#plDedicate').classList.toggle('primary', !nx && (current.set === 'candles' || current.set === 'star'));
    $('#plDedicate').classList.toggle('ghost', !$('#plDedicate').classList.contains('primary'));
    $('#plShare').textContent = dare && dare.key === current.key ? t('Challenge back') : t('Share');
    el.result.dataset.at = performance.now(); el.result.hidden = false;
    (nx ? $('#plNext') : $('#plResPass')).focus();
  }

  // ----- Sharing (pays no gems) -----
  // The share keywords follow the player's own choice: Christmas words only in Christmas-story mode.
  const KEYWORDS_STORY = 'Christmas candle game · advent calendar game · pass the light · light the world · Bethlehem Peace Light';
  const KEYWORDS_KIND = 'candle game · light a diya for someone · pass the light · kindness game · advent calendar game';
  const keywords = () => (storyOn() ? KEYWORDS_STORY : KEYWORDS_KIND);
  const D = () => root.LUTSDuel || null;
  function flameLink(o = {}) {
    const d = D();
    if (!me || !d) return '';
    return d.link(`${o.beat ? 'plvs' : 'plf'}=${api.encodeFlame(me, { name: o.name, skin: skin().id, door: o.door })}`);
  }
  // The daily spoiler-free text: 🪔 lit, 🌑 dark, in the order you visited them.
  function grid() {
    const seen = new Set(), out = [];
    for (const o of night.order) if (!seen.has(o.i)) { seen.add(o.i); out.push('🪔'); }
    night.res.forEach((r, i) => { if (!seen.has(i)) out.push('🌑'); });
    return out.join('');
  }
  function shareGrid() {
    const d = D(); if (!d || !award) return;
    const used = night.shownUsed(), streak = game() && game().dailyStreak ? game().dailyStreak() : 0;
    const line = `${t('Pass the Light')} · ${doorName(current)} · ${grid()} · ${current.gift ? tf('used {0}', used) : tf('used {0} (best {1})', used, Math.min(used, award.flags[2] && Number.isFinite(current.bestLost) ? current.bestLost : current.best))} · ${starText(award.stars)}${streak ? ` · ${tf('day {0} streak', streak)}` : ''}`;
    const text = `${line}\n${dare && dare.key === current.key ? t('Your turn: can you light everyone with less?') : t('Can you light everyone with less?')}\n${keywords()}`;
    const url = flameLink({ beat: true, name: prog.name || d.savedName(), door: { k: current.key, s: award.stars, u: used } }); // (the first name given when passing the light, else the game's own)
    track('pl_share', { kind: 'grid' });
    d.share({ title: t('Pass the Light'), text, url, blob: null, name: 'pass-the-light.png', src: 'light' });
  }
  function openPass(dedicate) {
    if (!me) { showIntro(); return; }
    const title = $('#plPassTitle');
    title.textContent = dedicate ? t('Light a candle for someone') : me.hand ? tf('Your light is hand #{0}', numFmt(me.hand)) : t('Your light');
    title.classList.toggle('pl-hand-no', !dedicate && !!me.hand);
    $('#plPassLine').textContent = dedicate ? t('Tonight I light a candle for…') : t('Pass it to someone who needs it.');
    const slots = $('#plSlots'); slots.textContent = '';
    for (let i = 0; i < 3; i++) { const s = document.createElement('i'); s.className = i < prog.passed ? 'on' : ''; slots.append(s); }
    $('#plDedRow').hidden = !dedicate;
    $('#plNameIn').value = prog.name || (D() ? api.clip(D().savedName(), api.NAME_MAX) : '');
    el.pass.dataset.mode = dedicate ? 'dedicate' : 'pass';
    el.pass.dataset.back = el.result.hidden ? '' : '1'; el.result.hidden = true; // (one card at a time)
    $('#plPassGo').textContent = dedicate ? t('Light it and share') : t('Pass the light');
    el.pass.dataset.at = performance.now(); el.pass.hidden = false;
  }
  async function passGo() {
    const d = D(); if (!d) return;
    const raw = $('#plNameIn').value.trim().split(/\s+/)[0] || '', W2 = root.LUTSWishes;
    const name = raw && (!W2 || !W2.nameProblem(raw)) ? api.clip(raw, api.NAME_MAX) : '';
    if (raw && !name) { toast(t('First names only, in letters')); return; }
    prog.name = name; save();
    const dedicate = el.pass.dataset.mode === 'dedicate', to = dedicate ? $('#plDedIn').value.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
    if (dedicate && !to) { $('#plDedIn').focus(); return; }
    const url = flameLink({ name });
    const text = dedicate ? `🕯️ ${tf('Tonight I light a candle for {0}.', to)} ${t('Take the light and pass it on:')}\n${keywords()}`
      : `🕯️ ${me.hand ? tf('My light is hand #{0}.', numFmt(me.hand)) : ''} ${t('I’m passing it to you. Light your street, then pass it on:')}\n${keywords()}`.replace('  ', ' ');
    const blob = await passCard(dedicate ? to : '').catch(() => null);
    track('pl_share', { kind: dedicate ? 'dedication' : 'pass' });
    const ok = await d.share({ title: t('Pass the Light'), text, url, blob, name: dedicate ? 'a-candle-for-you.png' : 'pass-the-light.png', src: 'light' });
    if (ok !== false) { prog.passed = Math.min(99, prog.passed + 1); save(); closePass(); }
  }
  function closePass() { el.pass.hidden = true; if (el.pass.dataset.back && finished && !el.play.hidden) el.result.hidden = false; el.pass.dataset.back = ''; }
  // The pass-it-on card (9:16): the lit town with your route as a gold thread, the lineage and your hand number.
  async function passCard(dedication) {
    const C = document.createElement('canvas'); C.width = 540; C.height = 960;
    const g = C.getContext('2d');
    const bg = await imgReady('bg-tall'); // (in landscape the game draws bg-wide: the tall sky may not be loaded yet)
    g.fillStyle = PAL.night; g.fillRect(0, 0, 540, 960);
    if (bg) { const s = Math.max(540 / bg.naturalWidth, 960 / bg.naturalHeight); g.drawImage(bg, (540 - bg.naturalWidth * s) / 2, 0, bg.naturalWidth * s, bg.naturalHeight * s); }
    // the lit town as it stands after the finale: tonight's door cut from the screen (only its own streets, whatever the
    // orientation), filling the width from the bottom up
    if (finished && night && current && el.canvas.width) {
      // the lit town after the finale, as tall a cut of the screen as fits a 540 x 700 window (all three streets in
      // portrait; in landscape what the screen shows), centred on tonight's homes and standing on the bottom edge
      const vy0 = Math.max(150, L.top || 0), vx0 = Math.max(0, L.left), vx1 = Math.min(W, L.right);
      let hh = H - vy0, ww = hh * 540 / 700;
      if (ww > vx1 - vx0) { ww = vx1 - vx0; hh = ww * 700 / 540; }
      const homes = current.residents.filter((q) => !q.lost), cx = homes.reduce((a2, q) => a2 + q.x, 0) / Math.max(1, homes.length);
      const wx0 = Math.max(vx0, Math.min(vx1 - ww, cx - ww / 2)), wy0 = H - hh, k = L.dpr * L.s;
      g.drawImage(el.canvas, (L.ox + wx0 * L.s) * L.dpr, (L.oy + wy0 * L.s) * L.dpr, ww * k, hh * k, 0, 260, 540, 700);
      const fade = g.createLinearGradient(0, 260, 0, 330); fade.addColorStop(0, 'rgba(11,20,51,1)'); fade.addColorStop(1, 'rgba(11,20,51,0)');
      g.fillStyle = fade; g.fillRect(0, 260, 540, 70);
    }
    const top = g.createLinearGradient(0, 0, 0, 320); top.addColorStop(0, 'rgba(6,8,28,.75)'); top.addColorStop(0.75, 'rgba(6,8,28,.45)'); top.addColorStop(1, 'rgba(6,8,28,0)');
    g.fillStyle = top; g.fillRect(0, 0, 540, 320);
    g.textAlign = 'center'; g.fillStyle = '#ffe2a8'; g.font = '700 44px Outfit, sans-serif';
    g.fillText(dedication ? t('Tonight I light a candle for') : t('Pass the Light'), 270, 90);
    g.font = '700 52px Outfit, sans-serif'; g.fillStyle = '#fff';
    g.fillText(dedication || (me && me.hand ? tf('You are hand #{0}', numFmt(me.hand)) : t('One candle lights the whole town')), 270, 170, 500);
    g.font = '500 24px Outfit, sans-serif'; g.fillStyle = 'rgba(255,226,168,.9)';
    if (me && me.h && me.h.length) g.fillText(lineageLine({ n: me.h[0][0], c: me.h[0][1], h: me.h.slice(1), rd: me.rd }).slice(0, 60), 270, 220, 500);
    g.fillText(t('Take the light and pass it on'), 270, 262);
    g.textAlign = 'left'; // (the brand mark lays its lines out from the left)
    const gm = game(); if (gm && gm.brandMark && !isPremium()) gm.brandMark(g, 1.5);
    return new Promise((res) => C.toBlob((b2) => res(b2), 'image/png'));
  }
  // Share video: the door played again under the game's recorder: the street dark, the flame carried from the hero to
  // each home in the order it was lit, then the finale, then the app's closing card (the brand mark and the card for
  // free players, none for Premium).
  function shareVideo() {
    const g = game();
    if (!g || !g.recordSky || !award) return;
    const caption = `🕯️ ${tf('I lit every home on {0} in Pass the Light {1}', doorName(current), starText(award.stars))}`;
    let stop = null;
    // The story told over it: the door and its need while the flame is carried, then the ending ("… saw the light …"),
    // then the door's verse with its reference (for everyone: the video tells the whole story; Tonight's Light, which has
    // none, its kindness note), held long enough to read before the closing card.
    const story = current.story, after = current.after, n0 = performance.now();
    const end = () => {
      const at = performance.now(), verseAt = at + (after ? 2800 : 0);
      vcap = { items: [
        ...(after ? [{ from: at, to: verseAt, line: t(after), big: true }] : []),
        story ? { from: verseAt, to: Infinity, kicker: t('The Christmas story'), line: current.para ? t(story[0]) : `“${t(story[0])}”`, ref: t(story[1]), verse: true }
          : { from: verseAt, to: Infinity, kicker: t('A kindness note'), line: t(current.kind || ''), verse: true },
      ] };
      finale(award.stars, () => { setTimeout(() => { vcap = null; if (stop) stop(); showResult(); }, Math.max(600, verseAt + 4500 - performance.now())); });
    };
    const begin = () => {
      el.result.hidden = true; el.story.hidden = true;
      vcap = { items: [{ from: n0, to: Infinity, kicker: doorName(current), line: t(current.need || '') }] };
      if (!startReplay(end)) end();
    };
    const layer = (cg, sx, sy) => { const r = el.canvas.getBoundingClientRect(); cg.drawImage(el.canvas, r.left * sx, r.top * sy, r.width * sx, r.height * sy); };
    track('pl_share', { kind: 'video' });
    stop = g.recordSky(begin, { caption, layer });
  }

  // ----- The share video's replay -----
  // While playing, every light, find, table and blow-out is kept with how far along the trail it came (tape). The replay
  // is a fresh night of the same door shown in its place: dark homes, the flame in the hero's hand, then carried along
  // the trail as it was walked (at an even pace) lighting each home in the order
  // it was lit; a hold waits a moment, a cascade follows its chain. Its win hands back the real night for the finale.
  function startReplay(done) {
    const real = night, tr = real && real.trail;
    if (!real || real.status !== 'won' || !tr || tr.length < 2 || !tape.length) return false;
    const evs = tape.filter((e) => e.k > 0), pts = [], at = [];
    let len = 0, prev = null;
    for (const p of tr) { if (p && prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
    const v = Math.max(150, len / 7); // (about the pace a finger carries it; a long walk in seven seconds)
    let t = 0.9, brk = false, last = null, ei = 0;
    tr.forEach((p, j) => {
      if (!p) { brk = true; return; }
      if (last) t += brk ? 0.3 : Math.hypot(p[0] - last[0], p[1] - last[1]) / v;
      pts.push({ t, x: p[0], y: p[1], j, brk }); last = p; brk = false;
      while (ei < evs.length && evs[ei].k - 1 <= j) {
        const e = evs[ei++];
        t += e.by === 'hold' ? 0.55 : e.by === 'cascade' ? 0.14 : e.type === 'reveal' ? 0.3 : 0.04;
        at.push({ t, e });
      }
    });
    while (ei < evs.length) { t += 0.14; at.push({ t, e: evs[ei++] }); }
    const rp = new api.Night(real.level);
    rp.carrying = true;
    replay = { real, rp, tr, pts, at, ei: 0, t0: performance.now(), end: t, f0: rp.f, f1: real.f, done };
    night = rp;
    litAt = {}; spanAt = {}; fx = []; shells = []; chainLabels = []; meterRun = null; hudKey = '';
    el.root.classList.remove('showing');
    lastCoach = ''; $('#plCoach').textContent = '';
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  }
  function replayStep() {
    const R = replay, s = (performance.now() - R.t0) / 1000, rp = R.rp;
    let a = 0;
    while (a + 1 < R.pts.length && R.pts[a + 1].t <= s) a++;
    const p = R.pts[a], q = R.pts[a + 1];
    let x = p.x, y = p.y;
    if (q && !q.brk && q.t > p.t && s > p.t) { const u = Math.min(1, (s - p.t) / (q.t - p.t)); x += (q.x - p.x) * u; y += (q.y - p.y) * u; }
    rp.pos = { x, y };
    rp.trail = R.tr.slice(0, p.j + 1);
    if (x !== p.x || y !== p.y) rp.trail.push([x, y]);
    if (Number.isFinite(R.f0)) rp.f = Math.max(1, R.f0 + (R.f1 - R.f0) * Math.min(1, s / R.end));
    while (R.ei < R.at.length && R.at[R.ei].t <= s) {
      const e = { ...R.at[R.ei++].e, t: nowS() };
      if (e.type === 'light') { rp.mask |= 1 << e.i; rp.order.push({ i: e.i, by: e.by, t: e.t, chain: e.chain }); rp.lastLit = e.i; }
      else if (e.type === 'reveal') rp.revealed[e.i] = true;
      rp.events.push(e);
    }
  }
  function endReplay() {
    const R = replay;
    if (!R) return;
    replay = null;
    night = R.real;
    R.done();
  }

  // ----- Drawing: the street scene (ported from the sample's main.js), dark until lit -----
  const IMGS = {};
  function img(name) {
    if (!IMGS[name]) { const im = new Image(); im.decoding = 'async'; im.src = `${ART}${name}.webp`; im.onload = () => { sceneKey = ''; }; IMGS[name] = im; }
    const im = IMGS[name];
    return im.complete && im.naturalWidth ? im : null;
  }
  // A picture once it has loaded (null if it can't), for a share card drawn now.
  const imgReady = (name) => { const got = img(name); if (got) return Promise.resolve(got); const im = IMGS[name]; return new Promise((res) => { const done = () => res(im.complete && im.naturalWidth ? im : null); im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true }); setTimeout(done, 2500); }); };
  // Filters are slow per frame on a phone: each picture is baked once per size and look (lit, dark, dim).
  const bakes = new Map();
  function baked(name, h, look) {
    const im = img(name);
    if (!im) return null;
    const px = Math.max(8, Math.round(h * L.s * L.dpr)), key = `${name}|${px}|${look}`;
    if (bakes.has(key)) return bakes.get(key);
    const c = document.createElement('canvas'); c.height = px; c.width = Math.max(4, Math.round(px * im.naturalWidth / im.naturalHeight));
    const x = c.getContext('2d');
    if (look !== 'lit' && 'filter' in x) x.filter = look === 'dark' ? 'brightness(0.3) saturate(0.35)' : 'brightness(0.62) saturate(0.85)';
    x.drawImage(im, 0, 0, c.width, c.height);
    x.filter = 'none';
    if (look === 'dark') { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(14, 22, 70, 0.42)'; x.fillRect(0, 0, c.width, c.height); }
    bakes.set(key, c);
    if (bakes.size > 240) bakes.delete(bakes.keys().next().value);
    return c;
  }
  const L = { s: 1, ox: 0, oy: 0, dpr: 1, cw: 0, ch: 0, portrait: true, left: 0, right: W, box: null, ph: 30 };
  const BH = 50, PORTRAIT_H = 30, POLE_GAP = 90, POLE0 = 15;
  function layout() {
    const r = el.stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (night && night.carrying) onUp(); // (a turn of the phone mid-drag: the flame rests where it is, it never jumps)
    const modest = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    L.dpr = Math.min(modest ? 1.5 : 2, root.devicePixelRatio || 1);
    L.cw = r.width; L.ch = r.height;
    L.portrait = r.width / r.height < 0.85;
    // Portrait: the 360 x 640 play area fits the screen. Landscape: the door's own content (its homes, the Lost One, the
    // wind, the girl and her flame) fits the part of the stage no panel covers, at one uniform scale that only changes
    // here (never during a drag), bottom-anchored so any spare height is sky. Costs are straight-line distances, so the
    // picture is never squashed: what looks shorter is shorter.
    if (L.portrait || !current) {
      L.s = Math.min(r.width / W, r.height / H);
      L.ox = (r.width - W * L.s) / 2; L.oy = r.height - H * L.s; L.box = null; L.ph = PORTRAIT_H;
    } else {
      const b = contentBox(current), p = playBox(r), bw = b.x1 - b.x0, bh = b.y1 - b.y0;
      L.s = Math.max(0.2, Math.min(S_MAX_L, p.w / bw, p.h / bh));
      L.ox = p.x + (p.w - bw * L.s) / 2 - b.x0 * L.s;
      L.oy = p.y + p.h - b.y1 * L.s;
      L.box = b; L.ph = PORTRAIT_H * Math.min(1.2, Math.max(1, 1 / L.s));
    }
    L.left = -L.ox / L.s; L.right = (r.width - L.ox) / L.s; L.top = -L.oy / L.s;
    el.canvas.width = Math.round(r.width * L.dpr); el.canvas.height = Math.round(r.height * L.dpr);
    el.canvas.style.width = `${r.width}px`; el.canvas.style.height = `${r.height}px`;
    sceneKey = '';
    if (el.tut && !el.tut.hidden) placeTut();
  }
  const S_MAX_L = 1.25, BOX_PAD = 6;
  // Everything a door needs on screen, in world units: every home with its roof, portrait and waiting halo, the Lost One,
  // the wind lanes, and the girl's flame with its touch ring (her legs may go under the bottom edge: she is scenery).
  function contentBox(lv) {
    const st = lv.start || api.START;
    let x0 = st.x - 30, x1 = st.x + 24, y0 = 548, y1 = st.y + 16;
    for (const r of lv.residents) {
      if (r.lost) { x0 = Math.min(x0, r.x - 20); x1 = Math.max(x1, r.x + 20); y0 = Math.min(y0, r.y - 18); y1 = Math.max(y1, r.y + 24); }
      else { x0 = Math.min(x0, r.x - 27); x1 = Math.max(x1, r.x + 33); y0 = Math.min(y0, ROWS_[r.row] - 56); y1 = Math.max(y1, ROWS_[r.row] + 10); }
    }
    for (const q of lv.wind || []) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x + q.w); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y + q.h); }
    return { x0: x0 - BOX_PAD, x1: x1 + BOX_PAD, y0: y0 - BOX_PAD, y1: Math.min(H, y1 + BOX_PAD) };
  }
  // The part of the stage no panel covers (css px, from the stage's corner), measured from the panels themselves.
  function playBox(r) {
    const R = (q) => { const e = el.play.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? { l: b.left - r.left, r: b.right - r.left, t: b.top - r.top, b: b.bottom - r.top } : null; };
    const hud = R('.pl-hud'), need = R('#plNeed'), coach = R('#plCoach'), tip = R('#plTut'), top = R('.pl-top');
    // a short landscape phone: the panels stand in columns at the sides (style.css). The left column may sit well in from
    // the edge (a camera cutout's safe area), so it is told by where it ends, not where it starts.
    if (hud && need && hud.r < r.width / 3 && need.l > r.width / 2) {
      const x = hud.r + 8, xr = Math.min(...[need, coach, tip].filter(Boolean).map((q) => q.l)) - 8;
      return { x, y: 0, w: Math.max(120, xr - x), h: r.height };
    }
    const y = Math.max(0, ...[top, hud, need, coach].filter(Boolean).map((q) => q.b)) + 6;
    return { x: 8, y, w: r.width - 16, h: Math.max(120, r.height - y) };
  }
  const wireY = (row) => ROWS_[row] - 76;
  const ROWS_ = api.ROWS;
  const poles = () => { const xs = []; for (let x = POLE0 + Math.floor((L.left - POLE0) / POLE_GAP) * POLE_GAP; x <= L.right + POLE_GAP; x += POLE_GAP) xs.push(x); return xs; };
  const spanOf = (x) => Math.floor((x - POLE0) / POLE_GAP);
  const spanKey = (r) => (r && !r.lost ? `${r.row}:${spanOf(r.x)}` : '');
  // The homes along each street that are not residents: they light with their stretch of street (the cascade's look).
  function fillers() {
    const out = [];
    if (!current) return out;
    ROWS_.forEach((g0, row) => {
      for (let x = 28 + row * 14; x <= 340; x += 62) {
        if (row === 2 && x < 118) continue;
        if (current.residents.some((r) => !r.lost && r.row === row && Math.abs(r.x - x) < 50)) continue;
        out.push({ x, row, b: ['house', 'teahouse', 'bakery', 'noodle', 'laundry', 'arcade', 'karaoke'][(((x / 62) | 0) * 3 + row) % 7] });
      }
    });
    return out;
  }
  let sceneKey = '', scene = null, fill = [];
  function bakeScene() {
    const key = `${el.canvas.width}x${el.canvas.height}|${current && current.key}|${Object.keys(IMGS).filter((k) => IMGS[k].complete).length}`;
    if (scene && key === sceneKey) return;
    sceneKey = key;
    scene = scene || document.createElement('canvas');
    scene.width = el.canvas.width; scene.height = el.canvas.height;
    const g = scene.getContext('2d');
    g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    // backdrop: the moonlit hill (bg-tall in portrait, bg-wide in landscape), covering the screen
    const im = img(L.portrait ? 'bg-tall' : 'bg-wide');
    g.fillStyle = PAL.night; g.fillRect(0, 0, L.cw, L.ch);
    if (im) {
      const s = Math.max(L.cw / im.naturalWidth, L.ch / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
      g.drawImage(im, (L.cw - w) / 2, Math.min(0, (L.ch - h) / 2), w, h);
      g.save(); g.globalCompositeOperation = 'lighter';
      const glow = g.createLinearGradient(0, L.ch * 0.15, 0, L.ch * 0.6);
      glow.addColorStop(0, rgba(PAL.mid, 0)); glow.addColorStop(0.6, rgba(PAL.mid, 0.1)); glow.addColorStop(1, rgba(PAL.success, 0.06));
      g.fillStyle = glow; g.fillRect(0, 0, L.cw, L.ch); g.restore();
    }
    // stars
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(242,246,255,0.35)'; g.fillRect(((i * 397) % 1000) / 1000 * L.cw, ((i * 211) % 1000) / 1000 * L.ch * 0.3, 2, 2); }
    g.save(); g.translate(L.ox, L.oy); g.scale(L.s, L.s);
    fill = fillers();
    for (let row = 0; row < 3; row++) terraceBody(g, row);
    for (let row = 0; row < 3; row++) darkStreet(g, row);
    // a street nobody on it is waiting for tonight sinks back into the dark, so the eye goes to the ones that matter
    if (current) for (let row = 0; row < 3; row++) {
      if (current.residents.some((q) => !q.lost && q.row === row)) continue;
      g.fillStyle = 'rgba(4,6,20,0.5)'; g.fillRect(L.left - 10, ROWS_[row] - BH - 30, L.right - L.left + 20, BH + 40);
    }
    g.restore();
    // landscape: the town outside tonight's door sinks into the night, so the panels sit on a dark band and the door reads
    // as one lit stage rather than repeated strips of street
    if (L.box) {
      const x0 = L.ox + Math.max(0, L.box.x0) * L.s, x1 = L.ox + Math.min(W, L.box.x1) * L.s, fe = 44 * L.s, veil = 'rgba(4,6,20,0.5)', clear = 'rgba(4,6,20,0)';
      const lg = g.createLinearGradient(x0 - fe, 0, x0, 0); lg.addColorStop(0, veil); lg.addColorStop(1, clear);
      g.fillStyle = veil; g.fillRect(0, 0, Math.max(0, x0 - fe), L.ch); g.fillStyle = lg; g.fillRect(x0 - fe, 0, fe, L.ch);
      const rg = g.createLinearGradient(x1, 0, x1 + fe, 0); rg.addColorStop(0, clear); rg.addColorStop(1, veil);
      g.fillStyle = rg; g.fillRect(x1, 0, fe, L.ch); g.fillStyle = veil; g.fillRect(x1 + fe, 0, Math.max(0, L.cw - x1 - fe), L.ch);
    }
  }
  function terraceBody(g, row) {
    const ground = ROWS_[row], left = L.left - 10, right = L.right + 10;
    const top = row === 0 ? ground - 120 : ROWS_[row - 1] + 50;
    const hill = g.createLinearGradient(0, top, 0, ground);
    hill.addColorStop(0, rgba(PAL.night, 0)); hill.addColorStop(1, rgba(PAL.night, 0.55));
    g.fillStyle = hill; g.fillRect(left, top, right - left, ground - top);
    // the rest of the town glows up the slope behind each street, behind a hedge (as the original's decor)
    const base = ground - 40, n = Math.ceil((right - left) / 52), kinds = ['house', 'noodle', 'karaoke', 'arcade', 'bakery', 'laundry', 'teahouse'], warm = [PAL.success, PAL.mid, PAL.success, PAL.accent];
    for (let i = 0; i < n; i++) {
      const kind = kinds[(i * 3 + row * 5) % 7], h = BH * (0.34 + 0.05 * ((i + row) % 3)), x = left + (i + 0.5) * 52 + ((i * 37 + row * 53) % 20) - 10;
      g.save(); g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(x, base - h * 0.45, 2, x, base - h * 0.45, h * 0.95), wc = warm[(i + row) % 4];
      halo.addColorStop(0, rgba(wc, 0.2)); halo.addColorStop(1, rgba(wc, 0));
      g.fillStyle = halo; g.fillRect(x - h, base - h * 1.4, h * 2, h * 1.9); g.restore();
      const b = baked(`b-${kind}`, h, 'dim');
      if (b) { g.globalAlpha = 0.8; g.drawImage(b, x - (h * b.width / b.height) / 2, base - h, h * b.width / b.height, h); g.globalAlpha = 1; }
    }
    g.fillStyle = PAL.night;
    g.beginPath(); g.moveTo(left, base + 10);
    for (let x = left; x <= right; x += 16) g.arc(x + 8, base + 5, 9, Math.PI, 0);
    g.lineTo(right, base + 10); g.closePath(); g.fill();
    g.strokeStyle = rgba(PAL.ground, 0.9); g.lineWidth = 1.2;
    g.beginPath(); for (let x = left; x <= right; x += 16) { g.moveTo(x, base + 5); g.arc(x + 8, base + 5, 9, Math.PI, 0); } g.stroke();
    g.fillStyle = rgba(PAL.night, 0.55); g.fillRect(left, base + 10, right - left, ground - base - 14);
    // the pavement and the brick wall under it
    const grd = g.createLinearGradient(0, ground - 5, 0, ground + 8);
    grd.addColorStop(0, PAL.surface); grd.addColorStop(1, PAL.ground);
    g.fillStyle = grd; g.fillRect(left, ground - 5, right - left, 13);
    const wallTop = ground + 8, wallH = row === 2 ? 90 : 26;
    g.fillStyle = PAL.night; g.fillRect(left, wallTop, right - left, wallH);
    for (let r = 0; r < Math.ceil(wallH / 9); r++) {
      const y = wallTop + 1 + r * 9;
      for (let x = left + (r % 2) * 16; x < right; x += 32) { g.fillStyle = rgba(PAL.ground, 0.45 + 0.2 * (((x / 32) + r) % 2)); g.fillRect(x + 1, y, 30, 7); }
    }
  }
  // A street with every pole lamp, wire, fairy-light string and house dark.
  function darkStreet(g, row) {
    const wy = wireY(row), ground = ROWS_[row], ps = poles();
    for (const x of ps) {
      g.fillStyle = PAL.night; g.fillRect(x - 3, wy - 8, 6, ground - wy + 8);
      g.fillStyle = PAL.ground; g.fillRect(x - 13, wy - 9, 26, 4);
      g.strokeStyle = PAL.ground; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, wy + 13); g.quadraticCurveTo(x + 13, wy + 8, x + 18, wy + 15); g.stroke();
      g.fillStyle = rgba(PAL.ground, 1); g.beginPath(); g.arc(x + 18, wy + 18, 3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = PAL.night; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i < ps.length - 1; i++) catenary(g, ps[i], wy, ps[i + 1], wy, 10);
    g.stroke();
    g.strokeStyle = 'rgba(242,246,255,0.12)'; g.lineWidth = 1.6; g.stroke();
    bulbs(g, row, ps, 0, null);
    // the kerb, unlit
    g.strokeStyle = rgba(ROW_COL[row], 0.22); g.lineWidth = 1.8; g.beginPath(); g.moveTo(L.left, ground + 8); g.lineTo(L.right, ground + 8); g.stroke();
    // dark houses: fillers and residents' buildings
    for (const f of fill) if (f.row === row) house(g, f.b, f.x, ground, 'dark', 1);
    if (current) for (const r of current.residents) if (!r.lost && r.row === row) house(g, r.b, r.x, ground, 'dark', 1);
  }
  function catenary(g, x1, y1, x2, y2, sag) { g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2); }
  // The festival bulbs under each street's wire: dark, or burning on a lit stretch (on: span -> fade 0..1).
  function bulbs(g, row, ps, now, on) {
    const y0 = wireY(row) + 34, sag = 11, cols = [PAL.success, PAL.mid, PAL.accent];
    let n = 0;
    for (let i = 0; i < ps.length - 1; i++) {
      const x1 = ps[i] + 3, x2 = ps[i + 1] - 3, k = on ? on(spanOf((x1 + x2) / 2)) : 0;
      if (on && !k) { n += Math.ceil((x2 - x1 - 16) / 18); continue; }
      if (!on) { g.strokeStyle = rgba(PAL.ground, 0.9); g.lineWidth = 1; g.beginPath(); catenary(g, x1, y0, x2, y0, sag); g.stroke(); }
      for (let x = x1 + 10; x < x2 - 6; x += 18, n++) {
        const u = (x - x1) / (x2 - x1), y = y0 + sag * 2 * u * (1 - u) + 4, c = cols[n % 3];
        if (on) {
          const tw = 0.75 + 0.25 * Math.sin(now / 400 + n * 0.7);
          g.fillStyle = rgba(c, 0.22 * k * tw); g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = rgba(c, 0.95 * k * tw);
        } else g.fillStyle = rgba(PAL.ground, 1);
        g.beginPath(); g.ellipse(x, y, 2.6, 3.5, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }
  function house(g, b, x, ground, look, a) {
    const c = baked(`b-${b}`, BH, look);
    if (!c) return 0;
    const w = BH * c.width / c.height;
    if (a < 1) g.globalAlpha = a;
    g.drawImage(c, x - w / 2, ground - BH + 3, w, BH);
    g.globalAlpha = 1;
    return w;
  }
  // ----- The frame -----
  let lastFrame = 0, fx = [], shells = [];
  function frame(now) {
    if (!el || el.root.hidden || el.play.hidden || !night) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000); lastFrame = now;
    if (replay) replayStep();
    if (night.status === 'play') { night.tick(nowS()); drain(); }
    meterTick(now);
    if (!el.canvas.width) layout();
    bakeScene();
    const g = el.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(scene, 0, 0);
    g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    g.save(); g.translate(L.ox, L.oy); g.scale(L.s, L.s);
    const spanFade = (row) => (k) => { const at = spanAt[`${row}:${k}`]; return at && now > at ? Math.min(1, (now - at) / 300) : 0; };
    for (let row = 0; row < 3; row++) litStreet(g, row, now, spanFade(row));
    drawWind(g, now);
    // fillers light with their stretch
    for (const f of fill) { const k = spanFade(f.row)(spanOf(f.x)); if (k) { bloom(g, f.x, ROWS_[f.row], k * 0.6); house(g, f.b, f.x, ROWS_[f.row], 'lit', k); } }
    // residents: the building cross-fades to lit in 300 ms with a bloom; the portrait waits, smiles or is still waiting
    night.res.forEach((r, i) => {
      const lit = night.lit(i), k = lit ? Math.min(1, (now - (litAt[i] || 0)) / 300) : 0, ground = r.lost ? r.y + 16 : ROWS_[r.row];
      if (!r.lost) { if (k) { bloom(g, r.x, ground, k); house(g, r.b, r.x, ground, 'lit', k); } }
      if (current.stable && r.focus && lit) stableGlow(g, r.x, ground, now);
      // Waiting, or happy once lit: never angry (a sad or grieving neighbour is the waiting face, dimmed, with the blue
      // ring; out of flame they are still waiting, not cross with you).
      const mood = lit ? 'happy' : 'wait';
      const face = r.kind === 'player' ? 'player' : r.kind;
      const pc = baked(`c-${face}-${mood}`, (L.ph || PORTRAIT_H) + (r.lost ? 4 : 0), lit || r.lost ? 'lit' : 'dim');
      if (pc) {
        const h = (L.ph || PORTRAIT_H) + (r.lost ? 4 : 0), w = h * pc.width / pc.height, bob = Math.sin(now / 380 + r.x) * 1.2;
        const px = r.lost ? r.x : r.x + (current.stable && r.focus ? 28 : 14); // (the stable's doorway is left empty)
        g.globalAlpha = r.lost && !night.revealed[i] ? 0.15 : 1;
        if (r.lost && night.revealed[i] && !lit) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(px, ground - h / 2, 2, px, ground - h / 2, h); gr.addColorStop(0, 'rgba(255,233,168,.25)'); gr.addColorStop(1, 'rgba(255,233,168,0)'); g.fillStyle = gr; g.fillRect(px - h, ground - h * 1.5, h * 2, h * 2); g.restore(); }
        g.drawImage(pc, px - w / 2, ground - h + 6 + bob, w, h);
        g.globalAlpha = 1;
      }
      if (r.table && lit) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(PAL.success, 0.35 + 0.15 * Math.sin(now / 300)); g.beginPath(); g.arc(r.x, r.y, 9, 0, Math.PI * 2); g.fill(); g.restore(); drawFlame(g, r.x, r.y + 2, 5, now, skin()); }
      if (r.mood === 'sad' && !lit) { g.strokeStyle = 'rgba(160,190,255,.5)'; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.arc(r.x, r.y, api.LIGHT_R, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
    });
    // homes still waiting: a soft pulsing halo over the dark window, so the targets read at a glance
    if (night.status === 'play') night.res.forEach((r, i) => {
      if (r.lost || night.lit(i)) return;
      const k = 0.5 + 0.5 * Math.sin(now / 420 + r.x * 0.05), y = ROWS_[r.row] - BH * 0.55;
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(r.x, y, 2, r.x, y, 26);
      gr.addColorStop(0, `rgba(255,214,140,${0.16 + 0.14 * k})`); gr.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = gr; g.fillRect(r.x - 26, y - 26, 52, 52);
      g.strokeStyle = `rgba(255,226,168,${0.35 + 0.3 * k})`; g.lineWidth = 1.4; g.strokeRect(r.x - 5, y - 6, 10, 12);
      g.restore();
    });
    drawPlayer(g, now);
    drawTrail(g, now);
    drawGhost(g, now);
    drawFx(g, now, dt);
    drawShells(g, dt);
    // the flame, the hold ring
    const f = night.f, out = night.status === 'out';
    if (out) wisp(g, night.pos.x, night.pos.y, now);
    else {
      const size = night.gift ? 13 : 8 + Math.min(9, Math.sqrt(Math.max(0, f)) / 2.6); // (the flame grows as you give)
      drawFlame(g, night.pos.x, night.pos.y, size, now, skin());
      if (!night.carrying && night.status === 'play') { g.strokeStyle = `rgba(255,226,168,${0.35 + 0.25 * Math.sin(now / 260)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(night.pos.x, night.pos.y, api.TOUCH_R * 0.7, 0, Math.PI * 2); g.stroke(); }
    }
    const hp = night.holdProgress(nowS());
    if (hp > 0 && night.status === 'play') {
      g.strokeStyle = 'rgba(255,240,200,.3)'; g.lineWidth = 4; g.beginPath(); g.arc(night.pos.x, night.pos.y, 18, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ffe29a'; g.beginPath(); g.arc(night.pos.x, night.pos.y, 18, -Math.PI / 2, -Math.PI / 2 + hp * Math.PI * 2); g.stroke();
    }
    drawTut(g, now);
    chainLabels = chainLabels.filter((c) => now - c.t < 1100);
    const shown = new Map(); for (const c of chainLabels) shown.set(c.chain, c);
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const c of shown.values()) {
      const u = (now - c.t) / 1100, a = 1 - u, pop = u < 0.12 ? 1.4 - (u / 0.12) * 0.4 : 1, px = Math.round((16 + 4 * Math.min(5, c.n)) * pop);
      g.font = `800 ${px}px Outfit, system-ui, sans-serif`;
      g.strokeStyle = `rgba(8,10,32,${0.85 * a})`; g.lineWidth = 4; g.strokeText(c.text, c.x, c.y - u * 16);
      g.fillStyle = rgba(c.col, a); g.shadowColor = c.col; g.shadowBlur = 10; g.fillText(c.text, c.x, c.y - u * 16); g.shadowBlur = 0;
    }
    g.restore();
    if (!tut && night.status === 'play' && !night.carrying && night.order.length === 0 && night.trail.length < 3 && now - t0 > 1200 && current.no <= 2) ghostFinger(g, now);
    if (vcap) drawCaption(g, now);
  }
  // The share video's story caption: a card in the sky over the streets (it is drawn on the game's canvas, so both the
  // phone's screen recorder and the web recorder see it), fading in and out.
  function wrapText(g, text, maxW) {
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    if (words.length <= 1 || /[\u0E00-\u0E7F\u3040-\u9FFF]/.test(text)) { // (no spaces between words: break by characters)
      for (const ch of String(text)) { if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch; }
      if (cur) lines.push(cur); return lines;
    }
    for (const w of words) { const next = cur ? `${cur} ${w}` : w; if (g.measureText(next).width > maxW && cur) { lines.push(cur); cur = w; } else cur = next; }
    if (cur) lines.push(cur);
    return lines;
  }
  function drawCaption(g, now) {
    const it = vcap.items.find((x) => now >= x.from && now < x.to);
    if (!it || !it.line) return;
    const a = Math.min(1, (now - it.from) / 350, it.to === Infinity ? 1 : (it.to - now) / 300);
    const cx = L.ox + (W / 2) * L.s, top = L.oy + 64 * L.s, bw = Math.min(W * L.s - 28, 420), pad = 14;
    const lineFont = it.verse ? `italic 500 17px Georgia, 'Noto Serif', serif` : it.big ? `700 17px Outfit, system-ui, sans-serif` : `500 15px Outfit, system-ui, sans-serif`;
    g.save();
    g.font = lineFont;
    const lines = wrapText(g, it.line, bw - pad * 2), lh = it.verse ? 23 : 22;
    const kh = it.kicker ? 20 : 0, rh = it.ref ? 22 : 0, bh = pad * 2 + kh + lines.length * lh + rh;
    g.globalAlpha = a;
    g.fillStyle = 'rgba(8, 12, 40, 0.72)'; g.strokeStyle = 'rgba(255, 215, 140, 0.55)'; g.lineWidth = 1.5;
    g.beginPath(); if (g.roundRect) g.roundRect(cx - bw / 2, top, bw, bh, 14); else g.rect(cx - bw / 2, top, bw, bh); g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'top';
    let y = top + pad;
    if (it.kicker) { g.font = `700 12px Outfit, system-ui, sans-serif`; g.fillStyle = '#ffd77e'; g.fillText(it.kicker.toUpperCase(), cx, y, bw - pad * 2); y += kh; }
    g.font = lineFont; g.fillStyle = '#fff4e0'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4;
    for (const ln of lines) { g.fillText(ln, cx, y); y += lh; }
    g.shadowBlur = 0;
    if (it.ref) { g.font = `600 13px Outfit, system-ui, sans-serif`; g.fillStyle = '#c9c6e6'; g.fillText(`— ${it.ref}`, cx, y + 4, bw - pad * 2); }
    g.restore();
  }
  // A lit stretch: its wire glows (stacked wide faint + thin bright strokes), its pole lamps and their cones, its
  // fairy lights, its drop wires to the lit homes and its neon kerb, in the street's own colour.
  function litStreet(g, row, now, on) {
    const ps = poles(), wy = wireY(row), ground = ROWS_[row], col = ROW_COL[row];
    let any = false;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < ps.length - 1; i++) {
      const k = on(spanOf((ps[i] + ps[i + 1]) / 2)); if (!k) continue; any = true;
      g.beginPath(); catenary(g, ps[i], wy, ps[i + 1], wy, 10);
      g.strokeStyle = rgba(col, 0.1 * k); g.lineWidth = 16; g.stroke();
      g.strokeStyle = rgba(col, 0.22 * k); g.lineWidth = 8; g.stroke();
      g.strokeStyle = rgba(col, 0.9 * k); g.lineWidth = 2.6; g.stroke();
      g.strokeStyle = rgba(col, 0.18 * k); g.lineWidth = 10; g.beginPath(); g.moveTo(ps[i], ground + 8); g.lineTo(ps[i + 1], ground + 8); g.stroke();
      g.strokeStyle = rgba(col, 0.85 * k); g.lineWidth = 2; g.stroke();
      for (const x of [ps[i], ps[i + 1]]) { // the pole lamp, its pool and its cone
        const lx = x + 18, ly = wy + 18;
        g.fillStyle = rgba(PAL.success, 0.25 * k); g.beginPath(); g.arc(lx, ly, 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = rgba(PAL.success, 0.95 * k); g.beginPath(); g.arc(lx, ly, 3, 0, Math.PI * 2); g.fill();
        const cone = g.createLinearGradient(0, ly, 0, ground);
        cone.addColorStop(0, rgba(PAL.success, 0.14 * k)); cone.addColorStop(1, rgba(PAL.success, 0.02 * k));
        g.fillStyle = cone; g.beginPath(); g.moveTo(lx - 4, ly); g.lineTo(lx + 4, ly); g.lineTo(lx + 36, ground); g.lineTo(lx - 36, ground); g.closePath(); g.fill();
      }
    }
    // drop wires from the wire to each lit home on this street
    for (const [i, r] of night.res.entries()) {
      if (r.lost || r.row !== row || !night.lit(i)) continue;
      const k = Math.min(1, (now - (litAt[i] || 0)) / 300);
      g.strokeStyle = rgba(col, 0.75 * k); g.lineWidth = 1.6; g.beginPath(); g.moveTo(r.x, wy + 8); g.lineTo(r.x, ground - BH + 6); g.stroke();
    }
    g.restore();
    if (any) { g.save(); g.globalCompositeOperation = 'lighter'; bulbs(g, row, ps, now, on); g.restore(); }
  }
  function bloom(g, x, ground, k) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(x, ground, 2, x, ground, 46);
    grd.addColorStop(0, rgba(PAL.success, 0.4 * k)); grd.addColorStop(1, rgba(PAL.success, 0));
    g.fillStyle = grd; g.fillRect(x - 50, ground - 36, 100, 50);
    const back = g.createRadialGradient(x, ground - 26, 3, x, ground - 26, 48);
    back.addColorStop(0, rgba(PAL.success, 0.26 * k)); back.addColorStop(0.6, rgba(PAL.mid, 0.07 * k)); back.addColorStop(1, rgba(PAL.mid, 0));
    g.fillStyle = back; g.fillRect(x - 50, ground - 76, 100, 80);
    g.restore();
  }
  // A warm doorway, no figures: the stable's quiet glow.
  function stableGlow(g, x, ground, now) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const k = 0.75 + 0.1 * Math.sin(now / 700);
    const gr = g.createRadialGradient(x, ground - 10, 1, x, ground - 10, 34);
    gr.addColorStop(0, `rgba(255,214,140,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr; g.fillRect(x - 36, ground - 46, 72, 50);
    g.fillStyle = `rgba(255,226,170,${0.8 * k})`; g.fillRect(x - 5, ground - 18, 10, 16);
    g.restore();
  }
  // Wind lanes: blue mist drifting up the lane.
  function drawWind(g, now) {
    for (const r of night.wind) {
      g.save();
      g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
      g.fillStyle = 'rgba(92,192,242,0.07)'; g.fillRect(r.x, r.y, r.w, r.h);
      for (let i = 0; i < 9; i++) {
        const y = r.y + r.h - ((now / 40 + i * (r.h / 9)) % (r.h + 40)) + 20, x = r.x + r.w / 2 + Math.sin(now / 900 + i * 1.7) * r.w * 0.3;
        const gr = g.createRadialGradient(x, y, 2, x, y, r.w * 0.6);
        gr.addColorStop(0, 'rgba(140,210,255,0.16)'); gr.addColorStop(1, 'rgba(140,210,255,0)');
        g.fillStyle = gr; g.fillRect(x - r.w, y - r.w * 0.6, r.w * 2, r.w * 1.2);
      }
      // gusts: curved white streaks blowing across the lane, and a few drifting flakes
      g.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const y = r.y + ((i * 0.37 + 0.11) % 1) * r.h, u = ((now / 1100 + i * 0.29) % 1), x0 = r.x - 20 + u * (r.w + 40), len = 16 + (i % 3) * 8;
        g.strokeStyle = `rgba(235,245,255,${0.3 * Math.sin(u * Math.PI)})`; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x0 - len, y); g.quadraticCurveTo(x0 - len / 2, y - 5 - (i % 2) * 3, x0, y + 1); g.stroke();
      }
      for (let i = 0; i < 6; i++) { const u = ((now / 2300 + i * 0.41) % 1), x = r.x + u * r.w, y = r.y + ((i * 0.53 + u * 0.4) % 1) * r.h; g.fillStyle = 'rgba(235,245,255,0.45)'; g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
  }
  function drawPlayer(g, now) {
    const mood = finished ? 'happy' : 'wait', im = baked(`c-player-${mood}`, 96, 'lit');
    if (!im) return;
    const h = 96, w = h * im.width / im.height, bob = Math.sin(now / 420) * 1.5;
    g.drawImage(im, 4, H - h + 4 + bob, w, h);
  }
  // Your route, as a thread of light (gold for Premium, with sparkle)
  function drawTrail(g, now) {
    const tr = night.trail; if (tr.length < 2) return;
    const gold = isPremium();
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    const path = () => { g.beginPath(); let pen = false; for (const p of tr) { if (!p) { pen = false; continue; } if (pen) g.lineTo(p[0], p[1]); else { g.moveTo(p[0], p[1]); pen = true; } } };
    path(); g.strokeStyle = gold ? 'rgba(255,215,0,0.16)' : 'rgba(255,184,77,0.12)'; g.lineWidth = gold ? 9 : 7; g.stroke();
    path(); g.strokeStyle = gold ? 'rgba(255,226,120,0.85)' : 'rgba(255,214,150,0.55)'; g.lineWidth = gold ? 2.2 : 1.5; g.stroke();
    if (gold) for (let i = 0; i < tr.length; i += 9) { const p = tr[i]; if (!p) continue; const a = 0.5 + 0.5 * Math.sin(now / 200 + i); g.fillStyle = `rgba(255,240,180,${a})`; g.fillRect(p[0] - 1, p[1] - 1, 2, 2); }
    g.restore();
  }
  function drawGhost(g, now) {
    if (!ghost) return;
    const a = (now - ghost.t) / 1500; if (a > 1) { ghost = null; return; }
    g.save(); g.setLineDash([6, 7]); g.lineDashOffset = -now / 30; g.lineCap = 'round';
    g.strokeStyle = `rgba(255,255,255,${0.8 * (1 - a * 0.6)})`; g.lineWidth = 3;
    g.beginPath(); let pen = false;
    for (const p of ghost.pts) { if (!p) { pen = false; continue; } if (pen) g.lineTo(p.x, p.y); else { g.moveTo(p.x, p.y); pen = true; } }
    g.stroke(); g.restore();
  }
  // The first drag, shown by a finger (the first two doors, until a home is lit): it presses the flame (a ripple), drags
  // it along the solver's first move to a home (round a wind lane when that is the better way) leaving a dotted thread, the home
  // sparkles, the finger lifts, and it starts again. With reduced motion it rests on the flame, the way drawn out.
  let tutNight = null, tutPath = null;
  const stillMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function tutorialPath() {
    if (tutNight === night) return tutPath;
    tutNight = night; tutPath = null;
    let r = null;
    try { r = route(night.level, { mask: night.mask, pos: night.pos, f: night.f }); } catch (e) { r = null; }
    const st = r && r.steps && r.steps[0];
    if (st && dist(st.from, night.pos) < 2) tutPath = [{ x: night.pos.x, y: night.pos.y }, ...st.via, { x: night.res[st.to].x, y: night.res[st.to].y }];
    else { // (no route from here: the nearest home that lights by touch, straight)
      let q = null, bd = Infinity;
      for (const c of night.res) { if (c.lost || c.table || c.mood === 'sad') continue; const d = dist(c, night.pos); if (d < bd) { bd = d; q = c; } }
      if (q) tutPath = [{ x: night.pos.x, y: night.pos.y }, { x: q.x, y: q.y }];
    }
    return tutPath;
  }
  // The point at fraction e (0..1) of the way along a path of points.
  function along(pts, e) {
    const seg = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); seg.push(d); total += d; }
    let left = Math.max(0, Math.min(1, e)) * total;
    for (let i = 1; i < pts.length; i++) {
      if (left <= seg[i - 1] || i === pts.length - 1) { const k = seg[i - 1] ? Math.min(1, left / seg[i - 1]) : 1; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k, i }; }
      left -= seg[i - 1];
    }
    return { x: pts[0].x, y: pts[0].y, i: 1 };
  }
  const FINGER_CYCLE = 2600; // ms: press 0-12%, drag 12-72%, sparkle 72-84%, lift 84-100%
  function ghostFinger(g, now) {
    const pts = tutorialPath();
    if (!pts || pts.length < 2) return;
    const a = stillMotion ? 0.06 : (Math.max(0, now - t0 - 1200) / FINGER_CYCLE) % 1; // (it first shows 1.2 s in: begin with the press)
    const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
    const e = a < 0.12 ? 0 : a < 0.72 ? ease((a - 0.12) / 0.6) : 1;
    const at = along(pts, e), end = pts[pts.length - 1];
    const fade = stillMotion ? 1 : a < 0.06 ? a / 0.06 : a < 0.84 ? 1 : 1 - (a - 0.84) / 0.16;
    g.save(); g.setTransform(L.dpr * L.s, 0, 0, L.dpr * L.s, L.dpr * L.ox, L.dpr * L.oy);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // the way, faintly, then the thread drawn so far
    g.setLineDash([5, 7]); g.lineDashOffset = -now / 40;
    g.strokeStyle = `rgba(255,226,168,${0.28 * fade})`; g.lineWidth = 2;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
    if (stillMotion) { g.strokeStyle = 'rgba(255,226,168,.7)'; g.lineWidth = 2.5; g.stroke(); }
    else if (e > 0) {
      g.strokeStyle = `rgba(255,226,168,${0.8 * fade})`; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < at.i; i++) g.lineTo(pts[i].x, pts[i].y); g.lineTo(at.x, at.y); g.stroke();
    }
    g.setLineDash([]);
    // the press: a ring opening round the flame as the finger comes down
    if (!stillMotion && a < 0.2) { const u = a / 0.2; g.strokeStyle = `rgba(255,214,140,${0.9 * (1 - u)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(pts[0].x, pts[0].y, 12 + u * 22, 0, Math.PI * 2); g.stroke(); }
    // the home it reaches: a sparkle
    if (!stillMotion && a >= 0.72 && a < 0.9) {
      const u = (a - 0.72) / 0.18;
      g.strokeStyle = `rgba(255,236,170,${1 - u})`; g.lineWidth = 2;
      for (let k = 0; k < 8; k++) { const ang = (k / 8) * Math.PI * 2, r0 = 8 + u * 10, r1 = 14 + u * 16; g.beginPath(); g.moveTo(end.x + Math.cos(ang) * r0, end.y + Math.sin(ang) * r0); g.lineTo(end.x + Math.cos(ang) * r1, end.y + Math.sin(ang) * r1); g.stroke(); }
    }
    // the touch under the fingertip, and the finger (pressed a little smaller while it drags)
    const press = !stillMotion && a >= 0.08 && a < 0.76 ? 0.92 : 1;
    g.fillStyle = `rgba(255,255,255,${0.55 * fade})`; g.beginPath(); g.arc(at.x, at.y, 7, 0, Math.PI * 2); g.fill();
    const lift = !stillMotion && a >= 0.76 ? (a - 0.76) * 40 : 0, size = 40 * press;
    g.globalAlpha = fade; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText('👆', at.x + size * 0.06, at.y - 3 + lift);
    g.restore();
  }
  // The candle flame, drawn in code (the skin sets its colours; the Christingle wears a red ribbon, the lantern a star).
  function drawFlame(g, x, y, r, now, sk) {
    if (!r) return;
    const fl = 1 + Math.sin(now / 90) * 0.08 + Math.sin(now / 37) * 0.04, fh = r * 2.1 * fl;
    g.save(); g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(x, y - r * 0.6, 1, x, y - r * 0.6, r * 4.2);
    glow.addColorStop(0, rgba(sk.glow, 0.85)); glow.addColorStop(0.35, rgba(sk.glow, 0.32)); glow.addColorStop(1, rgba(sk.glow, 0));
    g.fillStyle = glow; g.fillRect(x - r * 4.4, y - r * 5, r * 8.8, r * 8.8);
    g.restore();
    if (sk.star) { g.save(); g.strokeStyle = rgba(sk.edge, 0.7); g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.9 : r * 2.1; g.lineTo(x + Math.cos(a) * rr, y - r * 0.7 + Math.sin(a) * rr); } g.closePath(); g.stroke(); g.restore(); }
    if (sk.diya) { g.fillStyle = '#8a3b1c'; g.beginPath(); g.ellipse(x, y + r * 0.35, r * 1.2, r * 0.45, 0, 0, Math.PI); g.fill(); }
    if (sk.ribbon) { g.fillStyle = sk.ribbon; g.fillRect(x - r * 0.7, y + r * 0.15, r * 1.4, r * 0.3); }
    const fg = g.createLinearGradient(x, y - fh, x, y);
    fg.addColorStop(0, sk.core); fg.addColorStop(0.5, sk.mid); fg.addColorStop(1, sk.edge);
    g.fillStyle = fg; g.shadowColor = sk.edge; g.shadowBlur = r * 0.8;
    g.beginPath(); g.moveTo(x, y - fh); g.quadraticCurveTo(x + r * 0.95, y - fh * 0.3, x, y + r * 0.2); g.quadraticCurveTo(x - r * 0.95, y - fh * 0.3, x, y - fh); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = rgba(sk.core, 0.95); g.beginPath(); g.ellipse(x, y - fh * 0.32, r * 0.3, r * 0.55, 0, 0, Math.PI * 2); g.fill();
  }
  // Out of flame: the candle gutters to a wisp.
  function wisp(g, x, y, now) {
    g.save();
    for (let i = 0; i < 4; i++) { const a = ((now / 900) + i / 4) % 1; g.fillStyle = `rgba(200,200,220,${0.25 * (1 - a)})`; g.beginPath(); g.arc(x + Math.sin(a * 6 + i) * 4, y - a * 26, 2 + a * 5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(255,140,60,.7)'; g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // ----- Our fireworks on the town: sparks where a home lights; shells from the roofs at the end -----
  let SPARK_CAP = 260;
  function burst(x, y, col, size) {
    const n = Math.round(10 + size * 14);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v = 40 + size * 70 * (0.5 + ((i * 7) % 5) / 8); fx.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, col, t: performance.now(), life: 0.55 + size * 0.3, grav: 90 }); }
  }
  function drawFx(g, now, dt) {
    if (fx.length > SPARK_CAP) fx.splice(0, fx.length - SPARK_CAP);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i], age = (now - f.t) / 1000;
      if (age > f.life) { fx.splice(i, 1); continue; }
      const k = 1 - age / f.life;
      if (f.kind === 'spark') {
        f.vy += (f.grav || 0) * dt; f.x += f.vx * dt; f.y += f.vy * dt; const d = Math.exp(-2 * dt); f.vx *= d; f.vy *= d;
        const tl = f.w ? 0.09 : 0.04; // (a shell's stars draw long glowing streaks; a light's sparks stay short)
        if (f.w) { // a glow added to the sky, then the star itself painted in its own colour (added, amber on blue turns white)
          g.strokeStyle = rgba(f.col, 0.3 * k); g.lineWidth = f.w * 2.8; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - f.vx * tl, f.y - f.vy * tl); g.stroke();
          g.globalCompositeOperation = 'source-over';
        }
        g.strokeStyle = rgba(f.col, k); g.lineWidth = f.w || 1.6; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - f.vx * tl, f.y - f.vy * tl); g.stroke();
        g.globalCompositeOperation = 'lighter';
      } else if (f.kind === 'flash') {
        const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); gr.addColorStop(0, rgba('#fff6d6', 0.8 * k)); gr.addColorStop(0.25, rgba(f.col, 0.4 * k)); gr.addColorStop(1, rgba(f.col, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, f.r, 0, Math.PI * 2); g.fill();
      } else if (f.kind === 'ring') {
        g.strokeStyle = rgba(f.col, 0.9 * k); g.lineWidth = 1.5 + 3 * k; g.beginPath(); g.arc(f.x, f.y, 8 + 40 * (1 - k), 0, Math.PI * 2); g.stroke();
      } else if (f.kind === 'arc') {
        const u = 1 - k, x = f.from.x + (f.to.x - f.from.x) * u, y = f.from.y + (f.to.y - f.from.y) * u - Math.sin(u * Math.PI) * 18;
        g.fillStyle = rgba('#ffe9a8', k); g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
      } else if (f.kind === 'smoke') {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(150,160,190,${0.3 * k})`; g.beginPath(); g.arc(f.x, f.y - (1 - k) * 30, 6 + 12 * (1 - k), 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'lighter';
      }
    }
    g.restore();
  }
  // A shell: rises from (x, y) to the sky and bursts. type: peony | ring | star | big | glitter | cracker
  function shell(x, y, col, type = 'peony', size = 1, delay = 0) {
    shells.push({ x, y, x0: x, ty: type === 'cracker' ? y : Math.max(-L.oy / L.s + 40, 30 + ((x * 13) % 90)) - (type === 'big' ? 20 : 0), col, type, size, at: performance.now() + delay * 1000, up: type !== 'cracker', fired: false });
  }
  function drawShells(g, dt) {
    const now = performance.now();
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      if (now < s.at) continue;
      if (!s.fired) { s.fired = true; if (s.up) lift(s.x); }
      if (s.up && s.y > s.ty) {
        s.y -= Math.max(120, (s.y - s.ty) * 2.6) * dt;
        g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(s.col, 0.9); g.beginPath(); g.arc(s.x, s.y, 1.8, 0, Math.PI * 2); g.fill(); g.restore();
        continue;
      }
      shells.splice(i, 1);
      pop(s);
    }
  }
  function pop(s) {
    const { x, col, type, size } = s, y = s.up ? s.ty : s.y, now = performance.now();
    boom(type === 'cracker' ? 0.3 : Math.min(1, 0.5 + size * 0.3), x);
    const add = (vx, vy, c, life, grav = 40, w = 2.4) => fx.push({ kind: 'spark', x, y, vx, vy, col: c, t: now, life, grav, w });
    fx.push({ kind: 'flash', x, y, col, t: now, life: 0.35, r: type === 'cracker' ? 14 : 30 * size });
    if (type === 'cracker') { for (let i = 0; i < 14; i++) { const a = -Math.PI * (i / 13); add(Math.cos(a) * 60, Math.sin(a) * 80, i % 2 ? '#ffd27a' : col, 0.5, 160); } return; }
    if (type === 'ring') { for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; add(Math.cos(a) * 110 * size, Math.sin(a) * 110 * size, col, 1.3); } return; }
    if (type === 'star') { for (let i = 0; i < 50; i++) { const a = -Math.PI / 2 + Math.floor(i / 10) * (Math.PI * 2 / 5), v = 30 + (i % 10) * 14 * size; add(Math.cos(a) * v, Math.sin(a) * v, i % 3 ? col : '#ffffff', 1.8, 20, 2.2); } fx.push({ kind: 'ring', x, y, col: '#fff6d6', t: now, life: 1.4 }); return; }
    const n = type === 'big' ? 80 : type === 'glitter' ? 80 : 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (i % 3) * 0.05, v = (type === 'big' ? 200 : 150) * size * (0.7 + ((i * 7) % 5) / 10);
      add(Math.cos(a) * v, Math.sin(a) * v, type === 'glitter' ? (i % 2 ? '#ffd700' : '#fff3c4') : col, type === 'glitter' ? 2.4 : 1.5, type === 'glitter' ? 30 : 45, 2.6);
    }
  }
  // The finale: each lit roof fires in the order you lit it (the last one big), cracker rows under cascades of 3 or more,
  // gold peonies for the flame left (one per 10), the ring finale at 3 stars, and the nights' own set pieces.
  // A roof's shell colour: its building's neon; the warm-white houses (and the Lost One) take their street's colour, so the
  // sky is as bright as the town under it.
  const shellCol = (r) => (r.lost ? '#ffd27a' : r.b === 'house' ? ROW_COL[r.row] : NEON[r.b] || ROW_COL[r.row]);
  let finaleTimer = 0, finaleDone = null;
  const skipFinale = () => { if (!finaleDone) return false; finaleDone(); return true; };
  function finale(stars, then) {
    SPARK_CAP = 900;
    // the whole town lights in a wave out from the stretches you lit, so a cleared door looks like the lit street
    const nowMs = performance.now(), litSpans = Object.keys(spanAt).map((k) => k.split(':').map(Number));
    for (let row = 0; row < 3; row++) for (const x of poles()) {
      const k = spanOf(x + 1), key = `${row}:${k}`;
      if (spanAt[key]) continue;
      const d = litSpans.length ? Math.min(...litSpans.map(([r2, k2]) => Math.abs(r2 - row) * 2 + Math.abs(k2 - k))) : row + k;
      spanAt[key] = nowMs + (current.stable ? 1400 : 0) + 120 * d;
    }
    el.root.classList.add('showing');
    // every home lit: across the top, light pours down from above and the words "Heaven is celebrating you" glow
    // over the town while its fireworks play (gone with the finale; still where the phone asks for less motion)
    heaven(true);
    const quiet = current.stable ? 1.4 : 0; // the stable's quiet glow comes before any fireworks
    const seen = new Set(), order = night.order.filter((o) => !seen.has(o.i) && seen.add(o.i));
    let tt = quiet + 0.3;
    if (current.set === 'candles') { // Christmas Eve: a candle-row of ground crackers along the hill, one after another
      for (let row = 2; row >= 0; row--) for (let x = 20; x <= 340; x += 32) { shell(x, ROWS_[row] + 6, '#fff3c4', 'cracker', 1, tt); tt += 0.06; }
    }
    order.forEach((o, k) => {
      const r = night.res[o.i], last = k === order.length - 1;
      shell(r.x, (r.lost ? r.y : ROWS_[r.row] - BH), shellCol(r), last ? 'big' : 'peony', last ? 1.3 : 0.8, tt);
      tt += Math.max(0.14, 1.6 / order.length);
    });
    night.chains.forEach((n, c) => { if (n < 3) return; night.order.filter((o) => o.chain === c).forEach((o, k) => { const r = night.res[o.i]; if (!r.lost) shell(r.x, ROWS_[r.row] + 6, '#ffd27a', 'cracker', 1, tt + k * 0.08); }); });
    const left = Number.isFinite(night.f) ? Math.min(24, Math.floor(night.f / 10)) : 12;
    for (let i = 0; i < left; i++) shell(40 + ((i * 97) % 280), ROWS_[i % 3] - BH, '#ffd27a', 'peony', 0.7, tt + 0.3 + i * 0.12);
    tt += 0.3 + left * 0.12;
    if (stars >= 3) { for (let i = 0; i < 3; i++) shell(90 + i * 90, ROWS_[1] - BH, ['#3ff0ff', '#ff4fa3', '#ffb84d'][i], 'ring', 1.2, tt + i * 0.25); tt += 1; }
    const focus = night.res.find((r) => r.focus) || night.res[0];
    if (current.set === 'candles') { for (let i = 0; i < 5; i++) shell(60 + i * 60, ROWS_[2], i % 2 ? '#ffd27a' : '#ffffff', 'glitter', 1, tt + i * 0.5); tt += 2.6; }
    if (current.set === 'star') { shell(focus.x, ROWS_[focus.row || 0], '#fff6d6', 'star', 1.4, tt); tt += 2; }
    if (current.set === 'epiphany') { shell(W / 2, ROWS_[0], '#ffd700', 'star', 1.6, tt); shell(W / 2, ROWS_[0], '#ffd700', 'glitter', 1.6, tt + 0.1); ['#ffd700', '#ffffff', '#e0303a'].forEach((c, i) => shell(80 + i * 100, ROWS_[1], c, 'big', 1.1, tt + 1 + i * 0.3)); tt += 2.8; }
    if (current.set === 'newyear') { for (let i = 0; i < 4; i++) shell(50 + i * 85, ROWS_[1], ['#3ff0ff', '#ff4fa3', '#ffd700', '#ffffff'][i], 'big', 1.1, tt + i * 0.2); tt += 1.4; }
    const done = () => { if (!finaleTimer) return; clearTimeout(finaleTimer); finaleTimer = 0; finaleDone = null; SPARK_CAP = 260; el.root.classList.remove('showing'); heaven(false); then(); };
    finaleDone = done;
    finaleTimer = setTimeout(done, Math.min(12, tt + 1.6) * 1000);
  }
  function cancelFinale() { if (!finaleTimer) return; clearTimeout(finaleTimer); finaleTimer = 0; finaleDone = null; SPARK_CAP = 260; shells = []; if (el) { el.root.classList.remove('showing'); heaven(false); } }
  function heaven(on) {
    const h = el && el.heaven;
    if (!h) return;
    if (!on) { h.classList.remove('on'); h.hidden = true; return; }
    h.hidden = false; h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); // (from the start each time)
  }

  // ----- Links: #plf= (a flame passed on) and #plvs= (beat my light) -----
  function readLink() {
    const m = location.hash.match(/^#(plf|plvs)=([A-Za-z0-9_-]+)$/);
    if (!m) return null;
    const link = api.decodeFlame(m[2]);
    return link ? { link: cleanNames(link), kind: m[1] === 'plvs' ? 'beat' : 'flame' } : null;
  }
  async function openLink() {
    const got = readLink(), d = D();
    if (!got) { // cut short, mistyped or not a light link: say so kindly, and leave the paste box open for the right one
      if (!/^#(plf|plvs)=/.test(location.hash)) return;
      history.replaceState(null, '', location.pathname + location.search);
      track('pl_link_bad', {});
      if (d && !d.native()) { toast(t('That doesn’t look like a light link')); return; } // (the website: nothing to open)
      await open('link');
      if (el && !el.intro.hidden) $('#plPaste').open = true;
      toast(t('That doesn’t look like a light link'));
      return;
    }
    if (d && !d.native()) { d.toApp('light'); return; } // the website sends links to the app (Google Play without it)
    history.replaceState(null, '', location.pathname + location.search);
    track('pl_link_open', { kind: got.kind, gen: got.link.g });
    incoming = got;
    keepPending();
    await open('link');
  }
  if (root.addEventListener) {
    root.addEventListener('hashchange', () => { if (/^#(plf|plvs)=/.test(location.hash)) openLink(); });
    if (/^#(plf|plvs)=/.test(location.hash)) { const wait = () => (root.LUTSGame && root.LUTSDuel ? openLink() : setTimeout(wait, 300)); setTimeout(wait, 800); }
  }

  // ----- Opening and closing -----
  async function open(how) {
    if (!el) build();
    const g = game();
    prog = load();
    pendingLink();
    try { await doors(); } catch (e) { if (g) g.toast(t('Couldn’t load the doors. Try again.')); return; }
    if (g) { g.resume(); g.enter(); }
    el.root.hidden = false;
    document.body.classList.add('pl-open');
    if (root.LUTSTrack) root.LUTSTrack.screen('pass_light');
    if (incoming || !me) showIntro();
    else { sendReceipt(); if (how === 'daily') { const lv = tonightDoor(); if (lv) play(lv); else showDoors(); } else showDoors(); }
  }
  function close() {
    if (!el || el.root.hidden) return;
    if (root.LUTSTrack) { if (night && night.status === 'play' && night.order.length) root.LUTSTrack.levelEnd(MODE, 'quit'); root.LUTSTrack.screen('home'); }
    cancelFinale(); stopHint();
    el.root.hidden = true;
    el.root.classList.remove('showing', 'pl-dark');
    document.body.classList.remove('pl-open');
    cancelAnimationFrame(raf); raf = 0;
    cancelAnimationFrame(handRaf); handRaf = 0; cancelAnimationFrame(skyRaf); skyRaf = 0; // (the hand and the sky stop too)
    night = null;
    if (me) incoming = null; // (a friend's light not received yet stays: Pass the Light shows it again when opened)
    if (game()) game().leave();
    tile();
  }
  // Android Back: a box, then the finale, then the result or a door, then the doors, then home.
  api.back = () => {
    if (!el || el.root.hidden) return false;
    if (!el.hintBox.hidden) el.hintBox.hidden = true;
    else if (!el.tut.hidden) { if (tut && tut.step !== 'done') skipTut(); else hideTip(); } // (the tutorial card first, never in Back's way)
    else if (!el.pass.hidden) closePass();
    else if (skipFinale()) { /* on to the story card */ }
    else if (!el.story.hidden) { el.story.hidden = true; showResult(); }
    else if (!el.play.hidden || !el.result.hidden) showDoors();
    else close();
    return true;
  };
  api.open = open;
  api.close = close;
  api.night = () => night;
  api.current = () => current;
  api.me = () => me;
  api.layoutInfo = () => ({ ...L });
  api.passCard = (d) => passCard(d || ''); // (the picture a pass shares: tests look at it)
  api.levelAt = (L) => levelAt(L); // (tests)
  api.firstOpenLevel = () => firstOpenLevel();
  api.tomorrowLine = () => tomorrowLine();
  api.tutorial = () => (tut ? tut.step : prog.tut && prog.tut.done ? 'done' : 'none');
  api.fingerPath = () => (night ? tutorialPath() : null); // (the first-drag finger's way, for the tests)
  // The home tile: tonight's door and the countdown, and the Advent Town strip (one window per cleared door).
  function tile() {
    const note = $('#tilePassLight');
    if (!note) return;
    prog = load();
    const d = today(), xmas = daysTo(api.SEASON.christmas), i = data ? doorIndex(d) : -1;
    const done = Object.keys(prog.stars).some((k) => k.endsWith(d) && prog.stars[k] > 0);
    const n = cleared();
    $('#btnPassLight').classList.toggle('soon', !done && n > 0);
    const door = inSeason(d) ? tf('Door {0}', dayNum(d) - dayNum(api.SEASON.from) + 1) : t('Tonight’s Light');
    note.textContent = done ? `${door} · ${t('lit tonight')}` : xmas > 0 && inSeason(d) ? `${door} · ${tf('{0} nights to Christmas', xmas)}` : n ? `${door} · ${t('is waiting')}` : t('One candle lights the whole town');
    const strip = $('#tilePlTown');
    if (strip) {
      strip.textContent = '';
      for (let k = 0; k < 25; k++) { const w = document.createElement('i'); const key = api.doorKey(`2026-12-${pad2(k + 1)}`); if (prog.stars[key]) w.className = 'on'; strip.append(w); }
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    const b = $('#btnPassLight');
    if (b) b.addEventListener('click', () => open());
    tile();
    if (/^#light\b/.test(location.hash)) { if (game()) open('daily'); else root.addEventListener('luts:game', () => open('daily'), { once: true }); }
  });
  root.addEventListener('focus', () => { if (!el || el.root.hidden) tile(); });
  root.addEventListener('luts:premium-changed', () => { if (!el || el.root.hidden) return; if (!el.doors.hidden) renderPicks(); hudKey = ''; hud(); });
})(typeof window !== 'undefined' ? window : globalThis);
