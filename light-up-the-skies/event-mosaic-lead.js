/* Light Up the Skies — Photo Mosaic leader: window.ESMLead (reports/Photo mosaic events design.md §6.2, §6.3, §6.4,
   §6.6; build plan P0-C).

   One staff screen per event places the photos and publishes the layout es/{code}/mz; every other screen only draws it.
   That screen holds the RTDB lease es/{code}/lk/mz {u, un, s}:
     - un = now + 90 s, renewed every 30 s, so a dead leader is replaced within about 90 s.
     - Grace (how long the lease must have run out before this screen takes it): 'main' wall 0, other walls 15 s, the
       host console 30 s. Walls stay awake, so a wall normally leads. The grace counts only from a lease that existed:
       one never written (lk/mz absent) is taken at once whatever the prio, by a 'wall' or 'host' page too. A page that
       must wait before a first lease gates itself before start() (the host console's own 30 s, design §6.2).
     - s is this page's id (the ES.polls.lead pattern, copied, not shared): a wall and the host console on one phone,
       or a laptop and a phone on one account, share one uid, and the rules let a uid rewrite its own lease. The id is
       kept in sessionStorage luts:es-lk-sid:{code}, so a reloaded page knows its own lease again. After taking the
       lease the page reads it once more (the last write wins). A refusal (DENIED) re-syncs the clock once: the rules
       judge un against the server's clock. stop() hands the lease back with un = now.
     - A Web Lock es-mz-{code} keeps it to one window per machine; another window waits in line.
     - The rules also take a publish only from the holder (lk/mz/u, un > now) and only with a larger mz/s, so a stale
       or second leader cannot overwrite the layout.
   Takeover: GET es/{code}/mz once (ids, a, h, n, s, rv, c, k, tg). k (the packed mz) wins over opts.mz. tg is
   measured with ESM.describeTarget; then adopt() keeps the published cells exactly and carries on incrementally, so a
   change of leader never reshuffles the art. A layout from another grid (mz/bad-input) or a broken one (mz/bad-id) is
   replaced by solve(). create({completed: !!(c || rv)}): Reveal implies Complete (build plan Q5).
   tg is the grid's (cols·3)×(rows·3) JPEG. A new size reaches es/{code}/mz as k first and the picture at that size a
   moment later (the host's Settings), so a JPEG of another size is read again every 3 s (state().error
   'mz/target-size') for up to 20 s before the leader takes it as it is, scaled, as every screen then draws it. (Without
   the wait a leader that heard k first would place every photo against the old picture until the next takeover.)
   Input rules (build plan P0-C, Q7, Q12):
     - Place only st === 1 && !hidden && kd !== 'v' && !(rv > now); selfies (g<seat>) only when unpackMz(mz).selfies.
     - Remove only on an explicit st 2 or 3, or hidden (a report: the page decides; on mosaic events n ≥ 3 or one
       child or rude report). A disappearance and st 4 (expiry after fu) are ignored, and nothing is removed after
       closesAt: the art stays whole after the event. (Turning selfie tiles off is a setting, not a removal: the
       selfies leave whenever the host asks.)
     - New photos are placed in (t, id) order, t = the server `at` of the upload (never mt): the order a replay uses.
     - Stubs (adopted ids this device has no descriptor for) are removed 45 s after the takeover once the page's
       source has done its first full sync (source.ready(), when the page can tell: a takeover on a cold cache must
       not wipe the published art), after 5 minutes whatever it says, and before closesAt only, so a takeover cannot
       stay "settling" for ever.
     - A setting change (selfie tiles) replays; another grid starts afresh; new plan caps rebuild once.
     - mz/ids holds at most 24,000 characters (legacy big plans, Q9): when the next photo would not fit, no more are
       admitted and state().full is true. Later photos still get their hero slides on the wall.
   Descriptors: describe() at the native aspect from the 240 px t (photos) or im (selfies), in event-mosaic-worker.js
   (a Worker: importScripts('event-mosaic.js') and OffscreenCanvas). The solver state lives in that Worker too, so a
   replay never stalls the wall's frames. Without a usable Worker (some TV browsers) the same core runs on the page
   (EM.image.decode and a canvas). Each descriptor is cached in IndexedDB blobs `${code}/w/mzd/${id}` = {v, d, t}
   (under w/, so the wall's purgeCache clears it), read at most once per id and takeover. A picture that does not open
   is tried again after 30 s, 1, 2, 4 … at most 10 minutes, never dropped for good.
   Publishing: one PATCH of es/{code}/mz from ESM.publishBody (q and n only when known, seats that dropped out set to
   null), at most every 5 s and only when something changed; at once when rv or c appear. Every publish carries s + 1
   and then rings the staff bell 'z'. The leader reads mz/k every 10 s, and mz/rv and mz/c until the art is complete
   (poke() reads them at once: call it on bell 'z' or 's').
   At governor level 3 (paused or over quota) nothing is published, the completed art after a Reveal or Complete
   included: the lease is kept and the layout goes out once the level drops (the walls still play the Reveal from
   mz/rv, over the art they have). mz/k, rv and c are not read then either. Whether Reveal and Complete should go out
   anyway is an open product call.

   API
     ESMLead.start(code, {mz, cap, closesAt, prio: 'main'|'wall'|'host', source, onState, onLayout}) → handle
       mz        events/{code}.mz (the packed integer); es/{code}/mz/k wins once read
       cap       the plan caps {lim, pg} (pub.cap); else source.pub().cap, else ES.pub.cached(code).cap
       closesAt  ms; else pub.c
       source    {items() → [{id, kind, seat, t, st, rv, hidden, kd}] (or a Promise), thumb(id) → bytes | null (or a
                 Promise), on(f) → unsubscribe, pub?() → pub, ready?() → true once the page's first full sync of its
                 items is done (absent: taken as done)}. id is the ESM id (g<seat> a selfie, x-… a starter, else the
                 media id: ESM.esmIdOf); the kind is read off the id (ESM.kindOfId), so a wall kind cannot leak in.
       onState(state)   after every round
       onLayout({ids, a, x, s, f, q, n, homes})   when the layout in es/{code}/mz changes (after a takeover too), so
                 the leading wall draws and caches it without reading it back
     handle.stop() → Promise          hands the lease back (the same Promise on every call). ESMLead.start for this
                                      code meanwhile waits for it, then keeps the tab's lease id
     handle.poke({rv, c, k}?)         a round now; hints spare the reads (rv or c: complete now; k: settings)
     handle.update({mz, cap, closesAt, rv, c})   new settings from the page
     handle.state() → {lead, lease, ready, queued, prio, sid, mode 'worker'|'main', settling, completed, full, frozen,
                       sources, stubs, pending, s, x, f, q, publishes, lastPub, mz, error}
     handle.layout() → the last onLayout value;  handle.descriptor(id) → Uint8Array | null (for the renderer's tint)
     ESMLead.state(code?), ESMLead.tune(o) (tests), ESMLead.version

STRINGS:
(none: the leader shows nothing; the pages word its state)
*/
(function (root) {
  'use strict';
  if (root.ESMLead) return;

  const SEC = 1e3;
  const TUNE = {
    lease: 90 * SEC, renew: 30 * SEC, retry: 10 * SEC,
    grace: { main: 0, wall: 15 * SEC, host: 30 * SEC },
    tick: 5 * SEC, pubGap: 5 * SEC, marks: 10 * SEC, marksMin: 2 * SEC, stubWait: 45 * SEC, stubMax: 300 * SEC, picWait: 15 * SEC, debounce: 400,
    badWait: 30 * SEC, badMax: 600 * SEC,
    retryLoad: 15 * SEC, denyWait: 60 * SEC, pingMs: 8 * SEC, callMs: 90 * SEC, describers: 4, worker: true,
    tgRetry: 3 * SEC, tgWait: 20 * SEC,
  };
  const noop = () => {};
  const mzErr = (code, message) => { const e = new Error(message || code); e.code = code; return e; };
  const codeOf = (e) => String((e && (e.code || e.message)) || e);
  const warn = (what, e) => { try { if (root.console) console.warn(`ESMLead ${what}:`, codeOf(e)); } catch (x) { /* none */ } };
  const isNat = (v) => v !== null && v !== '' && v !== undefined && Number.isInteger(+v) && +v >= 0;
  const goodD = (d) => !!d && typeof d.length === 'number' && d.length >= 27 && d.length <= 108 && d.length % 27 === 0;
  const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function randId(n) {
    let r = null;
    try { r = root.crypto && root.crypto.getRandomValues ? root.crypto.getRandomValues(new Uint8Array(n)) : null; } catch (e) { r = null; }
    let s = '';
    for (let i = 0; i < n; i++) s += ALNUM[(r ? r[i] : Math.floor(Math.random() * 256)) % ALNUM.length];
    return s;
  }
  async function toU8(x) {
    if (!x) return null;
    if (x instanceof Uint8Array) return x;
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    if (x instanceof ArrayBuffer || Object.prototype.toString.call(x) === '[object ArrayBuffer]') return new Uint8Array(x);
    if (typeof Blob !== 'undefined' && x instanceof Blob) return new Uint8Array(await x.arrayBuffer());
    return null;
  }

  // The pixel size of a JPEG data URL (its first frame header), or null when it cannot tell (not a JPEG, or the header
  // is not in the first 3 KB): the caller then takes the picture as it is.
  function jpegSize(ESM, url) {
    const str = String(url || ''), i = str.indexOf(',');
    if (i < 0 || !/^data:image\/jpeg;base64$/i.test(str.slice(0, i))) return null;
    let b;
    try { b = ESM.b64dec(str.slice(i + 1, i + 1 + 4096).replace(/[^A-Za-z0-9+/]/g, '')); } catch (e) { return null; }
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    for (let p = 2; p + 9 <= b.length;) {
      if (b[p] !== 0xff) return null;
      const m = b[p + 1];
      if (m === 0xff) { p++; continue; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;
      const len = (b[p + 2] << 8) | b[p + 3];
      if (len < 2) return null;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[p + 5] << 8) | b[p + 6], w: (b[p + 7] << 8) | b[p + 8] };
      p += 2 + len;
    }
    return null;
  }

  // The Worker and the engine host sit beside this file.
  const BASE = (() => { try { const s = typeof document !== 'undefined' && document.currentScript; return s && s.src ? s.src : ''; } catch (e) { return ''; } })();
  const urlOf = (f) => { try { return BASE ? new URL(f, BASE).href : f; } catch (e) { return f; } };

  // ------------------------------------------------------------------------------------------------ engines ---
  // An engine is {mode, call(op, args, transfer?, ms?) → Promise, close()} over event-mosaic-worker.js's core.
  function proxy(worker, url) {
    const pending = new Map();
    let seq = 0, dead = '';
    const close = (why) => {
      if (dead) return;
      dead = why || 'closed';
      for (const r of pending.values()) { clearTimeout(r.timer); r.reject(mzErr('mz/no-worker', dead)); }
      pending.clear();
      try { worker.terminate(); } catch (e) { /* gone */ }
      if (url) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }
    };
    worker.onmessage = (e) => {
      const m = (e && e.data) || {}, r = pending.get(m.id);
      if (!r) return;
      pending.delete(m.id); clearTimeout(r.timer);
      if (m.ok) r.resolve(m.result); else r.reject(mzErr(m.code || 'mz/error', m.message));
    };
    worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); close('worker failed'); };
    return {
      mode: 'worker',
      call(op, args, transfer, ms) {
        if (dead) return Promise.reject(mzErr('mz/no-worker', dead));
        return new Promise((resolve, reject) => {
          const id = ++seq;
          const timer = setTimeout(() => close('worker timed out'), ms || TUNE.callMs);
          pending.set(id, { resolve, reject, timer });
          try { worker.postMessage(Object.assign({}, args, { id, op }), transfer || []); } catch (e) {
            pending.delete(id); clearTimeout(timer); reject(mzErr('mz/no-worker', codeOf(e)));
          }
        });
      },
      close,
    };
  }
  async function fetchText(url) {
    const r = await fetch(url);
    if (!r.ok) throw mzErr('mz/no-worker', `HTTP ${r.status}`);
    return r.text();
  }
  // A file Worker first (it loads event-mosaic.js itself); if that does not start (a WebView that will not serve a
  // Worker script), a blob Worker made of both files, as EM's pool is. Each must answer ping with a canvas.
  async function spawnWorker() {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return null;
    const ways = [
      async () => ({ w: new Worker(urlOf('event-mosaic-worker.js')), url: '' }),
      async () => {
        if (typeof fetch !== 'function' || typeof Blob === 'undefined' || !root.URL || !URL.createObjectURL) throw mzErr('mz/no-worker');
        const [lib, core] = await Promise.all([fetchText(urlOf('event-mosaic.js')), fetchText(urlOf('event-mosaic-worker.js'))]);
        const url = URL.createObjectURL(new Blob([lib, '\n;\n', core], { type: 'text/javascript' }));
        return { w: new Worker(url), url };
      },
    ];
    for (const way of ways) {
      let e = null;
      try {
        const made = await way();
        e = proxy(made.w, made.url);
        const r = await e.call('ping', {}, [], TUNE.pingMs);
        if (r && r.canvas && r.bitmap && r.esm) return e;
      } catch (x) { /* the next way */ }
      if (e) e.close('no canvas in the Worker');
    }
    return null;
  }
  let coreP = null;
  function loadCore() {
    if (root.ESMCore) return Promise.resolve(root.ESMCore);
    if (typeof document === 'undefined') return Promise.reject(mzErr('mz/no-engine', 'event-mosaic-worker.js is not loaded'));
    if (!coreP) {
      coreP = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = urlOf('event-mosaic-worker.js'); s.async = true;
        s.onload = () => (root.ESMCore ? resolve(root.ESMCore) : reject(mzErr('mz/no-engine', 'no ESMCore')));
        s.onerror = () => reject(mzErr('mz/no-engine', 'event-mosaic-worker.js did not load'));
        (document.head || document.documentElement).appendChild(s);
      }).catch((e) => { coreP = null; throw e; });
    }
    return coreP;
  }
  async function mainEngine() {
    const C = await loadCore();
    const core = C.makeCore({ ESM: root.ESM, decode: C.pageDecode });
    return { mode: 'main', call: (op, args) => core.handle(op, args || {}), close: () => { core.handle('reset', {}).catch(noop); } };
  }

  const live = new Map(); // code → handle: one leader per event in a page
  const sidsLive = new Set(); // `${code}:${sid}` of the leaders running in this page

  function create(code, opts, prior) {
    const ES = root.ES, ESM = root.ESM;
    const prio = Object.prototype.hasOwnProperty.call(TUNE.grace, opts.prio) ? opts.prio : 'main';
    const source = opts.source;
    const LK = `es/${code}/lk/mz`, NODE = `es/${code}/mz`, DKEY = (id) => `${code}/w/mzd/${id}`;
    const now = () => ES.clock.now();
    const grace = () => +TUNE.grace[prio] || 0;

    // This page's lease id (ES.polls.lead). A second leader in the same page gets an id of its own. A leader that
    // replaces one still handing the lease back (prior: its stop()) waits for that first, so it keeps the tab's id and
    // takes the lease again at once, instead of waiting out the grace (30 s on the host console) as a stranger.
    const SID_KEY = `luts:es-lk-sid:${code}`;
    let sid = '';
    function takeSid() {
      try { sid = String(root.sessionStorage.getItem(SID_KEY) || ''); } catch (e) { /* no storage */ }
      if (!/^[A-Za-z0-9]{10}$/.test(sid) || sidsLive.has(`${code}:${sid}`)) {
        const kept = /^[A-Za-z0-9]{10}$/.test(sid);
        sid = randId(10);
        if (!kept) { try { root.sessionStorage.setItem(SID_KEY, sid); } catch (e) { /* no storage */ } }
      }
      sidsLive.add(`${code}:${sid}`);
    }

    const P = {
      stopped: false, stopP: null, running: false, queued: false, lease: false, leaseUntil: 0, leaseUid: '', otherUntil: 0, resynced: false, leasing: null,
      ready: false, retryAt: 0, takenAt: 0, fresh: true, regrid: false, rebuild: false,
      mzN: 0, mzU: null, cap: opts.cap || null, closesAt: +opts.closesAt || 0, completed: false, hintDone: false, marksAt: 0, pokeMarks: false,
      eng: { ids: [], stubs: [], settling: false, completed: false, idsLen: 0 },
      engine: null, engineP: null, forceMain: false,
      desc: new Map(), bad: new Map(), picAt: new Map(), idbMiss: new Set(),
      s: 0, prev: null, prevHomes: {}, dirty: false, urgent: false, lastPub: -Infinity, publishes: 0, denied: 0, denyUntil: 0,
      layout: null, full: false, pending: 0, frozen: false, error: '', tgOff: null,
      timers: {}, loop: null, unsub: null, releaseLock: null,
    };

    // ------------------------------------------------------------------------------------------- settings ---
    function setMz(n) {
      const u = ESM.unpackMz(n);
      if (!u) return false;
      const old = P.mzU;
      P.mzN = n; P.mzU = u;
      if (!old || !P.ready) return true;
      // Another grid (only before the first placement, the host's Settings say): start afresh with its picture. The
      // published a is the old grid's, and a portrait switch keeps the cell count, so it must not be adopted.
      if (old.grid !== u.grid || old.portrait !== u.portrait) { P.ready = false; P.regrid = true; later(50); return true; }
      // Selfie tiles on: a full replay with the selfies in the seed layer. Off: removing them is the replay.
      if (old.selfies !== u.selfies) { if (u.selfies) P.fresh = true; P.dirty = true; }
      if (old.tint !== u.tint) P.dirty = true; // colour match moves q, not a cell
      return true;
    }
    setMz(+opts.mz);
    function pubNow() {
      try { if (source && typeof source.pub === 'function') { const p = source.pub(); if (p) return p; } } catch (e) { /* the page's */ }
      return (ES.pub && ES.pub.cached && ES.pub.cached(code)) || null;
    }
    function capNow() {
      const p = pubNow(), c = P.cap || (p && p.cap) || null;
      return c && +c.lim > 0 && +c.pg > 0 ? { lim: +c.lim, pg: +c.pg } : null;
    }
    function closesAt() {
      if (P.closesAt) return P.closesAt;
      const p = pubNow();
      return p && +p.c > 0 ? +p.c : 0;
    }

    // ---------------------------------------------------------------------------------------------- lease ---
    const mine = (lk, uid) => !!lk && lk.u === uid && (!lk.s || lk.s === sid);
    // The rules count a lease as free only once un < now (strictly): one handed back this very millisecond is not.
    const theirs = (lk, uid, t) => !!lk && !mine(lk, uid) && +lk.un + grace() >= t;
    function lose() { P.lease = false; P.ready = false; }
    function leaseTick() {
      if (P.leasing) return P.leasing;
      P.leasing = leaseRound().finally(() => { P.leasing = null; });
      return P.leasing;
    }
    async function leaseRound() {
      if (P.stopped) return;
      let uid = ES.staff.uid();
      if (!uid) { try { if (ES.staff.token) await ES.staff.token(); } catch (e) { /* offline */ } uid = ES.staff.uid(); }
      if (!uid) { lose(); return; }
      const t0 = now();
      if (!P.lease && t0 < P.otherUntil) return;
      let lk;
      try { lk = await ES.db.get(LK, { auth: true }); } catch (e) {
        if (e && e.code === 'DENIED') lose(); // not staff (any more)
        else if (P.lease && now() > P.leaseUntil) lose(); // offline past the lease: another screen may lead now
        return;
      }
      if (P.stopped) return;
      const t = now();
      if (theirs(lk, uid, t)) { lose(); P.otherUntil = Math.min(+lk.un + grace(), t + 15 * SEC); return; }
      const was = P.lease;
      try {
        await ES.db.put(LK, { u: uid, un: Math.round(t + TUNE.lease), s: sid }, { auth: true });
        P.leaseUid = uid;
        if (!was) {
          // Two pages of one account may both have seen it free: the last write wins, so look once more.
          const again = await ES.db.get(LK, { auth: true });
          if (!again || again.s !== sid || again.u !== uid) { lose(); P.otherUntil = t + 30 * SEC; return; }
        }
        P.lease = true; P.leaseUntil = t + TUNE.lease - 5 * SEC; P.resynced = false;
        // stopped while this round ran: it may have renewed the lease after stop() handed it back, so hand it back again
        if (P.stopped) { await release(); return; }
        if (!was || !P.ready) tick();
      } catch (e) {
        if (e && e.code === 'DENIED') {
          lose();
          // The rules refuse un more than 120 s ahead of the server: a clock running fast looks like a refusal. Set it
          // from the server once and try again, rather than never lead.
          if (!P.resynced) { P.resynced = true; await ES.clock.sync(code).catch(noop); return leaseRound(); }
          P.otherUntil = t + 60 * SEC;
        } else if (P.lease && now() > P.leaseUntil) lose();
      }
    }
    async function release() {
      if (!P.lease) return;
      P.lease = false; P.ready = false;
      try { await ES.db.put(LK, { u: P.leaseUid || ES.staff.uid(), un: Math.round(now()), s: sid }, { auth: true }); } catch (e) { /* it runs out by itself */ }
    }
    function kickLease() {
      clearTimeout(P.timers.lease);
      if (P.loop && !P.stopped) P.timers.lease = setTimeout(P.loop, 0);
    }

    // --------------------------------------------------------------------------------------------- engine ---
    async function engine() {
      if (P.engine) return P.engine;
      if (!P.engineP) {
        P.engineP = (async () => {
          let e = null;
          if (TUNE.worker && !P.forceMain) e = await spawnWorker().catch(() => null);
          if (!e) e = await mainEngine();
          if (P.stopped) { e.close('stopped'); throw mzErr('mz/stopped'); }
          P.engine = e;
          return e;
        })().finally(() => { P.engineP = null; });
      }
      return P.engineP;
    }
    async function eng(op, args, transfer) {
      const e = await engine();
      let r;
      try { r = await e.call(op, args || {}, transfer); } catch (x) {
        if (x && x.code === 'mz/no-worker' && P.engine === e) {
          // The Worker died or hung: carry on on this page, from a fresh takeover (its solver state went with it).
          P.engine = null; P.forceMain = true; P.ready = false; e.close('dropped');
        }
        throw x;
      }
      if (r && Array.isArray(r.ids)) P.eng = { ids: r.ids, stubs: r.stubs || [], settling: !!r.settling, completed: !!r.completed, idsLen: +r.idsLen || 0 };
      return r;
    }

    // ---------------------------------------------------------------------------------------- descriptors ---
    // A picture that did not open is tried again after 30 s, then 1, 2, 4 … at most 10 minutes: one failed decode (a
    // busy phone, a GPU hiccup) must not keep an approved photo out of the picture for the rest of the event, and a
    // takeover's stub gets a second try before its 45 s are up.
    const badNow = (id) => { const b = P.bad.get(id); return !!b && b.at > now(); };
    async function descOf(id, item) {
      const have = P.desc.get(id);
      if (have) return have;
      let rec = null;
      // IndexedDB once per id and takeover: only the leader writes these records, and one window per machine leads
      // (the Web Lock), so a miss stays a miss. Re-reading every stub every round would load a TV's main thread.
      if (!P.idbMiss.has(id)) {
        try { rec = await ES.idb.get('blobs', DKEY(id)); } catch (e) { rec = null; }
        if (rec && goodD(rec.d)) { P.desc.set(id, rec); return rec; }
        P.idbMiss.add(id);
      }
      if (!item || badNow(id) || !source || typeof source.thumb !== 'function') return null;
      if ((P.picAt.get(id) || 0) > now()) return null; // no picture on this device a moment ago: not every round
      let bytes = null;
      try { bytes = await toU8(await source.thumb(id)); } catch (e) { bytes = null; }
      if (!bytes || !bytes.length) { P.picAt.set(id, now() + TUNE.picWait); return null; }
      if (P.stopped) return null;
      P.picAt.delete(id);
      let r;
      try { const copy = bytes.slice(); r = await eng('describe', { bytes: copy.buffer }, [copy.buffer]); } catch (e) {
        if (e && e.code === 'mz/decode') {
          const n = ((P.bad.get(id) || {}).n || 0) + 1;
          P.bad.set(id, { n, at: now() + Math.min(TUNE.badMax, TUNE.badWait * Math.pow(2, n - 1)) });
        }
        return null;
      }
      if (!r || !goodD(r.d)) return null;
      P.bad.delete(id);
      rec = { v: 1, d: r.d, t: +item.t || 0 };
      P.desc.set(id, rec);
      try { await ES.idb.put('blobs', DKEY(id), rec); } catch (e) { /* memory only */ }
      return rec;
    }
    async function describeAll(list) {
      const out = new Map();
      let i = 0;
      const lane = async () => {
        while (i < list.length && !P.stopped && P.ready) {
          const x = list[i++];
          const rec = await descOf(x.id, x.item).catch(() => null);
          if (rec) out.set(x.id, rec);
        }
      };
      const lanes = [];
      for (let k = 0; k < Math.max(1, TUNE.describers | 0); k++) lanes.push(lane());
      await Promise.all(lanes);
      return out;
    }

    // ----------------------------------------------------------------------------------------- the rounds ---
    async function takeover() {
      const node = (await ES.db.get(NODE, { auth: true })) || {};
      if (P.stopped || !P.lease) return;
      const k = +node.k;
      if (ESM.unpackMz(k)) { P.mzN = k; P.mzU = ESM.unpackMz(k); }
      if (!P.mzU) throw mzErr('mz/not-mosaic', 'This event is not a mosaic');
      if (typeof node.tg !== 'string' || !node.tg) throw mzErr('mz/no-target', 'The mosaic picture is missing');
      const cap = capNow();
      if (!cap) throw mzErr('mz/no-cap', 'The plan caps are not known yet');
      const g = ESM.gridDims(P.mzU.grid, P.mzU.portrait);
      // a picture of another size: the new grid's is on its way (the host writes k first); wait a little for it
      const sz = jpegSize(ESM, node.tg), gk = `${g.cols}x${g.rows}`;
      if (sz && (sz.w !== g.cols * 3 || sz.h !== g.rows * 3)) {
        if (!P.tgOff || P.tgOff.key !== gk) P.tgOff = { key: gk, since: now() };
        if (now() - P.tgOff.since < TUNE.tgWait) throw mzErr('mz/target-size', `The mosaic picture is ${sz.w}×${sz.h}, not ${g.cols * 3}×${g.rows * 3}`);
        warn('takeover', mzErr('mz/target-size', 'taken as it is, scaled'));
      } else P.tgOff = null;
      P.completed = +node.c > 0 || +node.rv > 0;
      P.idbMiss.clear(); // the cache is read once more per takeover
      await eng('init', { cols: g.cols, rows: g.rows, tg: node.tg, code, lim: cap.lim, pg: cap.pg, completed: P.completed });
      P.fresh = true;
      if (!P.regrid && typeof node.a === 'string' && node.a) {
        try {
          await eng('adopt', { ids: typeof node.ids === 'string' ? node.ids : '', a: node.a, h: node.h && typeof node.h === 'object' ? node.h : null, n: node.n || null });
          P.fresh = false;
        } catch (e) {
          if (!e || (e.code !== 'mz/bad-input' && e.code !== 'mz/bad-id')) throw e;
          warn('adopt', e); // another grid, or a broken layout: solve() after the first sync
        }
      }
      // The old leader may have died between Reveal (or Complete) and its next publish: fill the placeholders now
      // (or as soon as the takeover settles). A fresh layout is filled by solve().
      if (P.completed && !P.fresh) await eng('complete', {});
      P.regrid = false; P.rebuild = false;
      P.s = Math.max(0, Math.round(+node.s) || 0);
      const nn = node.n && Number.isInteger(node.n.i) && Number.isInteger(node.n.c) ? { i: node.n.i, c: node.n.c } : null;
      P.prev = { x: typeof node.x === 'string' ? node.x : null, f: Number.isFinite(+node.f) && node.f != null ? +node.f : null, q: Number.isFinite(+node.q) && node.q != null ? +node.q : null, n: nn };
      P.prevHomes = node.h && typeof node.h === 'object' ? node.h : {};
      P.takenAt = now(); P.marksAt = now();
      P.ready = true; P.dirty = true; P.urgent = false; P.lastPub = -Infinity;
    }

    const sourceReady = () => {
      if (!source || typeof source.ready !== 'function') return true;
      try { return !!source.ready(); } catch (e) { return true; }
    };
    async function sync() {
      const t = now(), close = closesAt();
      const frozen = P.frozen = !!(close && t > close);
      const mz = P.mzU;
      let raw = [];
      try { raw = (await source.items()) || []; } catch (e) { warn('items', e); raw = []; }
      if (!P.ready || P.stopped) return;
      const want = new Map(), drop = new Set();
      for (const it of raw) {
        const id = it && typeof it.id === 'string' ? it.id : '';
        if (!id || id.indexOf(',') >= 0) continue;
        const st = it.st == null ? NaN : +it.st;
        if (st === 4) continue; // expired after fu: never a removal
        if (st === 2 || st === 3 || it.hidden) { drop.add(id); continue; }
        if (st !== 1 || it.kd === 'v' || +it.rv > t) continue; // waiting, a video, a disposable-camera photo not out yet
        const k = ESM.kindOfId(id);
        if (k.kind === 'f' && !mz.selfies) continue;
        const seat = k.kind === 's' ? null : (k.seat != null ? k.seat : (isNat(it.seat) ? +it.seat : null));
        want.set(id, { id, kind: k.kind, t: Number.isFinite(+it.t) ? +it.t : 0, seat });
      }
      let changed = false;
      // 1. removals: explicit ones before closesAt; selfies once the host turned selfie tiles off (a setting, any time)
      const inE = new Set(P.eng.ids), rm = new Set();
      if (!frozen) for (const id of drop) if (inE.has(id)) rm.add(id);
      if (!mz.selfies) for (const id of inE) if (ESM.kindOfId(id).kind === 'f') rm.add(id);
      if (rm.size) { await eng('remove', { ids: [...rm] }); changed = true; }

      // 2. what fits in mz/ids, in (t, id) order: the first that does not fit stops the admissions (Q9)
      const ids = new Set(P.eng.ids), fresh = [];
      for (const [id, x] of want) if (!ids.has(id) && !badNow(id)) fresh.push(x);
      fresh.sort(ESM.byTimeId);
      let len = P.eng.idsLen, count = P.eng.ids.length, full = false;
      const admit = [];
      for (const x of fresh) {
        const extra = (len ? 1 : 0) + x.id.length;
        if (len + extra > ESM.LIMITS.ids || count + 1 > ESM.LIMITS.sources) { full = true; break; }
        len += extra; count++; admit.push(x);
      }
      P.full = full;

      // 3. descriptors: the adopted stubs first, then the new photos
      const stubs = P.eng.stubs.slice();
      const need = stubs.map((id) => ({ id, item: want.get(id) || null })).concat(admit.map((x) => ({ id: x.id, item: x })));
      const recs = need.length ? await describeAll(need) : new Map();
      if (!P.ready || P.stopped || !P.lease) return;
      // The settings moved while this round read its inputs (update(), or mz/k from a poke): the round runs again with
      // them. Otherwise "selfie tiles on" would spend its full replay on a list without the selfies, and they would
      // then be placed one by one instead of in the seed layer, which no replay draws.
      if (P.mzU !== mz) { if (changed) P.dirty = true; again = true; return; }
      const refresh = [], adds = [];
      for (const id of stubs) {
        const rec = recs.get(id);
        if (!rec) continue;
        const x = want.get(id), k = ESM.kindOfId(id);
        refresh.push({ id, kind: k.kind, t: x ? x.t : (+rec.t || 0), seat: x ? x.seat : (k.kind === 's' ? null : k.seat), d: rec.d });
      }
      for (const x of admit) { const rec = recs.get(x.id); if (rec) adds.push({ id: x.id, kind: x.kind, t: x.t, seat: x.seat, d: rec.d }); }
      if (refresh.length || adds.length) { await eng('add', { list: refresh.concat(adds) }); changed = true; }
      if (P.fresh) { await eng('solve', {}); P.fresh = false; changed = true; } else if (adds.length) { await eng('place', { ids: adds.map((x) => x.id) }); changed = true; }

      // 4. stubs that never got a descriptor (removed or expired while no screen led, or no picture on this device). Not
      //    before the page's source has its items (a new wall's cold cache would wipe the art and every seat list),
      //    unless it never says so.
      if (!frozen && P.eng.stubs.length && now() - P.takenAt >= (sourceReady() ? TUNE.stubWait : TUNE.stubMax)) { await eng('remove', { ids: P.eng.stubs.slice() }); changed = true; }
      // 5. new plan caps: one full replay with the new quotas (an upgrade mid-event)
      if (P.rebuild && !P.eng.settling) { const c = capNow(); P.rebuild = false; if (c) { await eng('rebuild', c); changed = true; } }
      P.pending = fresh.length - adds.length;
      if (changed) P.dirty = true;
    }

    // The governor's level (3: paused or over quota).
    const govLevel = () => (ES.gov && ES.gov.state ? +(ES.gov.state() || {}).level || 0 : 0);
    // mz/k (the host's settings) every 10 s; mz/rv and mz/c until the art is complete. poke() asks at once. Not at
    // governor level 3: nothing is published then, so the reads could change nothing (the lease is still renewed); they
    // run again as soon as the level drops.
    async function marks(force) {
      const t = now();
      if (govLevel() >= 3) return;
      if (t - P.marksAt < (force ? TUNE.marksMin : TUNE.marks)) return;
      P.marksAt = t;
      const get = (k) => ES.db.get(`${NODE}/${k}`, { auth: true }).catch(() => undefined);
      const [k, rv, c] = await Promise.all([get('k'), P.completed ? undefined : get('rv'), P.completed ? undefined : get('c')]);
      if (!P.ready || P.stopped) return;
      if (k != null && ESM.unpackMz(+k) && +k !== P.mzN) setMz(+k);
      if (!P.completed && (+rv > 0 || +c > 0)) await markComplete();
    }
    async function markComplete() {
      if (P.completed) return;
      P.completed = true;
      if (P.ready) { await eng('complete', {}); P.dirty = true; P.urgent = true; }
    }

    function later(ms) {
      clearTimeout(P.timers.later);
      if (!P.stopped) P.timers.later = setTimeout(() => { tick(); }, Math.max(50, Math.round(ms)));
    }
    function emitLayout(r) {
      const pub = r.pub;
      const L = { ids: pub.ids, a: pub.a, x: pub.x, s: P.s, f: pub.f, q: pub.q != null ? pub.q : (P.prev ? P.prev.q : null), n: pub.n || (P.prev ? P.prev.n : null), homes: r.homes };
      if (P.layout && P.layout.x === L.x && P.layout.s === L.s && P.layout.q === L.q) return;
      P.layout = L;
      if (opts.onLayout) { try { opts.onLayout(L); } catch (e) { /* the page's */ } }
    }
    async function publish() {
      if (!P.dirty || !P.ready || !P.lease) return;
      const t = now();
      if (!P.urgent && t - P.lastPub < TUNE.pubGap) { later(P.lastPub + TUNE.pubGap - t); return; }
      if (t < P.denyUntil) { later(P.denyUntil - t); return; }
      if (govLevel() >= 3) { later(TUNE.tick); return; } // paused or over quota: keep the lease, publish later
      let r;
      try { r = await eng('publish', { tint: P.mzU.tint }); } catch (e) {
        if (e && (e.code === 'mz/ids-too-long' || e.code === 'mz/a-too-long')) { P.full = true; P.dirty = false; P.error = e.code; return; }
        throw e;
      }
      const body = ESM.publishBody(r.pub, r.homes, P.prevHomes, P.s + 1, P.prev);
      P.dirty = false; P.urgent = false;
      if (!body.changed) { emitLayout(r); return; }
      if (P.stopped || !P.lease || !P.ready) { P.dirty = true; return; }
      try {
        await ES.db.patch(NODE, body, { auth: true });
      } catch (e) {
        P.dirty = true;
        if (e && e.code === 'DENIED') {
          // Not the holder any more, an s another page of this account moved, or a clock the rules see as behind: read
          // the node and the lease again before the next publish.
          P.denied++;
          P.ready = false;
          if (P.denied >= 3) P.denyUntil = now() + TUNE.denyWait;
          if (P.denied === 1) await ES.clock.sync(code).catch(noop);
          kickLease();
        }
        throw e;
      }
      P.s = body.s; P.lastPub = t; P.publishes++; P.denied = 0; P.denyUntil = 0;
      P.prevHomes = r.homes;
      P.prev = { x: r.pub.x, f: r.pub.f, q: r.pub.q != null ? r.pub.q : (P.prev ? P.prev.q : null), n: r.pub.n || (P.prev ? P.prev.n : null) };
      emitLayout(r);
      if (ES.bell && ES.bell.ring) { try { ES.bell.ring(code, 'z').catch(noop); } catch (e) { /* an older event-sky.js without 'z' */ } }
    }

    async function step() {
      if (P.stopped || !P.lease) return;
      if (!P.ready) {
        if (now() < P.retryAt) return;
        try { await takeover(); } catch (e) {
          P.ready = false; P.error = codeOf(e);
          if (P.error === 'mz/target-size') { P.retryAt = now() + TUNE.tgRetry; later(TUNE.tgRetry); return; }
          P.retryAt = now() + TUNE.retryLoad;
          warn('takeover', e);
          return;
        }
        if (!P.ready) return;
      }
      await sync();
      if (!P.ready) return;
      if (P.hintDone) { P.hintDone = false; await markComplete(); }
      const force = P.pokeMarks;
      P.pokeMarks = false;
      await marks(force);
      if (!P.ready) return;
      await publish();
      if (P.error !== 'mz/ids-too-long') P.error = '';
    }
    let ticking = null, again = false;
    function tick() {
      if (P.stopped) return Promise.resolve();
      if (ticking) { again = true; return ticking; }
      ticking = (async () => {
        do {
          again = false;
          try { await step(); } catch (e) { P.error = codeOf(e); warn('round', e); }
        } while (again && !P.stopped && P.lease);
      })().finally(() => {
        ticking = null;
        if (opts.onState) { try { opts.onState(state()); } catch (e) { /* the page's */ } }
      });
      return ticking;
    }
    function schedule() {
      clearTimeout(P.timers.deb);
      if (!P.stopped) P.timers.deb = setTimeout(() => { tick(); }, TUNE.debounce);
    }

    function state() {
      const L = P.layout, pv = P.prev || {};
      return {
        lead: P.lease && P.ready, lease: P.lease, ready: P.ready, queued: P.queued, prio, sid, mode: P.engine ? P.engine.mode : '',
        settling: P.eng.settling, completed: P.completed, full: P.full, frozen: P.frozen,
        sources: P.eng.ids.length, stubs: P.eng.stubs.length, pending: P.pending,
        s: P.s, x: L ? L.x : (pv.x || null), f: L ? L.f : (pv.f == null ? null : pv.f), q: L ? L.q : (pv.q == null ? null : pv.q),
        publishes: P.publishes, lastPub: P.lastPub > 0 ? P.lastPub : 0, mz: P.mzN || 0, error: P.error,
      };
    }

    // One leader per machine: another window (a second wall, the console) may hold the Web Lock; this one waits in line.
    function begin() {
      const L = root.navigator && root.navigator.locks;
      if (!L || typeof L.request !== 'function') { run(); return; }
      const name = `es-mz-${code}`;
      const hold = () => new Promise((r) => { P.releaseLock = r; });
      try {
        L.request(name, { ifAvailable: true }, (lock) => {
          if (!lock) {
            P.queued = true;
            L.request(name, () => { P.queued = false; if (P.stopped) return undefined; run(); return hold(); }).catch(noop);
            return undefined;
          }
          run();
          return hold();
        }).catch(() => run());
      } catch (e) { run(); }
    }
    function run() {
      if (P.stopped || P.running) return;
      P.running = true;
      if (source && typeof source.on === 'function') {
        try { P.unsub = source.on(() => { if (P.lease && P.ready) schedule(); }); } catch (e) { P.unsub = null; }
      }
      const loop = async () => {
        if (P.stopped) return;
        await leaseTick().catch(noop);
        if (P.stopped) return;
        clearTimeout(P.timers.lease);
        P.timers.lease = setTimeout(loop, P.lease ? TUNE.renew : TUNE.retry);
      };
      P.loop = loop;
      loop();
      P.timers.tick = setInterval(() => { if (P.lease) tick(); }, TUNE.tick);
    }

    const handle = {
      stop() {
        // one hand-back, however often it is asked for: a leader started meanwhile waits for this very one
        if (!P.stopP) P.stopP = (async () => {
          P.stopped = true;
          for (const k of Object.keys(P.timers)) { clearTimeout(P.timers[k]); clearInterval(P.timers[k]); }
          if (P.unsub) { try { P.unsub(); } catch (e) { /* the page's */ } }
          // (a lease round still in flight hands the lease back itself when it sees stopped)
          await release();
          if (P.engine) P.engine.close('stopped');
          P.engine = null;
          if (P.releaseLock) P.releaseLock();
          if (prior) await prior.then(noop, noop); // replaced before it began: the hand-back it waited for comes first
          // only now: a leader started meanwhile in this page must not reuse this id while the hand-back is on its way
          if (sid) sidsLive.delete(`${code}:${sid}`);
          if (live.get(code) === handle) live.delete(code);
        })();
        return P.stopP;
      },
      update(o) {
        o = o || {};
        if (o.mz != null && ESM.unpackMz(+o.mz) && +o.mz !== P.mzN) setMz(+o.mz);
        if (o.cap && typeof o.cap === 'object') {
          const old = capNow();
          P.cap = o.cap;
          const c = capNow();
          if (P.ready && old && c && (old.lim !== c.lim || old.pg !== c.pg)) P.rebuild = true;
        }
        if (o.closesAt != null) P.closesAt = +o.closesAt || 0;
        if (+o.rv > 0 || +o.c > 0) P.hintDone = true; // completed in the next round (a takeover reads rv and c itself)
        if (P.lease) schedule();
      },
      poke(o) {
        if (o && typeof o === 'object' && (o.rv != null || o.c != null || o.k != null)) handle.update({ mz: o.k, rv: o.rv, c: o.c });
        else P.pokeMarks = true;
        return tick();
      },
      state,
      layout: () => P.layout,
      descriptor: (id) => { const r = P.desc.get(id); return r ? r.d : null; },
      _P: P,
    };
    if (prior) prior.then(noop, noop).then(() => { if (!P.stopped) { takeSid(); begin(); } });
    else { takeSid(); begin(); }
    return handle;
  }

  root.ESMLead = {
    start(code, opts) {
      opts = opts || {};
      const ES = root.ES;
      if (!ES || !ES.CODE_RE || !ES.CODE_RE.test(String(code))) throw new Error('ESMLead.start: an event code is needed');
      if (!root.ESM) throw new Error('ESMLead.start: event-mosaic.js is needed');
      if (!opts.source || typeof opts.source.items !== 'function') throw new Error('ESMLead.start: a source is needed');
      code = String(code);
      const old = live.get(code); // still running, or still handing the lease back
      const h = create(code, opts, old ? old.stop() : null);
      live.set(code, h);
      return h;
    },
    state(code) {
      const h = code ? live.get(String(code)) : live.values().next().value;
      return h ? h.state() : { lead: false, lease: false, ready: false };
    },
    tune(o) { Object.assign(TUNE, o || {}); return JSON.parse(JSON.stringify(TUNE)); },
    version: 1,
  };
})(typeof window !== 'undefined' ? window : globalThis);
