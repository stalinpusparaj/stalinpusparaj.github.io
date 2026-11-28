/* Event Sky Love Book: window.EBook (event-book.js). The book the Love Book video (event-export.js, style 'lovebook')
 * and the big screen's Love Book mode (event-wall.js) both draw: a red and gold cover, then one cream page per wish —
 * "Reason #N", the guest's selfie in a gold ring, their words, their name — turning over at the spine.
 *
 *   EBook.frame(g, w, h, {box?, cur, next?, turn 0..1, alpha?, who, count})  one moment of the book
 *       cur / next: 'cover' or {n, item: {bmp, nm, wi}}; turn: how far `cur` has turned over to show `next`
 *   EBook.timeline(g, w, h, t, {pages, from, page, who, coverAt})            the video's book over time
 */
(() => {
  'use strict';
  const tr = (s) => { try { return (window.LUTSLang && LUTSLang.t && LUTSLang.t(s)) || s; } catch (e) { return s; } };
  const fill = (tpl, ...v) => String(tpl).replace(/\{(\d)\}/g, (m, i) => (v[+i] != null ? String(v[+i]) : ''));
  function wrapLines(g, text, maxW) {
    const words = String(text || '').split(/\s+/), lines = [];
    let line = '';
    for (const wd of words) { const t2 = line ? `${line} ${wd}` : wd; if (g.measureText(t2).width > maxW && line) { lines.push(line); line = wd; } else line = t2; }
    if (line) lines.push(line);
    return lines;
  }
  function paper(g, x, y, w, h, k) {
    const pg = g.createLinearGradient(x, 0, x + w, 0);
    pg.addColorStop(0, '#efe2c8'); pg.addColorStop(0.08, '#fbf3e2'); pg.addColorStop(0.92, '#fbf3e2'); pg.addColorStop(1, '#ecdcbf');
    g.fillStyle = pg; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(176,132,60,0.8)'; g.lineWidth = Math.max(1, k * 0.004); g.strokeRect(x + k * 0.025, y + k * 0.025, w - k * 0.05, h - k * 0.05);
  }
  // The free book's last page: how many more reasons are waiting, their writers' names veiled, and how to see them.
  function lockedPage(g, x, y, w, h, item, k) {
    paper(g, x, y, w, h, k);
    g.save(); g.textAlign = 'center'; const cx = x + w / 2;
    g.fillStyle = '#a8742a'; g.font = `700 ${Math.round(Math.min(k * 0.12, w * 0.2))}px "EM Cinzel", Cinzel, Georgia, serif`;
    g.fillText(`+${item.left}`, cx, y + h * 0.3);
    g.fillStyle = '#5a2330'; g.font = `italic 600 ${Math.round(Math.min(k * 0.05, w * 0.07))}px Georgia, serif`;
    wrapLines(g, fill(tr('+{0} more reasons waiting'), item.left).replace(/^\+\d+\s*/, ''), w * 0.8).forEach((l, i) => g.fillText(l, cx, y + h * 0.4 + i * k * 0.06));
    g.save(); try { g.filter = 'blur(6px)'; } catch (e) { /* no blur */ } g.globalAlpha = 0.6; g.fillStyle = '#8a5a2a';
    g.font = `600 ${Math.round(Math.min(k * 0.045, w * 0.06))}px Georgia, serif`;
    (item.names || []).forEach((nm, i) => g.fillText(`— ${nm}`, cx, y + h * 0.56 + i * k * 0.055));
    g.restore();
    g.fillStyle = '#7a0f22'; g.font = `700 ${Math.round(Math.min(k * 0.04, w * 0.055))}px Georgia, serif`;
    wrapLines(g, `🔒 ${tr('Unlock the full Love Book')}`, w * 0.8).forEach((l, i) => g.fillText(l, cx, y + h * 0.86 + i * k * 0.05));
    g.restore();
  }
  function page(g, x, y, w, h, n, item, k) {
    if (item && item.locked) return lockedPage(g, x, y, w, h, item, k);
    paper(g, x, y, w, h, k);
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const pad = k * 0.07, cx = x + w / 2, r = Math.min(w * 0.3, h * 0.17);
    g.fillStyle = '#5a2330'; let fs = Math.round(Math.min(k * 0.064, w * 0.085));
    let lines = [];
    for (; fs > k * 0.022; fs -= 2) { g.font = `italic 600 ${fs}px Georgia, "Times New Roman", serif`; lines = wrapLines(g, `“${item.wi || ''}”`, w - pad * 2); if (lines.length <= 4) break; }
    const block = k * 0.05 + r * 2 + k * 0.08 + lines.length * fs * 1.25 + k * 0.05, top = y + Math.max(pad, (h - block) / 2);
    g.fillStyle = '#a8742a'; g.font = `700 ${Math.round(Math.min(k * 0.04, w * 0.055))}px "EM Cinzel", Cinzel, Georgia, serif`;
    g.fillText(fill(tr('Reason #{0}'), n), cx, top + k * 0.03);
    const py = top + k * 0.07 + r;
    if (item.bmp) {
      g.save(); g.beginPath(); g.arc(cx, py, r, 0, Math.PI * 2); g.clip();
      const bw = item.bmp.width, bh = item.bmp.height, s2 = Math.max((2 * r) / bw, (2 * r) / bh);
      g.drawImage(item.bmp, cx - (bw * s2) / 2, py - (bh * s2) / 2, bw * s2, bh * s2); g.restore();
    } else { g.fillStyle = '#e9d6b4'; g.beginPath(); g.arc(cx, py, r, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#c99a3c'; g.lineWidth = k * 0.008; g.beginPath(); g.arc(cx, py, r, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#5a2330'; g.font = `italic 600 ${fs}px Georgia, "Times New Roman", serif`;
    let ty = py + r + k * 0.09;
    for (const l of lines.slice(0, 5)) { g.fillText(l, cx, ty); ty += fs * 1.25; }
    g.fillStyle = '#8a5a2a'; g.font = `600 ${Math.round(Math.min(k * 0.036, w * 0.05))}px Georgia, serif`;
    g.fillText(`— ${item.nm || ''}`, cx, ty + k * 0.02);
    if (ty + k * 0.06 < y + h - pad * 0.9) { g.fillStyle = '#d4566e'; g.font = `${Math.round(k * 0.035)}px serif`; g.fillText('❤', cx, y + h - pad * 0.6); }
    g.restore();
  }
  function cover(g, x, y, w, h, k, who, count) {
    const cg = g.createLinearGradient(x, y, x + w, y + h); cg.addColorStop(0, '#7a0f22'); cg.addColorStop(1, '#3e0611');
    g.fillStyle = cg; g.fillRect(x, y, w, h);
    g.strokeStyle = '#d9b25b'; g.lineWidth = k * 0.006; g.strokeRect(x + k * 0.03, y + k * 0.03, w - k * 0.06, h - k * 0.06);
    g.save(); g.textAlign = 'center'; g.fillStyle = '#f5d78a';
    g.font = `700 ${Math.round(Math.min(k * 0.05, w * 0.07))}px "EM Cinzel", Cinzel, Georgia, serif`;
    wrapLines(g, fill(tr('{0} reasons we love you'), count), w * 0.8).forEach((l, i) => g.fillText(l, x + w / 2, y + h * 0.4 + i * k * 0.065));
    g.font = `italic ${Math.round(Math.min(k * 0.042, w * 0.06))}px Georgia, serif`; g.fillText(who || '', x + w / 2, y + h * 0.62);
    g.font = `${Math.round(k * 0.06)}px serif`; g.fillText('❤', x + w / 2, y + h * 0.78);
    g.restore();
  }
  // The page box: centred, a book's proportions (3:4), as large as fits `box` (default: most of the frame).
  function boxFor(w, h, box) {
    const b = box || (w > h ? { x: w * 0.29, y: h * 0.09, w: w * 0.42, h: h * 0.82 } : { x: w * 0.09, y: h * 0.2, w: w * 0.82, h: h * 0.66 });
    let bw = b.w, bh = bw * 4 / 3;
    if (bh > b.h) { bh = b.h; bw = bh * 3 / 4; }
    return { x: b.x + (b.w - bw) / 2, y: b.y + (b.h - bh) / 2, w: bw, h: bh };
  }
  // On a wide box: an open book, two pages. Left: "Reason #N" and the selfie; right: the words and the name.
  function leftPage(g, x, y, w, h, n, item) {
    paper(g, x, y, w, h, h * 0.8);
    const k = h * 0.8, cx = x + w / 2, r = Math.min(w * 0.36, h * 0.28), cy = y + h * 0.54;
    g.save(); g.textAlign = 'center'; g.fillStyle = '#a8742a'; g.font = `700 ${Math.round(k * 0.07)}px "EM Cinzel", Cinzel, Georgia, serif`;
    g.fillText(fill(tr('Reason #{0}'), n), cx, y + h * 0.17);
    if (item.bmp) {
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      const bw = item.bmp.width, bh = item.bmp.height, s2 = Math.max((2 * r) / bw, (2 * r) / bh);
      g.drawImage(item.bmp, cx - (bw * s2) / 2, cy - (bh * s2) / 2, bw * s2, bh * s2); g.restore();
    } else { g.fillStyle = '#e9d6b4'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#c99a3c'; g.lineWidth = k * 0.012; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  function rightPage(g, x, y, w, h, item) {
    paper(g, x, y, w, h, h * 0.8);
    const k = h * 0.8, pad = w * 0.1, cx = x + w / 2;
    g.save(); g.textAlign = 'center'; g.fillStyle = '#5a2330';
    let fs = Math.round(k * 0.1), lines = [];
    for (; fs > k * 0.04; fs -= 2) { g.font = `italic 600 ${fs}px Georgia, "Times New Roman", serif`; lines = wrapLines(g, `“${item.wi || ''}”`, w - pad * 2); if (lines.length * fs * 1.3 < h * 0.55 && lines.length <= 5) break; }
    let ty = y + h / 2 - (lines.length * fs * 1.3) / 2 + fs * 0.6;
    for (const l of lines) { g.fillText(l, cx, ty); ty += fs * 1.3; }
    g.fillStyle = '#8a5a2a'; g.font = `600 ${Math.round(k * 0.06)}px Georgia, serif`; g.fillText(`— ${item.nm || ''}`, cx, ty + k * 0.03);
    g.fillStyle = '#d4566e'; g.font = `${Math.round(k * 0.06)}px serif`; g.fillText('❤', cx, y + h - h * 0.07);
    g.restore();
  }
  function spread(g, w, h, o, b0) {
    const sw = Math.min(b0.w, b0.h * 1.5), sh = sw / 1.5, x = b0.x + (b0.w - sw) / 2, y = b0.y + (b0.h - sh) / 2, pw = sw / 2, mid = x + pw;
    const L = (side) => () => { if (side === 'cover' || !side) return; leftPage(g, x, y, pw, sh, side.n, side.item); };
    const R = (side) => () => (side === 'cover' ? cover(g, mid, y, pw, sh, sh * 0.8, o.who, o.count) : side ? rightPage(g, mid, y, pw, sh, side.item) : paper(g, mid, y, pw, sh, sh * 0.8));
    const hinge = (fn, s2) => { g.save(); g.translate(mid, 0); g.scale(Math.max(0.001, s2), 1); g.translate(-mid, 0); fn(); g.restore(); };
    g.save(); g.globalAlpha = o.alpha == null ? 1 : Math.max(0, Math.min(1, o.alpha));
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect((o.cur === 'cover' && !o.next ? mid : x) + sh * 0.02, y + sh * 0.025, o.cur === 'cover' && !o.next ? pw : sw, sh);
    const p = Math.max(0, Math.min(1, o.turn || 0));
    if (!o.next || p <= 0) { L(o.cur)(); R(o.cur)(); }
    else {
      R(o.next)();
      if (p < 0.5) { L(o.cur)(); hinge(R(o.cur), Math.cos(Math.PI * p)); }
      else { L(o.cur)(); hingeLeft(); }
    }
    function hingeLeft() { // the turning page lands on the left: the next left page, growing from the spine
      const s2 = -Math.cos(Math.PI * p);
      g.save(); g.translate(mid, 0); g.scale(Math.max(0.001, s2), 1); g.translate(-mid, 0); if (o.next === 'cover' || !o.next) paper(g, x, y, pw, sh, sh * 0.8); else L(o.next)(); g.restore();
    }
    g.fillStyle = 'rgba(0,0,0,0.25)'; if (!(o.cur === 'cover' && !o.next)) g.fillRect(mid - 1, y, 2, sh); // the spine
    g.restore();
    return { x, y, w: sw, h: sh };
  }
  function frame(g, w, h, o) {
    if (o.box && o.box.w > o.box.h * 1.2) return spread(g, w, h, o, o.box);
    const k = Math.min(w, h), b = boxFor(w, h, o.box), { x, y } = b, bw = b.w, bh = b.h;
    const draw = (side) => () => (side === 'cover' ? cover(g, x, y, bw, bh, k, o.who, o.count) : side ? page(g, x, y, bw, bh, side.n, side.item, k) : paper(g, x, y, bw, bh, k));
    g.save(); g.globalAlpha = o.alpha == null ? 1 : Math.max(0, Math.min(1, o.alpha));
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + k * 0.015, y + k * 0.02, bw, bh); // its shadow
    const p = Math.max(0, Math.min(1, o.turn || 0));
    if (!o.next || p <= 0) draw(o.cur)();
    else {
      draw(o.next)();
      const c = Math.cos(Math.PI * p); // the turning page, hinged at the spine (its left edge)
      g.save(); g.translate(x, 0); g.scale(Math.max(0.001, Math.abs(c)), 1); g.translate(-x, 0);
      (c >= 0 ? draw(o.cur) : draw(null))();
      const sh = g.createLinearGradient(x, 0, x + bw, 0); sh.addColorStop(0, `rgba(0,0,0,${0.35 * (1 - Math.abs(c))})`); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(x, y, bw, bh);
      g.restore();
    }
    g.restore();
    return b;
  }
  function timeline(g, w, h, t, o) {
    const n = o.pages.length, end = o.from + n * o.page;
    if (!n || t < o.coverAt || t > end + 900) return;
    const alpha = Math.min(1, (t - o.coverAt) / 500, (end + 900 - t) / 500), at = (i) => ({ n: i + 1, item: o.pages[i] });
    const base = { who: o.who, count: o.count || n, alpha };
    if (t < o.from - 700) return frame(g, w, h, Object.assign(base, { cur: 'cover' }));
    if (t < o.from) return frame(g, w, h, Object.assign(base, { cur: 'cover', next: at(0), turn: (t - (o.from - 700)) / 700 }));
    const i = Math.min(n - 1, Math.floor((t - o.from) / o.page)), into = t - o.from - i * o.page, TURN = 650;
    if (i + 1 < n && into > o.page - TURN) return frame(g, w, h, Object.assign(base, { cur: at(i), next: at(i + 1), turn: (into - (o.page - TURN)) / TURN }));
    return frame(g, w, h, Object.assign(base, { cur: at(i) }));
  }
  window.EBook = Object.freeze({ frame, timeline, boxFor });
})();
