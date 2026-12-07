/* Event Sky exports: window.ESExport (event-export.js). Build spec: research/event-sky-spec.md §3.7, §4.16 and §4.23.
 * Everything is made on the host's device and saved or shared from there; nothing is stored in the cloud (§0.9).
 *
 *  ESExport.zip(code, {only:'all'|'highlights'|fnId, onProgress(0..1), signal, maxPart, onPart(blob, i)}) → Blob[] (parts)
 *     Photos and videos (shown or waiting; hidden and erased ones are left out) in a folder per function, named
 *     "HHMM_<guest>_<n>.jpg" in the event's time zone; guest selfies in "Guests/"; guestbook.html and voice/ (host and
 *     co-hosts); rsvp.csv (RSVP plans); guests.csv, consent.csv, stats.csv; README.txt (retention and consent).
 *     Free plans: the brand mark is burned into every photo (photographer photos already carry it). Parts ≤ 190 MB.
 *  ESExport.bestOf(code, {aspect:'9:16'|'16:9', seconds=60, reduced, onProgress, signal, prefer, full, music:{kind, file}, style, stage, arena}) → Blob (MP4, else WebM)
 *     full (the Wish Reel): every wish, as long as it needs (30 s to 3 min), 1080×1920 or 1920×1080, 5 Mbps, no mark.
 *     music: 'birthday' | 'tune' | 'file' (+ file) | 'none' (ESExport.music), an AAC track where the browser encodes it.
 *     720×1280 or 1280×720, 30 fps, 3 Mbps, silent unless music is chosen. A 3 s title; then the guests' wishes, each guest's selfie going up
 *     in a rocket with their name and wish in light (EFX.reveal, one every 3 s; the guests who wrote a wish first, in
 *     the order they came; as many as fit: the whole reel on a birthday, else half of it); up to 24 photos at 2.2 s (as many as fit the length),
 *     up to 2 videos (their first 4 s, muted; dimmed and grey if they flash), and a 10 s drone-name finale, all on one
 *     EFX timeline, so bursts are flash-gated (§4.24). Free: the brand mark in the corner and a 3 s end card.
 *     Photos are picked in this order: highlights, this device's favourites, reactions, one per mission, then the rest.
 *  ESExport.book(code, {perPage:1|4, max=300, only:'highlights'|'all', onProgress, signal}) → Blob (A4 PDF)
 *     A cover (title, names, date, world art), the photos with names and captions, the guestbook's messages, a back page.
 *     More than `max` photos is refused (ESError FULL).
 *  ESExport.csv(code, 'guests'|'rsvp'|'stats'|'consent'|'analytics'|'orders') → Blob (text/csv, UTF-8 with BOM)
 *     Phone numbers appear only in the RSVP list (and in shop orders, for delivery).
 *  ESExport.select(code, {n, ev?, media?}) → [media docs] the best-of choice (exported for tests)
 *  ESExport.last → details of the last best-of render: {du, frames, mime, path, photos, videos, bright, markBox, w, h}
 *
 * Photo Mosaic events (reports/Photo mosaic events design.md §9; Phase 1 build plan, P4). Both read the published layout
 * (es/{code}/mz ids + a, ESM.decodeAssignment), the target (mz/tg) and each source's 240 px picture (media t, or the
 * check-in selfie im for g<seat>), and draw them with the wall's own renderer (event-mosaic-view.js, window.ESMV),
 * colour match included. event-mosaic.js and event-mosaic-view.js are loaded on demand when the page has not loaded
 * them; without them (a stale page) both refuse with ESError UNSUPPORTED. A layout with no photo: ESError EMPTY.
 *  ESExport.mosaicStill(code, {free, premium, w?, h?, layout?, mz?, signal, onProgress}) → Blob (image/jpeg)
 *     1920×1080 (1080×1920 for a portrait grid); 3840×2160 when ES.rank(plan) >= 3 or premium (the caller's
 *     premiumOn(); free: false on a Free event says the same). A device that cannot make the 4K picture (no memory for
 *     the canvas) gets the Full HD one (ESExport.last.smaller).
 *     Drawn tile by tile (strips of the picture, a few cells each, each cell straight from the atlas or, above 77 px a
 *     cell, from its 240 px picture). free (the caller's cap.mk && !premiumOn(); default cap.mk && !premium): the brand
 *     mark bottom left. layout: {ids, a} (or {ids, cells}) already read, else ES.mosaic.layout(); mz: the packed settings
 *     already read (mz/k), else events/{code}.mz.
 *  ESExport.mosaicReveal(code, {aspect:'16:9'|'9:16', startId?, music:{kind, file}, free, premium, layout?, mz?, reduced,
 *     pulse, prefer, signal, onProgress}) → Blob (MP4, else WebM)
 *     The zoom-out reveal, 10 s: full frame on one photo (startId; default the first approved guest photo, never a
 *     starter), a log zoom out to the whole picture (ESMV's camera curve, the level of detail picked each frame: the
 *     atlas, then t, then d above 300 px a cell), then fireworks over it (EFX, flash-gated) and the event's title.
 *     aspect: 16:9, or 9:16 for Reels (the default for a portrait grid). A picture of the other shape starts full frame
 *     all the same (the start photo fills the frame's short side) and ends letterboxed (a landscape grid in 9:16) or
 *     pillarboxed (a portrait grid in 16:9) on the navy sky.
 *     1920×1080 (1080×1920) at 6 Mbps (free) or 10 Mbps; 1280×720 (720×1280) where the encoder refuses Full HD, or fails
 *     while encoding it, then the real-time recorder (always 720p, as is prefer 'recorder'). ESExport.last has the size
 *     made and tried, the sizes tried in order (a Full HD the encoder refuses up front: "1920x1080 webcodecs refused").
 *     free: the brand mark bottom right on every frame and a 3 s end card (13 s). pulse: the wall's colour pulse after
 *     the zoom (off: §17 #28, exports never pulse unless asked).
 *  ESExport.last after a mosaic export: {kind:'still'|'reveal', w, h, markBox, bright, endAt, du, path, free, photos (sources
 *     drawn in the picture), hidden (sources of the layout left as placeholders, as the wall does: hidden, erased, a video,
 *     a disposable-camera photo before its reveal, report-hidden, a hidden check-in, selfies with selfie tiles off),
 *     guests (guests with a photo or selfie drawn: the caption's n), tried (the sizes tried, in order), smaller (made
 *     below the plan's size: a still below 4K, a reveal below Full HD, in either shape); the reveal also startId, aspect,
 *     box (where the whole picture ends in the frame), fullFrame (the first frame is all picture), …}
 *
 * Needs event-sky.js, event-media.js, event-zip.js, event-pdf.js, event-mp4.js, event-fx.js (and drone-show.js for the
 * finale's drones); event-stats.js for the analytics CSV; event-mosaic.js and event-mosaic-view.js for the mosaic.
 */
/* STRINGS:
Guests
Photographer
Guestbook
Voice message
Photos
Photo book
Seat
Name
Wish
Reason #{0}
+{0} more reasons waiting
Unlock the full Love Book
{0} reasons we love you
Love Book
Function
Language
Checked in
Status
Selfie search
Yes
No
Waiting
On screen
Not shown
Deleted by the guest
Phone
Food
Note
Updated
Hour
Arrivals
Uploads
Gallery opens
Reactions
Selfie searches
Downloads
Video plays
Consent version
Adult or guardian
Guests checked in
Gallery number
Households
People
Per function
Top photos
RSVP
Order
Size
Quantity
Address
Reference
Amount (₹)
Placed
Photos are kept until {0}.
Full-size copies are kept until {0}.
Every guest agreed to the notice on the event page before sharing, and confirmed they are 18 or older or a parent or guardian. Each check-in's consent version is in consent.csv.
To remove a photo, a guest taps “Delete my photos” on the event page, or asks the hosts.
Made with Light Up the Skies
Thank you for celebrating with us
Get it on Google Play
*/
(function () {
  'use strict';
  if (window.ESExport) return;
  const DAY = 864e5, HOUR = 36e5;
  const T = (s) => { try { return (window.LUTSLang && LUTSLang.t && LUTSLang.t(s)) || s; } catch (e) { return s; } };
  const fill = (tpl, ...v) => String(tpl).replace(/\{(\d)\}/g, (m, i) => (v[+i] != null ? String(v[+i]) : ''));
  const F = (s, ...a) => String(s).replace(/\{(\d)\}/g, (m, i) => (a[+i] == null ? '' : String(a[+i])));
  const TF = (s, ...a) => F(T(s), ...a);
  const err = (code, msg) => ES.err(code, 0, msg);
  const MEDIA_SEL = ['s', 'k', 'kd', 'w', 'h', 'fn', 'm', 'cp', 'st', 'mt', 'at', 'du', 'hl', 'rv', 'by', 'wm'];
  const GUEST_SEL = ['nm', 'wi', 'wx', 'fn', 'lg', 'cv', 'fo', 'ad', 'st', 'mt', 'at'];
  const cancelled = (signal) => { if (signal && signal.aborted) throw err('CANCELLED', 'Cancelled'); };
  const progress = (o, f) => { if (o && typeof o.onProgress === 'function') { try { o.onProgress(Math.max(0, Math.min(1, f))); } catch (e) { /* the caller's */ } } };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  // Where this file came from: the mosaic's scripts are loaded from beside it when a page has not loaded them.
  const BASE = (() => {
    try { if (document.currentScript && document.currentScript.src) return new URL('.', document.currentScript.src).href; } catch (e) { /* below */ }
    try { return new URL('.', location.href).href; } catch (e) { return ''; }
  })();

  // ---------- reading ----------
  async function listAll(coll, code, st, select) {
    const api = coll === 'media' ? ES.media : ES.guests, out = [];
    let cursor = null;
    for (let page = 0; page < 40; page++) {
      const r = await api.changes(code, { cursor, st, limit: 300, select });
      out.push(...r.items);
      if (r.items.length < 300) break;
      cursor = r.cursor;
    }
    return out;
  }
  async function bytesOf(code, ids, field) {
    const out = new Map();
    for (let i = 0; i < ids.length; i += 20) {
      const part = ids.slice(i, i + 20);
      const docs = field === 'im'
        ? await ES.fs.batchGet(part.map((n) => `events/${code}/guests/${n}`), { mask: ['im'], auth: true })
        : await ES.media.get(code, part, { select: [field], auth: true });
      docs.forEach((d, j) => { if (d && d[field] && d[field].length) out.set(String(part[j]), d[field]); });
    }
    return out;
  }
  async function book(code) {
    try {
      const docs = await ES.fs.query(`events/${code}`, { from: 'book', select: ['nm', 'tx', 'vm', 'du', 'at'], orderBy: [['at', 'asc']], limit: 1000, auth: true });
      return await ES.bookLive(code, docs); // without messages left behind by a removed or erased guest
    } catch (e) { if (e.code === 'DENIED') return null; throw e; }
  }
  function fmt(ms, tz, o, lang) {
    const loc = lang || (((window.LUTSLang && LUTSLang.lang) || 'en') + '-IN');
    try { return new Intl.DateTimeFormat(loc, Object.assign({ timeZone: tz || undefined }, o)).format(new Date(ms)); } catch (e) {
      try { return new Intl.DateTimeFormat(loc, o).format(new Date(ms)); } catch (x) { return new Date(ms).toISOString(); }
    }
  }
  const fmtDate = (ms, tz) => fmt(ms, tz, { day: 'numeric', month: 'long', year: 'numeric' });
  // "2026-11-23 19:05" in the event's time zone (sortable in a spreadsheet)
  function stamp(ms, tz) {
    if (!ms) return '';
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
    } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' '); }
  }
  const hhmm = (ms, tz) => stamp(ms, tz).slice(11).replace(':', '');
  const fileSafe = (s) => String(s || '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 40);
  const STATUS = { 0: 'Waiting', 1: 'On screen', 2: 'Not shown', 3: 'Deleted by the guest' };
  const extOf = (bytes) => {
    const t = (window.EM && EM.sniff && EM.sniff.bytes) ? EM.sniff.bytes(bytes.subarray(0, 64)) : '';
    return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }[t] || '';
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- CSVs ----------
  async function csvRows(code, kind, ev) {
    ev = ev || await ES.events.get(code);
    const tz = ev.tz, fnName = (id) => ((ev.fns || []).find((f) => f.id === id) || {}).n || '';
    if (kind === 'guests') {
      const g = (await listAll('guests', code, [0, 1, 2], GUEST_SEL)).sort((a, b) => a.at - b.at);
      return [[T('Seat'), T('Name'), T('Wish'), T('Function'), T('Language'), T('Checked in'), T('Status'), T('Selfie search')]]
        .concat(g.map((x) => [+x._id, x.nm || '', x.wi || '', fnName(x.fn), x.lg || '', stamp(x.at, tz), T(STATUS[x.st] || ''), x.fo ? T('Yes') : T('No')]));
    }
    if (kind === 'consent') {
      const g = (await listAll('guests', code, [0, 1, 2, 3], GUEST_SEL)).sort((a, b) => a.at - b.at);
      return [[T('Seat'), T('Name'), T('Checked in'), T('Consent version'), T('Adult or guardian'), T('Selfie search'), T('Status')]]
        .concat(g.map((x) => [+x._id, x.st === 3 ? '' : (x.nm || ''), stamp(x.at, tz), x.cv != null ? x.cv : '', x.ad === false ? T('No') : T('Yes'), x.fo ? T('Yes') : T('No'), T(STATUS[x.st] || '')]));
    }
    if (kind === 'rsvp') {
      const list = (await ES.rsvp.list(code)).sort((a, b) => a.at - b.at);
      const fns = ev.fns || [];
      return [[T('Name'), T('Phone'), ...fns.map((f) => f.n), T('Food'), T('Note'), T('Updated')]]
        .concat(list.map((r) => [r.name, r.phone, ...fns.map((f) => +((r.fns || {})[f.id]) || 0), r.diet, r.note, stamp(r.at, tz)]));
    }
    if (kind === 'stats' || kind === 'analytics') {
      const st = await ES.stats(code).catch(() => ({ hours: [] }));
      const rows = [[T('Hour'), T('Arrivals'), T('Uploads'), T('Gallery opens'), T('Reactions'), T('Selfie searches'), T('Downloads'), T('Video plays')]]
        .concat(st.hours.map((x, i) => [stamp(ev.opensAt + i * HOUR, tz), x.a, x.u, x.o, x.r, x.s, x.d, x.v]));
      if (kind === 'stats') return rows;
      const data = window.ESStats ? await ESStats.collect(code, { ev, thumbs: false }) : { perFn: [], top: [] };
      rows.push([], [T('Per function'), T('Guests checked in'), T('Photos')]);
      data.perFn.forEach((f) => rows.push([f.n, f.guests, f.photos]));
      rows.push([], [T('Top photos'), T('Gallery number'), T('Reactions')]);
      data.top.forEach((x, i) => rows.push([i + 1, x.gi, x.n]));
      if (ev.cap && ev.cap.rs) {
        const s = await ES.rsvp.summary(code).catch(() => null);
        if (s) {
          rows.push([], [T('RSVP'), T('Households'), T('People')], ['', s.households, '']);
          (ev.fns || []).forEach((f) => { const b = s.byFn[f.id] || { yes: 0, people: 0 }; rows.push([f.n, b.yes, b.people]); });
        }
      }
      return rows;
    }
    if (kind === 'orders') {
      const docs = await ES.fs.query(`events/${code}`, { from: 'orders', orderBy: [['at', 'asc']], limit: 2000, auth: true });
      return [[T('Order'), T('Size'), T('Quantity'), T('Name'), T('Phone'), T('Address'), T('Reference'), T('Amount (₹)'), T('Status'), T('Placed')]]
        .concat(docs.map((o) => [o._id, o.sz, o.q, o.nm, o.ph, o.ad, o.ref, Math.round((o.amt || 0) / 100), o.st, stamp(o.at, tz)]));
    }
    throw err('DENIED', 'Unknown list');
  }
  async function csv(code, kind, o = {}) {
    const rows = await csvRows(code, kind, o.ev);
    return new Blob([EM.csv(rows)], { type: 'text/csv;charset=utf-8' });
  }

  // ---------- ZIP ----------
  async function zip(code, o = {}) {
    const ev = await ES.events.get(code);
    const tz = ev.tz, free = !!(ev.cap && ev.cap.mk), only = o.only || 'all';
    const fns = ev.fns || [];
    const fnName = (id) => (fns.find((f) => f.id === id) || {}).n || '';
    progress(o, 0.01);
    const guests = await listAll('guests', code, [0, 1, 2], GUEST_SEL.concat([]));
    const gname = new Map(guests.map((g) => [+g._id, g.nm || '']));
    let media = (await listAll('media', code, [0, 1], MEDIA_SEL));
    if (only === 'highlights') media = media.filter((m) => m.hl);
    else if (only !== 'all') media = media.filter((m) => m.fn === only);
    media.sort((a, b) => (a.at - b.at) || String(a._id).localeCompare(String(b._id)));
    cancelled(o.signal);
    const folder = (fn) => fileSafe(fns.length > 1 ? (fnName(fn) || T('Photos')) : T('Photos')) || 'Photos';
    const w = EM.zip.writer({ maxPart: o.maxPart || 190e6, onPart: o.onPart }); // under the app bridge's 200 MB a file
    const selfies = only === 'all' ? guests.filter((g) => g.st === 1) : [];
    const total = media.length + selfies.length + 6;
    let done = 0;
    for (let i = 0; i < media.length; i += 20) {
      cancelled(o.signal);
      const part = media.slice(i, i + 20);
      const bytes = await bytesOf(code, part.map((m) => String(m._id)), 'd');
      for (const m of part) {
        let b = bytes.get(String(m._id));
        done++;
        if (!b) continue; // purged or gone
        if (free && m.kd === 'p' && !m.wm) { try { b = await EM.mark.apply(b, { plan: 'free' }); } catch (e) { /* keep the copy as it is */ } }
        const who = m.s >= 0 ? fileSafe(gname.get(m.s) || T('Guests')) : fileSafe(T('Photographer'));
        const dir = m.s >= 0 ? folder(m.fn) : `${folder(m.fn)}/${fileSafe(T('Photographer'))}`;
        await w.add(`${dir}/${hhmm(m.at, tz)}_${who}_${(m.k || 0) + 1}.${extOf(b) || (m.kd === 'v' ? 'mp4' : 'jpg')}`, new Blob([b]), new Date(m.at || Date.now()));
      }
      progress(o, 0.02 + 0.85 * done / total);
      await tick();
    }
    if (selfies.length) {
      for (let i = 0; i < selfies.length; i += 20) {
        cancelled(o.signal);
        const part = selfies.slice(i, i + 20);
        const bytes = await bytesOf(code, part.map((g) => String(g._id)), 'im');
        for (const g of part) {
          let b = bytes.get(String(g._id));
          done++;
          if (!b) continue;
          if (free) { try { b = await EM.mark.apply(b, { plan: 'free' }); } catch (e) { /* as it is */ } }
          await w.add(`${fileSafe(T('Guests'))}/${hhmm(g.at, tz)}_${fileSafe(g.nm) || g._id}.jpg`, new Blob([b]), new Date(g.at || Date.now()));
        }
        progress(o, 0.02 + 0.85 * done / total);
      }
    }
    // the guestbook (host and co-hosts can read it)
    const msgs = only === 'all' ? await book(code) : null;
    if (msgs && msgs.length) {
      const items = [];
      for (const m of msgs) {
        let audio = '';
        if (m.du) {
          const v = await ES.fs.get(`events/${code}/book/${m._id}`, { mask: ['v', 'vm'], auth: true }).catch(() => null);
          if (v && v.v && v.v.length) {
            const ext = extOf(v.v) || (/mp4|aac/.test(v.vm || '') ? 'm4a' : 'webm');
            audio = `voice/${m._id}.${ext}`;
            await w.add(audio, new Blob([v.v]), new Date(m.at || Date.now()));
          }
        }
        items.push(`<article><h2>${esc(m.nm)}</h2><time>${esc(stamp(m.at, tz))}</time>${m.tx ? `<p>${esc(m.tx).replace(/\n/g, '<br>')}</p>` : ''}${audio ? `<audio controls src="${esc(audio)}" aria-label="${esc(T('Voice message'))}"></audio>` : ''}</article>`);
      }
      const html = `<!DOCTYPE html><html lang="${esc(ev.lang || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(ev.title)} – ${esc(T('Guestbook'))}</title>`
        + '<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;background:#070b24;color:#f4f1e8}h1{color:#f5c451}article{border-bottom:1px solid #2a3263;padding:12px 0}h2{margin:0;color:#ffe7a3;font-size:1.1rem}time{color:#a9acc4;font-size:.85rem}p{white-space:normal}audio{width:100%;margin-top:8px}</style></head>'
        + `<body><h1>${esc(ev.title)}</h1><p>${esc(ev.names || '')}</p>${items.join('')}</body></html>`;
      await w.add('guestbook.html', html);
    }
    done++; progress(o, 0.9);
    const lists = ['guests', 'consent', 'stats'].concat(ev.cap && ev.cap.rs && msgs !== null ? ['rsvp'] : []);
    for (const k of lists) {
      cancelled(o.signal);
      try { await w.add(`${k}.csv`, EM.csv(await csvRows(code, k, ev))); } catch (e) { if (e.code !== 'DENIED') throw e; }
    }
    const lines = [ev.title, ev.names || '', '', F(T('Photos are kept until {0}.'), fmtDate(ev.expiresAt, tz))];
    if (ev.fu < ev.expiresAt) lines.push(F(T('Full-size copies are kept until {0}.'), fmtDate(ev.fu, tz)));
    lines.push('', T('Every guest agreed to the notice on the event page before sharing, and confirmed they are 18 or older or a parent or guardian. Each check-in\'s consent version is in consent.csv.'),
      T('To remove a photo, a guest taps “Delete my photos” on the event page, or asks the hosts.'));
    if (free) lines.push('', `${T('Made with Light Up the Skies')} – ${T('Get it on Google Play')}: ${ES.urls.play('event_zip')}`);
    await w.add('README.txt', lines.join('\r\n') + '\r\n');
    const parts = await w.finish();
    progress(o, 1);
    return parts;
  }

  // ---------- best-of: picking ----------
  async function galleryMap(code) {
    const byGi = new Map();
    try {
      const k = ES.b64u.dec(await ES.gallery.key.get(code));
      const m = await ES.gallery.manifest(code);
      for (let n = 0; m && n < m.pc; n++) (await ES.gallery.page(code, n, k, { vr: m.vr }).catch(() => [])).forEach((it) => byGi.set(it.gi, it.id));
    } catch (e) { /* no pages yet */ }
    return byGi;
  }
  async function select(code, o = {}) {
    const ev = o.ev || await ES.events.get(code);
    const now = ES.clock.now();
    const media = o.media || (await listAll('media', code, [1], MEDIA_SEL)).filter((m) => !(m.rv > now));
    const photos = media.filter((m) => m.kd === 'p'), videos = media.filter((m) => m.kd === 'v');
    const byId = new Map(media.map((m) => [String(m._id), m]));
    const picked = [], seen = new Set();
    const take = (m) => { if (m && m.kd === 'p' && !seen.has(String(m._id))) { seen.add(String(m._id)); picked.push(m); } };
    const n = o.n == null ? 24 : o.n;
    photos.filter((m) => m.hl).sort((a, b) => a.at - b.at).forEach(take); // 1. host highlights
    const gi = await galleryMap(code);
    const favs = (() => { try { const v = JSON.parse(localStorage.getItem(`luts:es-fav:${code}`) || '[]'); return Array.isArray(v) ? v : Object.keys(v || {}); } catch (e) { return []; } })();
    favs.map((g) => byId.get(String(gi.get(+g)))).forEach(take); // 2. favourites on this device
    const rx = await ES.reactions(code).catch(() => ({}));
    const score = (r) => ['h', 'f', 'w', 'c'].reduce((a, k) => a + (+((r || {})[k]) || 0), 0);
    const ranked = Object.entries(rx || {}).map(([g, r]) => ({ id: String(gi.get(+g) || ''), s: score(r) })).filter((x) => x.s > 0 && x.id).sort((a, b) => b.s - a.s);
    ranked.forEach((x) => take(byId.get(x.id))); // 3. reactions
    const missions = new Set();
    photos.slice().sort((a, b) => a.at - b.at).forEach((m) => { if (m.m && !missions.has(m.m)) { missions.add(m.m); take(m); } }); // 4. one per mission
    // then the rest, spread across the evening
    const rest = photos.filter((m) => !seen.has(String(m._id))).sort((a, b) => a.at - b.at);
    const want = Math.max(0, n - picked.length);
    if (rest.length && want) { const stepN = rest.length / Math.min(want, rest.length); for (let i = 0; i < Math.min(want, rest.length); i++) take(rest[Math.floor(i * stepN)]); }
    const sc = new Map(ranked.map((x) => [x.id, x.s]));
    const vids = videos.slice().sort((a, b) => (Number(!!b.hl) - Number(!!a.hl)) || ((sc.get(String(b._id)) || 0) - (sc.get(String(a._id)) || 0)) || (a.at - b.at)).slice(0, 2);
    return { photos: picked.slice(0, n).sort((a, b) => a.at - b.at), videos: vids };
  }

  // ---------- best-of: music ----------
  // The tunes, the host's song and the trailer's effects are made by event-cine.js (ESCine.music), which the live
  // screen shares for its background music.
  const music = (o) => (window.ESCine && ESCine.music ? ESCine.music(o) : Promise.resolve(null));

  // ---------- best-of: rendering ----------
  function loadImage(src) { return new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); }
  async function loadVideo(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: (EM.sniff && EM.sniff.bytes && EM.sniff.bytes(bytes.subarray(0, 64))) || 'video/mp4' }));
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const ok = await new Promise((r) => { const t = setTimeout(() => r(false), 8000); v.onloadeddata = () => { clearTimeout(t); r(true); }; v.onerror = () => { clearTimeout(t); r(false); }; });
    if (!ok) { URL.revokeObjectURL(url); return null; }
    return { v, url };
  }
  function seek(v, s) {
    return new Promise((r) => {
      if (Math.abs(v.currentTime - s) < 0.001 && v.readyState >= 2) { r(); return; }
      const t = setTimeout(() => { v.removeEventListener('seeked', on); r(); }, 1500);
      const on = () => { clearTimeout(t); r(); };
      v.addEventListener('seeked', on, { once: true });
      try { v.currentTime = s; } catch (e) { clearTimeout(t); r(); }
    });
  }
  function cover(g, img, x, y, w, h, iw, ih) {
    const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  // A free video's end card from t0 on (§4.23): the frame fades to navy over 400 ms, the brand mark large in the middle,
  // and under it o.url (default "play.google.com · Light Up the Skies"). → the mark's box as drawn at the corner, or null
  function endCard(g, w, h, t0, t, o) {
    const a = Math.min(1, (t - t0) / 400);
    g.save(); g.globalAlpha = a; g.fillStyle = '#070b24'; g.fillRect(0, 0, w, h);
    const k = (Math.min(w, h) / 300);
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const box = EM.mark.draw(tmp.getContext('2d'), w, h, { kind: 'brand', corner: 'bl', scale: k });
    if (box) g.drawImage(tmp, box.x - 4, box.y - 4, box.w + 8, box.h + 8, (w - box.w) / 2 - 4, (h - box.h) / 2 - 4, box.w + 8, box.h + 8);
    tmp.width = tmp.height = 0;
    g.fillStyle = '#ffe7a3'; g.font = `600 ${Math.round(Math.min(w, h) * 0.03)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText((o && o.url) || 'play.google.com · Light Up the Skies', w / 2, h / 2 + (box ? box.h / 2 + 20 : 40));
    g.restore();
    return box || null;
  }
  async function bestOf(code, o = {}) {
    if (!window.EFX || !window.EM || !EM.mp4) throw err('DENIED', 'event-fx.js and event-mp4.js are needed');
    const ev = await ES.events.get(code);
    // o.full: the Wish Reel (bought for this event, Premium, or a paid plan): every wish, no mark, Full HD, up to 3 minutes
    const full = !!o.full, free = !full && !!(ev.cap && ev.cap.mk);
    let K = full ? 1.5 : 1;
    // Full HD only where this device's encoder takes it (an emulator, some phones: no 1080p H.264); else 720p, still
    // with sound (the MediaRecorder fallback would make a silent WebM).
    if (K > 1 && o.prefer !== 'recorder' && !(await EM.mp4.encoderConfig({ w: (o.aspect === '16:9' ? 1920 : 1080), h: (o.aspect === '16:9' ? 1080 : 1920), fps: 30, bitrate: 5e6 }))) K = 1;
    const W = Math.round((o.aspect === '16:9' ? 1280 : 720) * K), H = Math.round((o.aspect === '16:9' ? 720 : 1280) * K), FPS = 30;
    // o.style 'cinema': the trailer (event-cine.js): an opening line, lasers, LED lights, camera moves and sound effects
    const cine = o.style === 'cinema' && !!window.ESCine;
    // o.style 'lovebook': the wishes as the pages of a book that turns, "Reason #1 … #50", the guest's selfie on each page
    const lb = o.style === 'lovebook';
    const TITLE = cine ? 4500 : lb ? 5400 : 3000, PHOTO = cine ? 1800 : 2200, VIDEO = 4000, FINALE = 10000, END = free ? 3000 : 0, WISH = lb ? 3200 : 3000, REVEAL = lb ? 3400 : 4400;
    progress(o, 0.01);
    const pick = await select(code, { ev, n: 24 });
    let vids = ev.cap && ev.cap.mk ? [] : pick.videos;
    // The wishes: guests shown on the screen, those who wrote one first, in the order they came. Each reveal takes 4.4 s;
    // the next one's rocket goes up 3 s after the last, while its words fade.
    const wishMs = (n) => (n > 0 ? (n - 1) * WISH + REVEAL : 0);
    let wishers = (await listAll('guests', code, [1], GUEST_SEL).catch(() => []))
      .sort((a, b) => (Number(!!b.wi) - Number(!!a.wi)) || (a.at - b.at));
    // o.pick: the wishes the host chose, in their order (seat numbers); the others stay out
    // a page needs words; a guest with several wishes gets a page for each (their selfie on every one)
    if (lb) wishers = wishers.filter((g) => !!g.wi).flatMap((g) => [g.wi].concat(Array.isArray(g.wx) ? g.wx : []).filter(Boolean).map((wi, j) => Object.assign({}, g, { wi, _page: j })));
    if (Array.isArray(o.pick)) { const at = new Map(o.pick.map((n, i) => [String(n), i])); wishers = wishers.filter((g) => at.has(String(g._id))).sort((a, b) => at.get(String(a._id)) - at.get(String(b._id))); }
    // The Wish Reel is as long as it needs to be (30 s to 3 minutes); the others have their plan's length.
    const need = TITLE + wishMs(wishers.length) + Math.min(24, pick.photos.length) * PHOTO + vids.length * VIDEO + FINALE;
    const seconds = full ? Math.max(30, Math.min(180, Math.ceil(need / 1000))) : Math.max(20, Math.min(90, +o.seconds || (free ? 30 : 60)));
    const avail = seconds * 1000 - TITLE - FINALE - END;
    // An occasion for one person or a couple (a birthday, an anniversary, get well soon, Christmas for Amma) is about
    // the wishes: they come first, every one that fits. Weddings, parties and office events keep up to half the reel for
    // the photos and clips they have (no more than those can use). The Wish Reel keeps room for 6 photos and the clips.
    const media = Math.min(24, pick.photos.length) * PHOTO + vids.length * VIDEO;
    const wishRoom = !pick.photos.length ? avail
      : full ? Math.max(0, avail - Math.min(6, pick.photos.length) * PHOTO - vids.length * VIDEO)
        : !['wedding', 'party', 'corporate'].includes(ev.tpl) ? avail : Math.max(avail / 2, avail - media);
    let nW = wishers.length;
    while (nW && wishMs(nW) > wishRoom) nW--;
    // a free Love Book that cannot hold every wish ends on a locked page ("+2 more reasons waiting"): keep room for it
    const lockPage = lb && !full && nW < wishers.length;
    if (lockPage) while (nW > 1 && wishMs(nW + 1) > wishRoom) nW--;
    const room = (ms) => Math.floor((avail - wishMs(nW) - ms) / PHOTO);
    while (vids.length && room(vids.length * VIDEO) < Math.min(6, pick.photos.length)) vids = vids.slice(0, -1);
    const nP = Math.max(0, Math.min(24, pick.photos.length, room(vids.length * VIDEO)));
    // spread the photos we keep across the evening
    const photos = nP >= pick.photos.length ? pick.photos : Array.from({ length: nP }, (_, i) => pick.photos[Math.floor((i * pick.photos.length) / nP)]);
    cancelled(o.signal);
    const bytes = await bytesOf(code, photos.map((m) => String(m._id)), 'd');
    const vbytes = vids.length ? await bytesOf(code, vids.map((m) => String(m._id)), 'd') : new Map();
    const guests = new Map(wishers.map((g) => [+g._id, g.nm || '']));
    const seats = [...new Set(photos.map((m) => m.s).filter((s) => s >= 0 && !guests.has(s)))];
    if (seats.length) {
      const docs = await ES.fs.batchGet(seats.map((s) => `events/${code}/guests/${s}`), { mask: ['nm', 'st'], auth: true }).catch(() => []);
      seats.forEach((s, i) => { if (docs[i] && docs[i].st !== 3) guests.set(s, docs[i].nm || ''); });
    }
    const faces = [];
    const sb = nW ? await bytesOf(code, wishers.slice(0, nW).map((g) => String(g._id)), 'im').catch(() => new Map()) : new Map();
    for (const g of wishers.slice(0, nW)) {
      const b = sb.get(String(g._id));
      if (!b) continue;
      try { faces.push({ g, bmp: await createImageBitmap(new Blob([b], { type: 'image/jpeg' })) }); } catch (e) { /* skip a broken one */ }
    }
    progress(o, 0.08);
    const bitmaps = [];
    for (const m of photos) {
      const b = bytes.get(String(m._id));
      if (!b) continue;
      try { bitmaps.push({ m, bmp: await createImageBitmap(new Blob([b], { type: 'image/jpeg' })) }); } catch (e) { /* skip a broken one */ }
    }
    const clips = [];
    for (const m of vids) {
      const b = vbytes.get(String(m._id));
      if (!b) continue;
      const lv = await loadVideo(b);
      if (!lv) continue;
      let flashy = false;
      try { flashy = !!(await EM.video.flashScore(new Blob([b]), { maxMs: VIDEO, signal: o.signal })).flashy; } catch (e) { flashy = false; }
      clips.push(Object.assign(lv, { m, flashy }));
    }
    progress(o, 0.12);
    // o.stage: one of the big screen's stages (event-stage.js) behind everything instead of the landmark
    // o.arena: one of that stage's game-show arenas held all the way through (EStage.ARENAS; its look wins over o.stage)
    const arena = o.arena && window.EStage && EStage.lookOfPic ? (EStage.lookOfPic(o.arena) ? o.arena : '') : '';
    const look = arena ? EStage.lookOfPic(arena) : o.stage && window.EStage && EStage.LOOKS.includes(o.stage) ? o.stage : '';
    if (look) await EStage.ready(look);
    if (arena && EStage.load) await EStage.load(arena);
    const art = look ? null : await loadImage(`assets/worlds/scenes/${/^[a-z-]{2,40}$/.test(ev.world || '') ? ev.world : 'golden-manor'}.jpg`);
    await EFX.ready().catch(() => {});
    if (free && EM.mark.ready) await Promise.race([EM.mark.ready(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
    // the timeline
    const tPhotos = TITLE + wishMs(faces.length + (lockPage && faces.length < wishers.length ? 1 : 0)), tVideos = tPhotos + bitmaps.length * PHOTO, tFinale = tVideos + clips.length * VIDEO, tEnd = tFinale + FINALE;
    const total = tEnd + END, frames = Math.round(total * FPS / 1000);
    const canvas = document.createElement('canvas');
    let markBox = null, current = null;
    const mission = (id) => ((ev.ms || []).find((x) => x.id === id) || {}).t || '';
    const overlay = (g, w, h, t) => {
      if (cine && plan) ESCine.over(g, w, h, t, plan, words); // the trailer's opening line, tags, vignette and bars (still)
      if (lb && window.EBook) EBook.timeline(g, w, h, t, { pages: lbPages, from: TITLE, page: WISH, who: ev.names || ev.title, coverAt: 3000, count: wishers.length });
      if (current && t >= current.at && t < current.at + VIDEO) { // a guest video, muted, faded in and out
        const a = Math.min(1, (t - current.at) / 300, (current.at + VIDEO - t) / 300);
        g.save(); g.globalAlpha = Math.max(0, a);
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
        const vw = current.v.videoWidth || 640, vh = current.v.videoHeight || 360, s = Math.min(w / vw, h / vh);
        dimDraw(g, current.v, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s, current.flashy);
        g.restore();
      }
      if (free && t >= tEnd) endCard(g, w, h, tEnd, t); // the end card: the mark large, with the Play link
      else if (free) markBox = EM.mark.draw(g, w, h, { kind: 'brand', corner: 'br', scale: Math.min(w, h) / 560 }) || markBox; // §4.23: free MP4s carry the mark
    };
    // Wide: the landmark fills the frame, so the wishes' words would sit on its lit front; a soft dark band behind them.
    let sky = art;
    if (art && W > H && faces.length) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      cover(g, art, 0, 0, W, H, art.naturalWidth || art.width, art.naturalHeight || art.height);
      const band = g.createLinearGradient(0, H * 0.4, 0, H * 0.74);
      band.addColorStop(0, 'rgba(4,6,20,0)'); band.addColorStop(0.3, 'rgba(4,6,20,0.62)'); band.addColorStop(0.7, 'rgba(4,6,20,0.62)'); band.addColorStop(1, 'rgba(4,6,20,0)');
      g.fillStyle = band; g.fillRect(0, 0, W, H);
      sky = c;
    }
    // the Love Book's pages: one per wish that fits, and on a free book a locked page for the rest (their names, veiled)
    const lbPages = faces.map((x) => ({ bmp: x.bmp, nm: x.g.nm || '', wi: x.g.wi || '' }));
    if (lockPage && faces.length < wishers.length) lbPages.push({ locked: true, left: wishers.length - faces.length, names: wishers.slice(faces.length, faces.length + 4).map((g) => g.nm || '') });
    let plan = null; // (the trailer's plan, made once the acts are on the stage: its bursts shake the camera)
    // On a stage the photos stand framed (slideStyle below): where the one on screen is, fitted into its box.
    const BOX = H > W ? { bw: 0.8, bh: 0.5, y: 0.47 } : { bw: 0.5, bh: 0.66, y: 0.47 };
    const holeAt = (t) => {
      if (!look || t < tPhotos) return null;
      const i = Math.floor((t - tPhotos) / PHOTO), x = bitmaps[i];
      if (!x || !x.bmp.width) return null;
      const k = Math.min((W * BOX.bw) / x.bmp.width, (H * BOX.bh) / x.bmp.height), w = x.bmp.width * k, h = x.bmp.height * k;
      return { x: (W - w) / 2, y: H * BOX.y - h / 2, w, h };
    };
    // The trailer is drawn in this one canvas: its lights in the underlay, its camera as the stage's (event-cine.js)
    const stage = EFX.stage(canvas, { seed: `best-of-${code}`, dpr: 1, tier: 'laptop', reduced: !!o.reduced, role: 'main', width: W, height: H, readback: true, bg: sky || '#070b24', overlay,
      backdrop: look ? (g, w, h, t) => EStage.back(g, w, h, t, { look, pic: arena || undefined, seed: code, cy: 0.45, finale: t >= tFinale && t < tFinale + FINALE }) : undefined,
      underlay: (cine || look) ? (g, w, h, t) => {
        // (the lights go round a framed photo, never across it: its rect is cut out of this layer)
        const hole = holeAt(t);
        if (hole) { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.rect(hole.x - 8, hole.y - 8, hole.w + 16, hole.h + 16); g.clip('evenodd'); }
        if (cine && plan) ESCine.under(g, w, h, t, plan);
        if (look) EStage.over(g, w, h, t, { look, pic: arena || undefined, seed: code, cy: 0.45, finale: t >= tFinale && t < tFinale + FINALE, boost: 0.4 });
        if (hole) g.restore();
      } : undefined,
      camera: cine ? (t) => (plan ? ESCine.cameraAt(t, plan, W, H) : null) : undefined,
      // on a stage the photos stand framed in the middle, as on the big screen, so the set shows round them
      slideStyle: look ? () => ({ bare: true, w: BOX.bw, h: BOX.bh, y: BOX.y }) : undefined });
    const add = (a) => stage.add(a);
    // the names under the title, unless the title already says them ("Happy Birthday, Amma" and "Amma")
    const hasNames = (t, n) => !!n && String(t || '').toLocaleLowerCase().includes(String(n).toLocaleLowerCase().trim());
    const titleText = [ev.title, hasNames(ev.title, ev.names) ? '' : ev.names].filter(Boolean).join('\n');
    const T0 = cine ? 2300 : 0; // the trailer opens on its line in light first (ESCine), then the title in sparks
    add(EFX.textSparks({ t: T0 + 300, text: titleText, x: 0.5, y: H > W ? 0.4 : 0.42, ms: cine ? 2100 : 2800, size: H > W ? 0.085 : 0.1, id: 'title' }));
    add(EFX.burst({ t: T0 + 600, x: 0.28, y: 0.22, kind: 'peony', hue: 42, rocket: true, id: 'b0' }));
    add(EFX.burst({ t: T0 + 1500, x: 0.72, y: 0.2, kind: 'chrysanthemum', hue: 330, rocket: true, id: 'b1' }));
    // (high in the sky: the name and wish are written under the photo, and must stay above the landmark's lit roofline)
    if (!lb) faces.forEach((x, i) => add(EFX.reveal({ t: TITLE + i * WISH, photo: x.bmp, name: x.g.nm || '', wish: x.g.wi || '', x: 0.5, y: H > W ? 0.24 : 0.34, salute: true, id: `w${i}` })));
    else faces.forEach((x, i) => { if (i % 2 === 0) add(EFX.burst({ t: TITLE + i * WISH + 600, x: i % 4 ? 0.82 : 0.18, y: H > W ? 0.2 : 0.12, kind: ['heart', 'peony', 'kamuro', 'heart'][(i / 2) % 4], hue: [350, 330, 42, 285][(i / 2) % 4], size: 0.75, rocket: true, id: `lb${i}` })); });
    bitmaps.forEach((x, i) => {
      const t = tPhotos + i * PHOTO;
      add(EFX.slide({ t, photo: x.bmp, ms: PHOTO, seed: `${code}-${i}`, caption: x.m.cp || '', name: x.m.s >= 0 ? guests.get(x.m.s) || '' : T('Photographer'), mission: mission(x.m.m), id: `s${i}` }));
      if (i % 4 === 3) add(EFX.burst({ t: t + 400, x: 0.2 + 0.6 * ((i * 37) % 10) / 10, y: 0.15, kind: ['peony', 'ring', 'palm', 'willow'][i % 4], size: 0.8, id: `sb${i}` }));
    });
    clips.forEach((c, i) => { c.at = tVideos + i * VIDEO; });
    const date = fmtDate(ev.opensAt, ev.tz);
    add(EFX.finale({ t: tFinale, title: ev.title, names: ev.names || ev.title, date, photos: faces.concat(bitmaps).slice(0, 48).map((x) => x.bmp), end: 'kamuro', drones: true, shells: 0, words: false, id: 'finale' }));
    // The trailer's show around the sky: one section per part (each gets its laser and LED pattern), the bursts' instants
    // for the camera shake and the booms, the opening line and a tag on every wish.
    let words = null;
    if (cine) {
      const th = ESCine.theme(ev.tpl), sections = [{ kind: 'open', at: 0, ms: TITLE }];
      faces.forEach((x, i) => sections.push({ kind: 'wish', at: TITLE + i * WISH, ms: i === faces.length - 1 ? REVEAL : WISH }));
      for (let i = 0; i < bitmaps.length; i += 3) sections.push({ kind: 'photo', at: tPhotos + i * PHOTO, ms: Math.min(3, bitmaps.length - i) * PHOTO });
      clips.forEach((c) => sections.push({ kind: 'video', at: c.at, ms: VIDEO }));
      sections.push({ kind: 'finale', at: tFinale, ms: FINALE });
      if (END) sections.push({ kind: 'end', at: tEnd, ms: END });
      plan = ESCine.plan({ dur: total, sections, booms: stage.stats().bright, theme: th, w: W, h: H, seed: `cine-${code}`, reduced: !!o.reduced });
      const who = ev.names || ev.title;
      words = { opener: ESCine.fill(th.opener, who), openerUntil: T0 + 200,
        tags: faces.map((x, i) => ({ at: TITLE + i * WISH + 1300, ms: 2600, text: th.tag === 'reason' ? ESCine.fill('Reason #{0}', i + 1) : ESCine.fill('Wish {0} of {1}', i + 1, faces.length) })) };
    }
    let out, sound = null;
    const kind = o.music && o.music.kind ? o.music.kind : 'none';
    const mo = { kind, file: o.music && o.music.file, seconds: total / 1000, cues: cine ? ESCine.cues(plan) : null, signal: o.signal };
    try {
      // (inside the try: a Cancel during the sound still frees the stage and the bitmaps below)
      if (kind !== 'none' || cine) { try { sound = await music(mo); } catch (e) { if (e && e.code === 'CANCELLED') throw e; sound = null; } }
      out = await EM.mp4.render({
        w: W, h: H, fps: FPS, bitrate: K > 1 ? 5e6 : 3e6, frames, canvas, signal: o.signal, prefer: o.prefer, audio: sound,
        onProgress: (f) => progress(o, 0.12 + 0.88 * f),
        draw: async (ctx, i, tMs) => {
          current = clips.find((c) => tMs >= c.at && tMs < c.at + VIDEO) || null;
          if (current) await seek(current.v, Math.min((tMs - current.at) / 1000, Math.max(0, (current.v.duration || 4) - 0.05)));
          stage.render(tMs);
        },
      });
    } finally {
      const st = stage.stats();
      ESExport.last = { du: Math.round(total), frames, w: W, h: H, photos: bitmaps.length, videos: clips.length, wishes: faces.length, wishesLeft: wishers.length - faces.length, bright: st.bright.slice(), denied: st.denied, markBox, free,
        mime: out && out.mime, path: out && out.path, finaleAt: tFinale, endAt: tEnd, full, audio: !!(out && out.audio), music: !!sound && kind !== 'none' && !mo.failed,
        stage: look || '', arena: arena || '', cine, sections: plan ? plan.sections.map((x) => ({ kind: x.kind, at: x.at, ms: x.ms, laser: x.laser, led: x.led })) : null, cues: plan ? ESCine.cues(plan).length : 0 };
      stage.dispose();
      faces.concat(bitmaps).forEach((x) => { try { x.bmp.close(); } catch (e) { /* closed */ } });
      clips.forEach((c) => { URL.revokeObjectURL(c.url); c.v.removeAttribute('src'); try { c.v.load(); } catch (e) { /* gone */ } });
      canvas.width = canvas.height = 0;
    }
    return out.blob;
  }

  // A flashy clip is drawn grey and at half brightness. Safari 17 and older ignore ctx.filter, so the dimming is a 50 %
  // black layer over the frame (the filter, where it works, only takes the colour out).
  function dimDraw(g, src, x, y, w, h, flashy) {
    const filterOk = flashy && typeof g.filter === 'string';
    if (filterOk) g.filter = 'grayscale(1)';
    try { g.drawImage(src, x, y, w, h); } catch (e) { /* not ready */ }
    if (filterOk) g.filter = 'none';
    if (flashy) { g.save(); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, y, w, h); g.restore(); }
  }

  // ---------- Photo Mosaic: the still and the zoom-out reveal (design §9) ----------
  // event-mosaic.js (ESM) and event-mosaic-view.js (ESMV) come from beside this file when the page has not loaded them.
  // A page that cannot load them (a stale cached copy, offline) gets UNSUPPORTED and may try again later.
  let mzLoading = null;
  function loadJs(name) {
    return new Promise((resolve) => {
      const s = document.createElement('script'); s.src = BASE + name; s.async = true;
      s.onload = () => resolve(true); s.onerror = () => { s.remove(); resolve(false); };
      (document.head || document.documentElement).append(s);
    });
  }
  // (every engine function used here and by ESMV: a stale cached event-mosaic.js, such as Phase 0's, lacks kindOfId and
  // variantRect, and must give UNSUPPORTED rather than a TypeError half way)
  const mzReady = () => !!(window.ESM && ['decodeAssignment', 'kindOfId', 'unpackMz', 'gridDims', 'variantRect'].every((f) => typeof ESM[f] === 'function')
    && window.ESMV && typeof ESMV.create === 'function' && ESMV.LIMITS && ESMV.TIERS);
  async function needMosaic() {
    if (mzReady()) return;
    if (!mzLoading) {
      mzLoading = (async () => {
        if (!window.ESM) await loadJs('event-mosaic.js');
        if (window.ESM && !window.ESMV) await loadJs('event-mosaic-view.js');
      })();
    }
    try { await mzLoading; } finally { if (!mzReady()) mzLoading = null; }
    if (!mzReady()) throw err('UNSUPPORTED', 'The photo mosaic needs event-mosaic.js and event-mosaic-view.js');
  }
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  // A picture's bytes → ImageBitmap (null when it does not open). maxSide: decode it smaller when its short side is
  // well over that (a 1080 px d shown at 400 px), so a reveal never holds many full-size pictures.
  async function bitmapOf(bytes, maxSide) {
    if (!bytes || !bytes.length) return null;
    const blob = new Blob([bytes], { type: (EM.sniff && EM.sniff.bytes && EM.sniff.bytes(bytes.subarray(0, 64))) || 'image/jpeg' });
    if (maxSide > 0) {
      let inf = null;
      try { inf = EM.image && EM.image.info ? EM.image.info(bytes) : null; } catch (e) { inf = null; }
      if (inf && inf.w > 0 && inf.h > 0 && Math.min(inf.w, inf.h) > maxSide * 1.15) {
        const k = maxSide / Math.min(inf.w, inf.h);
        try { return await createImageBitmap(blob, { resizeWidth: Math.max(1, Math.round(inf.w * k)), resizeHeight: Math.max(1, Math.round(inf.h * k)), resizeQuality: 'high' }); } catch (e) { /* the full decode below */ }
      }
    }
    try { return await createImageBitmap(blob); } catch (e) { return null; }
  }
  // The event's mosaic settings (mz, ESM.unpackMz) and whom the export is for. free: the caller's cap.mk && !premiumOn().
  async function mzSetup(code, o) {
    const ev = await ES.events.get(code);
    const M = ESM.unpackMz(o.mz != null ? o.mz : ev.mz);
    if (!M) throw err('DENIED', 'Not a photo mosaic event');
    const dims = ESM.gridDims(M.grid, M.portrait);
    // (the plan's call passes only free: on a Free event (cap.mk) free === false can only mean premiumOn(), so 4K too)
    const mk = !!(ev.cap && ev.cap.mk), premium = !!o.premium || (mk && o.free === false), free = o.free != null ? !!o.free : mk && !premium;
    return { ev, M, cols: dims.cols, rows: dims.rows, C: dims.cells, premium, free };
  }
  // The published layout (o.layout {ids, a} or {ids, cells}, else ES.mosaic.layout), the target (mz/tg) and every
  // source's picture: media t for guest photos and starters (read with what picking the start needs: one read a photo),
  // the check-in selfie im for g<seat>.
  // A source the wall would not show gets no picture, so its cells show the placeholder, as on the wall (mzHiddenKey):
  // hidden, waiting or erased (st other than 1), a video, a disposable-camera photo before its reveal (rv > now),
  // report-hidden (three reports, or on a mosaic one child or rude report since the last decision: plan Q7), a check-in
  // that is not st 1, and every selfie once the host turned selfie tiles off. The layout can be older than that: no
  // leader runs after closesAt removals, or while no screen leads.
  const mzReportHidden = (r, m) => !!(r && m && r.at > m.mt && (r.n >= 3 || r.why === 'child' || r.why === 'rude'));
  async function mzData(code, o, Z, p0, p1) {
    let L = o.layout && o.layout.ids ? o.layout : await ES.mosaic.layout(code);
    let ids = [], cells = [];
    if (L && L.cells && typeof L.cells.length === 'number') { ids = Array.isArray(L.ids) ? L.ids.map(String) : String(L.ids || '').split(',').filter(Boolean); cells = L.cells; }
    else if (L && L.ids && L.a) { try { const d = ESM.decodeAssignment(L); ids = d.ids; cells = d.cells; } catch (e) { ids = []; cells = []; } }
    let placed = 0;
    if (cells.length === Z.C) for (let c = 0; c < cells.length; c++) if (cells[c] !== ESM.EMPTY && (cells[c] >> 2) < ids.length) placed++;
    // nothing published yet, or a layout of another grid (the grid changed and no leader has solved it again)
    if (!placed) throw err('EMPTY', 'No photos in the picture yet');
    cancelled(o.signal);
    const tg = await ES.mosaic.target(code).catch(() => null);
    const kinds = new Map(ids.map((id) => [id, ESM.kindOfId(id)]));
    const seats = ids.filter((id) => kinds.get(id).kind === 'f' && Number.isInteger(kinds.get(id).seat)).map((id) => String(kinds.get(id).seat));
    const mediaIds = ids.filter((id) => kinds.get(id).kind !== 'f'), pics = new Map(), meta = new Map();
    progress(o, p0);
    const parts = [];
    for (let i = 0; i < mediaIds.length; i += 20) parts.push(mediaIds.slice(i, i + 20));
    for (let i = 0; i < parts.length; i += 3) { // 20 photos a request, 3 requests at a time
      cancelled(o.signal);
      await Promise.all(parts.slice(i, i + 3).map(async (part) => {
        const docs = await ES.media.get(code, part, { select: ['t', 'kd', 'st', 'at', 'mt', 'rv', 'wm'], auth: true });
        docs.forEach((d, j) => {
          if (!d) return;
          meta.set(part[j], { kd: d.kd, st: d.st, at: +d.at || 0, mt: +d.mt || 0, rv: +d.rv || 0, wm: !!d.wm });
          if (d.t && d.t.length) pics.set(part[j], d.t);
        });
      }));
      progress(o, p0 + (p1 - p0) * 0.8 * Math.min(1, (i + 3) / parts.length));
    }
    cancelled(o.signal);
    const hidden = new Set();
    if (mediaIds.length) {
      let reports = [];
      try { reports = await ES.media.reports(code); } catch (e) { reports = []; } // (best effort: st already hides what was decided)
      const rep = new Map(reports.map((r) => [String(r.id), r]));
      // (rv > now: a disposable-camera photo still waiting for its reveal, which no guest has seen yet; the leader never
      // places one, but the host may have turned the camera on after it was placed)
      const now = ES.clock.now();
      for (const id of mediaIds) {
        const m = meta.get(id);
        if (m && (m.st !== 1 || m.kd === 'v' || m.rv > now || mzReportHidden(rep.get(id), m))) hidden.add(id);
      }
    }
    cancelled(o.signal);
    if (seats.length && !Z.M.selfies) seats.forEach((s) => hidden.add(`g${s}`));
    else if (seats.length) {
      for (let i = 0; i < seats.length; i += 20) {
        const part = seats.slice(i, i + 20);
        const docs = await ES.fs.batchGet(part.map((n) => `events/${code}/guests/${n}`), { mask: ['im', 'st'], auth: true });
        docs.forEach((d, j) => {
          if (d && d.st !== 1) hidden.add(`g${part[j]}`);
          else if (d && d.im && d.im.length) pics.set(`g${part[j]}`, d.im);
        });
      }
    }
    hidden.forEach((id) => pics.delete(id));
    progress(o, p1);
    // Something to draw: a picture for at least one placed source (else every cell would be a placeholder)
    let drawn = 0;
    for (let c = 0; c < cells.length; c++) if (cells[c] !== ESM.EMPTY && (cells[c] >> 2) < ids.length && pics.has(ids[cells[c] >> 2])) drawn++;
    if (!drawn) throw err('EMPTY', 'No photos in the picture yet');
    // the guests in the picture (their photos and check-in selfies), for the caption's "{n} guests' photos"
    const shown = ids.filter((id) => pics.has(id));
    const guests = new Set(shown.map((id) => kinds.get(id)).filter((k) => k.kind !== 's' && Number.isInteger(k.seat)).map((k) => k.seat)).size;
    return { ids, cells, kinds, pics, meta, tg, guests, shown: shown.length, hidden };
  }
  // The wall's renderer with every picture in its atlas and the layout drawn (nothing animating).
  async function mzView(code, Z, D, o, p0, p1, reduced) {
    const view = ESMV.create({ cols: Z.cols, rows: Z.rows, seed: code, reduced, tier: 'laptop' });
    try {
      const tg = D.tg ? await loadImage(D.tg) : null;
      if (tg) view.setTarget(tg);
      view.setTint(Z.M.tint);
      for (let i = 0; i < D.ids.length; i++) {
        cancelled(o.signal);
        const bmp = await bitmapOf(D.pics.get(D.ids[i]));
        if (bmp) { view.setTile(D.ids[i], bmp); try { bmp.close(); } catch (e) { /* the view keeps no reference */ } }
        if (i % 20 === 19) { progress(o, p0 + (p1 - p0) * (i + 1) / D.ids.length); await tick(); }
      }
      view.setLayout({ ids: D.ids, cells: D.cells });
      return view;
    } catch (e) { view.dispose(); throw e; }
  }
  // The reveal starts on o.startId, else the first approved guest photo in the picture (never a starter: a free event's
  // starters carry the mark in d, plan Q22), else a check-in selfie, else the middle of the picture (null).
  // A hidden source (no picture: mzData) is never the start, even when asked for.
  function mzStart(o, D, view) {
    const inPic = (id) => D.pics.has(id) && view.home(id) >= 0;
    if (o.startId != null && inPic(String(o.startId))) return String(o.startId);
    const now = ES.clock.now();
    const ok = D.ids.filter((id) => { const m = D.meta.get(id); return D.kinds.get(id).kind === 'g' && m && m.kd === 'p' && m.st === 1 && !(m.rv > now) && inPic(id); })
      .sort((a, b) => (D.meta.get(a).at - D.meta.get(b).at) || (a < b ? -1 : 1));
    if (ok.length) return ok[0];
    return D.ids.find((id) => D.kinds.get(id).kind === 'f' && inPic(id)) || null;
  }

  // The still: the picture cut into k × k tiles (strips of a few cells), each a camera window of 1/k of the picture
  // drawn into 1/k of the output, so ESMV draws every visible cell on its own (its level of detail) straight into the
  // output: from the atlas, or above 77 px a cell (4K on the XS and S grids) from its 240 px picture, 20 at a time.
  async function stillTiles(view, g, rect, Z, D, o) {
    const cw = rect.w / Z.cols, ch = rect.h / Z.rows, DET = ESMV.LIMITS.slot * 1.2, MAXDET = ESMV.LIMITS.detail;
    const whole = (v) => Math.abs(v - Math.round(v)) < 1e-6;
    const ideal = Math.max(1, Math.ceil(Math.sqrt(Z.C / 16)));
    let k = 0;
    if ([rect.x, rect.y, rect.w, rect.h].every(whole) && cw >= 2) {
      const gw = gcd(Math.round(rect.w), Math.round(rect.h));
      for (let d = ideal; d <= Math.min(gw, ideal * 4); d++) if (gw % d === 0) { k = d; break; }
      if (k && (Math.ceil(Z.cols / k) + 2) * (Math.ceil(Z.rows / k) + 2) > ESMV.TIERS.laptop.zoomCells) k = 0;
    }
    if (!k) { // a size the tiles cannot cut exactly: the art at the output's size, in one piece
      view.resize(rect.w, rect.h, 1); view.flush();
      view.draw(g, rect, 0, null);
      return { cell: cw, tiles: 1, detail: false };
    }
    // the art is only the ground under the cells (each is drawn over it): half a cell, so every cell is drawn alone
    const cp = Math.max(1, Math.floor(Math.min(cw, ch) / 2));
    view.resize(Z.cols * cp, Z.rows * cp, 1); view.flush();
    const det = Math.min(cw, ch) > DET, tw = rect.w / k, th = rect.h / k;
    let layer = null; // a tile's size (whole pixels: k divides the rect's whole sides), for the detail passes after the first
    const cache = new Map(); // decoded pictures for the cells drawn from them, least recently used first
    const pic = async (id) => {
      let e = cache.get(id);
      if (e) { cache.delete(id); cache.set(id, e); return e; }
      e = await bitmapOf(D.pics.get(id));
      cache.set(id, e);
      while (cache.size > MAXDET * 2 + 8) {
        const [id0, b0] = cache.entries().next().value;
        cache.delete(id0); view.setDetail(id0, null);
        if (b0) { try { b0.close(); } catch (x) { /* closed */ } }
      }
      return e;
    };
    try {
      for (let j = 0, n = 0; j < k; j++) {
        for (let i = 0; i < k; i++, n++) {
          cancelled(o.signal);
          const R = { x: rect.x + i * tw, y: rect.y + j * th, w: tw, h: th, cw: g.canvas.width, ch: g.canvas.height };
          const cam = { x: (i + 0.5) / k, y: (j + 0.5) / k, s: k };
          if (!det) view.draw(g, R, 0, cam); else {
            const vis = view.visible(R, cam), groups = [], withPic = vis.ids.filter((id) => D.pics.has(id)); // (a hidden source: its placeholder)
            for (let b = 0; b < withPic.length; b += MAXDET) groups.push(withPic.slice(b, b + MAXDET));
            if (!groups.length) groups.push([]);
            for (let b = 0; b < groups.length; b++) {
              for (const id of groups[b]) { const bmp = await pic(id); if (bmp) view.setDetail(id, bmp); }
              if (b === 0) { view.draw(g, R, 0, cam); continue; } // every cell; the first 20 pictures in detail
              // the rest 20 at a time, each pass only over its own cells: the tile drawn on its own layer and those
              // cells pasted 1:1 from it. (Not a clip of several rects on the output: that clip is a mask, the kind of
              // path that cleared what was drawn before on a big canvas in the Android WebView, as the mark's plate did.)
              const mine = new Set(groups[b]);
              if (!layer) { layer = document.createElement('canvas'); layer.width = Math.ceil(tw - 1e-6); layer.height = Math.ceil(th - 1e-6); } else layer.getContext('2d').clearRect(0, 0, layer.width, layer.height);
              view.draw(layer.getContext('2d'), { x: 0, y: 0, w: tw, h: th, cw: tw, ch: th }, 0, cam);
              for (const c of vis.cells) {
                const a = view.at(c);
                if (!a || !mine.has(a.id)) continue;
                const x = rect.x + (c % Z.cols) * cw, y = rect.y + Math.floor(c / Z.cols) * ch;
                const x0 = Math.max(x, R.x), y0 = Math.max(y, R.y), x1 = Math.min(x + cw, R.x + tw), y1 = Math.min(y + ch, R.y + th);
                if (x1 > x0 && y1 > y0) g.drawImage(layer, x0 - R.x, y0 - R.y, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
              }
            }
          }
          if (n % 4 === 3) { progress(o, 0.55 + 0.4 * (n + 1) / (k * k)); await tick(); }
        }
      }
    } finally {
      cache.forEach((b) => { if (b) { try { b.close(); } catch (x) { /* closed */ } } });
      cache.clear();
      if (layer) layer.width = layer.height = 0;
    }
    return { cell: cw, tiles: k * k, detail: det };
  }
  // Progress that only goes up: a size that fails and is made again smaller (below) does not send the bar back.
  function upOnly(o) {
    let top = -1;
    const f = o && typeof o.onProgress === 'function' ? o.onProgress : null;
    return Object.assign({}, o, { onProgress: f ? (v) => { if (v > top) { top = v; f(v); } } : undefined });
  }
  async function mosaicStill(code, o = {}) {
    o = upOnly(o);
    await needMosaic();
    const Z = await mzSetup(code, o);
    progress(o, 0.02);
    let W, H;
    const sizes = [];
    if (o.w > 0 && o.h > 0) sizes.push([Math.round(o.w), Math.round(o.h)]); else {
      // §9: 1920×1080 on Free, g10 and g25; 3840×2160 from g50 up and for Premium. A phone that cannot make the 4K
      // picture (no memory for the canvas: it saves nothing) gets the Full HD one, and ESExport.last says so.
      const big = ES.rank(Z.ev.plan) >= 3 || Z.premium, tall = Z.rows > Z.cols;
      if (big) sizes.push(tall ? [2160, 3840] : [3840, 2160]);
      sizes.push(tall ? [1080, 1920] : [1920, 1080]);
    }
    [W, H] = sizes[0];
    cancelled(o.signal);
    const D = await mzData(code, o, Z, 0.05, 0.12);
    const view = await mzView(code, Z, D, o, 0.15, 0.55, true);
    let canvas = null, markBox = null, out = null, done = null;
    const tried = [];
    const marked = Z.free && EM.mark.ready ? Promise.race([EM.mark.ready(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}) : null;
    const paint = async () => {
      canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const g = canvas.getContext('2d');
      if (!g) throw err('UNSUPPORTED', 'The picture could not be made at this size');
      g.fillStyle = '#070b24'; g.fillRect(0, 0, W, H);
      markBox = null;
      done = await stillTiles(view, g, view.fit(W, H), Z, D, o);
      if (Z.free) { await marked; markBox = EM.mark.draw(g, W, H, { kind: 'brand', corner: 'bl', scale: Math.min(W, H) / 560 }) || null; } // §4.23
      cancelled(o.signal);
      progress(o, 0.96);
      const blob = await new Promise((r) => { try { canvas.toBlob(r, 'image/jpeg', 0.92); } catch (e) { r(null); } });
      if (!blob) throw err('UNSUPPORTED', 'The picture could not be saved');
      let bytes = new Uint8Array(await blob.arrayBuffer());
      try { bytes = EM.image.strip(bytes); } catch (e) { /* as encoded */ }
      return new Blob([bytes], { type: 'image/jpeg' });
    };
    try {
      for (let i = 0; i < sizes.length; i++) {
        [W, H] = sizes[i];
        try { out = await paint(); tried.push(`${W}x${H}`); break; } catch (e) {
          tried.push(`${W}x${H} failed`);
          if (!(e && e.code === 'UNSUPPORTED') || i === sizes.length - 1) throw e;
        } finally { if (canvas) canvas.width = canvas.height = 0; }
      }
    } finally {
      ESExport.last = { kind: 'still', w: W, h: H, markBox, free: Z.free, bright: [], endAt: null, du: 0, path: 'canvas', mime: 'image/jpeg', size: out ? out.size : 0,
        grid: Z.M.key, cols: Z.cols, rows: Z.rows, tint: Z.M.tint, photos: D.shown, hidden: D.hidden.size, guests: D.guests, cell: done && done.cell, tiles: done && done.tiles, detail: !!(done && done.detail),
        tried, smaller: tried.length > 1 };
      view.dispose();
    }
    progress(o, 1);
    return out;
  }

  // The zoom-out reveal: 1.2 s full frame on the start photo, a 6.3 s log zoom out to the whole picture, then fireworks
  // over it and the title until 10 s; free: the mark on every frame and a 3 s end card.
  const MZR = Object.freeze({ hold: 1200, zoom: 6300, main: 10000, end: 3000, fps: 30, big: 300 });
  // The reveal's camera in a W × H frame (design §9; 9:16 for Reels). The zoom runs on P, the size of a cell in the
  // frame: from P0, the frame's short side (full frame on the start photo, its neighbours round it), to P1, the whole
  // picture fitted in the frame, on the curve of ESMV's own reveal (its camera with s0 = P0 / P1). The picture stays round
  // the start cell, covering the frame along each side it is big enough for and centred along a side it is not. So a
  // picture of the frame's shape gets exactly ESMV's reveal, and a landscape grid in 9:16 starts full frame and ends
  // letterboxed on the navy sky (a portrait grid in 16:9: pillarboxed).
  //  at(t) → {P, x, y (the picture's top left in the frame), cam, R}: what ESMV draws, as its camera window (square in
  //    picture units) and the rect of the picture's shape that window fills (it may reach past the frame)
  //  inFrame(G) → the cells in the frame {c0, c1, r0, r1} and the frame's middle in cells {mx, my}
  //  art: the size the art is made at: the fitted picture; for a grid too big for ESMV to draw cell by cell all at once
  //    (TIERS.laptop.zoomCells) in a frame of the other shape, the size that covers the frame, so cells stay sharp until
  //    the zoom is close enough for ESMV to draw them one by one
  function mzFrame(view, Z, W, H, from, pulse) {
    const fit = view.fit(W, H), P1 = fit.w / Z.cols, P0 = Math.max(P1, Math.min(W, H));
    const plan = { rv: 0, from, hold: MZR.hold, zoom: MZR.zoom, s0: P0 / P1 };
    const fx = from >= 0 ? ((from % Z.cols) + 0.5) / Z.cols : 0.5, fy = from >= 0 ? (Math.floor(from / Z.cols) + 0.5) / Z.rows : 0.5;
    const c01 = (v) => Math.max(0, Math.min(1, v)), smax = Math.max(Z.cols, Z.rows) * 2;
    const edge = (A, F, f) => (A >= F ? Math.min(0, Math.max(F - A, F / 2 - f * A)) : (F - A) / 2);
    const at = (t) => {
      const c = view.camera(t, plan), P = P1 * c.s, Aw = Z.cols * P, Ah = Z.rows * P, x = edge(Aw, W, fx), y = edge(Ah, H, fy);
      const u0 = c01(-x / Aw), u1 = c01((W - x) / Aw), v0 = c01(-y / Ah), v1 = c01((H - y) / Ah);
      // (the window as ESMV takes it: s clamped as it clamps it, x0 and y0 where it puts them)
      const s = Math.min(smax, Math.max(1, 1 / Math.max(u1 - u0, v1 - v0, 1e-9))), vw = 1 / s, cx = (u0 + u1) / 2, cy = (v0 + v1) / 2;
      const x0 = Math.max(0, Math.min(1 - vw, cx - vw / 2)), y0 = Math.max(0, Math.min(1 - vw, cy - vw / 2));
      return { P, x, y, cam: { x: cx, y: cy, s, pulse: pulse ? c.pulse : 0 }, R: { x: x + x0 * Aw, y: y + y0 * Ah, w: vw * Aw, h: vw * Ah, cw: W, ch: H } };
    };
    const inFrame = (G) => ({
      c0: Math.max(0, Math.floor(-G.x / G.P)), c1: Math.min(Z.cols - 1, Math.ceil((W - G.x) / G.P) - 1),
      r0: Math.max(0, Math.floor(-G.y / G.P)), r1: Math.min(Z.rows - 1, Math.ceil((H - G.y) / G.P) - 1),
      mx: (W / 2 - G.x) / G.P, my: (H / 2 - G.y) / G.P,
    });
    const k = Z.C > ESMV.TIERS.laptop.zoomCells ? Math.max(W / Z.cols, H / Z.rows) : P1;
    const g0 = at(0), full = g0.x <= 0.5 && g0.y <= 0.5 && g0.x + Z.cols * g0.P >= W - 0.5 && g0.y + Z.rows * g0.P >= H - 0.5;
    return { at, inFrame, fit, P0, P1, full, art: [Z.cols * k, Z.rows * k] };
  }
  async function mosaicReveal(code, o = {}) {
    if (!window.EFX || !window.EM || !EM.mp4) throw err('DENIED', 'event-fx.js and event-mp4.js are needed');
    o = upOnly(o);
    await needMosaic();
    const Z = await mzSetup(code, o);
    // 16:9, or 9:16 for Reels: asked for, or a portrait grid's own shape
    const FPS = MZR.fps, vertical = o.aspect === '9:16' || (o.aspect !== '16:9' && Z.rows > Z.cols);
    const BIG = { W: vertical ? 1080 : 1920, H: vertical ? 1920 : 1080, bitrate: Z.free ? 6e6 : 10e6, prefer: o.prefer };
    const SMALL = { W: vertical ? 720 : 1280, H: vertical ? 1280 : 720, bitrate: Z.free ? 3e6 : 5e6, prefer: o.prefer };
    // The sizes, best first (plan Q13): Full HD where this device's encoder takes it (an emulator, some phones: no 1080p
    // H.264), else 720p, which EM.mp4.render makes with the real-time recorder when WebCodecs cannot. An encoder that
    // takes a size and then fails while encoding (seen on phones) moves down a rung: 720p, then the recorder. The
    // recorder draws every frame as it plays, so it always gets 720p. ESExport.last has the size that was made, and in
    // tried every size in order: Full HD the encoder refused up front is "1920x1080 webcodecs refused".
    const rungs = [], tried = [];
    if (o.prefer !== 'recorder') {
      if (await EM.mp4.encoderConfig({ w: BIG.W, h: BIG.H, fps: FPS, bitrate: BIG.bitrate })) rungs.push(BIG);
      else tried.push(`${BIG.W}x${BIG.H} webcodecs refused`);
    }
    rungs.push(SMALL);
    if (o.prefer !== 'recorder' && typeof MediaRecorder === 'function' && await EM.mp4.encoderConfig({ w: SMALL.W, h: SMALL.H, fps: FPS, bitrate: SMALL.bitrate })) rungs.push(Object.assign({}, SMALL, { prefer: 'recorder' }));
    const ZEND = MZR.hold + MZR.zoom, MAIN = MZR.main, END = Z.free ? MZR.end : 0, total = MAIN + END, frames = Math.round(total * FPS / 1000);
    progress(o, 0.01);
    const D = await mzData(code, o, Z, 0.03, 0.06);
    const view = await mzView(code, Z, D, o, 0.06, 0.24, false);
    const cache = new Map(); // decoded detail pictures, `${id}|d` or `${id}|t` → {id, bmp}; least recently used first
    const kind = o.music && o.music.kind ? o.music.kind : 'none';
    const mo = { kind, file: o.music && o.music.file, seconds: total / 1000, cues: null, signal: o.signal };
    const DET = ESMV.LIMITS.slot * 1.2, MAXDET = ESMV.LIMITS.detail;
    // The d pictures the zoom may use: guest photos, and starters whose d is clean: a starter uploaded while the event was
    // Free carries the mark in d (wm, event-pro.js; still so after an upgrade), never in t.
    const dOk = (id) => {
      const k = D.kinds.get(id).kind, m = D.meta.get(id);
      return k === 'g' || (k === 's' && !!m && !m.wm && !(Z.ev.cap && Z.ev.cap.mk));
    };
    let cur = rungs[0], fr = null, out = null, sound = null, markBox = null, startId = null, from = -1, detFrames = 0, dBytes = new Map();
    let st = { bright: [], denied: 0 };
    try {
      startId = mzStart(o, D, view);
      from = startId ? view.home(startId) : -1;
      cancelled(o.signal);
      await EFX.ready().catch(() => {});
      if (Z.free && EM.mark.ready) await Promise.race([EM.mark.ready(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
      const title = String(Z.ev.title || '').trim();
      // One rung: the frame's camera, the d pictures it needs, the stage and the frames.
      const attempt = async (r, p0) => {
        const W = r.W, H = r.H;
        fr = mzFrame(view, Z, W, H, from, !!o.pulse);
        view.resize(fr.art[0], fr.art[1], 1); view.flush();
        // §8.1 level of detail, per frame: the cells in the frame nearest its middle (one per source, as many as ESMV
        // keeps) get their own picture once a cell is drawn over 77 px: t (240 px), or d (1080 px) over 300 px.
        const pickDetail = (G) => {
          if (!(G.P > DET)) return [];
          const f = fr.inFrame(G), best = new Map();
          for (let y = f.r0; y <= f.r1; y++) {
            for (let x = f.c0; x <= f.c1; x++) {
              const a = view.at(y * Z.cols + x);
              if (!a || !D.pics.has(a.id)) continue; // (a hidden source: its placeholder)
              const dx = x + 0.5 - f.mx, dy = y + 0.5 - f.my, d = dx * dx + dy * dy;
              if (!best.has(a.id) || d < best.get(a.id)) best.set(a.id, d);
            }
          }
          return Array.from(best).sort((p, q) => (p[1] - q[1]) || (p[0] < q[0] ? -1 : 1)).slice(0, MAXDET).map(([id]) => ({ id, big: G.P > MZR.big, px: G.P }));
        };
        // the d pictures this size needs, and the largest each is drawn at (decoded no bigger than that)
        const needD = new Map();
        detFrames = 0;
        for (let i = 0; i < frames; i++) {
          const list = pickDetail(fr.at((i * 1000) / FPS));
          if (list.length) detFrames++;
          for (const x of list) if (x.big && dOk(x.id)) needD.set(x.id, Math.max(needD.get(x.id) || 0, x.px));
        }
        const more = Array.from(needD.keys()).filter((id) => !dBytes.has(id));
        if (more.length) (await bytesOf(code, more, 'd').catch(() => new Map())).forEach((b, id) => dBytes.set(id, b));
        cancelled(o.signal);
        progress(o, p0 - 0.02);
        const frameIds = new Set();
        const pic = async (x) => {
          const useD = x.big && dBytes.has(x.id), key = `${x.id}|${useD ? 'd' : 't'}`;
          let e = cache.get(key);
          if (e) { cache.delete(key); cache.set(key, e); return e.bmp; }
          e = { id: x.id, bmp: await bitmapOf(useD ? dBytes.get(x.id) : D.pics.get(x.id), useD ? Math.ceil(needD.get(x.id) || x.px) : 0) };
          cache.set(key, e);
          while (cache.size > MAXDET + 4) { // never one this frame uses: those were touched just now
            const [k0, e0] = cache.entries().next().value;
            cache.delete(k0);
            if (!frameIds.has(e0.id)) view.setDetail(e0.id, null);
            if (e0.bmp) { try { e0.bmp.close(); } catch (er) { /* closed */ } }
          }
          return e.bmp;
        };
        let G = fr.at(0);
        const prep = async (t) => {
          G = fr.at(t);
          const list = pickDetail(G);
          frameIds.clear(); list.forEach((x) => frameIds.add(x.id));
          for (const x of list) { const b = await pic(x); if (b) view.setDetail(x.id, b); }
        };
        markBox = null;
        const canvas = document.createElement('canvas');
        const stage = EFX.stage(canvas, { seed: `mosaic-${code}`, dpr: 1, tier: 'laptop', reduced: !!o.reduced, role: 'main', width: W, height: H, readback: true, bg: '#070b24',
          backdrop: (g, w, h, t) => { view.draw(g, G.R, t, G.cam); },
          // a soft dark band at the top while the title is written in sparks over the picture
          underlay: title ? (g, w, h, t) => {
            const a = 0.55 * Math.max(0, Math.min(1, (t - ZEND) / 500));
            if (a <= 0 || t >= MAIN) return;
            const gr = g.createLinearGradient(0, 0, 0, h * 0.34);
            gr.addColorStop(0, `rgba(4,6,20,${a.toFixed(3)})`); gr.addColorStop(1, 'rgba(4,6,20,0)');
            g.fillStyle = gr; g.fillRect(0, 0, w, h * 0.34);
          } : undefined,
          overlay: (g, w, h, t) => {
            if (!Z.free) return;
            if (t >= MAIN) endCard(g, w, h, MAIN, t);
            else markBox = EM.mark.draw(g, w, h, { kind: 'brand', corner: 'br', scale: Math.min(w, h) / 560 }) || markBox; // §4.23
          } });
        try {
          if (title) stage.add(EFX.textSparks({ t: ZEND + 300, text: title, x: 0.5, y: H > W ? 0.12 : 0.14, ms: MAIN - ZEND - 300, size: H > W ? 0.06 : 0.075, id: 'title' }));
          // fireworks over the finished picture (the gate keeps at most 2 bright bursts a second, 600 ms apart)
          [[ZEND - 200, 0.22, 0.3, 'peony', 42, true], [ZEND + 500, 0.78, 0.26, 'chrysanthemum', 330, true], [ZEND + 1200, 0.5, 0.46, 'ring', 200, false],
            [ZEND + 1900, 0.32, 0.28, 'heart', 350, true]].forEach(([t, x, y, k, hue, rocket], i) => stage.add(EFX.burst({ t, x, y, kind: k, hue, rocket, id: `mz${i}` })));
          return await EM.mp4.render({
            w: W, h: H, fps: FPS, bitrate: r.bitrate, frames, canvas, signal: o.signal, prefer: r.prefer, audio: sound,
            onProgress: (f) => progress(o, p0 + (1 - p0) * f),
            draw: async (ctx, i, tMs) => { await prep(tMs); stage.render(tMs); },
          });
        } finally {
          const s = stage.stats();
          st = { bright: s.bright.slice(), denied: s.denied };
          stage.dispose();
          canvas.width = canvas.height = 0;
        }
      };
      if (kind !== 'none') { try { sound = await music(mo); } catch (e) { if (e && e.code === 'CANCELLED') throw e; sound = null; } }
      cancelled(o.signal);
      let p0 = 0.3;
      for (let i = 0; i < rungs.length; i++) {
        cur = rungs[i];
        try { out = await attempt(cur, p0); tried.push(`${cur.W}x${cur.H} ${out.path}`); break; } catch (e) {
          tried.push(`${cur.W}x${cur.H} ${cur.prefer === 'recorder' ? 'recorder' : 'webcodecs'} failed`);
          // only the encoder's own failure moves down a rung: Cancel, or anything else, ends here
          const enc = !!e && (e.code === 'UNSUPPORTED' || (typeof DOMException === 'function' && e instanceof DOMException));
          if (!enc || i === rungs.length - 1 || (o.signal && o.signal.aborted)) throw e;
          p0 = Math.max(p0, 0.6); // (the bar waits there while the smaller size catches up)
        }
      }
    } finally {
      ESExport.last = { kind: 'reveal', du: Math.round(total), frames, fps: FPS, w: cur.W, h: cur.H, bitrate: cur.bitrate, aspect: vertical ? '9:16' : '16:9', free: Z.free, markBox,
        bright: st.bright, denied: st.denied, endAt: Z.free ? MAIN : null, zoomAt: MZR.hold, zoomEnd: ZEND, startId, from, box: fr && fr.fit, fullFrame: !!(fr && fr.full), tried,
        smaller: cur !== BIG, mime: out && out.mime, path: out && out.path, audio: !!(out && out.audio),
        music: !!sound && kind !== 'none' && !mo.failed, grid: Z.M.key, photos: D.shown, hidden: D.hidden.size, guests: D.guests, detailFrames: detFrames, dPictures: dBytes.size, dIds: Array.from(dBytes.keys()).sort() };
      view.dispose();
      cache.forEach((e) => { if (e.bmp) { try { e.bmp.close(); } catch (er) { /* closed */ } } });
      cache.clear();
    }
    progress(o, 1);
    return out.blob;
  }

  // ---------- photo book ----------
  async function bookPdf(code, o = {}) {
    const ev = await ES.events.get(code);
    const tz = ev.tz, max = o.max || 300, perPage = o.perPage === 4 ? 4 : 1;
    const now = ES.clock.now();
    let media = (await listAll('media', code, [1], MEDIA_SEL)).filter((m) => m.kd === 'p' && !(m.rv > now));
    if (o.only === 'highlights' && media.some((m) => m.hl)) media = media.filter((m) => m.hl);
    if (media.length > max) throw err('FULL', 'A photo book holds up to 300 photos. Pick highlights first.');
    media.sort((a, b) => a.at - b.at);
    progress(o, 0.02);
    const fns = ev.fns || [];
    const names = new Map();
    const seats = [...new Set(media.map((m) => m.s).filter((s) => s >= 0))];
    for (let i = 0; i < seats.length; i += 100) {
      const part = seats.slice(i, i + 100);
      const docs = await ES.fs.batchGet(part.map((s) => `events/${code}/guests/${s}`), { mask: ['nm'], auth: true }).catch(() => []);
      part.forEach((s, j) => names.set(s, (docs[j] && docs[j].nm) || ''));
    }
    const doc = EM.pdf.doc({ size: 'A4', title: ev.title });
    const PW = doc.w, PH = doc.h, M = 36;
    const NAVY = '#070b24', GOLD = '#f5c451';
    const footer = () => { if (ev.cap && ev.cap.mk) doc.text(`Light Up the Skies · ${T('Get it on Google Play')}`, M, PH - 26, PW - 2 * M, 16, { size: 7.5, color: '#6b6f8c', align: 'center' }); };
    // cover
    doc.page();
    doc.rect(0, 0, PW, PH, NAVY);
    try {
      const r = await fetch(`assets/worlds/scenes/${/^[a-z-]{2,40}$/.test(ev.world || '') ? ev.world : 'golden-manor'}.jpg`);
      if (r.ok) doc.jpeg(new Uint8Array(await r.arrayBuffer()), 0, PH * 0.18, PW, PH * 0.5, { fit: 'cover' });
    } catch (e) { /* no art */ }
    doc.text(ev.title, M, PH * 0.7, PW - 2 * M, 60, { size: 30, color: GOLD, bg: NAVY, align: 'center', weight: 700, maxLines: 2, font: 'Cinzel, "Noto Serif Devanagari", Georgia, serif' });
    if (ev.names) doc.text(ev.names, M, PH * 0.7 + 64, PW - 2 * M, 30, { size: 18, color: '#ffe7a3', bg: NAVY, align: 'center' });
    doc.text(fmtDate(ev.opensAt, tz), M, PH * 0.7 + 100, PW - 2 * M, 22, { size: 12, color: '#a9acc4', bg: NAVY, align: 'center' });
    // photos
    for (let i = 0; i < media.length; i += 20) {
      cancelled(o.signal);
      const part = media.slice(i, i + 20);
      const bytes = await bytesOf(code, part.map((m) => String(m._id)), 'd');
      for (let j = 0; j < part.length; j++) {
        const idx = i + j, m = part[j], b = bytes.get(String(m._id));
        const slot = idx % perPage;
        if (slot === 0) { doc.page(); footer(); }
        const cap = [m.s >= 0 ? names.get(m.s) : T('Photographer'), (fns.find((f) => f.id === m.fn) || {}).n, m.cp].filter(Boolean).join(' · ');
        let x, y, w, hh;
        if (perPage === 1) { x = M; y = M; w = PW - 2 * M; hh = PH - 2 * M - 60; } else {
          const cw = (PW - 2 * M - 14) / 2, ch = (PH - 2 * M - 40) / 2;
          x = M + (slot % 2) * (cw + 14); y = M + Math.floor(slot / 2) * (ch + 20); w = cw; hh = ch - 30;
        }
        // the photo fitted inside its cell (centred on its own page, at the top of a grid cell), the caption right under it
        let bottom = y + hh;
        const inf = b ? EM.pdf.jpegInfo(b) : null;
        if (b && inf) {
          const k = Math.min(w / inf.w, hh / inf.h), dw = inf.w * k, dh = inf.h * k;
          const dy = perPage === 1 ? y + (hh - dh) / 2 : y;
          try { doc.jpeg(b, x + (w - dw) / 2, dy, dw, dh); bottom = dy + dh; } catch (e) { /* not a JPEG this PDF can hold */ }
        }
        if (cap) doc.text(cap, x, bottom + 6, w, perPage === 1 ? 40 : 24, { size: perPage === 1 ? 12 : 9, color: '#222', align: 'center', maxLines: 2 });
      }
      progress(o, 0.05 + 0.85 * Math.min(1, (i + part.length) / Math.max(1, media.length)));
      await tick();
    }
    // the guestbook's messages (host and co-hosts)
    const msgs = await book(code).catch(() => null);
    const texts = (msgs || []).filter((m) => m.tx);
    if (texts.length) {
      let y = PH;
      for (const m of texts) {
        const lines = Math.min(12, Math.ceil(m.tx.length / 80) + (m.tx.match(/\n/g) || []).length + 1);
        const need = 22 + lines * 14 + 14;
        if (y + need > PH - M - 30) {
          doc.page(); footer();
          doc.text(T('Guestbook'), M, M, PW - 2 * M, 30, { size: 20, color: '#8a6a10', weight: 700 });
          y = M + 40;
        }
        doc.text(m.nm, M, y, PW - 2 * M, 20, { size: 12, color: '#111', weight: 700 });
        doc.text(m.tx, M, y + 20, PW - 2 * M, lines * 14 + 4, { size: 10.5, color: '#333', valign: 'top', maxLines: lines });
        y += need;
      }
    }
    // back page
    doc.page();
    doc.rect(0, 0, PW, PH, NAVY);
    doc.text(T('Thank you for celebrating with us'), M, PH * 0.4, PW - 2 * M, 40, { size: 20, color: GOLD, bg: NAVY, align: 'center' });
    doc.text([ev.title, ev.names].filter(Boolean).join(' · '), M, PH * 0.4 + 48, PW - 2 * M, 26, { size: 13, color: '#ffe7a3', bg: NAVY, align: 'center' });
    if (ev.cap && ev.cap.mk) doc.text(`${T('Made with Light Up the Skies')} · ${T('Get it on Google Play')}`, M, PH - 60, PW - 2 * M, 20, { size: 9, color: '#a9acc4', bg: NAVY, align: 'center' });
    progress(o, 1);
    return doc.finish();
  }

  window.ESExport = { zip, bestOf, book: bookPdf, csv, select, csvRows, music, mosaicStill, mosaicReveal, last: null, _dimDraw: dimDraw, _book: book, _endCard: endCard, _mzFrame: mzFrame };
})();
