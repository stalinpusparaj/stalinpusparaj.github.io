/* Light Up the Skies — Photo Mosaic engine host: the mosaic leader's Worker (reports/Photo mosaic events design.md
   §6.2–§6.4, build plan P0-C).

   One file, three ways to run:
   - In a Worker (event-mosaic-lead.js starts it): it loads event-mosaic.js with importScripts (or finds window.ESM
     already there, when the leader built a blob Worker from both files) and answers the leader's messages. The solver
     state lives here, so a full replay (0.3 to 0.6 s on a phone) never stalls the wall's frames.
   - On a page with no usable Worker or OffscreenCanvas (some TV browsers): window.ESMCore. The leader runs the same
     core on the page with ESMCore.pageDecode (EM.image.decode or createImageBitmap, then a canvas).
   - In Node (tests): module.exports = ESMCore.

   Protocol (Worker): the leader posts {id, op, ...args}; the reply is {id, ok: true, result} or
   {id, ok: false, code, message}. On a page the leader calls core.handle(op, args) → Promise<result>.
   Every op that touches the solver runs in order (one queue); describe and ping run at once.

   Ops
     ping → {canvas, bitmap, esm}           can this context decode pictures (OffscreenCanvas or a page canvas)?
     describe {bytes, max = 256} → {d, w, h}
         A thumbnail (the 240 px t of a media doc, or a selfie im) at its native aspect, the long side at most max px,
         through ESM.describe: 27 bytes for a square picture, 81 (three square crops) otherwise. Never squashed to 48×48
         (build plan Q24: describe() needs the real aspect for its crop variants).
     init {cols, rows, tg | target, code, lim, pg, completed} → summary
         tg is mz/tg (data:image/jpeg;base64,…, (cols·3)×(rows·3) px); it is drawn at exactly that size and measured
         with ESM.describeTarget. target (cells·27 bytes) may be given instead. Starts a fresh solver state.
     adopt {ids, a, h, n} → summary + {filled}     st.adopt (takeover); MosaicError mz/bad-input (another grid) or
         mz/bad-id leaves the state as it was
     add {list: [{id, kind, t, seat, d}]} → summary   st.addSources (a stub given its descriptor settles)
     place {ids} → summary + {placed: [{id, home, n, deferred}]}   st.place for each id, in the order given
     remove {ids} → summary + {removed}
         A stub that holds no cell just leaves (st.remove, no replay). One other id, or any while a takeover settles:
         st.remove. Several: one replay instead of one per id: a fresh state with every other described source, then
         solve(). solve() depends only on the set of sources and "completed", so this is exactly what one remove()
         after another would give (tested).
     rebuild {lim, pg} → summary    new plan caps (an upgrade): a fresh state with every described source, solve()
     solve {force} → summary;  complete → summary + {filled}
     publish {tint} → {pub: st.publish(tint), homes: st.homes()}    MosaicError mz/ids-too-long is passed on
     quality {tint} → st.quality(tint);  reset → {ready: false}
   summary = {ready, ids [source ids, layout order], stubs [ids still waiting for a descriptor], settling, completed,
     idsLen (length of ids joined with ',', what mz/ids would be)}

STRINGS:
(none: the engine host shows nothing)
*/
(function (root) {
  'use strict';

  const inWorker = typeof importScripts === 'function' && typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined';
  // A blob Worker carries event-mosaic.js in front of this file; a file Worker loads it from beside this one.
  if (inWorker && !root.ESM) importScripts('event-mosaic.js');

  const fail = (code, message) => { const e = new Error(message || code); e.code = code; return e; };

  // The size a picture is drawn at: exactly {w, h} when given (the target), else the long side capped at max with the
  // aspect kept (a square stays square, so describe() still gives it one variant).
  function fit(w, h, o) {
    if (o && o.w > 0 && o.h > 0) return { w: o.w | 0, h: o.h | 0 };
    const max = o && o.max > 0 ? o.max : 256, long = Math.max(w, h);
    if (!(w > 0 && h > 0)) throw fail('mz/decode', 'empty picture');
    if (long <= max) return { w, h };
    const k = max / long;
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  function asBytes(x) {
    if (!x) return null;
    if (x instanceof Uint8Array) return x;
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    if (x instanceof ArrayBuffer || Object.prototype.toString.call(x) === '[object ArrayBuffer]') return new Uint8Array(x);
    return null;
  }
  // mz/tg is a data URL. Its bytes come from our own base64 (ESM.b64dec), not fetch(): a data: fetch would need the
  // page's connect-src to allow data:.
  function dataUrlBytes(ESM, s) {
    const str = String(s || ''), i = str.indexOf(',');
    if (i < 0 || !/^data:image\/[a-z0-9+.-]+;base64$/i.test(str.slice(0, i))) throw fail('mz/no-target', 'mz/tg is not a picture');
    return ESM.b64dec(str.slice(i + 1).replace(/\s+/g, ''));
  }

  // ---------------------------------------------------------------------------------------------- decoders ---
  async function workerDecode(bytes, o) {
    const bmp = await createImageBitmap(new Blob([bytes]));
    try {
      const { w, h } = fit(bmp.width, bmp.height, o);
      const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d', { willReadFrequently: true }) || cv.getContext('2d');
      g.imageSmoothingQuality = 'medium';
      g.drawImage(bmp, 0, 0, w, h);
      return { rgba: g.getImageData(0, 0, w, h).data, w, h };
    } finally { if (bmp.close) bmp.close(); }
  }
  async function pageDecode(bytes, o) {
    const blob = new Blob([bytes]);
    const EM = typeof window !== 'undefined' ? window.EM : null;
    const bmp = EM && EM.image && EM.image.decode ? await EM.image.decode(blob) : await createImageBitmap(blob);
    const cv = document.createElement('canvas');
    try {
      const { w, h } = fit(bmp.width, bmp.height, o);
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true }) || cv.getContext('2d');
      g.imageSmoothingQuality = 'medium';
      g.drawImage(bmp, 0, 0, w, h);
      return { rgba: g.getImageData(0, 0, w, h).data, w, h };
    } finally {
      if (bmp.close) bmp.close();
      cv.width = 0; cv.height = 0; // give the pixels back now (an old WebView keeps them until GC)
    }
  }

  // ------------------------------------------------------------------------------------------------- core ---
  // env: {ESM, decode(bytes, {max} | {w, h}) → {rgba, w, h}}
  function makeCore(env) {
    const ESM = env && env.ESM;
    const decode = env && env.decode;
    if (!ESM || typeof decode !== 'function') throw fail('mz/no-engine', 'makeCore needs {ESM, decode}');
    let st = null, base = null;

    function summary(extra) {
      if (!st) return Object.assign({ ready: false, ids: [], stubs: [], settling: false, completed: false, idsLen: 0 }, extra);
      const ids = st.ids(), stubs = [];
      for (const id of ids) { const s = st.source(id); if (s && s.stub) stubs.push(id); }
      return Object.assign({ ready: true, ids, stubs, settling: st.settling, completed: st.completed, idsLen: ids.join(',').length }, extra);
    }
    const need = () => { if (!st) throw fail('mz/not-ready', 'init first'); return st; };
    // A fresh state with every described source (stubs, which hold no known colour, are left out as solve() leaves
    // them out), less `drop`, then one full replay.
    function rebuild(drop) {
      const old = need(), keep = [];
      for (const id of old.ids()) {
        if (drop && drop.has(id)) continue;
        const s = old.source(id);
        if (!s || s.stub) continue;
        keep.push({ id, kind: s.kind, t: s.t, seat: s.seat, d: s.d });
      }
      const next = ESM.create(Object.assign({}, base, { completed: old.completed }));
      if (keep.length) next.addSources(keep);
      next.solve();
      st = next;
    }

    async function run(op, a) {
      a = a || {};
      switch (op) {
        case 'ping': {
          let canvas = false;
          try {
            canvas = typeof OffscreenCanvas === 'function' ? !!new OffscreenCanvas(1, 1).getContext('2d')
              : (typeof document !== 'undefined' && !!document.createElement('canvas').getContext('2d'));
          } catch (e) { canvas = false; }
          return { canvas, bitmap: typeof createImageBitmap === 'function', esm: !!ESM };
        }
        case 'describe': {
          const bytes = asBytes(a.bytes);
          if (!bytes || !bytes.length) throw fail('mz/decode', 'no picture');
          let img;
          try { img = await decode(bytes, { max: a.max > 0 ? a.max : 256 }); } catch (e) { throw fail('mz/decode', String((e && e.message) || e)); }
          return { d: ESM.describe(img.rgba, img.w, img.h), w: img.w, h: img.h };
        }
        case 'init': {
          const cols = a.cols | 0, rows = a.rows | 0;
          let T = a.target ? asBytes(a.target) : null;
          if (!T) {
            const bytes = dataUrlBytes(ESM, a.tg);
            let img;
            try { img = await decode(bytes, { w: cols * 3, h: rows * 3 }); } catch (e) { throw fail('mz/no-target', String((e && e.message) || e)); }
            T = ESM.describeTarget(img.rgba, cols, rows);
          }
          base = { cols, rows, target: T, code: String(a.code || ''), lim: +a.lim || 0, pg: +a.pg || 0 };
          st = ESM.create(Object.assign({}, base, { completed: !!a.completed }));
          return summary();
        }
        case 'adopt': {
          const filled = need().adopt({ ids: a.ids == null ? '' : a.ids, a: a.a, h: a.h || null, n: a.n || null });
          return summary({ filled });
        }
        case 'add': need().addSources((a.list || []).map((x) => ({ id: x.id, kind: x.kind, t: x.t, seat: x.seat, d: x.d ? asBytes(x.d) : null }))); return summary();
        case 'place': {
          const s = need(), placed = [];
          for (const id of a.ids || []) {
            const r = s.place(id);
            placed.push(r ? { id, home: r.home, n: r.cells.length, deferred: !!r.deferred } : { id, home: -1, n: 0, deferred: false, missing: true });
          }
          return summary({ placed });
        }
        case 'remove': {
          const s = need(), known = new Set(s.ids());
          const drop = [...new Set(a.ids || [])].filter((id) => known.has(id));
          // A stub that holds no cell leaves with no replay (the adopted art stays as it was), so it never goes
          // through the rebuild.
          const idle = drop.filter((id) => { const x = s.source(id); return x && x.stub && x.n === 0; });
          const busy = drop.filter((id) => !idle.includes(id));
          for (const id of idle) s.remove(id);
          if (busy.length === 1 || (busy.length && s.settling)) { for (const id of busy) s.remove(id); } else if (busy.length) rebuild(new Set(busy));
          return summary({ removed: drop.length });
        }
        case 'rebuild': {
          need();
          if (a.lim > 0) base.lim = +a.lim;
          if (a.pg > 0) base.pg = +a.pg;
          if (st.settling) return summary({ deferred: true });
          rebuild(null);
          return summary();
        }
        case 'solve': need().solve(!!a.force); return summary();
        case 'complete': { const filled = need().complete(); return summary({ filled }); }
        case 'publish': { const s = need(); return { pub: s.publish(a.tint), homes: s.homes() }; }
        case 'quality': return need().quality(a.tint);
        case 'reset': st = null; base = null; return summary();
        default: throw fail('mz/bad-op', `unknown op ${op}`);
      }
    }
    let chain = Promise.resolve();
    function handle(op, a) {
      if (op === 'describe' || op === 'ping') return run(op, a);
      const p = chain.then(() => run(op, a));
      chain = p.catch(() => {});
      return p;
    }
    return { handle, get state() { return st; } };
  }

  const api = { makeCore, pageDecode, workerDecode, fit, dataUrlBytes, version: 1 };

  if (inWorker) {
    const core = makeCore({ ESM: root.ESM, decode: workerDecode });
    root.onmessage = (e) => {
      const m = (e && e.data) || {};
      core.handle(m.op, m).then(
        (result) => root.postMessage({ id: m.id, ok: true, result }),
        (err) => root.postMessage({ id: m.id, ok: false, code: (err && err.code) || 'mz/error', message: String((err && err.message) || err) }),
      );
    };
    return;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.ESMCore = api;
})(typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : globalThis));
