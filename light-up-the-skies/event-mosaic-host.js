/* Light Up the Skies — Photo Mosaic host helpers, window.ESMHost (event-host.html; reports/Photo mosaic events design.md
   §3.1, Phase 1 build plan P5).

   The create wizard's picture step (#wPic): the picture the guests' photos will fill in. Everything happens on the
   phone; nothing is uploaded until the event exists (then event-host.js sends tg and tp with ES.mosaic.init).
   - Sources: Photo (camera or gallery), Logo (the same pickers; transparency is flattened onto a chosen background
     colour) and Template (heart, rings, diya, text art, drawn on a canvas; text art uses the host's words in the
     system font, so every script shapes). Photos and logos are opened with EM.image.decode (alpha and EXIF kept),
     never EM.image.prepare (that flattens alpha to black and re-encodes).
   - Crop: locked to the grid's aspect, 16:9 (a TV) or 9:16 (a phone, Reels): drag to move, the slider to zoom.
   - Target check (§3.1): ESM.describeTarget at the grid's (cols·3)×(rows·3), then ESM.targetCheck; "too faint" is a
     warning, never a block. Add background (near-white parts and transparency take the background colour) and
     Boost contrast (ESM.levels, 2% / 98%, on the finished picture with its field) are toggles, applied in that order.
   - Preview: the dim placeholder the room sees at minute 0, drawn by ESMV (event-mosaic-view.js) when it is loaded
     (one still: the renderer is disposed as soon as it has drawn, so it holds no canvases).
   - The chosen picture is kept in IndexedDB (ES.idb 'blobs', key 'mzwiz', 30 minutes), because the Android WebView
     can be recreated while the camera is open. It names the staff account it was chosen under (ctx.account) and never
     comes back on another one (one kept before this phone had an account is its first account's).

   API
   ESMHost.mountPic(box, ctx) → pic   (wires #wPic's controls once; a second call returns the same pic)
     ctx {text() → default words for text art, grid() → the grid key to check and preview at, onChange(state),
          idb (ES.idb), decode(file) → ImageBitmap (EM.image.decode), account() → the staff uid ('' before one exists)}
     pic.has() → bool                       a picture is chosen
     pic.state() → {src, tpl, text, has, portrait, boost, back, bg, z, grid, check}
     pic.enter()                            the step is showing: redraw both canvases at their laid-out size
     pic.setGrid(key) → check               re-check (and re-preview) at another grid
     pic.check(key?) → {spread, white, faint} | null
     pic.build(key) → {tg, tp, cols, rows}  tg: JPEG data URL at (cols·3)×(rows·3), quality stepped down until
                                            ≤ ESM.LIMITS.tg; tp: one colour per cell (cols × rows), ≤ ESM.LIMITS.tp
     pic.reset()                            forget the picture in memory and free its canvases (the saved copy stays)
     pic.restore() → Promise<bool>          bring back the saved copy when it is fresh and this account's (another
                                            account's is deleted)
     pic.forget() → Promise                 delete the saved copy (after create, or a new wizard)
     pic.choose(src, value)                 tests: 'tpl' + 'heart' | 'rings' | 'diya' | 'text', or 'photo'/'logo' +
                                            a Blob/File (same path as the file inputs)
   ESMHost.fromTarget(tgUrl, key, portrait) → Promise<{tg, tp, cols, rows}>   rebuild tg and tp for another grid from
     the stored target (Settings: the grid may change before the first placement)
   ESMHost.ART → ['heart', 'rings', 'diya', 'text'];  ESMHost.state() → the mounted pic's state (tests)

   Needs window.ESM (event-mosaic.js). ESMV is optional: without it the preview is the picture dimmed by hand.

   The Live tab (build plan P8; design §6.2 host fallback, §6.4 meter and readout, §7.2.5 Reveal, §8.1 basic explore)
   ESMHost.live(ctx) → live   one controller per page; ctx is event-host.js's own: {S (its state: code, ev, live, pub,
       tab, view, role, level, packer), T, F, TF, toast, ask, act, now, isCohost, loadScript, fmtTime, fmtN, saveStill}
     live.render()      the #mzBox card (first on the Live tab): the picture filling in (target colours where a photo is,
                        dimmed where none is yet), fill %, the match band (ESM.bandOf of mz/q), the readout (ESM.layoutStats
                        of the published layout), who places the photos, the reveal countdown; Reveal (asks first under
                        60 % fill, with the peak-attendance tip; mz/rv 6 s ahead, bell z), Complete the art (mz/c), Save
                        picture, Explore. Hidden on ordinary events.
     live.tick()        every second while the Live tab shows: the countdown and the leader line
     live.peek(force)   es/{code}/mz marks (ES.mosaic.meta: k, s, f, q, n, rv, c) every 10 s while the Live tab shows and
                        the governor is under 3, and on bell z (force; at most every 2 s). ids and a are read only when s
                        moved (ES.mosaic.layout); while this console leads, only rv and c (its own layout and the
                        settings k come from its leader). The leases lk/mz and lk/pack at most every 10 s (every minute at
                        governor level 3): who places the photos. A big screen's gallery packer (lk/pack held by a screen's
                        account and renewed since the last check: a closed screen's lease only runs out) beside no mosaic
                        leader is an old big screen: "update" (a pack lease held by the host's or a co-host's account is
                        another console's packer, never counted). While this console leads beside a running big screen,
                        it hands lk/mz back once (and again every 5 minutes while that screen does not take it), since an
                        up-to-date screen waits behind this console's lease: it then takes over within seconds, and one
                        that never does is an old screen.
     live.sync()        the host fallback leader (window.ESMLead, prio 'host', loaded on demand from
                        event-mosaic-lead.js): only on the Live tab while the page shows (handed back when it is hidden),
                        only for a co-host, only on a mosaic event, and only
                        once the lease has been seen free for 30 s (walls lead first; a lease this tab held last is taken
                        back at once, unless it was handed to a big screen in the last 45 s). Its source is a changes()
                        feed of the approved photos (t) and check-ins (im) with its cursor and items in IndexedDB cursors
                        mzh/{code} and the pictures in blobs ${code}/w/mzt/{id} (shared with explore; under w/, so purge()
                        and the wall's purgeCache clear it; a photo hidden or erased since is dropped from them).
                        The leader reads the settings from mz/k itself (settings() asks it to at once).
                        One Web Lock and the lease's tab id keep a wall and this console on one account from both leading.
     live.settings()    Settings were saved on this phone: the leader reads mz/k now, not at its next 10 s read
     live.bell(changed, first)   the console's doorbell: marks the feed (o g e q: photos; g e a: check-ins; r: reports)
                        and peeks on z
     live.explore() / live.closeExplore() → bool   the full-screen view (#mzX): pinch, drag, wheel, double tap, + and −,
                        the arrow keys. The overview is drawn from the target's colours (0 reads); zoomed in (a cell 22 px
                        or more, at most 200 cells showing) each visible photo's 240 px picture is drawn, from IndexedDB
                        (this console's cache, or a wall's on this device), else read from Firestore 20 at a time (not at
                        governor level 2 or more). A tap shows the photo's card: picture, name, caption, time, Show all
                        copies, Hide (ES.media.decide st 2). closeExplore closes the card first, then the view (Back).
                        A source the wall and the exports would not show (hidden, erased, a video, before its reveal,
                        report-hidden, a selfie with selfie tiles off) is never drawn and has no card: after closesAt the
                        leader removes nothing, so the layout can still hold one. Its status comes from this console's
                        feed; without one, after closesAt, it is read once an explore (st, kd, rv, mt: one read a source
                        drawn, and the reports), and the copy of one found hidden is deleted from this phone.
     live.stop()        another event (or none): the leader handed back, explore closed, everything forgotten
     live.layout() → {ids, a} | null (the layout read in the last 15 s, when nothing newer is known: an export may reuse it)
     live.mz() → the packed settings known (mz/k, else events.mz; events.mz when it changed after mz/k was read)
     live.state() → {on, lib, meta, stats, lead, leader, lk, status, peeks, layoutReads, feed, explore, …} (tests)
     live.tune(o)       {free, peek, peekMin, lease, …} (tests)
   ESMHost.purge(code) → Promise   this device's mosaic copies of an event (blobs ${code}/w/…, cursors mzh/{code})
   ESMHost.tune(o) → the Live tab's timings (the same as live.tune; tests set them before the page starts)

STRINGS:
This picture is too faint for a mosaic. Try a bolder photo or a template.
Bold enough for a mosaic ✓
This picture did not open. Try another one.
Update to run the mosaic
This phone is placing the photos. Keep this tab open.
The big screen needs an app update to run the mosaic. Until then this phone places the photos while this tab is open.
The big screen needs an app update to run the mosaic.
A big screen is placing the photos.
This phone is getting ready to place the photos…
No big screen is placing the photos. This phone takes over in a few seconds.
The mosaic picture is sent the next time you open this event with a connection.
The mosaic picture has not arrived yet. Open this event on the phone that created it to send the picture.
The picture holds {0} photos. Later photos still show on the big screen.
Waiting for the first photo
Picture match: great
Picture match: good
Picture match: low. More photos help, or turn on Light colour match in Settings.
Picture match: low. More photos will help.
{0}% of the picture is filled
1 photo · {0} tiles · each used about {1}× · {2}% guest tiles
{0} photos · {1} tiles · each used about {2}× · {3}% guest tiles
The reveal starts in {0} s on every screen.
The picture is being revealed on the big screen.
Revealed at {0}
The art is complete: every tile holds a photo.
Reveal the picture?
The picture is {0}% filled. Reveal at peak attendance, not as guests leave: the empty tiles are then filled with copies of the photos.
Reveal now
The reveal starts in a few seconds on every screen.
Complete the art?
Every empty tile gets a copy of a guest’s photo. New photos still join the picture.
Complete the art
The art is complete ✓
Hide this photo?
It leaves the picture and the big screen. You can show it again from the Photos tab.
Hidden ✓
Starter photo
Sent ✓
*/
(function (root) {
  'use strict';
  if (root.ESMHost) return;

  const T = (s) => { try { return (root.LUTSLang && typeof LUTSLang.t === 'function' && LUTSLang.t(s)) || s; } catch (e) { return s; } };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ART = Object.freeze(['heart', 'rings', 'diya', 'text']);
  const WORK = 640; // the composed picture's long side (px); every grid's target is smaller
  const SRC_MAX = 1600; // a photo or logo is kept at most this long side
  const SAVE_KEY = 'mzwiz', SAVE_MS = 30 * 60e3;
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Gujarati", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Gurmukhi", sans-serif';
  // zoom slider 0..100 → scale factor on the base fit (log scale): photos cover the frame, logos sit inside it
  const ZOOM = { photo: { min: 1, max: 4, z0: 0 }, logo: { min: 0.4, max: 3, z0: 37 } };
  // A logo's field, until the host picks a colour: deep navy behind a light or mid-tone logo, warm cream behind a dark
  // one, so the picture has light and dark for the photos to draw (a red logo on mid navy is too faint).
  const BG_DARK = '#0b1035', BG_LIGHT = '#f6ecd6';
  const zoomOf = (src, z) => { const Z = ZOOM[src] || ZOOM.photo; return Z.min * Math.pow(Z.max / Z.min, clamp(z, 0, 100) / 100); };

  const ESMok = () => !!(root.ESM && ESM.describeTarget && ESM.targetCheck && ESM.gridDims);
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  const ctx2d = (c, read) => (read ? c.getContext('2d', { willReadFrequently: true }) : null) || c.getContext('2d');
  const free = (c) => { if (c) { c.width = 0; c.height = 0; } };
  const workSize = (portrait) => (portrait ? { w: Math.round(WORK * 9 / 16), h: WORK } : { w: WORK, h: Math.round(WORK * 9 / 16) });

  // Downscale in halves first, so a 640 px picture averages into a 96 px target instead of skipping pixels.
  function downTo(src, w, h) {
    let cur = src, cw = src.width, ch = src.height, tmp = null;
    while (cw / 2 >= w * 1.5 && ch / 2 >= h * 1.5) {
      const nw = Math.round(cw / 2), nh = Math.round(ch / 2), n = canvas(nw, nh), g = n.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
      if (tmp) free(tmp);
      tmp = n; cur = n; cw = nw; ch = nh;
    }
    const out = canvas(w, h), g = ctx2d(out, true);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, cw, ch, 0, 0, w, h);
    if (tmp) free(tmp);
    return out;
  }

  // ============================================================================================== templates ===
  // Bold, high-contrast art: each passes ESM.targetCheck on every grid in both shapes (tests/es-host-browser.cjs).
  function sparkles(g, W, H, n, seed, color) {
    let x = (seed >>> 0) || 1;
    const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    const m = Math.min(W, H);
    g.save(); g.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const px = rnd() * W, py = rnd() * H, r = m * (0.006 + rnd() * 0.012);
      g.globalAlpha = 0.45 + rnd() * 0.5;
      g.beginPath(); g.moveTo(px, py - r * 2.2); g.lineTo(px + r * 0.5, py - r * 0.5); g.lineTo(px + r * 2.2, py); g.lineTo(px + r * 0.5, py + r * 0.5);
      g.lineTo(px, py + r * 2.2); g.lineTo(px - r * 0.5, py + r * 0.5); g.lineTo(px - r * 2.2, py); g.lineTo(px - r * 0.5, py - r * 0.5); g.closePath(); g.fill();
    }
    g.restore();
  }
  function heartPath(g, cx, cy, s) {
    // the classic parametric heart (x = 16 sin³t, y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t), centred on (cx, cy)
    g.beginPath();
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * Math.PI * 2, sn = Math.sin(t);
      const x = 16 * sn * sn * sn, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const px = cx + x * s, py = cy - (y + 2.5) * s;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
  }
  function drawArt(g, W, H, kind, text) {
    const m = Math.min(W, H), cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
    g.save();
    if (kind === 'heart') {
      let gr = g.createRadialGradient(cx, cy, m * 0.05, cx, cy, R);
      gr.addColorStop(0, '#4a0b2c'); gr.addColorStop(1, '#0b0313');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(cx, cy, 0, cx, cy, m * 0.62);
      gr.addColorStop(0, 'rgba(255,92,138,0.35)'); gr.addColorStop(1, 'rgba(255,92,138,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      sparkles(g, W, H, 26, 7, '#ffe7a3');
      const s = m * 0.027;
      heartPath(g, cx, cy, s);
      gr = g.createLinearGradient(0, cy - 16 * s, 0, cy + 16 * s);
      gr.addColorStop(0, '#ff6f96'); gr.addColorStop(1, '#b30f3d');
      g.fillStyle = gr; g.fill();
      g.lineWidth = m * 0.022; g.strokeStyle = '#ffd36a'; g.lineJoin = 'round'; g.stroke();
      g.globalAlpha = 0.35; g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(cx - 7.5 * s, cy - 7 * s, 3.2 * s, 1.8 * s, -0.6, 0, Math.PI * 2); g.fill();
    } else if (kind === 'rings') {
      let gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#0a1238'); gr.addColorStop(1, '#2b0b36');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(cx, cy, 0, cx, cy, m * 0.7);
      gr.addColorStop(0, 'rgba(255,214,120,0.32)'); gr.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      sparkles(g, W, H, 22, 11, '#fff3c4');
      const r = m * 0.25, lw = m * 0.075, y = cy + m * 0.05, x1 = cx - r * 0.58, x2 = cx + r * 0.58;
      const gold = (x) => { const q = g.createLinearGradient(x - r, y - r, x + r, y + r); q.addColorStop(0, '#fff3c4'); q.addColorStop(0.35, '#f0c34a'); q.addColorStop(0.7, '#a8740f'); q.addColorStop(1, '#ffe08a'); return q; };
      g.lineWidth = lw;
      g.strokeStyle = gold(x1); g.beginPath(); g.arc(x1, y, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = gold(x2); g.beginPath(); g.arc(x2, y, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = gold(x1); g.beginPath(); g.arc(x1, y, r, -0.45, 0.45); g.stroke(); // the first ring passes over the second
      // a diamond on top of the first ring
      const dx = x1, dy = y - r - lw * 0.9, d = m * 0.07;
      g.beginPath(); g.moveTo(dx - d, dy); g.lineTo(dx - d * 0.55, dy - d * 0.6); g.lineTo(dx + d * 0.55, dy - d * 0.6); g.lineTo(dx + d, dy); g.lineTo(dx, dy + d); g.closePath();
      const dg = g.createLinearGradient(dx - d, dy - d, dx + d, dy + d); dg.addColorStop(0, '#ffffff'); dg.addColorStop(0.5, '#cfe9ff'); dg.addColorStop(1, '#7fb6e6');
      g.fillStyle = dg; g.fill(); g.lineWidth = m * 0.008; g.strokeStyle = '#ffffff'; g.stroke();
    } else if (kind === 'diya') {
      let gr = g.createRadialGradient(cx, cy * 1.1, 0, cx, cy, R);
      gr.addColorStop(0, '#3a1450'); gr.addColorStop(1, '#08040f');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const by = cy + m * 0.12, bw = m * 0.44, bd = m * 0.24, fy = by - m * 0.2;
      gr = g.createRadialGradient(cx, fy, 0, cx, fy, m * 0.62);
      gr.addColorStop(0, 'rgba(255,176,64,0.75)'); gr.addColorStop(0.5, 'rgba(255,120,40,0.25)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      sparkles(g, W, H, 20, 23, '#ffd36a');
      // the bowl, its lip and a gold band of dots
      g.beginPath(); g.moveTo(cx - bw, by); g.bezierCurveTo(cx - bw * 0.85, by + bd * 1.25, cx + bw * 0.85, by + bd * 1.25, cx + bw, by); g.closePath();
      gr = g.createLinearGradient(0, by, 0, by + bd);
      gr.addColorStop(0, '#ffb04a'); gr.addColorStop(1, '#a3400f');
      g.fillStyle = gr; g.fill();
      g.beginPath(); g.ellipse(cx, by, bw, bd * 0.18, 0, 0, Math.PI * 2); g.fillStyle = '#ffd36a'; g.fill();
      g.fillStyle = '#fff0b0';
      for (let i = -5; i <= 5; i++) { g.beginPath(); g.arc(cx + i * bw * 0.15, by + bd * 0.45 - Math.abs(i) * bd * 0.015, m * 0.012, 0, Math.PI * 2); g.fill(); }
      // the flame
      const fh = m * 0.32, fw = m * 0.12, fb = by - bd * 0.05;
      g.beginPath(); g.moveTo(cx, fb - fh);
      g.bezierCurveTo(cx + fw * 0.35, fb - fh * 0.62, cx + fw, fb - fh * 0.3, cx, fb);
      g.bezierCurveTo(cx - fw, fb - fh * 0.3, cx - fw * 0.35, fb - fh * 0.62, cx, fb - fh); g.closePath();
      gr = g.createRadialGradient(cx, fb - fh * 0.25, 0, cx, fb - fh * 0.4, fh * 0.75);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#fff3a0'); gr.addColorStop(0.7, '#ffb020'); gr.addColorStop(1, 'rgba(255,90,0,0.95)');
      g.fillStyle = gr; g.fill();
    } else { // text art: the host's words, light on a dark gradient, inside a gold frame
      let gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#16052c'); gr.addColorStop(0.55, '#4f0c3e'); gr.addColorStop(1, '#7a2414');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      gr = g.createRadialGradient(cx, cy, m * 0.3, cx, cy, R);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      sparkles(g, W, H, 30, 31, '#ffe7a3');
      // the frame: a broad gold band and a thin one inside it
      const fw = m * 0.045, in1 = m * 0.035, in2 = in1 + fw + m * 0.025;
      gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#fff1b8'); gr.addColorStop(0.5, '#f0c34a'); gr.addColorStop(1, '#ffe08a');
      g.strokeStyle = gr; g.lineWidth = fw; g.strokeRect(in1 + fw / 2, in1 + fw / 2, W - 2 * in1 - fw, H - 2 * in1 - fw);
      g.lineWidth = m * 0.012; g.strokeRect(in2, in2, W - 2 * in2, H - 2 * in2);
      const words = String(text || '').trim() || '♥';
      const font = (s) => `900 ${Math.round(s)}px ${FONT}`;
      const maxW = W * 0.78, maxH = H * 0.66;
      let lines = [words], size = m * 0.34;
      g.font = font(size);
      const fits = (ls, s) => { g.font = font(s); return ls.every((l) => g.measureText(l).width <= maxW) && ls.length * s * 1.12 <= maxH; };
      while (size > m * 0.08 && !fits(lines, size)) size *= 0.94;
      if (size < m * 0.17 && / /.test(words)) { // two lines read bigger than one long one
        const sp = [...words.matchAll(/ /g)].map((x) => x.index);
        const mid = sp.reduce((b, i) => (Math.abs(i - words.length / 2) < Math.abs(b - words.length / 2) ? i : b), sp[0]);
        const two = [words.slice(0, mid), words.slice(mid + 1)];
        let s2 = m * 0.34;
        while (s2 > m * 0.08 && !fits(two, s2)) s2 *= 0.94;
        if (s2 > size) { lines = two; size = s2; }
      }
      g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const lh = size * 1.12, top = cy - ((lines.length - 1) * lh) / 2;
      g.save(); g.shadowColor = 'rgba(255,214,120,0.8)'; g.shadowBlur = size * 0.25;
      lines.forEach((l, i) => { g.fillStyle = '#fff7e0'; g.fillText(l, cx, top + i * lh); });
      g.restore();
      lines.forEach((l, i) => {
        g.lineWidth = size * 0.07; g.strokeStyle = 'rgba(40,6,30,0.6)'; g.strokeText(l, cx, top + i * lh);
        g.fillStyle = '#fff7e0'; g.fillText(l, cx, top + i * lh);
      });
    }
    g.restore();
  }

  // ========================================================================================== pixels helpers ===
  // "Add background": near-white parts become see-through (softly, from min channel 215 up), so the background colour
  // shows there; a logo on a white JPEG gets a solid coloured field. Fully opaque photos keep every other pixel.
  function keyWhite(d) {
    for (let p = 0; p < d.length; p += 4) {
      const r = d[p], gg = d[p + 1], b = d[p + 2], mn = Math.min(r, gg, b), mx = Math.max(r, gg, b);
      if (mn < 215) continue;
      const chroma = (mx - mn) / 255;
      if (chroma >= 0.12) continue;
      const k = clamp((mn - 215) / 30, 0, 1) * (1 - chroma / 0.12);
      d[p + 3] = Math.round(d[p + 3] * (1 - k));
    }
  }
  function cellColours(px, cols, rows) { // (cols·3)×(rows·3) RGBA → cols×rows RGBA, averaged in linear light
    const out = new Uint8ClampedArray(cols * rows * 4), w = cols * 3;
    const lin = (v) => ESM.srgbToLinear(v / 255), srgb = (v) => Math.round(255 * ESM.linearToSrgb(clamp(v, 0, 1)));
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let r = 0, g = 0, b = 0;
        for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const p = ((cy * 3 + y) * w + cx * 3 + x) * 4; r += lin(px[p]); g += lin(px[p + 1]); b += lin(px[p + 2]); }
        const o = (cy * cols + cx) * 4;
        out[o] = srgb(r / 9); out[o + 1] = srgb(g / 9); out[o + 2] = srgb(b / 9); out[o + 3] = 255;
      }
    }
    return out;
  }
  function jpegUnder(c, max, qs) {
    let url = '';
    for (const q of qs) { url = c.toDataURL('image/jpeg', q); if (url.startsWith('data:image/jpeg') && url.length <= max) return url; }
    return url.startsWith('data:image/jpeg') && url.length <= max ? url : '';
  }
  // tg and tp from a composed picture (any size of the grid's aspect)
  function buildFrom(pic, key, portrait) {
    if (!ESMok()) throw new Error('event-mosaic.js is not loaded');
    const d = ESM.gridDims(key, portrait), lim = ESM.LIMITS || { tg: 32000, tp: 8000 };
    const big = downTo(pic, d.cols * 3, d.rows * 3);
    try {
      // (a canvas has no alpha left to flatten: every composed picture is opaque)
      const tg = jpegUnder(big, lim.tg, [0.88, 0.8, 0.72, 0.62, 0.52, 0.42, 0.32, 0.22]);
      const px = ctx2d(big, true).getImageData(0, 0, big.width, big.height).data;
      const small = canvas(d.cols, d.rows), sg = small.getContext('2d');
      sg.putImageData(new ImageData(cellColours(px, d.cols, d.rows), d.cols, d.rows), 0, 0);
      const tp = jpegUnder(small, lim.tp, [0.92, 0.85, 0.75, 0.62, 0.5, 0.38]);
      free(small);
      if (!tg || !tp) throw new Error('The mosaic picture is too big');
      return { tg, tp, cols: d.cols, rows: d.rows };
    } finally { free(big); }
  }
  function checkOf(pic, key, portrait) {
    if (!ESMok() || !pic) return null;
    const d = ESM.gridDims(key, portrait), c = downTo(pic, d.cols * 3, d.rows * 3);
    try {
      const T0 = ESM.describeTarget(ctx2d(c, true).getImageData(0, 0, c.width, c.height).data, d.cols, d.rows);
      const r = ESM.targetCheck(T0);
      return { spread: Math.round(r.spread * 10) / 10, white: Math.round(r.white * 1000) / 1000, faint: !!r.faint, T: T0 };
    } finally { free(c); }
  }
  async function fromTarget(tgUrl, key, portrait) {
    const img = new Image();
    img.src = String(tgUrl || '');
    await img.decode();
    const ws = workSize(portrait), c = canvas(ws.w, ws.h), g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, ws.w, ws.h);
    try { return buildFrom(c, key, portrait); } finally { free(c); }
  }

  // ============================================================================================ picture step ===
  let PIC = null;
  function mountPic(box, ctx) {
    if (PIC) return PIC;
    ctx = ctx || {};
    const $ = (id) => box.querySelector(`#${id}`);
    const P = {
      src: 'photo', tpl: '', text: '', img: null, imgBlob: null, imgAlpha: false, z: 0, px: 0.5, py: 0.5,
      bg: BG_DARK, bgSet: false, back: false, boost: false, portrait: false, out: null, check: null, grid: '', saveT: 0, seq: 0,
      imgLum: 0.5,
    };
    const has = () => (P.src === 'tpl' ? !!P.tpl : !!P.img);
    const gridKey = () => P.grid || (ctx.grid && ctx.grid()) || 'XS';
    const state = () => ({
      src: P.src, tpl: P.tpl, text: P.text, has: has(), portrait: P.portrait, boost: P.boost, back: P.back, bg: P.bg, z: P.z,
      grid: gridKey(), check: P.check ? { spread: P.check.spread, white: P.check.white, faint: P.check.faint } : null,
    });
    const changed = () => { try { if (ctx.onChange) ctx.onChange(state()); } catch (e) { /* the page's own trouble */ } };

    // ---- composing: the picture at the work size, in the grid's aspect ----
    function compose() {
      free(P.out); P.out = null;
      if (!has()) return null;
      const ws = workSize(P.portrait), W = ws.w, H = ws.h;
      const work = canvas(W, H), g = ctx2d(work, true);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      if (P.src === 'tpl') drawArt(g, W, H, P.tpl, P.text || (ctx.text && ctx.text()) || '');
      else {
        const iw = P.img.width, ih = P.img.height;
        const base = P.src === 'logo' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
        const s = base * zoomOf(P.src, P.z), dw = iw * s, dh = ih * s;
        let x = P.px * W - dw / 2, y = P.py * H - dh / 2;
        // a photo always fills the frame; a logo stays inside it
        if (dw >= W) x = clamp(x, W - dw, 0); else x = clamp(x, 0, W - dw);
        if (dh >= H) y = clamp(y, H - dh, 0); else y = clamp(y, 0, H - dh);
        P.px = (x + dw / 2) / W; P.py = (y + dh / 2) / H;
        g.drawImage(P.img, x, y, dw, dh);
      }
      if (P.back && P.src !== 'tpl') {
        const im = g.getImageData(0, 0, W, H);
        keyWhite(im.data);
        g.putImageData(im, 0, 0);
      }
      const out = canvas(W, H), og = ctx2d(out, P.boost);
      og.fillStyle = P.src === 'tpl' ? '#000000' : P.bg; og.fillRect(0, 0, W, H);
      og.drawImage(work, 0, 0);
      free(work);
      // Boost contrast stretches the finished picture, its field included: a one-colour logo on its own has no range
      // to stretch but its anti-aliased edges, which would push the logo itself to white (and onto a light field)
      if (P.boost) {
        const im = og.getImageData(0, 0, W, H);
        ESM.levels(im.data);
        og.putImageData(im, 0, 0);
      }
      P.out = out;
      return out;
    }
    function runCheck() {
      P.check = P.out ? checkOf(P.out, gridKey(), P.portrait) : null;
      const w = $('mzWarn');
      if (w) {
        w.textContent = !P.check ? '' : P.check.faint ? 'This picture is too faint for a mosaic. Try a bolder photo or a template.' : 'Bold enough for a mosaic ✓';
        w.className = `eh-mzwarn${P.check && P.check.faint ? ' no' : P.check ? ' ok' : ''}`;
      }
      return P.check;
    }
    // ---- drawing the two canvases ----
    function paintCrop() {
      const c = $('mzCrop'); if (!c) return;
      const ws = workSize(P.portrait);
      if (c.width !== ws.w || c.height !== ws.h) { c.width = ws.w; c.height = ws.h; }
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      if (P.out) g.drawImage(P.out, 0, 0);
      else {
        g.fillStyle = '#0b1035'; g.fillRect(0, 0, c.width, c.height);
        g.strokeStyle = 'rgba(245,196,81,.5)'; g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeRect(6, 6, c.width - 12, c.height - 12);
      }
    }
    function paintPreview() {
      const c = $('mzPrev'); if (!c) return;
      const ws = workSize(P.portrait);
      if (c.width !== ws.w || c.height !== ws.h) { c.width = ws.w; c.height = ws.h; }
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = '#07060f'; g.fillRect(0, 0, c.width, c.height);
      if (!P.out || !ESMok()) return;
      const d = ESM.gridDims(gridKey(), P.portrait);
      if (root.ESMV && typeof ESMV.create === 'function') {
        // drawn once (a still), so the renderer and its canvases are freed at once rather than held while the page runs
        let v = null, ok = false;
        try {
          v = ESMV.create({ cols: d.cols, rows: d.rows, seed: 'preview', reduced: true, tier: 'phone' });
          v.resize(c.width, c.height, 1);
          v.setTarget(P.check && P.check.T ? P.check.T : P.out);
          v.flush();
          v.draw(g, { x: 0, y: 0, w: c.width, h: c.height }, 0);
          ok = true;
        } catch (e) { /* the hand-drawn preview below */ }
        if (v) { try { v.dispose(); } catch (e) { /* gone */ } }
        if (ok) return;
        g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#07060f'; g.fillRect(0, 0, c.width, c.height);
      }
      // without the renderer: the picture at about a third of its light, with the tile grid on top
      const small = downTo(P.out, d.cols * 3, d.rows * 3);
      g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, c.width, c.height); free(small);
      g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let x = 0; x < d.cols; x++) g.fillRect(Math.round((x * c.width) / d.cols), 0, 1, c.height);
      for (let y = 0; y < d.rows; y++) g.fillRect(0, Math.round((y * c.height) / d.rows), c.width, 1);
    }
    function sync() { // the controls follow the state
      box.querySelectorAll('#mzSrc [data-src]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.src === P.src)));
      box.querySelectorAll('#mzTpls [data-art]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.art === P.tpl)));
      box.querySelectorAll('#mzAspect [data-portrait]').forEach((b) => b.setAttribute('aria-checked', String((b.dataset.portrait === '1') === P.portrait)));
      const pic = P.src !== 'tpl';
      if ($('mzFileBox')) $('mzFileBox').hidden = !pic;
      if ($('mzTplBox')) $('mzTplBox').hidden = pic;
      if ($('mzTextBox')) $('mzTextBox').hidden = !(P.src === 'tpl' && P.tpl === 'text');
      if ($('mzZoomBox')) $('mzZoomBox').hidden = !(pic && P.img);
      if ($('mzBgBox')) $('mzBgBox').hidden = !(P.src === 'logo' || (P.src === 'photo' && P.back)); // only where it shows
      if ($('mzBack')) { $('mzBack').hidden = !pic; $('mzBack').setAttribute('aria-pressed', String(P.back)); $('mzBack').disabled = !has(); }
      if ($('mzBoost')) { $('mzBoost').setAttribute('aria-pressed', String(P.boost)); $('mzBoost').disabled = !has(); }
      if ($('mzZoom')) $('mzZoom').value = String(Math.round(P.z));
      if ($('mzBg')) $('mzBg').value = P.bg;
      if ($('mzCrop')) { $('mzCrop').classList.toggle('drag', pic && !!P.img); $('mzCrop').closest('.eh-mzframe').classList.toggle('portrait', P.portrait); }
      if ($('mzPrev')) $('mzPrev').closest('.eh-mzframe').classList.toggle('portrait', P.portrait);
    }
    function update(o = {}) {
      compose();
      runCheck();
      sync();
      paintCrop();
      if (!o.fast) paintPreview();
      if (!o.fast) { changed(); save(); }
    }

    // ---- keeping the picture across a WebView restart ----
    const account = () => { try { return String((ctx.account && ctx.account()) || ''); } catch (e) { return ''; } };
    function save() {
      if (!ctx.idb) return;
      clearTimeout(P.saveT);
      P.saveT = setTimeout(() => {
        if (!has()) return;
        const v = { v: 1, at: Date.now(), u: account(), src: P.src, tpl: P.tpl, text: P.text, z: P.z, px: P.px, py: P.py, bg: P.bg, bgSet: P.bgSet, back: P.back, boost: P.boost, portrait: P.portrait, img: P.src === 'tpl' ? null : P.imgBlob };
        Promise.resolve(ctx.idb.put('blobs', SAVE_KEY, v)).catch(() => {});
      }, 400);
    }
    async function restore() {
      if (!ctx.idb || has()) return false;
      let v = null;
      try { v = await ctx.idb.get('blobs', SAVE_KEY); } catch (e) { v = null; }
      if (v && v.u && v.u !== account()) { forget(); return false; } // (another account's)
      if (!v || v.v !== 1 || !(Date.now() - v.at < SAVE_MS) || has()) return false;
      if (v.src !== 'tpl' && v.img) {
        if (!(await loadImage(v.img, v.src))) return false;
        if (P.src === 'tpl' && P.tpl) return false; // (a template picked while the saved photo was opening: that newer choice stays)
      }
      Object.assign(P, { src: v.src === 'logo' || v.src === 'photo' ? v.src : 'tpl', tpl: ART.includes(v.tpl) ? v.tpl : '', text: String(v.text || '').slice(0, 24),
        z: clamp(+v.z || 0, 0, 100), px: clamp(+v.px || 0.5, 0, 1), py: clamp(+v.py || 0.5, 0, 1), bg: /^#[0-9a-f]{6}$/i.test(v.bg || '') ? v.bg : P.bg,
        back: !!v.back, boost: !!v.boost, portrait: !!v.portrait, bgSet: !!v.bgSet });
      if ($('mzText')) $('mzText').value = P.text;
      update();
      return has();
    }
    const forget = () => (ctx.idb ? Promise.resolve(ctx.idb.del('blobs', SAVE_KEY)).catch(() => {}) : Promise.resolve());

    // ---- sources ----
    async function loadImage(file, src) {
      const seq = ++P.seq;
      let bmp = null;
      try {
        bmp = ctx.decode ? await ctx.decode(file) : await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (e) { bmp = null; }
      if (seq !== P.seq) { if (bmp && bmp.close) bmp.close(); return false; }
      if (!bmp || !(bmp.width > 0)) {
        const w = $('mzWarn'); if (w) { w.textContent = 'This picture did not open. Try another one.'; w.className = 'eh-mzwarn no'; }
        return false;
      }
      const k = Math.min(1, SRC_MAX / Math.max(bmp.width, bmp.height));
      const c = canvas(bmp.width * k, bmp.height * k), g = ctx2d(c, true);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, 0, 0, c.width, c.height);
      try { if (bmp.close) bmp.close(); } catch (e) { /* closed */ }
      // see-through pixels (a logo): kept as PNG for the saved copy, else a JPEG; and the picture's own brightness (its
      // visible, not near-white pixels), which picks a logo's default field
      let alpha = false, lum = 0.5;
      try {
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sum = 0, n = 0;
        for (let p = 0; p < d.length; p += 64) {
          if (d[p + 3] < 250) alpha = true;
          if (d[p + 3] < 128 || Math.min(d[p], d[p + 1], d[p + 2]) >= 225) continue;
          sum += 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]; n++;
        }
        if (n) lum = sum / n / 255;
      } catch (e) { alpha = false; }
      const blob = await new Promise((r) => c.toBlob(r, alpha ? 'image/png' : 'image/jpeg', 0.9)).catch(() => null);
      if (seq !== P.seq) { free(c); return false; }
      free(P.img);
      P.img = c; P.imgBlob = blob; P.imgAlpha = alpha; P.imgLum = lum;
      return true;
    }
    async function choose(src, value) {
      if (src === 'tpl') {
        P.src = 'tpl'; P.tpl = ART.includes(value) ? value : P.tpl;
        if (P.tpl === 'text' && !P.text) { P.text = String((ctx.text && ctx.text()) || '').slice(0, 24); if ($('mzText')) $('mzText').value = P.text; }
        update();
        return has();
      }
      if (src !== 'photo' && src !== 'logo') return false;
      P.src = src;
      if (value) {
        if (!(await loadImage(value, src))) { update(); return false; }
        P.px = 0.5; P.py = 0.5; P.z = ZOOM[src].z0;
        // a logo starts with its background on (its white or see-through field takes the colour)
        P.back = src === 'logo';
        if (!P.bgSet) P.bg = P.imgLum < 0.3 ? BG_LIGHT : BG_DARK;
      } else if (P.img) { P.z = ZOOM[src].z0; if (src === 'logo' && !P.bgSet) P.bg = P.imgLum < 0.3 ? BG_LIGHT : BG_DARK; }
      update();
      return has();
    }

    // ---- wiring (once) ----
    box.querySelectorAll('#mzSrc [data-src]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.src)));
    box.querySelectorAll('#mzTpls [data-art]').forEach((b) => b.addEventListener('click', () => choose('tpl', b.dataset.art)));
    for (const id of ['mzCam', 'mzGal']) {
      const inp = $(id);
      if (inp) inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) choose(P.src === 'logo' ? 'logo' : 'photo', f); });
    }
    box.querySelectorAll('#mzAspect [data-portrait]').forEach((b) => b.addEventListener('click', () => {
      const p = b.dataset.portrait === '1';
      if (p === P.portrait) return;
      P.portrait = p; P.px = 0.5; P.py = 0.5;
      update();
    }));
    if ($('mzText')) {
      let t = 0;
      $('mzText').addEventListener('input', () => { P.text = $('mzText').value.slice(0, 24); clearTimeout(t); t = setTimeout(() => update(), 250); });
    }
    if ($('mzZoom')) {
      $('mzZoom').addEventListener('input', () => { P.z = clamp(+$('mzZoom').value || 0, 0, 100); update({ fast: true }); });
      $('mzZoom').addEventListener('change', () => update());
    }
    if ($('mzBg')) $('mzBg').addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test($('mzBg').value)) { P.bg = $('mzBg').value; P.bgSet = true; update(); } });
    if ($('mzBoost')) $('mzBoost').addEventListener('click', () => { if (!has()) return; P.boost = !P.boost; update(); });
    if ($('mzBack')) $('mzBack').addEventListener('click', () => { if (!has() || P.src === 'tpl') return; P.back = !P.back; update(); });
    const crop = $('mzCrop');
    if (crop) { // drag to move a photo or logo inside the frame
      let drag = null, raf = 0;
      crop.addEventListener('pointerdown', (e) => {
        if (P.src === 'tpl' || !P.img) return;
        drag = { x: e.clientX, y: e.clientY, px: P.px, py: P.py };
        try { crop.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        e.preventDefault();
      });
      crop.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const r = crop.getBoundingClientRect();
        if (!(r.width > 0)) return;
        P.px = drag.px + (e.clientX - drag.x) / r.width; P.py = drag.py + (e.clientY - drag.y) / r.height;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; update({ fast: true }); });
      });
      const end = () => { if (!drag) return; drag = null; update(); };
      crop.addEventListener('pointerup', end); crop.addEventListener('pointercancel', end);
    }

    PIC = {
      has, state,
      enter() { update(); },
      setGrid(key) { if (ESMok() && ESM.GRIDS[key]) P.grid = key; runCheck(); paintPreview(); return P.check ? state().check : null; },
      check(key) {
        if (!P.out) compose();
        if (!P.out) return null;
        const c = checkOf(P.out, key || gridKey(), P.portrait);
        return c ? { spread: c.spread, white: c.white, faint: c.faint } : null;
      },
      build(key) {
        if (!P.out) compose();
        if (!P.out) throw new Error('No picture');
        return buildFrom(P.out, key || gridKey(), P.portrait);
      },
      reset() {
        P.seq++; free(P.img); free(P.out); clearTimeout(P.saveT); // (a save still waiting would only write the old picture)
        Object.assign(P, { src: 'photo', tpl: '', text: '', img: null, imgBlob: null, imgLum: 0.5, out: null, check: null, z: 0, px: 0.5, py: 0.5, back: false, boost: false, portrait: false, grid: '', bg: BG_DARK, bgSet: false });
        if ($('mzText')) $('mzText').value = '';
        if ($('mzWarn')) { $('mzWarn').textContent = ''; $('mzWarn').className = 'eh-mzwarn'; }
        sync(); paintCrop(); paintPreview();
      },
      restore, forget, choose,
      get portrait() { return P.portrait; },
    };
    sync();
    return PIC;
  }

  // ================================================================ the Live tab: card, host leader, explore ===
  const LIVE_TUNE = {
    free: 30e3,        // the lease must have been seen free this long before the console leads (walls lead first, §6.2)
    peek: 10e3,        // the marks every 10 s while the Live tab shows …
    peekMin: 2e3,      // … and on bell z, at most this often
    lease: 10e3,       // lk/mz and lk/pack, while this console is not the leader
    pullGap: 2e3,      // the leader's feed: a catch-up at most this often …
    pullBusy: 30e3,    // … every 30 s at governor level 2 (arrivals in batches, as on the wall)
    pullSafety: 120e3, // … and at least this often, whatever the doorbell said
    tileMin: 22,       // explore: pictures once a cell is this many CSS px …
    tileMax: 200,      // … and at most this many cells show
    tiles: 220,        // decoded pictures kept (least recently drawn dropped first): more than tileMax, so none thrash
    tilePx: 160,       // … each decoded at most this wide (about 20 MB for all of them)
    batch: 20,         // pictures a Firestore request
    oldWall: 2,        // lease checks in a row that saw a big screen's packer but no mosaic leader
    packLive: 45e3,    // a big screen's pack lease counts as running this long after it was last seen renewed (every 30 s)
    yieldWait: 45e3,   // after handing the lease back to a running big screen: this long before this console may lead again
    reyield: 300e3,    // … and, beside one that did not take it (an old screen), handed back again this often
    slow: 60e3,        // the lease checks at governor level 3 (paused or over quota)
  };
  const TILE_KEY = (code, id) => `${code}/w/mzt/${id}`;
  const FEED_KEY = (code) => `mzh/${code}`;
  const noop = () => {};
  const mzInt = (v) => Number.isInteger(v) && v >= 1000 && v <= 1499;
  function u8(x) {
    if (!x) return null;
    if (x instanceof Uint8Array) return x;
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    if (x instanceof ArrayBuffer) return new Uint8Array(x);
    return null;
  }
  const typeOf = (b) => (b && b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b && b[0] === 0x52 && b[1] === 0x49 ? 'image/webp' : 'image/jpeg');
  const reducedMotion = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  function liveTune(o) { for (const k of Object.keys(o || {})) if (k in LIVE_TUNE && Number.isFinite(+o[k])) LIVE_TUNE[k] = +o[k]; return Object.assign({}, LIVE_TUNE); }
  // This device's mosaic copies of an event: the console's pictures and descriptors (and a wall's, under w/), the feed.
  async function purge(code) {
    const ES = root.ES;
    if (!ES || !ES.idb || !/^[A-Z0-9]{4,12}$/.test(String(code || ''))) return;
    try { for (const x of await ES.idb.list('blobs', `${code}/w/`)) await ES.idb.del('blobs', x.key); } catch (e) { /* best effort */ }
    try { await ES.idb.del('cursors', FEED_KEY(code)); } catch (e) { /* best effort */ }
  }

  function live(ctx) {
    ctx = ctx || {};
    const S = ctx.S;
    const F = ctx.F || ((s, ...a) => String(s).replace(/\{(\d)\}/g, (m, i) => (a[+i] == null ? '' : String(a[+i]))));
    const Tt = ctx.T || T;
    const E = () => root.ES;
    const byId = (id) => document.getElementById(id);
    // English into the DOM (i18n.js translates it as it lands); the same English is not written twice, so a translated
    // node is not swapped every second (and a live region is not read out again)
    const put = (el, s) => { if (!el) return; s = s == null ? '' : String(s); if (el._en === s) return; el._en = s; el.textContent = s; };
    const show = (el, on) => { if (el) el.hidden = !on; };
    const lib = () => !!(root.ESM && ['unpackMz', 'gridDims', 'decodeAssignment', 'layoutStats', 'bandOf', 'variantRect', 'kindOfId', 'wallKeyOf', 'esmIdOf']
      .every((f) => typeof ESM[f] === 'function'));
    const leadLib = () => !!(root.ESMLead && typeof root.ESMLead.start === 'function');
    const lvl = () => (S && S.level) | 0;
    const nowS = () => (ctx.now ? ctx.now() : Date.now());
    const isMz = () => !!(S && S.ev && mzInt(S.ev.mz));
    const cohost = () => !!(ctx.isCohost && ctx.isCohost());
    const fmtN = (n) => (ctx.fmtN ? ctx.fmtN(n) : String(n));

    function blank(code) {
      return {
        code, k: 0, evMz: 0, meta: {}, L: null, badS: null, stats: null,
        tg: null, tgFor: '', tgKey: '', tgTries: 0, tgBusy: false, noTg: false, pending: false, ov: null, ovKey: '',
        lead: null, src: null, starting: false, libTried: false, libFail: false, hinted: '', finC: '',
        lk: undefined, lkAt: 0, lkMine: false, checking: null, freeSince: 0, gateT: 0, oldWall: 0, pk: null, pkLive: false, yieldAt: 0, yieldTo: '', gaveAt: 0, ledU: '', leadAt: 0,
        peeking: false, peekAgain: false, peekAt: 0, peekT: 0, peeks: 0, layoutReads: 0,
      };
    }
    let M = blank('');
    const unpacked = () => (lib() ? ESM.unpackMz(M.k || (S.ev ? S.ev.mz : 0)) : null);
    const dims = () => { const u = unpacked(); return u ? ESM.gridDims(u.grid, u.portrait) : null; };
    // the layout, only while it is this grid's (the size can change before the first photo; the leader then re-solves)
    const curL = () => { const g = M.L ? dims() : null; return g && M.L.cells.length === g.cols * g.rows ? M.L : null; };
    function reset(code) {
      stopLead();
      xClose(true);
      clearTimeout(M.peekT);
      free(M.ov);
      M = blank(code || '');
    }

    // ---------------------------------------------------------------------------------------- the layout ---
    function setLayout(L) {
      if (!L || typeof L.ids !== 'string' || typeof L.a !== 'string' || !lib()) return false;
      if (M.L && M.L.a === L.a && M.L.ids === L.ids) { if (L.s != null) M.L.s = L.s; return false; }
      let d;
      try { d = ESM.decodeAssignment({ ids: L.ids, a: L.a }); } catch (e) { M.badS = L.s; return false; }
      const g = dims();
      // another grid's layout (Settings changed the size before the first photo): the leader publishes the new one
      if (g && d.cells.length !== g.cols * g.rows) { M.badS = L.s; return false; }
      M.L = { ids: L.ids, a: L.a, x: L.x || '', s: L.s == null ? null : L.s, idl: d.ids.map(String), cells: d.cells };
      M.badS = null;
      try { M.stats = ESM.layoutStats({ ids: M.L.idl, cells: d.cells }); } catch (e) { M.stats = null; }
      if (X.open) xReq();
      return true;
    }
    // the marks from ES.mosaic.meta; mz/k (the host's settings) wins over events.mz once read
    function absorb(m) {
      if (!m) return;
      const k = +m.k;
      if (mzInt(k) && lib()) {
        M.evMz = S.ev ? S.ev.mz : 0; // (the events.mz this reading is newer than: see evSync)
        if (k !== M.k) {
          const old = unpacked(), u = ESM.unpackMz(k);
          M.k = k;
          if (old && u && (old.grid !== u.grid || old.portrait !== u.portrait)) {
            Object.assign(M, { L: null, badS: null, stats: null, tg: null, tgFor: '', tgTries: 0, ovKey: '' });
            xClose(true);
          }
        }
      }
      for (const key of ['s', 'f', 'q', 'n', 'rv', 'c']) if (m[key] !== undefined) M.meta[key] = m[key];
    }
    // events.mz changed after mz/k was last read here (Settings saved on this phone or a co-host's, then reloadEvent): the
    // newer value wins until mz/k is read again. Without it the card, explore and the exports kept the size and colour
    // match of the last Live-tab peek (no peek runs on the other tabs, and none reads k while this console leads).
    function evSync() {
      const e = S && S.ev ? S.ev.mz : 0;
      if (!mzInt(e) || e === M.evMz || !M.k) return;
      if (e !== M.k) absorb({ k: e }); else M.evMz = e;
    }
    // The target (mz/tg) as one colour a cell, for the overview: read once a grid (3 tries), never by guests.
    async function loadTarget() {
      const g = dims(), code = M.code;
      if (!g || M.tgBusy || !E() || !E().mosaic) return;
      const key = `${g.cols}x${g.rows}`;
      if (M.tg && M.tgFor === key) return;
      if (M.tgKey !== key) { M.tgKey = key; M.tgTries = 0; } // (3 tries a grid)
      if (M.tgTries >= 3) return;
      M.tgBusy = true; M.tgTries++;
      try {
        const url = await E().mosaic.target(code);
        if (code !== M.code) return;
        M.noTg = !url;
        if (!url) { M.pending = await E().mosaic.pending(code).catch(() => false); paint(); return; }
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = canvas(g.cols, g.rows), cg = ctx2d(c, true);
        cg.imageSmoothingEnabled = true; cg.imageSmoothingQuality = 'high';
        cg.drawImage(img, 0, 0, g.cols, g.rows);
        const px = cg.getImageData(0, 0, g.cols, g.rows).data;
        free(c);
        if (code !== M.code) return;
        M.tg = px; M.tgFor = key; M.ovKey = '';
        // a picture of another size (the host's Settings changed the size; the new one is on its way): read it again
        if (img.naturalWidth !== g.cols * 3 || img.naturalHeight !== g.rows * 3) M.tgFor = `${key}?`;
        else M.tgTries = 0;
        drawCard();
        if (X.open) xReq();
      } catch (e) { /* tried again at the next peek */ } finally { M.tgBusy = false; }
    }
    // cols × rows: a cell with a photo in the target's own colour, one still waiting dimmed. 0 reads.
    function overview() {
      const g = dims();
      if (!g) return null;
      const L = curL(), key = `${g.cols}x${g.rows}|${L ? `${L.s}:${L.x}:${L.a.length}` : ''}|${M.tgFor}`;
      if (M.ov && M.ovKey === key) return M.ov;
      if (!M.ov || M.ov.width !== g.cols || M.ov.height !== g.rows) { free(M.ov); M.ov = canvas(g.cols, g.rows); }
      const C = g.cols * g.rows, im = new ImageData(g.cols, g.rows), d = im.data, tg = M.tg && M.tg.length === C * 4 ? M.tg : null;
      for (let c = 0; c < C; c++) {
        const v = L ? L.cells[c] : -1, on = !!L && v !== ESM.EMPTY && (v >> 2) < L.idl.length, o = c * 4;
        let r = 150, gg = 132, b = 196;
        if (tg) { r = tg[o]; gg = tg[o + 1]; b = tg[o + 2]; }
        if (!on) { r = Math.round(r * 0.26 + 9); gg = Math.round(gg * 0.26 + 9); b = Math.round(b * 0.26 + 26); }
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
      M.ov.getContext('2d').putImageData(im, 0, 0);
      M.ovKey = key;
      return M.ov;
    }

    // ------------------------------------------------------------------------------------------ the card ---
    let wired = false;
    function wireCard() {
      if (wired || !byId('mzBox')) return;
      wired = true;
      // (act() re-enables its button when it is done: the buttons' own state again at once, so Reveal stays off through
      // the countdown it just started and a second tap cannot push the reveal on)
      const act = (id, fn) => {
        const el = byId(id);
        if (el) el.addEventListener('click', () => Promise.resolve(ctx.act ? ctx.act(el, fn) : fn()).catch(noop).then(() => { if (isMz() && M.code === S.code) buttons(); }));
      };
      act('mzReveal', reveal);
      act('mzComplete', complete);
      act('mzSend', async () => { if (await E().mosaic.retryInit(M.code)) { Object.assign(M, { noTg: false, pending: false, tgTries: 0 }); if (ctx.toast) ctx.toast('Sent ✓'); loadTarget(); } paint(); });
      for (const id of ['mzExplore', 'mzArt']) { const el = byId(id); if (el) el.addEventListener('click', () => xOpen()); }
      const sv = byId('mzSave'); if (sv) sv.addEventListener('click', () => { if (ctx.saveStill) ctx.saveStill(); });
    }
    const fillPct = () => { const f = +M.meta.f; return f > 0 ? Math.min(100, Math.floor(f / 10)) : 0; };
    function bandText() {
      const f = +M.meta.f, q = M.meta.q;
      if (!(f > 0)) return 'Waiting for the first photo';
      const b = lib() ? ESM.bandOf(q == null ? null : +q, f) : null;
      if (b === 'great') return 'Picture match: great';
      if (b === 'good') return 'Picture match: good';
      if (b === 'add') { const u = unpacked(); return u && u.tint === 0 ? 'Picture match: low. More photos help, or turn on Light colour match in Settings.' : 'Picture match: low. More photos will help.'; }
      return '';
    }
    function readText() {
      const st = curL() ? M.stats : null;
      if (!st || !st.photos) return '';
      return st.photos === 1 ? F('1 photo · {0} tiles · each used about {1}× · {2}% guest tiles', fmtN(st.tiles), fmtN(st.uses), st.guestPct)
        : F('{0} photos · {1} tiles · each used about {2}× · {3}% guest tiles', fmtN(st.photos), fmtN(st.tiles), fmtN(st.uses), st.guestPct);
    }
    // the legacy big plans (Q9): mz/ids is full, later photos are not admitted
    function fullText() {
      const ls = M.lead ? M.lead.state() : null;
      const L = curL(), full = (ls && ls.lead && ls.full) || (!!L && L.ids.length > ESM.LIMITS.ids - 40);
      return full && L ? F('The picture holds {0} photos. Later photos still show on the big screen.', fmtN(L.idl.length)) : '';
    }
    // Who places the photos (§6.2): this console, a big screen, nobody yet (this console takes over), or an old screen
    function statusText() {
      if (!lib() || M.libFail) return 'Update to run the mosaic';
      if (M.noTg && M.pending) return 'The mosaic picture is sent the next time you open this event with a connection.';
      // no picture in es/{code}/mz and none waiting on this phone: it waits on the phone that created the event (its
      // Live tab or the next opening there sends it); nothing is placed until then
      if (M.noTg && cohost()) return 'The mosaic picture has not arrived yet. Open this event on the phone that created it to send the picture.';
      const ls = M.lead ? M.lead.state() : null, old = M.oldWall >= LIVE_TUNE.oldWall;
      if (ls && ls.lead) return old ? 'The big screen needs an app update to run the mosaic. Until then this phone places the photos while this tab is open.' : 'This phone is placing the photos. Keep this tab open.';
      const lk = M.lk;
      if (lk && +lk.un >= nowS() && !M.lkMine) return 'A big screen is placing the photos.';
      if (old) return 'The big screen needs an app update to run the mosaic.';
      if (M.lead || M.starting) return 'This phone is getting ready to place the photos…';
      if (cohost() && S.tab === 'live' && M.lk !== undefined) return 'No big screen is placing the photos. This phone takes over in a few seconds.';
      return '';
    }
    function revText() {
      const rv = +M.meta.rv || 0, c = +M.meta.c || 0, t = nowS();
      if (rv > t) return F('The reveal starts in {0} s on every screen.', Math.max(1, Math.ceil((rv - t) / 1000)));
      if (rv && t < rv + 22e3) return 'The picture is being revealed on the big screen.';
      if (rv) return F('Revealed at {0}', ctx.fmtTime ? ctx.fmtTime(rv) : new Date(rv).toLocaleTimeString());
      if (c) return 'The art is complete: every tile holds a photo.';
      return '';
    }
    function buttons() {
      const rv = +M.meta.rv || 0, c = +M.meta.c || 0, co = cohost();
      const rb = byId('mzReveal'), cb = byId('mzComplete'), sb = byId('mzSend');
      // (act() disables a button while it runs: not touched then)
      if (rb && rb.getAttribute('aria-busy') !== 'true') rb.disabled = !co || rv > nowS();
      if (cb) { cb.hidden = !co || !!(c || rv); if (cb.getAttribute('aria-busy') !== 'true') cb.disabled = !co; }
      show(sb, co && M.noTg && M.pending);
      const ex = byId('mzExplore'); if (ex) ex.disabled = !lib();
    }
    function drawCard() {
      const cv = byId('mzArtC'), box = byId('mzArt'), g = dims();
      if (!cv || !g || !lib()) { show(box, false); return; }
      show(box, true);
      const w = Math.max(1, Math.round(cv.clientWidth || 320)), dpr = Math.min(2, root.devicePixelRatio || 1);
      const W = Math.round(w * dpr), H = Math.max(1, Math.round(((w * g.rows) / g.cols) * dpr));
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const ov = overview(), gc = cv.getContext('2d');
      gc.setTransform(1, 0, 0, 1, 0, 0);
      gc.fillStyle = '#07060f'; gc.fillRect(0, 0, W, H);
      if (ov) { gc.imageSmoothingEnabled = false; gc.drawImage(ov, 0, 0, W, H); }
    }
    function paint() {
      const box = byId('mzBox');
      if (!box) return;
      const on = isMz();
      box.hidden = !on;
      if (!on) return;
      if (S.code !== M.code) reset(S.code);
      evSync();
      wireCard();
      const ok = lib();
      put(byId('mzFill'), +M.meta.f > 0 ? F('{0}% of the picture is filled', fillPct()) : '');
      put(byId('mzBand'), bandText());
      put(byId('mzRead'), ok ? readText() : '');
      const full = ok ? fullText() : '';
      put(byId('mzFull'), full); show(byId('mzFull'), !!full);
      put(byId('mzLead'), statusText());
      put(byId('mzRev'), revText());
      buttons();
      drawCard();
    }
    function render() {
      paint();
      if (!isMz()) return;
      if (!M.tg) loadTarget();
      peek(true);
    }
    function tick() {
      const box = byId('mzBox');
      if (!box || box.hidden || !isMz()) return;
      put(byId('mzRev'), revText());
      put(byId('mzLead'), statusText());
      buttons();
    }

    // ------------------------------------------------------------------------------ Reveal and Complete ---
    async function reveal() {
      const code = M.code, f = +M.meta.f || 0;
      // §7.2.5: under 60 % the host is asked first, with the tip
      if (f < 600 && ctx.ask && !(await ctx.ask('Reveal the picture?', F('The picture is {0}% filled. Reveal at peak attendance, not as guests leave: the empty tiles are then filled with copies of the photos.', Math.floor(f / 10)), 'Reveal now'))) return;
      if (code !== S.code || code !== M.code) return;
      const rv = await E().mosaic.reveal(code); // 6 s ahead, so every screen starts together; rings z
      M.meta.rv = rv;
      hint();
      if (ctx.toast) ctx.toast('The reveal starts in a few seconds on every screen.');
      paint();
    }
    async function complete() {
      const code = M.code;
      if (ctx.ask && !(await ctx.ask('Complete the art?', 'Every empty tile gets a copy of a guest’s photo. New photos still join the picture.', 'Complete the art'))) return;
      if (code !== S.code || code !== M.code) return;
      M.meta.c = await E().mosaic.complete(code); // rings z
      hint();
      if (ctx.toast) ctx.toast('The art is complete ✓');
      paint();
    }
    // Reveal and Complete reach this console's own leader at once (it also reads mz/rv and mz/c itself)
    function hint() {
      if (!M.lead) return;
      const rv = +M.meta.rv || 0, c = +M.meta.c || 0, key = `${rv}|${c}`;
      if ((!rv && !c) || M.hinted === key) return;
      M.hinted = key;
      try { M.lead.update({ rv: rv || undefined, c: c || undefined }); } catch (e) { /* stopped */ }
    }
    // The finale on a mosaic event plays the reveal sequence (Q14): the art is completed for it. The walls only hint
    // their own leader; this console's leader does the same (a recent finale only).
    function finHint() {
      const fin = S.live && S.live.fin;
      if (!M.lead || !fin || !(+fin.at > 0)) return;
      const key = String(fin.at);
      if (M.finC === key) return;
      M.finC = key;
      if (+fin.at > nowS() - 10 * 60e3) { try { M.lead.update({ c: +fin.at }); } catch (e) { /* stopped */ } }
    }

    // ----------------------------------------------------------------------------------------- the peek ---
    async function peek(force) {
      if (!isMz() || !S || S.view !== 'event' || S.tab !== 'live' || document.hidden || lvl() >= 3 || !E() || !E().mosaic) return;
      if (S.code !== M.code) reset(S.code);
      const t = Date.now(), gap = force ? LIVE_TUNE.peekMin : LIVE_TUNE.peek - 1000;
      if (M.peeking) { if (force) M.peekAgain = true; return; }
      if (t - M.peekAt < gap) {
        if (force && !M.peekT) M.peekT = setTimeout(() => { M.peekT = 0; peek(true); }, gap - (t - M.peekAt) + 20);
        return;
      }
      M.peekAt = t; M.peeking = true;
      const code = M.code;
      try {
        const ls = M.lead ? M.lead.state() : null;
        if (ls && ls.lead) {
          // this console publishes the layout itself (onLayout): only the marks another console may have written
          const get = (k) => E().db.get(`es/${code}/mz/${k}`, { auth: true }).catch(() => undefined);
          const [rv, c] = await Promise.all([get('rv'), get('c')]);
          if (code !== M.code) return;
          if (rv !== undefined) M.meta.rv = rv;
          if (c !== undefined) M.meta.c = c;
          // the settings as the leader read them (mz/k, every 10 s): 0 reads here
          const lm = M.lead ? M.lead.state().mz : 0;
          if (mzInt(lm) && lm !== M.k) absorb({ k: lm });
          if (Date.now() - M.lkAt > LIVE_TUNE.lease) await leaseCheck(); // (an old big screen beside this leader: "update")
        } else {
          const m = await E().mosaic.meta(code);
          if (code !== M.code) return;
          absorb(m);
          // ids and a only when s moved (a publish); never twice for a layout that did not fit
          if (lib() && m.s != null && (!M.L || M.L.s !== m.s) && M.badS !== m.s) {
            const L = await E().mosaic.layout(code, { s: m.s });
            M.layoutReads++;
            if (code !== M.code) return;
            if (L && L.ids && L.a) setLayout(L);
          }
          if (cohost() && Date.now() - M.lkAt > LIVE_TUNE.lease) { await leaseCheck(); decide(); }
        }
        hint();
        M.peeks++;
      } catch (e) { /* offline or refused: the card keeps what it had */ } finally { M.peeking = false; }
      if (code !== M.code) return;
      if (!M.tg) loadTarget();
      if (S.tab === 'live') paint();
      if (M.peekAgain) { M.peekAgain = false; peek(true); }
    }

    // -------------------------------------------------------------------------------- the host's leader ---
    // The leases, for the status line and the 30 s rule: lk/mz (who places the photos) and lk/pack (a big screen's
    // gallery packer: a big screen of any build runs it, so a running packer with no mosaic leader is an old big screen).
    function leaseCheck() {
      if (M.checking) return M.checking;
      const code = M.code;
      M.lkAt = Date.now();
      M.checking = (async () => {
        let lk, pk;
        try {
          [lk, pk] = await Promise.all([E().db.get(`es/${code}/lk/mz`, { auth: true }), E().db.get(`es/${code}/lk/pack`, { auth: true }).catch(() => undefined)]);
        } catch (e) { return; }
        if (code !== M.code) return;
        const t = nowS(), uid = E().staff.uid();
        let sid = '';
        try { sid = String(root.sessionStorage.getItem(`luts:es-lk-sid:${code}`) || ''); } catch (e) { sid = ''; }
        M.lk = lk && typeof lk === 'object' ? lk : null;
        // (the rules free a lease only once un < now)
        const held = !!M.lk && +M.lk.un >= t;
        M.lkMine = !!M.lk && !!uid && M.lk.u === uid && !!sid && M.lk.s === sid;
        if (held && !M.lkMine) M.freeSince = 0; else if (!M.freeSince) M.freeSince = Date.now();
        // A screen's account in lk/mz (holding it, or a lease it handed back): that screen runs a mosaic leader, so it is
        // up to date. One holding it now leads (the next running screen beside this console is handed the lease again).
        if (M.lk && !M.lkMine && M.lk.u && M.lk.u !== uid) M.ledU = String(M.lk.u);
        if (held && !M.lkMine) { M.oldWall = 0; M.yieldTo = ''; }
        if (pk === undefined) return; // (lk/pack not read: the old-screen count waits for the next check)
        const ownPack = !!(S.packer && typeof S.packer.state === 'function' && S.packer.state().lease);
        // A host's or co-host's account holding it is another console's packer (a co-host's phone, which runs one on any
        // tab), not a big screen: screens join with their own account (role w). Without this a second console made
        // this one say "the big screen needs an app update" with no big screen at all.
        const roles = (S.ev && S.ev.roles) || {}, consoleAcct = !!pk && !!pk.u && (pk.u === (S.ev && S.ev.host) || roles[pk.u] === 'c');
        const packHeld = !!pk && typeof pk === 'object' && +pk.un >= t && !ownPack && !consoleAcct;
        // A running packer renews its lease (every 30 s); a closed screen's lease only runs out (up to a minute after it
        // closed): a screen counts as running only while its lease moves
        if (!packHeld) M.pk = null;
        else if (!M.pk || M.pk.u !== String(pk.u)) M.pk = { u: String(pk.u), un: +pk.un, at: 0 };
        else if (+pk.un > M.pk.un) { M.pk.un = +pk.un; M.pk.at = Date.now(); }
        M.pkLive = !!M.pk && !!M.pk.at && Date.now() - M.pk.at < LIVE_TUNE.packLive;
        if (!M.pkLive) { M.oldWall = 0; return; }
        if (!held) {
          // a running big screen, nobody places the photos, and its account never led the mosaic: an up-to-date screen
          // would have taken the free lease (a screen that led and closed hands it back; its packer stops a little later)
          if (M.pk.u === M.ledU) { M.oldWall = 0; return; }
          M.oldWall = Math.min(9, M.oldWall + 1);
          if (M.oldWall >= LIVE_TUNE.oldWall) { M.yieldTo = M.pk.u; M.gaveAt = Date.now(); }
          return;
        }
        if (!M.lkMine || !M.lead) return;
        // This console leads beside a running big screen (its lease renewed since this console took over: not one that
        // closed). An up-to-date one would lead (walls first, §6.2), but it waits behind this lease: hand it back, so it
        // takes over. One that had the lease free in front of it and did not take it (an old screen) is handed it again
        // only every few minutes (it may have been updated meanwhile); in between, "update".
        if (M.pk.at <= M.leadAt) return;
        if (M.yieldTo !== M.pk.u || Date.now() - M.gaveAt >= LIVE_TUNE.reyield) { yieldLead(); return; }
        M.oldWall = Math.min(9, M.oldWall + 1);
      })().finally(() => { M.checking = null; });
      return M.checking;
    }
    function yieldLead() {
      M.yieldTo = M.pk ? M.pk.u : ''; M.yieldAt = M.gaveAt = Date.now(); M.freeSince = 0;
      stopLead();
      decide();
    }
    const yielding = () => !!M.yieldAt && Date.now() - M.yieldAt < LIVE_TUNE.yieldWait;
    // (and only while the page shows: a hidden console hears no doorbell, so it would hold the lease while placing new
    // photos only every pullSafety, and a big screen could never take over; it leads again at once when it shows)
    const wantLead = () => !!(S && S.view === 'event' && S.tab === 'live' && S.code && S.code === M.code && cohost() && isMz() && lib() && !M.libFail
      && !(typeof document !== 'undefined' && document.hidden));
    function sync() {
      if (!S) return;
      if (S.code !== M.code) reset(S.code);
      evSync();
      if (!wantLead()) { stopLead(); return; }
      if (M.lead) {
        // (not events.mz: the leader's settings are mz/k, which every screen reads. A Settings save whose RTDB half
        // failed leaves the two apart until it is saved again, and handing the leader both made it flip between them,
        // replaying the art each time)
        try { M.lead.update({ cap: S.ev.cap && +S.ev.cap.lim > 0 ? S.ev.cap : undefined, closesAt: +S.ev.closesAt || 0 }); } catch (e) { /* stopped */ }
        finHint();
        return;
      }
      if (M.starting) return;
      if (!leadLib()) {
        if (M.libTried) return;
        M.libTried = true; M.starting = true;
        const code = M.code;
        Promise.resolve(ctx.loadScript ? ctx.loadScript('event-mosaic-lead.js') : false).catch(() => false).then(() => {
          M.starting = false;
          if (code !== M.code) return;
          if (!leadLib()) { M.libFail = true; paint(); return; }
          sync();
        });
        return;
      }
      if (Date.now() - M.lkAt > LIVE_TUNE.lease) leaseCheck().then(decide); else decide();
    }
    // Walls lead first (§6.2): this console starts only once the lease has been seen free for LIVE_TUNE.free, or when
    // this very tab held it last (back on the Live tab: it leads again at once; ESMLead keeps the tab's lease id), but
    // not while a big screen it handed the lease to may still be taking it (LIVE_TUNE.yieldWait).
    function decide() {
      if (!wantLead() || M.lead || M.starting || !leadLib()) return;
      const held = yielding();
      if (M.lk !== undefined && !held && (M.lkMine || (M.freeSince && Date.now() - M.freeSince >= LIVE_TUNE.free))) { startLead(); return; }
      clearTimeout(M.gateT);
      let wait = M.lk !== undefined && M.freeSince ? LIVE_TUNE.free - (Date.now() - M.freeSince) : LIVE_TUNE.lease;
      if (held) wait = Math.max(wait, M.yieldAt + LIVE_TUNE.yieldWait - Date.now());
      // (at governor level 3 the doorbell and the peek slow down too: the lease is looked at once a minute)
      const gap = lvl() >= 3 ? LIVE_TUNE.slow : Math.max(200, Math.min(wait, LIVE_TUNE.lease));
      const code = M.code;
      M.gateT = setTimeout(() => { M.gateT = 0; if (code === M.code && wantLead() && !M.lead) leaseCheck().then(decide); }, gap);
    }
    function startLead() {
      clearTimeout(M.gateT); M.gateT = 0;
      M.leadAt = Date.now();
      const code = M.code, ev = S.ev;
      try {
        M.src = feed(code);
        M.lead = root.ESMLead.start(code, {
          mz: ev.mz, cap: ev.cap && +ev.cap.lim > 0 ? ev.cap : undefined, closesAt: +ev.closesAt || 0, prio: 'host', source: M.src,
          onState: () => { if (code === M.code && S.tab === 'live') { put(byId('mzLead'), statusText()); const f = lib() ? fullText() : ''; put(byId('mzFull'), f); show(byId('mzFull'), !!f); } },
          onLayout: (Lt) => {
            if (code !== M.code || !Lt) return;
            for (const k of ['s', 'f', 'q', 'n']) if (Lt[k] !== undefined) M.meta[k] = Lt[k];
            setLayout(Lt);
            if (S.tab === 'live') paint();
          },
        });
      } catch (e) {
        if (M.src) { M.src.stop(); M.src = null; }
        M.lead = null; M.libFail = true;
      }
      M.hinted = '';
      hint(); finHint();
      paint();
    }
    function stopLead() {
      clearTimeout(M.gateT); M.gateT = 0;
      const h = M.lead, src = M.src;
      M.lead = null; M.src = null;
      if (src) src.stop();
      if (h) { try { h.stop().catch(noop); } catch (e) { /* stopped */ } }
    }

    // The leader's source (event-mosaic-lead.js): this event's approved photos (t) and check-ins (im), from a changes()
    // feed read only while this console leads (ESMLead asks for items() only then). The cursor and the items are kept
    // in IndexedDB (cursors mzh/{code}), so a console opened again reads only what changed; each picture once, into
    // blobs ${code}/w/mzt/{id} (explore reads them too). Removals are explicit st 2 and 3 (and, on a mosaic event, one
    // child or rude report or 3 reports, newer than the last decision: Q7); st 4 never reaches it.
    function feed(code) {
      const SEL = { media: ['t', 'st', 'mt', 'at', 's', 'k', 'kd', 'rv'], guests: ['im', 'st', 'mt', 'at'] };
      const Fd = {
        items: new Map(), rep: new Map(), cur: { media: null, guests: null }, dirty: { media: true, guests: true, reports: true },
        synced: false, loaded: false, busy: null, subs: new Set(), mem: new Map(), pullAt: 0, saveT: 0, reads: 0, pulls: 0, stopped: false,
      };
      const note = () => { for (const f of Fd.subs) { try { f(); } catch (e) { /* the leader's */ } } };
      async function restore() {
        Fd.loaded = true;
        let v = null;
        try { v = await E().idb.get('cursors', FEED_KEY(code)); } catch (e) { v = null; }
        if (!v || v.v !== 1 || !Array.isArray(v.items)) return;
        for (const r of v.items) {
          if (!Array.isArray(r) || typeof r[0] !== 'string' || Fd.items.has(r[0])) continue;
          Fd.items.set(r[0], { id: r[0], st: +r[1], t: +r[2] || 0, mt: +r[3] || 0, rv: +r[4] || 0, kd: r[5] === 'v' ? 'v' : '', seat: Number.isInteger(r[6]) ? r[6] : null });
        }
        if (v.cur && typeof v.cur === 'object') { Fd.cur.media = v.cur.media || null; Fd.cur.guests = v.cur.guests || null; }
      }
      const snapshot = () => ({ v: 1, cur: Fd.cur, items: [...Fd.items.values()].map((it) => [it.id, it.st, it.t, it.mt, it.rv, it.kd, it.seat]), at: Date.now() });
      function save(now) {
        clearTimeout(Fd.saveT); Fd.saveT = 0;
        const write = () => { Fd.saveT = 0; E().idb.put('cursors', FEED_KEY(code), snapshot()).catch(noop); };
        if (now) write(); else Fd.saveT = setTimeout(write, 1500);
      }
      function keep(id, bytes) {
        const u = u8(bytes);
        if (!u || !u.length) return;
        Fd.mem.set(id, u); // until IndexedDB has it
        if (Fd.mem.size > 300) Fd.mem.delete(Fd.mem.keys().next().value);
        E().idb.put('blobs', TILE_KEY(code, id), u).then(() => { if (Fd.mem.get(id) === u) Fd.mem.delete(id); }, noop);
      }
      function ingest(coll, d) {
        const id = ESM.esmIdOf(coll, d._id);
        if (!id) return false;
        const mt = +d.mt || 0, prev = Fd.items.get(id);
        if (prev && prev.mt > mt) return false; // an older copy than the one held
        const st = +d.st;
        Fd.items.set(id, coll === 'guests'
          ? { id, st, t: +d.at || mt, mt, rv: 0, kd: '', seat: +d._id }
          : { id, st, t: +d.at || mt, mt, rv: +d.rv || 0, kd: d.kd === 'v' ? 'v' : '', seat: Number.isInteger(d.s) ? d.s : null });
        if (st === 1) keep(id, coll === 'guests' ? d.im : d.t);
        else drop(id); // hidden or erased: its copy leaves this phone (shown again, it comes back with st 1)
        return true;
      }
      function drop(id) {
        Fd.mem.delete(id);
        E().idb.del('blobs', TILE_KEY(code, id)).catch(noop);
      }
      async function pullOne(coll) {
        const api = coll === 'media' ? E().media : E().guests;
        for (let guard = 0; guard < 60; guard++) {
          const r = await api.changes(code, { cursor: Fd.cur[coll], st: [1, 2, 3], select: SEL[coll], limit: 300 });
          Fd.reads += Math.max(1, r.items.length);
          for (const d of r.items) ingest(coll, d);
          if (r.cursor) Fd.cur[coll] = r.cursor;
          if (r.items.length < 300) break;
        }
      }
      function pull() {
        if (Fd.busy) return Fd.busy;
        Fd.busy = (async () => {
          if (!Fd.loaded) await restore();
          const t = Date.now(), lv = lvl();
          if (Fd.stopped || (lv >= 3 && Fd.synced)) return; // paused or over quota: what is known
          // (reports only on bell r and the first bell, as the wall: each report is a billed read)
          if (t - Fd.pullAt > LIVE_TUNE.pullSafety) Object.assign(Fd.dirty, { media: true, guests: true });
          const colls = ['media', 'guests'].filter((c) => Fd.dirty[c]);
          if (!colls.length && !Fd.dirty.reports) return;
          if (Fd.synced && t - Fd.pullAt < (lv >= 2 ? LIVE_TUNE.pullBusy : LIVE_TUNE.pullGap)) return;
          let ok = true;
          for (const c of colls) { Fd.dirty[c] = false; try { await pullOne(c); } catch (e) { Fd.dirty[c] = true; ok = false; } }
          if (Fd.dirty.reports) {
            Fd.dirty.reports = false;
            try {
              const l = await E().media.reports(code);
              Fd.rep = new Map(l.map((r) => [String(r.id), r]));
              Fd.reads += Math.max(1, l.length);
            } catch (e) { Fd.dirty.reports = true; ok = false; }
          }
          Fd.pullAt = Date.now(); Fd.pulls++;
          if (ok) Fd.synced = true;
          save();
        })().catch(noop).finally(() => { Fd.busy = null; });
        return Fd.busy;
      }
      // Q7 on a mosaic event: 3 reports, or one child or rude report, newer than the last decision
      function hidden(it) {
        const r = Fd.rep.get(it.id);
        if (!r || ESM.kindOfId(it.id).kind === 'f') return false;
        return +r.at > it.mt && (+r.n >= 3 || r.why === 'child' || r.why === 'rude');
      }
      return {
        async items() {
          await pull();
          const out = [];
          for (const it of Fd.items.values()) out.push({ id: it.id, kind: ESM.kindOfId(it.id).kind, seat: it.seat, t: it.t, st: it.st, rv: it.rv, kd: it.kd, hidden: it.st === 1 && hidden(it) });
          return out;
        },
        async thumb(id) {
          if (Fd.mem.has(id)) return Fd.mem.get(id);
          const b = await tileBytes(code, id);
          if (b || lvl() >= 3) return b;
          return (await fetchTiles(code, [id]).catch(() => new Map())).get(id) || null;
        },
        on(f) { Fd.subs.add(f); return () => Fd.subs.delete(f); },
        // explore: 1 when the wall and the exports show this source, 0 when they do not, undefined when the feed has not
        // seen it
        status(id) {
          const it = Fd.items.get(id);
          if (!it) return undefined;
          return it.st === 1 && it.kd !== 'v' && !(it.rv > nowS()) && !hidden(it) ? 1 : 0;
        },
        pub: () => (S.code === code ? S.pub : null),
        ready: () => Fd.synced, // the first full catch-up is done (stubs from a takeover wait for it)
        mark(o) {
          let any = false;
          for (const k of ['media', 'guests', 'reports']) if (o && o[k]) { Fd.dirty[k] = true; any = true; }
          if (any && !Fd.stopped) note();
        },
        stop() { Fd.stopped = true; Fd.subs.clear(); if (Fd.saveT) save(true); },
        state: () => ({ items: Fd.items.size, synced: Fd.synced, pulls: Fd.pulls, reads: Fd.reads, dirty: Object.assign({}, Fd.dirty), mem: Fd.mem.size }),
      };
    }
    function bell(changed, first) {
      if (!isMz()) return;
      const has = (k) => !!first || (Array.isArray(changed) && changed.includes(k));
      if (M.src) M.src.mark({ media: has('o') || has('g') || has('e') || has('q'), guests: has('g') || has('e') || has('a'), reports: has('r') });
      // (a picture that had not arrived may have been sent now, from another phone: looked for again)
      if (has('z') && M.noTg) M.tgTries = 0;
      if (has('z')) peek(true);
    }

    // ----------------------------------------------------------------------------------------- pictures ---
    // A source's 240 px picture on this device: the console's own copy, else a wall's (same device, same event).
    async function tileBytes(code, id) {
      const I = E().idb;
      try { const u = u8(await I.get('blobs', TILE_KEY(code, id))); if (u && u.length) return u; } catch (e) { /* none */ }
      const wk = lib() ? ESM.wallKeyOf(id) : null;
      if (wk) {
        try {
          const r = await I.get('blobs', `${code}/w/${wk}`);
          const u = r ? (u8(r.t) && u8(r.t).length ? u8(r.t) : u8(r.d)) : null;
          if (u && u.length) return u;
        } catch (e) { /* none */ }
      }
      return null;
    }
    // From Firestore (photos' t, check-ins' im), kept for next time. → Map id → bytes
    async function fetchTiles(code, ids) {
      const out = new Map(), media = [], seats = [];
      for (const id of ids) { const k = ESM.kindOfId(id); if (k.kind === 'f') seats.push([id, k.seat]); else media.push(id); }
      if (media.length) {
        const docs = await E().media.get(code, media, { select: ['t'], auth: true });
        media.forEach((id, i) => { const u = docs[i] && u8(docs[i].t); if (u && u.length) out.set(id, u); });
      }
      if (seats.length) {
        const docs = await E().fs.batchGet(seats.map((x) => `events/${code}/guests/${x[1]}`), { mask: ['im'], auth: true });
        seats.forEach((x, i) => { const u = docs[i] && u8(docs[i].im); if (u && u.length) out.set(x[0], u); });
      }
      for (const [id, b] of out) E().idb.put('blobs', TILE_KEY(code, id), b).catch(noop);
      return out;
    }

    // ------------------------------------------------------------------------------------------ explore ---
    // §8.1 basic: the published picture full screen, the camera {x, y, s} as ESMV's (s ≥ 1: 1/s of the art shows).
    const X = {
      open: false, wired: false, cam: { x: 0.5, y: 0.5, s: 1 }, ptrs: new Map(), pinch: null, drag: null, vx: 0, vy: 0, glide: 0, raf: 0,
      tiles: new Map(), busy: false, want: null, fetches: 0, hl: null, sel: -1, cardId: '', cardUrl: '', tapT: 0, lastTap: null, info: new Map(), ret: null, drawn: 0,
      ok: new Set(), gone: new Set(), rep: null, checks: 0, // sources read as shown / not shown (once an explore), the reports
    };
    // After closesAt the leader removes nothing (the art stays whole), so the layout can still hold a photo hidden, erased
    // or reported since: explore then draws only what the wall and the exports would show.
    const frozenNow = () => { const c = S && S.ev ? +S.ev.closesAt : 0; return !!c && nowS() > c; };
    // 1: shown, 0: not shown, undefined: not known (after closesAt, with no feed: read first, xCheck)
    function xStatus(id) {
      if (X.gone.has(id)) return 0;
      const u = unpacked();
      if (u && !u.selfies && ESM.kindOfId(id).kind === 'f') return 0;
      const s = M.src && typeof M.src.status === 'function' ? M.src.status(id) : undefined;
      if (s !== undefined) return s;
      if (X.ok.has(id)) return 1;
      // (before closesAt a leader takes a hidden photo out within seconds; a Hide from this view is in X.gone at once)
      return frozenNow() ? undefined : 1;
    }
    const repHidden = (r, m) => !!(r && m && +r.at > +m.mt && (+r.n >= 3 || r.why === 'child' || r.why === 'rude'));
    function xDrop(id) { const t = X.tiles.get(id); if (t && t.img && t.img.close) t.img.close(); X.tiles.delete(id); }
    function xMark(code, id, shown) {
      if (shown) { X.ok.add(id); return; }
      X.gone.add(id); X.ok.delete(id);
      xDrop(id);
      E().idb.del('blobs', TILE_KEY(code, id)).catch(noop); // (an erased photo's copy must not stay on this phone)
    }
    // The status of sources this console has no feed for: their st (kd, rv, mt) and the reports (once an explore), as
    // event-export.js mzData reads them. A source that is gone (no document) is not shown. Offline: still unknown.
    async function xCheck(code, ids) {
      const media = [], seats = [];
      for (const id of ids) { const k = ESM.kindOfId(id); if (k.kind === 'f') seats.push([id, k.seat]); else media.push(id); }
      X.checks++;
      try {
        if (media.length && !X.rep) {
          let l = [];
          try { l = await E().media.reports(code); } catch (e) { if (e && (e.code === 'OFFLINE' || e.code === 'QUOTA')) throw e; l = []; } // (else best effort, as the exports)
          X.rep = new Map(l.map((r) => [String(r.id), r]));
        }
        for (let i = 0; i < media.length; i += LIVE_TUNE.batch) {
          const part = media.slice(i, i + LIVE_TUNE.batch);
          const docs = await E().media.get(code, part, { select: ['st', 'kd', 'rv', 'mt'], auth: true });
          if (code !== M.code) return;
          part.forEach((id, j) => { const m = docs[j]; xMark(code, id, !!m && +m.st === 1 && m.kd !== 'v' && !(+m.rv > nowS()) && !repHidden(X.rep.get(id), m)); });
        }
        for (let i = 0; i < seats.length; i += LIVE_TUNE.batch) {
          const part = seats.slice(i, i + LIVE_TUNE.batch);
          const docs = await E().fs.batchGet(part.map((x) => `events/${code}/guests/${x[1]}`), { mask: ['st'], auth: true });
          if (code !== M.code) return;
          part.forEach((x, j) => xMark(code, x[0], !!docs[j] && +docs[j].st === 1));
        }
      } catch (e) { /* not known yet: tried again later */ }
    }
    const xCanvas = () => byId('mzXC');
    const sMax = (R) => Math.max(2, Math.max(R.cols, R.rows) / 3);
    function xRect() {
      const cv = xCanvas(), g = dims();
      if (!cv || !g) return null;
      const W = cv.clientWidth || 0, H = cv.clientHeight || 0, k = Math.max(0, Math.min(W / g.cols, H / g.rows)), w = g.cols * k, h = g.rows * k;
      return { x: (W - w) / 2, y: (H - h) / 2, w, h, W, H, cols: g.cols, rows: g.rows };
    }
    function xWin(R) {
      const s = clamp(X.cam.s, 1, sMax(R)), vw = 1 / s;
      return { s, vw, x0: clamp(X.cam.x - vw / 2, 0, 1 - vw), y0: clamp(X.cam.y - vw / 2, 0, 1 - vw) };
    }
    function xFix(R) { const V = xWin(R); X.cam = { s: V.s, x: V.x0 + V.vw / 2, y: V.y0 + V.vw / 2 }; }
    function xZoomAt(px, py, k) {
      const R = xRect();
      if (!R || !(R.w > 0)) return;
      const V = xWin(R), u = V.x0 + ((px - R.x) / R.w) * V.vw, v = V.y0 + ((py - R.y) / R.h) * V.vw;
      const s1 = clamp(V.s * k, 1, sMax(R)), vw = 1 / s1;
      X.cam = { s: s1, x: u - ((px - R.x) / R.w) * vw + vw / 2, y: v - ((py - R.y) / R.h) * vw + vw / 2 };
      xFix(R); xReq();
    }
    function xCellAt(px, py) {
      const R = xRect();
      if (!R || !(R.w > 0)) return -1;
      const V = xWin(R), u = V.x0 + ((px - R.x) / R.w) * V.vw, v = V.y0 + ((py - R.y) / R.h) * V.vw;
      if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return -1;
      return Math.floor(v * R.rows) * R.cols + Math.floor(u * R.cols);
    }
    function xReq() { if (X.open && !X.raf) X.raf = requestAnimationFrame(() => { X.raf = 0; xDraw(); }); }
    function xDraw() {
      const cv = xCanvas(), R = xRect();
      if (!X.open || !cv || !R) return;
      const dpr = Math.min(2, root.devicePixelRatio || 1), W = Math.max(1, Math.round(R.W * dpr)), H = Math.max(1, Math.round(R.H * dpr));
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#07060f'; g.fillRect(0, 0, R.W, R.H);
      if (!(R.w > 0 && R.h > 0)) return;
      xFix(R);
      const V = xWin(R), ov = overview(), cols = R.cols, rows = R.rows;
      if (ov) { g.imageSmoothingEnabled = false; g.drawImage(ov, V.x0 * cols, V.y0 * rows, V.vw * cols, V.vw * rows, R.x, R.y, R.w, R.h); }
      const cw = R.w / cols / V.vw, ch = R.h / rows / V.vw;
      const c0 = Math.max(0, Math.floor(V.x0 * cols)), c1 = Math.min(cols - 1, Math.ceil((V.x0 + V.vw) * cols) - 1);
      const r0 = Math.max(0, Math.floor(V.y0 * rows)), r1 = Math.min(rows - 1, Math.ceil((V.y0 + V.vw) * rows) - 1);
      const bx = (x) => R.x + ((x / cols - V.x0) / V.vw) * R.w, by = (y) => R.y + ((y / rows - V.y0) / V.vw) * R.h;
      const L = curL(), n = (c1 - c0 + 1) * (r1 - r0 + 1), tnow = Date.now();
      g.save(); g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip();
      X.drawn = 0;
      // zoomed in: the visible photos, each from its own picture (the crop describe() measured: ESM.variantRect)
      if (L && cw >= LIVE_TUNE.tileMin && n <= LIVE_TUNE.tileMax) {
        const need = [];
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
        for (let y = r0; y <= r1; y++) {
          for (let x = c0; x <= c1; x++) {
            const c = y * cols + x, v = L.cells[c];
            if (v === ESM.EMPTY || (v >> 2) >= L.idl.length) continue;
            const id = L.idl[v >> 2], st = xStatus(id);
            if (st === 0) { if (X.tiles.has(id)) xDrop(id); continue; } // not shown on the wall: its target colour only
            const tl = X.tiles.get(id);
            if (tl && tl.img) {
              const vr = ESM.variantRect(tl.w, tl.h, v & 3, tl.nv);
              try { g.drawImage(tl.img, vr.x, vr.y, vr.w, vr.h, bx(x), by(y), cw, ch); X.drawn++; } catch (e) { /* closed */ }
              X.tiles.delete(id); X.tiles.set(id, tl); // most recently drawn last
            } else if ((!tl || tnow > tl.retry) && !need.includes(id)) { if (tl) X.tiles.delete(id); need.push(id); }
          }
        }
        if (need.length) xLoad(need);
      }
      if (cw >= 6) { // the 8 % hairline grid
        g.fillStyle = 'rgba(255,255,255,0.08)';
        for (let x = c0; x <= c1 + 1; x++) g.fillRect(bx(x), R.y, 1, R.h);
        for (let y = r0; y <= r1 + 1; y++) g.fillRect(R.x, by(y), R.w, 1);
      }
      if (L && X.hl) { // Show all copies: every cell of that photo in gold
        g.strokeStyle = '#ffd36a'; g.lineWidth = Math.max(1.5, Math.min(cw, ch) * 0.1);
        for (let y = r0; y <= r1; y++) {
          for (let x = c0; x <= c1; x++) {
            const v = L.cells[y * cols + x];
            if (v !== ESM.EMPTY && (v >> 2) < L.idl.length && L.idl[v >> 2] === X.hl) g.strokeRect(bx(x) + g.lineWidth / 2, by(y) + g.lineWidth / 2, cw - g.lineWidth, ch - g.lineWidth);
          }
        }
      }
      if (X.sel >= 0) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(bx(X.sel % cols) + 1, by(Math.floor(X.sel / cols)) + 1, cw - 2, ch - 2); }
      g.restore();
    }
    function xLoad(ids) {
      if (X.busy) { X.want = ids; return; }
      const code = M.code, list = ids.filter((id) => !X.tiles.has(id) && xStatus(id) !== 0).slice(0, 40);
      if (!list.length) return;
      X.busy = true;
      (async () => {
        // the status first (after closesAt, with no feed), never a picture before it: Firestore only below level 2
        const unk = list.filter((id) => xStatus(id) === undefined);
        if (unk.length && lvl() < 2) { await xCheck(code, unk); if (code !== M.code || !X.open) return; }
        const miss = [];
        for (const id of list) {
          const st = xStatus(id);
          if (st === 0) continue;
          if (st === undefined) { X.tiles.set(id, { img: null, retry: Date.now() + 15e3 }); continue; }
          const b = await tileBytes(code, id);
          if (code !== M.code || !X.open) return;
          if (b) await xPut(id, b); else miss.push(id);
        }
        // Firestore only below governor level 2; above it the pictures already on this device still show
        if (miss.length && lvl() < 2) {
          for (let i = 0; i < miss.length; i += LIVE_TUNE.batch) {
            const part = miss.slice(i, i + LIVE_TUNE.batch);
            X.fetches++;
            const got = await fetchTiles(code, part).catch(() => new Map());
            if (code !== M.code || !X.open) return;
            for (const id of part) { const b = got.get(id); if (b) await xPut(id, b); else X.tiles.set(id, { img: null, retry: Date.now() + 60e3 }); }
          }
        } else for (const id of miss) X.tiles.set(id, { img: null, retry: Date.now() + 15e3 });
        while (X.tiles.size > LIVE_TUNE.tiles) {
          const k = X.tiles.keys().next().value, t = X.tiles.get(k);
          X.tiles.delete(k);
          if (t && t.img && t.img.close) t.img.close();
        }
      })().catch(noop).finally(() => {
        X.busy = false;
        xReq();
        const w = X.want; X.want = null;
        if (w && X.open) xLoad(w);
      });
    }
    async function xPut(id, bytes) {
      let img = null;
      const blob = new Blob([bytes], { type: typeOf(bytes) });
      try { img = await createImageBitmap(blob, { resizeWidth: LIVE_TUNE.tilePx, resizeQuality: 'medium' }); } catch (e) { img = null; }
      if (!img) { try { img = await createImageBitmap(blob); } catch (e) { img = null; } } // (an old WebView without the options)
      if (!X.open) { if (img && img.close) img.close(); return; }
      if (!img) { X.tiles.set(id, { img: null, retry: Date.now() + 120e3 }); return; }
      X.tiles.set(id, { img, w: img.width, h: img.height, nv: img.width === img.height ? 1 : 3 });
    }
    // gestures: one finger drags, two pinch, a tap shows the photo, a double tap zooms in; the wheel zooms at the pointer
    const xPos = (e) => { const r = xCanvas().getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function xDown(e) {
      try { xCanvas().setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      cancelAnimationFrame(X.glide); X.glide = 0;
      const p = xPos(e), t = performance.now();
      X.ptrs.set(e.pointerId, p);
      if (X.ptrs.size === 1) { X.drag = { x: p.x, y: p.y, cam: Object.assign({}, X.cam), t, moved: 0, lx: p.x, ly: p.y, lt: t }; X.vx = X.vy = 0; }
      else if (X.ptrs.size === 2) {
        const [a, b] = [...X.ptrs.values()];
        X.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cam: Object.assign({}, X.cam) };
        X.drag = null;
      }
    }
    function xMove(e) {
      if (!X.ptrs.has(e.pointerId)) return;
      const p = xPos(e), R = xRect();
      X.ptrs.set(e.pointerId, p);
      if (!R || !(R.w > 0)) return;
      if (X.pinch && X.ptrs.size >= 2) {
        // the art point under the first midpoint stays under the fingers
        const [a, b] = [...X.ptrs.values()], P0 = X.pinch, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const s0 = clamp(P0.cam.s, 1, sMax(R)), vw0 = 1 / s0;
        const u = clamp(P0.cam.x - vw0 / 2, 0, 1 - vw0) + ((P0.mx - R.x) / R.w) * vw0, v = clamp(P0.cam.y - vw0 / 2, 0, 1 - vw0) + ((P0.my - R.y) / R.h) * vw0;
        const s1 = clamp((s0 * d) / P0.d, 1, sMax(R)), vw = 1 / s1;
        X.cam = { s: s1, x: u - ((mx - R.x) / R.w) * vw + vw / 2, y: v - ((my - R.y) / R.h) * vw + vw / 2 };
        xFix(R); xReq();
        return;
      }
      const D = X.drag;
      if (!D) return;
      const dx = p.x - D.x, dy = p.y - D.y, vw = 1 / clamp(D.cam.s, 1, sMax(R)), t = performance.now(), dt = Math.max(1, t - D.lt);
      D.moved = Math.max(D.moved, Math.hypot(dx, dy));
      X.cam = { s: D.cam.s, x: D.cam.x - (dx / R.w) * vw, y: D.cam.y - (dy / R.h) * vw };
      X.vx = 0.7 * X.vx + 0.3 * ((-(p.x - D.lx) / R.w) * vw / dt);
      X.vy = 0.7 * X.vy + 0.3 * ((-(p.y - D.ly) / R.h) * vw / dt);
      D.lx = p.x; D.ly = p.y; D.lt = t;
      xFix(R); xReq();
    }
    function xUp(e) {
      if (!X.ptrs.has(e.pointerId)) return;
      X.ptrs.delete(e.pointerId);
      if (X.pinch) {
        if (X.ptrs.size < 2) {
          X.pinch = null;
          const rest = [...X.ptrs.values()][0], t = performance.now();
          X.drag = rest ? { x: rest.x, y: rest.y, cam: Object.assign({}, X.cam), t, moved: 99, lx: rest.x, ly: rest.y, lt: t } : null; // (never a tap)
        }
        return;
      }
      const D = X.drag;
      X.drag = null;
      if (!D) return;
      const p = xPos(e);
      if (D.moved < 8 && performance.now() - D.t < 500) { xTap(p.x, p.y); return; }
      if (!reducedMotion() && Math.hypot(X.vx, X.vy) > 1e-5) xGlide(); // a flick: the picture glides on a little
    }
    function xGlide() {
      let t0 = performance.now();
      const step = (t) => {
        X.glide = 0;
        if (!X.open || X.drag || X.pinch) return;
        const dt = Math.min(50, t - t0), R = xRect();
        t0 = t;
        X.cam.x += X.vx * dt; X.cam.y += X.vy * dt;
        const f = Math.pow(0.9, dt / 16);
        X.vx *= f; X.vy *= f;
        if (R) xFix(R);
        xReq();
        if (Math.hypot(X.vx, X.vy) > 2e-6) X.glide = requestAnimationFrame(step);
      };
      X.glide = requestAnimationFrame(step);
    }
    function xTap(x, y) {
      const t = performance.now(), last = X.lastTap;
      if (last && t - last.t < 320 && Math.hypot(x - last.x, y - last.y) < 30) { clearTimeout(X.tapT); X.lastTap = null; xZoomAt(x, y, 2.5); return; }
      X.lastTap = { t, x, y };
      clearTimeout(X.tapT);
      X.tapT = setTimeout(() => { X.lastTap = null; const c = xCellAt(x, y); if (c >= 0) xCard(c); else xCardClose(); }, 260);
    }
    function xKey(e) {
      const R = xRect();
      if (!R) return;
      const d = 0.15 / X.cam.s, mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      if (mv) { X.cam.x += mv[0]; X.cam.y += mv[1]; xFix(R); xReq(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') { xZoomAt(R.W / 2, R.H / 2, 1.6); e.preventDefault(); }
      else if (e.key === '-') { xZoomAt(R.W / 2, R.H / 2, 1 / 1.6); e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') { const c = xCellAt(R.W / 2, R.H / 2); if (c >= 0) { xCard(c); e.preventDefault(); } }
    }
    function xWire() {
      if (X.wired) return;
      X.wired = true;
      const cv = xCanvas(), on = (id, f) => { const el = byId(id); if (el) el.addEventListener('click', f); };
      on('mzXClose', () => xClose(true));
      on('mzXIn', () => { const R = xRect(); if (R) xZoomAt(R.W / 2, R.H / 2, 2); });
      on('mzXOut', () => { const R = xRect(); if (R) xZoomAt(R.W / 2, R.H / 2, 0.5); });
      on('mzXAll', () => { X.hl = X.hl && X.hl === X.cardId ? null : X.cardId || null; byId('mzXAll').setAttribute('aria-pressed', String(!!X.hl)); xReq(); });
      on('mzXHide', () => (ctx.act ? ctx.act(byId('mzXHide'), xHide) : xHide()));
      on('mzXCardX', () => xCardClose());
      cv.addEventListener('pointerdown', xDown);
      cv.addEventListener('pointermove', xMove);
      cv.addEventListener('pointerup', xUp);
      cv.addEventListener('pointercancel', xUp);
      cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = xPos(e); xZoomAt(p.x, p.y, Math.exp(-clamp(e.deltaY, -300, 300) * 0.0025)); }, { passive: false });
      cv.addEventListener('keydown', xKey);
      root.addEventListener('resize', () => { if (X.open) xReq(); });
    }
    // the photo's card: its picture, the guest's name, caption and time (1 or 2 reads, once a photo), Show all copies, Hide
    async function cardInfo(code, id) {
      if (X.info.has(id)) return X.info.get(id);
      const k = ESM.kindOfId(id), es = E();
      const info = { kind: k.kind, seat: k.seat, name: '', cap: '', at: 0 };
      if (k.kind === 'f') {
        const [g] = await es.fs.batchGet([`events/${code}/guests/${k.seat}`], { mask: ['nm', 'at'], auth: true });
        if (g) { info.name = String(g.nm || ''); info.at = +g.at || 0; }
      } else {
        const [m] = await es.media.get(code, [id], { select: ['cp', 'at', 's'], auth: true });
        if (m) { info.cap = String(m.cp || ''); info.at = +m.at || 0; if (Number.isInteger(m.s)) info.seat = m.s; }
        if (k.kind === 'g' && info.seat != null) {
          const [g] = await es.fs.batchGet([`events/${code}/guests/${info.seat}`], { mask: ['nm'], auth: true }).catch(() => [null]);
          if (g) info.name = String(g.nm || '');
        }
      }
      X.info.set(id, info);
      return info;
    }
    async function xCard(c) {
      const L = curL();
      const v = L ? L.cells[c] : ESM.EMPTY;
      if (!L || v === ESM.EMPTY || (v >> 2) >= L.idl.length) { xCardClose(); return; }
      const id = L.idl[v >> 2], code = M.code, card = byId('mzXCard');
      // a source the wall and the exports do not show has no card either (as an empty cell)
      if (xStatus(id) === undefined && lvl() < 2) await xCheck(code, [id]);
      if (code !== M.code || !X.open) return;
      if (xStatus(id) !== 1) { xCardClose(); return; }
      X.sel = c; X.cardId = id; xReq();
      if (!card) return;
      card.hidden = false;
      for (const k of ['mzXName', 'mzXCap', 'mzXWhen']) byId(k).textContent = '';
      show(byId('mzXHide'), cohost());
      byId('mzXAll').setAttribute('aria-pressed', String(X.hl === id));
      const img = byId('mzXImg');
      if (X.cardUrl) { URL.revokeObjectURL(X.cardUrl); X.cardUrl = ''; }
      img.removeAttribute('src'); img.hidden = true;
      let b = await tileBytes(code, id);
      if (!b && lvl() < 3) b = (await fetchTiles(code, [id]).catch(() => new Map())).get(id) || null;
      if (X.cardId !== id || code !== M.code) return;
      if (b) { X.cardUrl = URL.createObjectURL(new Blob([b], { type: typeOf(b) })); img.src = X.cardUrl; img.hidden = false; }
      const info = await cardInfo(code, id).catch(() => null);
      if (X.cardId !== id || !info) return;
      // the guest's own words: never translated (data-no-i18n); a starter's label is ours
      byId('mzXName').textContent = info.kind === 's' ? Tt('Starter photo') : info.name;
      byId('mzXCap').textContent = info.cap;
      byId('mzXWhen').textContent = info.at ? (ctx.fmtTime ? ctx.fmtTime(info.at) : new Date(info.at).toLocaleTimeString()) : '';
    }
    function xCardClose() {
      const card = byId('mzXCard');
      if (card) card.hidden = true;
      X.cardId = ''; X.sel = -1;
      if (X.cardUrl) { URL.revokeObjectURL(X.cardUrl); X.cardUrl = ''; }
      const img = byId('mzXImg'); if (img) img.removeAttribute('src');
      xReq();
    }
    // Hide (Q17): the moderators' st 2. The leader takes it out of the picture; the Photos tab can show it again.
    async function xHide() {
      const id = X.cardId, code = M.code;
      if (!id) return;
      if (ctx.ask && !(await ctx.ask('Hide this photo?', 'It leaves the picture and the big screen. You can show it again from the Photos tab.', 'Hide'))) return;
      const k = ESM.kindOfId(id), item = k.kind === 'f' ? { coll: 'guests', id: String(k.seat), st: 2 } : { coll: 'media', id, st: 2 };
      await E().media.decide(code, [item]);
      if (M.src) M.src.mark({ media: item.coll === 'media', guests: item.coll === 'guests' });
      if (ctx.toast) ctx.toast('Hidden ✓');
      if (X.hl === id) X.hl = null;
      X.gone.add(id); X.ok.delete(id); xDrop(id); // (not drawn again while the layout still holds it)
      xCardClose();
    }
    function xOpen() {
      if (!isMz() || !lib() || !dims() || !xCanvas()) return false;
      xWire();
      if (!X.open) X.ret = document.activeElement;
      X.open = true; X.cam = { x: 0.5, y: 0.5, s: 1 }; X.hl = null; X.sel = -1;
      byId('mzX').hidden = false;
      byId('mzXCard').hidden = true;
      document.documentElement.classList.add('eh-noscroll');
      if (!M.tg) loadTarget();
      if (!M.L) peek(true);
      xReq();
      setTimeout(() => { try { xCanvas().focus({ preventScroll: true }); } catch (e) { /* fine */ } }, 30);
      return true;
    }
    // Back and Escape: the photo's card first, then the view. all: both at once. → whether anything was open
    function xClose(all) {
      if (!X.open) return false;
      const card = byId('mzXCard');
      if (!all && card && !card.hidden) { xCardClose(); return true; }
      X.open = false;
      xCardClose();
      clearTimeout(X.tapT); cancelAnimationFrame(X.raf); cancelAnimationFrame(X.glide);
      Object.assign(X, { raf: 0, glide: 0, pinch: null, drag: null, hl: null, lastTap: null, want: null });
      X.ptrs.clear();
      const box = byId('mzX'); if (box) box.hidden = true;
      document.documentElement.classList.remove('eh-noscroll');
      for (const t of X.tiles.values()) if (t.img && t.img.close) t.img.close();
      X.tiles.clear(); X.info.clear();
      X.ok.clear(); X.gone.clear(); X.rep = null; // (statuses can change: read again the next time)
      const cv = xCanvas(); if (cv) { cv.width = 1; cv.height = 1; }
      const r = X.ret; X.ret = null;
      if (r && r.focus && document.contains(r)) { try { r.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
      return true;
    }

    function state() {
      const ls = M.lead ? M.lead.state() : null, card = byId('mzXCard');
      return {
        on: isMz(), lib: lib(), leadLib: leadLib(), code: M.code, k: M.k || null, meta: Object.assign({}, M.meta),
        s: M.L ? M.L.s : null, x: M.L ? M.L.x : null, ids: M.L ? M.L.idl.length : 0, stats: M.stats ? Object.assign({}, M.stats) : null,
        lead: !!M.lead, leader: !!(ls && ls.lead), leadState: ls, lk: M.lk === undefined ? null : M.lk, lkMine: M.lkMine, freeSince: M.freeSince,
        oldWall: M.oldWall, status: statusText(), band: bandText(), target: !!M.tg, noTarget: M.noTg, pending: M.pending,
        peeks: M.peeks, layoutReads: M.layoutReads, feed: M.src ? M.src.state() : null,
        explore: { open: X.open, cam: Object.assign({}, X.cam), tiles: [...X.tiles.values()].filter((t) => t.img).length, drawn: X.drawn, fetches: X.fetches, sel: X.sel, hl: X.hl, card: !!card && !card.hidden ? X.cardId : '',
          pics: [...X.tiles].filter((e) => e[1].img).map((e) => e[0]).sort(), gone: [...X.gone].sort(), checks: X.checks },
        yieldTo: M.yieldTo, yieldAt: M.yieldAt, pkLive: M.pkLive, pk: M.pk ? Object.assign({}, M.pk) : null, ledU: M.ledU,
      };
    }

    return {
      sync, render, paint, tick, peek, bell, state,
      stop: () => reset(''),
      stopLead,
      // Settings saved on this phone (mz/k written): this console's leader reads it now, not at its next 10 s read
      settings() { if (M.lead) { try { M.lead.poke(); } catch (e) { /* stopped */ } } },
      explore: xOpen,
      closeExplore: (all) => xClose(!!all),
      // the layout this page holds and whether it is the newest it knows of (an export may reuse a fresh one)
      layout: () => { if (M.code === S.code) evSync(); const L = curL(); return L && M.code === S.code && L.s === M.meta.s && Date.now() - M.peekAt < 15e3 ? { ids: L.ids, a: L.a } : null; },
      mz: () => { if (M.code === S.code) evSync(); return (M.code === S.code && M.k) || (S.ev && mzInt(S.ev.mz) ? S.ev.mz : 0); },
      tune: liveTune,
      // tests: a cell's centre in the explore canvas (CSS px), or null when it is off screen
      _cellPoint(c) {
        const R = xRect();
        if (!R) return null;
        const V = xWin(R), x = R.x + ((((c % R.cols) + 0.5) / R.cols - V.x0) / V.vw) * R.w, y = R.y + (((Math.floor(c / R.cols) + 0.5) / R.rows - V.y0) / V.vw) * R.h;
        return x >= 0 && y >= 0 && x <= R.W && y <= R.H ? { x, y } : null;
      },
    };
  }

  root.ESMHost = Object.freeze({
    live, purge, tune: liveTune,
    ART, mountPic, fromTarget, drawArt,
    build: (pic, key, portrait) => buildFrom(pic, key, portrait),
    check: (pic, key, portrait) => { const c = checkOf(pic, key, portrait); return c ? { spread: c.spread, white: c.white, faint: c.faint } : null; },
    state: () => (PIC ? PIC.state() : null),
    // the saved picture deleted, also before this page has mounted the picture step (a new wizard, the wizard left)
    forgetPic: () => (PIC ? PIC.forget() : root.ES && root.ES.idb ? Promise.resolve(root.ES.idb.del('blobs', SAVE_KEY)).catch(() => {}) : Promise.resolve()),
  });
})(typeof window !== 'undefined' ? window : globalThis);
