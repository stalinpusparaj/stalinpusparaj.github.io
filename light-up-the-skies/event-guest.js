/* Event Sky guest page: window.EventGuest (event-guest.js), the script of event.html.
 * Build spec: research/event-sky-spec.md §3.5 (WP-D), with the flows and copy of §4.3–§4.10, §4.24 (flash safety) and
 * §4.25 (consent and deletion).
 *
 * What a guest can do here, without ever signing in:
 *  - join from the QR (event.html?e=CODE&l=xx) or by typing the code; before the event opens, see a countdown, fill in
 *    the form and be checked in automatically at the opening time (while the page stays open);
 *  - read the notice and give the two required ticks (plus the optional selfie-search tick), then check in with a name,
 *    a selfie, the function and a wish;
 *  - watch their status ("waiting", "about N s", "on the big screen") and their photos' chips;
 *  - send extra photos and one 15 s silent video within the plan's slots, with a caption and a mission or challenge tag;
 *    the disposable camera holds photos until the reveal; offline, everything waits on the phone and sends later;
 *  - see announcements and the timed challenge, open the challenge winner and report it;
 *  - vote in the host's opinion poll (live.po, ES.polls; reports/Polls design.md §3.10) and see its results;
 *  - leave a guestbook message (text, and a 60 s voice note on Shaadi), RSVP per function, open and save the gallery link;
 *  - delete everything they sent ("Delete my photos and check-in"), and pick the page language (luts:es-lang, never the
 *    game's luts:lang).
 *
 * Loading (no inline scripts under the CSP): event.html loads event-config.js, then this file, then i18n.js,
 * event-sky.js, event-media.js and event-mp4.js. When this file first runs it only sets the language hooks that i18n.js
 * reads (§5.2: LUTS_I18N_KEY, LUTS_I18N_DIR, LUTS_I18N_LANG from ?l=, and 'auto' as the default choice); the page
 * itself starts on DOMContentLoaded, when ES and EM exist.
 *
 * Network: the page load makes 0 Firestore requests and never signs in. It reads the RTDB settings mirror (pub), the
 * doorbell (b, through ES.bell.watch in 'guest' mode), live state and this seat's status (st/{n}). Firestore is used only
 * for writes (check-in, uploads, guestbook, RSVP, report, erase) and for the challenge winner, read by id when tapped.
 * Nothing here logs event codes.
 *
 * Photo mosaic events (reports/Photo mosaic events design.md §4.2, §4.3; Phase 1 build plan, P6): the page reads
 * es/{code}/mz/k (ES.mosaic.kind, the packed mz) in the same round as pub, and again whenever pub is read again. When it
 * is set: body.es-mz; photos only (no wishes, video, voice or guestbook); "Add your photos to the picture" with
 * "{0} of {1} photos left"; the consent line on the photo sheet (and in the notice when selfie tiles are on); a square
 * crop the guest drags (EM.image.prepare's crop, in the upright picture); a duplicate guard (a 3×3 ESM.describe of
 * the new square's thumbnail against this seat's photos and the same batch) that asks inline before sending; and the
 * "You're in the picture" card. Its cells come from one-off public GETs of mz/h/{seat} at +8, +20 and +45 s after the
 * selfie or a photo is approved (none at governor level 3), and the colour-block picture mz/tp only when the guest taps
 * "See it in the picture" (ESMV.blocks); "Find my photo" zooms to the home cell and shows the phone's own full copy.
 * Nothing is saved or shared from it (Phase 1). event-mosaic.js and event-mosaic-view.js are loaded only on a mosaic
 * event; without them (offline, a stale page) the card keeps its words and drops the picture and the duplicate guard.
 *
 * Test hooks: window.EventGuest = { state() → {screen, code, seat, queued, refused, status, pending, sheet, mz (the
 *   packed mz or null), mzCells (this seat's cells, home first), mzHome (or -1)},
 *   poke() (poll the doorbell now), refresh() (reload settings, live state and status) }.
 *
 * Device storage of its own (besides ES's luts:es-seat:<code>, IndexedDB queue/mine and luts:es-rsvp:<code>):
 *   localStorage 'luts:es-guest:<code>' = {me: selfie preview (data URL), fn, book: [{s: slot, tx, v, at}] (every
 *   guestbook message this phone sent; an older page kept one as {tx, v, at}, read as slot 0), join: a check-in
 *   waiting for the opening time or a connection, mzh: the last mz/h/{seat} read}. It is cleared by "Delete my photos
 *   and check-in" and when the event has ended.
 *   IndexedDB (ES.idb, store blobs) '<code>/mzg/<slot>' = {b: the square photo as sent (JPEG), d: its 27-byte
 *   descriptor, at}: a mosaic guest's own full copies, for "Find my photo" and the duplicate guard. Cleared with the
 *   rest (erase, the event's end).
 *
 * STRINGS:
 * Join in the Light Up the Skies app
 * Get the free app to check in, send your wishes and see yourself on the big screen. It opens this event as soon as it installs.
 * Open the app
 * Continue in the browser
 * More ideas
 * Wish #{0}
 * Saving…
 * Wishes saved
 * Could not save these wishes. Try again.
 * Ideas for
 * Language
 * Phone language
 * Loading…
 * No connection. Trying again…
 * This page did not load properly. Reload to try again.
 * Enter the event code
 * It's the 6 letters and numbers under the QR code.
 * Join
 * We couldn't find this event. Check the code on the card.
 * Check-in opens in {0}
 * Check-in opens on {0}
 * Fill in your name now and we'll check you in when it opens. Keep this page open.
 * You're all set. We'll check you in at {0}. Keep this page open.
 * We'll check you in when it opens. Keep this page open.
 * Ready ✓ Sends at {0}
 * Ready ✓
 * Check-in has closed.
 * Ask the hosts for the gallery link.
 * This event has ended. Photos were kept until {0}.
 * Your name
 * Your selfie
 * Tap to take a selfie
 * Preparing photo…
 * Tap to retake
 * That photo did not open. Try again.
 * Which function are you at?
 * Say something nice (optional)
 * Before you share a photo
 * Light up the sky
 * Sending…
 * The event is full.
 * Check-in is busy. Trying again…
 * Could not check you in. Try again.
 * Please write your name.
 * Add a selfie first.
 * Tick both boxes to continue.
 * You're in!
 * Waiting for the hosts to check your photo
 * You'll light up the sky in about {0} s
 * You're on the big screen! Look up.
 * The hosts didn't show this photo.
 * Saved on this phone. It sends as soon as you're back online — keep this page open.
 * Photos are kept until {0}.
 * My photos
 * Waiting
 * On screen
 * Not shown
 * Developing
 * Not sent
 * Remove
 * Remove it and try again.
 * Video
 * Add photos
 * Take a photo
 * {0} photos left
 * 1 photo left
 * No photos left. Thank you for sharing!
 * Add a caption (optional)
 * For a mission?
 * No mission
 * Send
 * Cancel
 * Close
 * Add a 15-second video
 * Pick up to 15 seconds
 * Preparing video… {0}%
 * Sent with its sound. The big screen plays videos without sound.
 * This video was sent without sound.
 * This video flashes a lot, so it will play dimmed on the screen.
 * Video slots for this event are full.
 * That video did not open. Try again.
 * That video is too big
 * Videos can't be prepared on this phone.
 * Uploads have closed for this event.
 * Uploads open when the event opens
 * Disposable camera
 * {0} shots left
 * 1 shot left
 * Developing… your photos appear at {0}
 * Revealed! See all the photos
 * Photo missions
 * Take this one
 * Done ✓
 * Photo challenge: {0}
 * {0} left
 * Join the challenge
 * The challenge is over — look at the screen!
 * Winner!
 * This photo is no longer available.
 * Report this photo
 * It's me and I want it removed
 * It's rude or unkind
 * It shows a child who shouldn't be shown
 * Something else
 * Thanks — the hosts will check it.
 * Could not send. Try again.
 * Photos from the evening
 * Save the gallery link
 * Gallery link
 * Link copied
 * Leave a message for {0}
 * Write a message (up to 500 letters)
 * Record a voice message (up to 60 s)
 * Record
 * Stop
 * Play
 * Redo
 * Only the hosts can read and hear this.
 * Send message
 * Write your message first.
 * Message sent ✓
 * Edit your message
 * Add another message ({0} left)
 * No more messages for this event
 * Allow the microphone to record a voice message.
 * Voice messages don't work on this phone.
 * Nothing was recorded. Try again.
 * Messages can be changed until a day after the event
 * Voice messages are not on for this event
 * That voice message is too long
 * RSVP
 * Will you come?
 * How many people for each function?
 * Fewer people
 * More people
 * Phone (optional, for the hosts only)
 * Food preference (optional)
 * Note for the hosts (optional)
 * Send RSVP
 * Thank you! You can change this until {0}.
 * RSVP has closed
 * Check the phone number
 * Could not change your RSVP
 * Could not send your RSVP. Try again.
 * Delete my photos and check-in
 * This removes your selfie, name, wish and every photo and video you sent, from the screen and the gallery. It can't be undone.
 * Delete
 * Deleted. Thank you for coming!
 * Could not delete everything. Ask the hosts.
 * No connection. Try again.
 * Something went wrong. Try again.
 * Get it on Google Play
 * Opinion poll · anonymous
 * Vote
 * Check in to vote
 * Only checked-in guests can vote
 * Counting your vote…
 * Busy, tap Vote again
 * You already voted
 * The poll closed before your vote was sent
 * Thanks, your vote is in. Other guests can't see how you voted.
 * {0} votes so far
 * 1 vote so far
 * {0} votes
 * 1 vote
 * Results when the poll closes
 * Counting the final result…
 * The host will share the result
 * Results on the big screen
 * Live results need the big screen or the host's console open
 * Poll closed
 * Your vote
 * Add your photos to the picture
 * {0} of {1} photos left
 * Your photo becomes a tile in this event's photo mosaic, shown on the big screen and in the host's videos.
 * Drag to choose the square
 * Looks like the same photo. Send it anyway?
 * Send anyway
 * Leave it out
 * You're in the picture
 * Finding your place in the picture…
 * Your photo is in 1 place
 * Your photo is in {0} places
 * Your photos are in {0} places
 * Look near the top left of the big screen.
 * Look near the top of the big screen.
 * Look near the top right of the big screen.
 * Look near the left side of the big screen.
 * Look near the middle of the big screen.
 * Look near the right side of the big screen.
 * Look near the bottom left of the big screen.
 * Look near the bottom of the big screen.
 * Look near the bottom right of the big screen.
 * See it in the picture
 * Find my photo
 * Show the whole picture
 */
(function () {
  'use strict';

  // ============================================================ phase 1: before i18n.js (the §5.2 language hooks) ===
  const LANG_KEY = 'luts:es-lang';
  const LANG_CODES = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'kn', 'ml', 'pa'];
  const params = new URLSearchParams(location.search);
  window.LUTS_I18N_KEY = LANG_KEY;
  window.LUTS_I18N_DIR = 'i18n/event/';
  const urlLang = String(params.get('l') || '').toLowerCase();
  if (LANG_CODES.includes(urlLang)) window.LUTS_I18N_LANG = urlLang;
  // Nothing chosen yet: "Phone language" (the QR's ?l= language wins over the phone's), never the game's English default.
  try { if (!localStorage.getItem(LANG_KEY)) localStorage.setItem(LANG_KEY, 'auto'); } catch (e) { /* storage blocked */ }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else setTimeout(start, 0);

  function start() {
    try { if (appGate()) return; } catch (e) { /* the page itself, as before */ }
    try { main(); } catch (e) { fatal(); }
  }

  // Android guests join in the app: a scanned QR opens it when installed (the https link is a verified App Link, and the
  // intent below for browsers that did not hand it over), else Google Play, whose referrer carries the event code so the
  // app opens this event on its first launch (InstallReferrer). iPhone and computer guests keep the web page; so does
  // ?web=1 ("Continue in the browser"), for phones without Google Play.
  function appGate() {
    if (window.LUTSNative || !/Android/i.test(navigator.userAgent || '') || !/^https:$/.test(location.protocol)) return false;
    const q = new URLSearchParams(location.search), code = String(q.get('e') || '').trim().toUpperCase(), lang = String(q.get('l') || '');
    if (!/^[A-Z0-9]{5,8}$/.test(code) || q.get('web') === '1') return false;
    const id = (window.LUTS_EVENT && window.LUTS_EVENT.playId) || 'com.stalinpusparaj.lightuptheskies';
    const play = `https://play.google.com/store/apps/details?id=${id}&referrer=${encodeURIComponent(`utm_source=event_qr&utm_medium=web&utm_campaign=event_join&utm_content=${code.toLowerCase()}`)}`;
    const page = `event.html?e=${code}${/^[a-z]{2}$/.test(lang) ? `&l=${lang}` : ''}`;
    const intent = `intent://open?p=${encodeURIComponent(page)}#Intent;scheme=lightuptheskies;package=${id};S.browser_fallback_url=${encodeURIComponent(play)};end`;
    const T = (t) => { try { return window.LUTSLang && LUTSLang.t ? LUTSLang.t(t) : t; } catch (e) { return t; } };
    for (const el of document.body.children) if (el.tagName !== 'SCRIPT') el.hidden = true;
    const box = document.createElement('main'); box.id = 'appGate'; box.className = 'es-app-gate';
    box.style.cssText = 'max-width:30rem;margin:18vh auto 0;padding:0 1.25rem;text-align:center;display:flex;flex-direction:column;gap:1rem;align-items:center';
    const img = document.createElement('img'); img.src = 'assets/icons/icon-192.png'; img.alt = ''; img.width = 96; img.height = 96; img.style.borderRadius = '22px';
    img.onerror = () => img.remove();
    const h = document.createElement('h1'); h.textContent = T('Join in the Light Up the Skies app');
    const p = document.createElement('p'); p.textContent = T('Get the free app to check in, send your wishes and see yourself on the big screen. It opens this event as soon as it installs.');
    const go = document.createElement('a'); go.className = 'es-btn'; go.id = 'appGateGo'; go.href = intent; go.textContent = T('Open the app');
    const web = document.createElement('a'); web.id = 'appGateWeb'; web.href = `${page}&web=1`; web.textContent = T('Continue in the browser');
    web.style.cssText = 'font-size:.85rem;opacity:.7;margin-top:1.5rem';
    box.append(img, h, p, go, web); document.body.append(box);
    setTimeout(() => { try { location.href = intent; } catch (e) { /* the button stays */ } }, 400);
    return true;
  }
  function fatal() {
    const box = document.getElementById('scrLoading'), msg = document.getElementById('loadMsg');
    if (box && msg) { box.hidden = false; msg.textContent = 'This page did not load properly. Reload to try again.'; }
  }

  // ===================================================================================== phase 2: the page itself ===
  function main() {
    const ES = window.ES, EM = window.EM;
    if (!ES || !ES.guest) { fatal(); return; }
    const DAY = 864e5, MIN = 6e4;
    const LEAD = 10e3; // auto-approve, before any st/{n}: a wall shows an arrival about 8 s plus half a 4.5 s slot after it lands (§3.6)
    const OVER_SHOW = 10 * MIN; // how long "The challenge is over" stays up
    const $ = (id) => document.getElementById(id);
    const LANG = (window.LUTSLang && LUTSLang.lang) || 'en';
    const T = (s) => { try { return window.LUTSLang && LUTSLang.t ? LUTSLang.t(s) : s; } catch (e) { return s; } };
    // Host-typed text (missions, function names): translated only when it is one of our presets, word for word, and kept
    // away from the dictionary's patterns ("Sorry, {0}", "Wish {0} of {1}"), which would turn half of a sentence.
    const exact = (s) => { try { const d = window.LUTS_I18N; return d && Object.prototype.hasOwnProperty.call(d, s) && d[s] ? d[s] : s; } catch (e) { return s; } };
    const hostOpt = (txt, val) => { const o = new Option(exact(txt), val); o.setAttribute('data-no-i18n', ''); return o; };
    const fill = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (m, i) => (a[+i] === undefined ? m : String(a[+i])));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // English text into the DOM (i18n.js translates it as it lands); unchanged text is not rewritten.
    const text = (el, s) => { if (!el) return; s = s == null ? '' : String(s); if (el._en === s) return; el._en = s; el.textContent = s; };
    const hide = (el, h) => { if (el && el.hidden !== !!h) el.hidden = !!h; };
    const now = () => ES.clock.now();
    const session = () => (S.code ? ES.guest.session(S.code) : null);

    const S = {
      code: '', pub: null, live: {}, status: null, mine: [], queue: [], screen: 'loading', watch: null,
      selfie: null, selfieUrl: '', selfieGen: 0, noticeVersion: -1, pending: null, joinBusy: false, joinTries: 0, joinTimer: 0,
      sheet: null, opener: null, compose: null, composeGen: 0, rec: null, recTimer: 0, voice: null, bookEditing: false, bookSlot: 0,
      annClosed: new Set(), winnerId: '', winnerUrl: '', loadTries: 0, loadTimer: 0, mineSeq: 0, mineTimer: 0, ended: false,
      poll: null, pollTimer: 0, pollSig: '',
      // photo mosaic: the packed mz (null: not a mosaic), this seat's mz/h, when it was read, the approved set it was
      // read for, the pending one-off reads, the colour-block picture once tapped, the open view
      mz: null, mzH: '', mzAt: 0, mzOnes: null, mzTimers: [], mzTp: '', mzView: null, mzDesc: new Map(),
      sig: { mine: '', missions: '', fns: '', book: '' },
    };

    // ------------------------------------------------------------------------------------------- helpers ---
    function fmt(ms, opts) {
      const loc = `${LANG}-IN`, tz = S.pub && S.pub.tz;
      for (const o of [Object.assign({ timeZone: tz || undefined }, opts), opts]) {
        try { return new Intl.DateTimeFormat(loc, o).format(new Date(ms)); } catch (e) { /* bad zone or locale */ }
      }
      return new Date(ms).toLocaleString();
    }
    const fmtDate = (ms) => fmt(ms, { day: 'numeric', month: 'long', year: 'numeric' });
    const fmtTime = (ms) => fmt(ms, { hour: 'numeric', minute: '2-digit' });
    const fmtWhen = (ms) => fmt(ms, { weekday: 'short', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
    const fmtSoon = (ms) => (Math.abs(ms - now()) < 20 * 36e5 ? fmtTime(ms) : fmtWhen(ms));
    // A check-in waiting for the opening: said plainly, with the time it goes out (a greyed button alone read as a failure).
    // Only a clock time goes in {0} (the translations add their own time word after it); further ahead, or once the
    // opening has passed (a retry, a reload), the line has no time.
    const readyMsg = () => {
      const left = S.pub.o - now();
      return left > 0 && left < 20 * 36e5 ? fill("You're all set. We'll check you in at {0}. Keep this page open.", fmtTime(S.pub.o)) : "We'll check you in when it opens. Keep this page open.";
    };
    // The waiting line is kept up to date by updateJoin (the opening time can move); anything else written there ends it.
    function showReady() { S.readyShown = true; text($('joinMsg'), readyMsg()); }
    function dur(ms) {
      const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
      const p = (n) => String(n).padStart(2, '0');
      return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`;
    }
    function b64(u8) {
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return btoa(s);
    }
    function unb64(s) {
      const bin = atob(String(s || '')), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    }
    const jpegUrl = (u8) => URL.createObjectURL(new Blob([u8], { type: 'image/jpeg' }));
    // Fire-and-forget handlers never throw into the page: the guest sees a short message instead.
    function oops() { toast('Something went wrong. Try again.'); }
    const safe = (fn) => function (...a) {
      try { const r = fn.apply(this, a); if (r && typeof r.catch === 'function') r.catch(oops); return r; } catch (e) { oops(); return undefined; }
    };

    // Page-local data for this event (cleared on erase and at the end).
    const LOCAL = () => `luts:es-guest:${S.code}`;
    function local() { try { const v = JSON.parse(localStorage.getItem(LOCAL()) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
    function setLocal(patch) {
      const v = Object.assign(local(), patch);
      Object.keys(v).forEach((k) => { if (v[k] == null) delete v[k]; });
      try { if (Object.keys(v).length) localStorage.setItem(LOCAL(), JSON.stringify(v)); else localStorage.removeItem(LOCAL()); } catch (e) {
        if (v.me) { delete v.me; try { localStorage.setItem(LOCAL(), JSON.stringify(v)); } catch (x) { /* full: keep going without */ } }
      }
    }
    function clearLocal() { try { localStorage.removeItem(LOCAL()); } catch (e) { /* blocked */ } }

    // ---------------------------------------------------------------------------------------------- toast ---
    let toastTimer = 0;
    function toast(s, ms = 3500) {
      const el = $('toast');
      text(el, s); el.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
    }

    // -------------------------------------------------------------------------------------------- screens ---
    const SCREENS = { loading: ['scrLoading'], code: ['scrCode'], pre: ['scrPre', 'scrJoin'], join: ['scrJoin'], status: ['scrStatus'],
      closed: ['scrClosed'], ended: ['scrEnded'] };
    function show(name) {
      S.screen = name;
      const on = new Set(SCREENS[name] || []);
      ['scrLoading', 'scrCode', 'scrPre', 'scrJoin', 'scrStatus', 'scrClosed', 'scrEnded'].forEach((id) => hide($(id), !on.has(id)));
      $('main').dataset.screen = name;
    }
    function wantScreen() {
      const p = S.pub;
      if (!p) return S.screen;
      const t = now();
      if (t >= p.x) return 'ended';
      if (session()) return 'status';
      if (t >= p.c) return 'closed';
      if (t < p.o) return 'pre';
      return 'join';
    }
    function route() {
      const want = wantScreen();
      if (want !== S.screen) {
        const was = S.screen;
        show(want);
        if (was === 'pre' && want === 'join') opened();
        if (want === 'closed') cancelPending();
        if (want === 'ended') onEnded();
      }
      renderAll();
    }

    // ===================================================================================== loading an event ===
    async function openEvent(code, o = {}) {
      S.code = code;
      show('loading'); text($('loadMsg'), 'Loading…');
      let p = null, k = null;
      // The photo mosaic kind comes in the same round (a public RTDB read; 0 Firestore). Its connection failure is
      // the page's: a mosaic must not open as an ordinary event over a dropped connection.
      try { [p, k] = await Promise.all([ES.pub.get(code), mzKind(code)]); } catch (e) {
        if (e && (e.code === 'OFFLINE' || e.code === 'QUOTA' || !e.code)) {
          text($('loadMsg'), 'No connection. Trying again…');
          clearTimeout(S.loadTimer);
          S.loadTimer = setTimeout(() => openEvent(code, o), Math.min(30e3, 3e3 * Math.pow(2, Math.min(4, S.loadTries++))));
          return;
        }
        p = null;
      }
      S.loadTries = 0;
      if (!p) { S.code = ''; show('code'); $('codeIn').value = code; codeError(); return; }
      if (!o.fromUrl) {
        const q = new URLSearchParams(location.search); q.set('e', code);
        try { history.replaceState(null, '', `${location.pathname}?${q.toString()}`); } catch (e) { /* file: URLs */ }
      }
      // No event code: the server-time probe (es/{code}/sync/{uid}) is for the event team only (§2.6). A phone that
      // already has an account in luts:fb (Sky Duel shares it) would have its probe refused with a 401, so guests
      // always take the Date header.
      await Promise.race([ES.clock.sync().catch(() => 0), sleep(2500)]);
      S.pub = p;
      setMz(k); // before applyPub: the first notice already carries the kind (a version change cancels a pending check-in)
      applyPub();
      restoreJoin();
      route();
      startWatch();
      refreshMine();
      if (S.pending && S.screen === 'join' && navigator.onLine !== false) doCheckIn(S.pending); // saved before a reload
      if (params.get('rsvp') === '1' && rsvpOn()) openRsvp();
    }
    function codeError() {
      text($('codeErr'), "We couldn't find this event. Check the code on the card.");
      $('codeIn').setAttribute('aria-invalid', 'true');
      try { $('codeIn').focus(); } catch (e) { /* not focusable yet */ }
    }

    // The settings mirror changed (or arrived): everything that depends on it.
    function applyPub() {
      const p = S.pub;
      if (ES.guest.allow) ES.guest.allow(S.code, p); // (the host's "Photos per guest", should it have changed)
      const h1 = $('title');
      h1.setAttribute('data-no-i18n', '');
      text(h1, p.t || '');
      if (p.t) document.title = `${p.t} · Light Up the Skies`;
      text($('names'), p.n || ''); hide($('names'), !p.n);
      const bg = $('worldBg');
      const world = ES.WORLDS.includes(p.w) ? p.w : '';
      const img = world ? `url("assets/worlds/scenes/${world}.jpg")` : '';
      if (bg._w !== img) { bg._w = img; bg.style.backgroundImage = img; }
      const logo = $('logo');
      if (typeof p.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(p.logo)) { if (logo.src !== p.logo) logo.src = p.logo; hide(logo, false); } else hide(logo, true);
      const T0 = ES.TEMPLATES[p.tp] || ES.TEMPLATES.party;
      text($('wishLabel'), T0.wishLabel);
      renderWishIdeas(p.tp);
      // A photo mosaic takes photos only: the wish box and its ideas go (event-sky.css hides them too, body.es-mz).
      document.body.classList.toggle('es-mz', !!S.mz);
      ['wishLabel', 'wishIn', 'moreWishes', 'wishIdeas'].forEach((id) => { if (S.mz || id !== 'wishIdeas') hide($(id), !!S.mz); });
      renderFns();
      renderNotice();
      if (S.watch) S.watch.setOpensAt(p.o);
      const play = $('playLink');
      play.href = ES.urls.play('event_guest', 'web');
    }
    async function refreshPub() {
      let p, k;
      // The mosaic kind is read again with pub (the host's settings save rings 's' for both); a failed read keeps it.
      try { [p, k] = await Promise.all([ES.pub.get(S.code), mzKind(S.code).catch(() => undefined)]); } catch (e) { return; }
      if (!p) { gone(); return; }
      if (k !== undefined) setMz(k);
      S.pub = p; applyPub(); route();
    }
    // The event was deleted while the page was open.
    function gone() {
      if (S.watch) { S.watch.stop(); S.watch = null; }
      closeSheet();
      const code = S.code;
      setMz(null);
      mzForget(code);
      S.pub = null; S.code = '';
      show('code'); $('codeIn').value = code; codeError();
    }
    async function refreshLive() {
      let l;
      try { l = await ES.live.get(S.code); } catch (e) { return; }
      const wasRev = revealed(now());
      S.live = l && typeof l === 'object' ? l : {};
      if (!wasRev && revealed(now())) refreshMine();
      renderAll();
    }
    async function refreshStatus() {
      if (!session()) return;
      try { S.status = await ES.guest.status(S.code); } catch (e) { /* keep the last one */ }
      mzStatusChanged();
      renderAll();
      refreshMine();
    }
    // My photos: sent ones (IndexedDB 'mine' + this seat's st/{n}) and the queue. Calls in flight are coalesced.
    function refreshMineSoon() { clearTimeout(S.mineTimer); S.mineTimer = setTimeout(refreshMine, 250); }
    async function refreshMine() {
      const seq = ++S.mineSeq, code = S.code;
      if (!code) return;
      let mine = [], queue = [];
      try { [mine, queue] = await Promise.all([ES.guest.mine(code), ES.guest.queue(code)]); } catch (e) { return; }
      if (seq !== S.mineSeq || code !== S.code) return;
      S.mine = mine; S.queue = queue;
      renderAll();
    }
    function startWatch() {
      if (S.watch) S.watch.stop();
      S.watch = null;
      if (S.screen === 'ended') return; // nothing changes any more: no polling
      S.watch = ES.bell.watch(S.code, {
        mode: 'guest', opensAt: S.pub.o,
        onChange: (changed, b, info) => {
          if (info && info.first) { refreshLive(); refreshStatus(); return; }
          if (changed.includes('s')) refreshPub();
          if (changed.includes('l')) refreshLive();
          if (session() && changed.some((k) => 'gpwe'.includes(k))) refreshStatus();
        },
        onError: () => { renderAll(); },
      });
    }

    // ====================================================================================== header, notice ===
    function currentFn() {
      const fns = (S.pub && S.pub.fns) || [];
      if (!fns.length) return '';
      const t = now(), timed = fns.filter((f) => +f.at > 0).sort((a, b) => a.at - b.at);
      let cur = null;
      for (const f of timed) if (f.at <= t + 30 * MIN) cur = f;
      if (cur) return cur.id;
      const mine = local().fn;
      return fns.some((f) => f.id === mine) ? mine : fns[0].id;
    }
    function renderFns() {
      const fns = S.pub.fns || [], sel = $('fnIn');
      const sig = JSON.stringify(fns);
      if (S.sig.fns !== sig) {
        S.sig.fns = sig;
        const keep = sel.value;
        sel.textContent = '';
        fns.forEach((f) => sel.add(hostOpt(f.n, f.id)));
        sel.value = fns.some((f) => f.id === keep) ? keep : currentFn();
      }
      hide($('fnRow'), fns.length < 2);
    }
    // Wish ideas (event-ideas.js): reasons for every occasion, opening on this event's own. A guest can look through
    // the other categories too; tapping one puts it in the wish box. Five at a time, "More ideas" for the next five.
    let ideaCat = '', ideaAt = -1;
    function renderWishIdeas(tp) {
      const box = $('wishIdeas'), IDS = window.ES_IDEAS;
      if (!box || !IDS) return;
      if (!ideaCat) ideaCat = IDS.IDEAS[tp] ? tp : 'justbecause';
      const list = IDS.IDEAS[ideaCat] || [];
      if (ideaAt < 0) ideaAt = Math.floor(Math.random() * list.length);
      box.textContent = '';
      const sel = document.createElement('select');
      sel.className = 'idea-cat'; sel.setAttribute('aria-label', T('Ideas for'));
      for (const k of IDS.ORDER) {
        const t0 = ES.TEMPLATES[k], o = document.createElement('option');
        o.value = k; o.textContent = `${t0 && t0.ico ? t0.ico + ' ' : ''}${T(t0 ? t0.label : k)}`; if (k === ideaCat) o.selected = true;
        sel.append(o);
      }
      sel.addEventListener('change', () => { ideaCat = sel.value; ideaAt = 0; renderWishIdeas(tp); });
      const head = document.createElement('div'); head.className = 'idea-head';
      const lab = document.createElement('span'); lab.textContent = '💡 ' + T('Ideas for');
      head.append(lab, sel); box.append(head);
      for (let k = 0; k < Math.min(5, list.length); k++) {
        const w = list[(ideaAt + k) % list.length], b = document.createElement('button');
        b.type = 'button'; b.className = 'chip idea'; b.textContent = w; b.dataset.noI18n = '';
        b.addEventListener('click', () => { const inp = wishTarget(); inp.value = w.slice(0, 80); inp.dispatchEvent(new Event('input', { bubbles: true })); });
        box.append(b);
      }
      if (list.length > 5) {
        const more = document.createElement('button');
        more.type = 'button'; more.className = 'chip idea more'; more.textContent = '↻ ' + T('More ideas');
        more.addEventListener('click', () => { ideaAt = (ideaAt + 5) % list.length; renderWishIdeas(tp); });
        box.append(more);
      }
      hide(box, false);
    }
    function renderNotice() {
      if (session()) return;
      let n;
      // mz only on a photo mosaic event, so every other event's notice (and its consent version) stays as it was
      try { n = ES.notice(S.pub, S.mz ? { lang: LANG, mz: S.mz } : { lang: LANG }); } catch (e) { return; }
      if (n.version === S.noticeVersion) return;
      const was = S.noticeVersion;
      S.noticeVersion = n.version;
      const list = $('noticeList');
      list.textContent = '';
      text($('noticeHead'), n.lines[0]);
      n.lines.forEach((line, i) => {
        if (i === 0) return;
        const li = document.createElement('li');
        if ((n.noI18n || []).includes(i)) { li.setAttribute('data-no-i18n', ''); li.className = 'note'; }
        li.textContent = line;
        list.appendChild(li);
      });
      // The ticks are consent to this exact notice: a changed notice needs them again.
      const box = $('ticks');
      box.textContent = '';
      (n.ticks || []).forEach((t) => {
        const lab = document.createElement('label');
        lab.className = 'es-check';
        const cb = document.createElement('input');
        cb.type = 'checkbox'; cb.id = `tick-${t.id}`; cb.dataset.tick = t.id;
        if (t.required) { cb.required = true; cb.dataset.required = '1'; }
        const sp = document.createElement('span');
        sp.textContent = t.text;
        lab.append(cb, sp);
        box.appendChild(lab);
      });
      if (was !== -1 && S.pending) { S.pending = null; setLocal({ join: null }); text($('joinMsg'), ''); }
      updateJoin();
    }

    // ============================================================================================ check-in ===
    function formData() {
      const ticks = {};
      document.querySelectorAll('#ticks input[type=checkbox]').forEach((cb) => { ticks[cb.dataset.tick] = cb.checked; });
      return {
        name: ES.clean($('nameIn').value, 24), wish: ES.clean($('wishIn').value, 80), more: moreValues($('moreWishes')), selfie: S.selfie,
        fn: (S.pub.fns || []).length > 1 ? $('fnIn').value : currentFn(), faceOk: !!ticks.face, cv: S.noticeVersion,
        ticksOk: [...document.querySelectorAll('#ticks input[data-required]')].every((cb) => cb.checked),
      };
    }
    const formComplete = (d) => !!(d.name && d.selfie && d.selfie.length >= 600 && d.ticksOk);
    // Further wishes this event allows each guest (the host's limit, else 2 on Free and 9 on the packs and passes).
    const moreMax = () => (S.pub && ES.limitsOf ? Math.max(0, ES.limitsOf(S.pub).wp - 1) : 9);
    function updateJoin() {
      if (!S.pub) return;
      hide($('addWishBtn'), !!S.mz || $('moreWishes').querySelectorAll('input').length >= moreMax());
      const d = formData();
      const btn = $('joinBtn');
      // An incomplete form only looks dimmed: a tap still reaches submitJoin, which says what is missing (a disabled
      // button takes no tap, so the guest would get no hint at all).
      const waiting = S.screen === 'pre' && !!S.pending && !S.joinBusy;
      btn.disabled = S.joinBusy || waiting;
      btn.setAttribute('aria-disabled', String(!formComplete(d)));
      btn.classList.toggle('ready', waiting);
      const soon = Math.abs(S.pub.o - now()) < 20 * 36e5;
      text(btn, S.joinBusy ? 'Sending…' : waiting ? (soon ? fill('Ready ✓ Sends at {0}', fmtTime(S.pub.o)) : 'Ready ✓') : 'Light up the sky');
      const ready = !!(S.pending && S.readyShown && !S.joinBusy);
      if (ready) text($('joinMsg'), readyMsg());
      $('joinMsg').classList.toggle('ok', ready);
      // the card at the top says the same once the form is in
      const note = $('preNote');
      if (note) { text(note, waiting ? readyMsg() : "Fill in your name now and we'll check you in when it opens. Keep this page open."); note.classList.toggle('ready-note', waiting); }
    }
    function setSelfie(bytes) {
      if (S.selfieUrl) URL.revokeObjectURL(S.selfieUrl);
      S.selfie = bytes || null;
      S.selfieUrl = bytes ? jpegUrl(bytes) : '';
      const img = $('selfieImg');
      if (S.selfieUrl) { img.src = S.selfieUrl; hide(img, false); } else { img.removeAttribute('src'); hide(img, true); }
    }
    async function onSelfie(file) {
      if (!file) return;
      const gen = ++S.selfieGen;
      cancelPending();
      setSelfie(null);
      text($('selfieText'), 'Preparing photo…');
      updateJoin();
      try {
        if (!EM || !EM.image) throw new Error('no EM');
        const r = await EM.image.prepare(file, { kind: 'selfie' });
        if (gen !== S.selfieGen) return;
        if (!r || !r.display || r.display.length < 600 || r.display.length > 61440) throw new Error('size');
        setSelfie(r.display);
        text($('selfieText'), 'Tap to retake');
      } catch (e) {
        if (gen !== S.selfieGen) return;
        setSelfie(null);
        text($('selfieText'), 'That photo did not open. Try again.');
      }
      updateJoin();
    }
    // A check-in waiting for the opening time (or for a connection) survives a reload of the page.
    function setPending(d) {
      S.pending = d;
      setLocal({ join: { name: d.name, wish: d.wish, more: d.more || [], fn: d.fn, faceOk: d.faceOk, cv: d.cv, selfie: b64(d.selfie), at: Date.now() } });
    }
    function cancelPending() {
      if (!S.pending) return;
      S.pending = null; S.readyShown = false; setLocal({ join: null });
      clearTimeout(S.joinTimer);
      text($('joinMsg'), '');
    }
    function restoreJoin() {
      const j = local().join;
      if (!j || session()) return;
      try {
        $('nameIn').value = j.name || ''; $('wishIn').value = j.wish || '';
        $('moreWishes').textContent = ''; (Array.isArray(j.more) ? j.more : []).slice(0, moreMax()).forEach((w) => wishRow($('moreWishes'), w));
        if (j.fn && [...$('fnIn').options].some((o) => o.value === j.fn)) $('fnIn').value = j.fn;
        const bytes = unb64(j.selfie);
        if (bytes.length >= 600) { setSelfie(bytes); text($('selfieText'), 'Tap to retake'); }
        if (j.cv === S.noticeVersion && bytes.length >= 600) {
          document.querySelectorAll('#ticks input[data-required]').forEach((cb) => { cb.checked = true; });
          const face = $('tick-face'); if (face) face.checked = !!j.faceOk;
          S.pending = Object.assign(formData(), { faceOk: !!j.faceOk });
          showReady();
        } else setLocal({ join: null });
      } catch (e) { setLocal({ join: null }); }
      updateJoin();
    }
    // Opening time reached with the page open: check in whoever is ready.
    function opened() {
      const d = S.pending || formData();
      if (formComplete(d)) doCheckIn(d);
    }
    async function submitJoin() {
      const d = formData();
      if (!d.name) { text($('joinMsg'), 'Please write your name.'); $('nameIn').focus(); return; }
      if (!d.selfie) { text($('joinMsg'), 'Add a selfie first.'); try { $('selfieBox').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* old browser */ } return; }
      if (!d.ticksOk) { text($('joinMsg'), 'Tick both boxes to continue.'); return; }
      if (now() < S.pub.o) {
        setPending(d);
        showReady();
        updateJoin();
        return;
      }
      await doCheckIn(d);
    }
    async function doCheckIn(d) {
      if (S.joinBusy || session()) return;
      S.joinBusy = true; S.readyShown = false; clearTimeout(S.joinTimer); S.joinTimer = 0;
      text($('joinMsg'), 'Sending…');
      updateJoin();
      let again = 0;
      try {
        await ES.guest.checkIn(S.code, { name: d.name, wish: d.wish, more: d.more || [], selfie: d.selfie, fn: d.fn, lang: LANG, cv: d.cv, adult: true, faceOk: !!d.faceOk });
        S.pending = null; S.joinTries = 0;
        setLocal({ join: null, me: `data:image/jpeg;base64,${b64(d.selfie)}`, fn: d.fn || null });
        if (S.pub.gk) ES.guest.saveKey(S.code, S.pub.gk);
        text($('joinMsg'), '');
        S.status = null;
        if (S.watch) S.watch.busy();
        route();
        refreshStatus();
      } catch (e) {
        const code = e && e.code;
        if (code === 'NOT_OPEN') {
          setPending(d);
          showReady();
          if (now() >= S.pub.o && S.joinTries++ < 10) again = 3000; // this phone's clock is ahead of the server's
          else if (now() >= S.pub.o) { S.joinTries = 0; S.pending = null; setLocal({ join: null }); text($('joinMsg'), 'Could not check you in. Try again.'); }
          route();
        } else if (code === 'CLOSED') {
          S.pending = null; setLocal({ join: null }); text($('joinMsg'), '');
          route();
        } else if (code === 'FULL') {
          S.pending = null; setLocal({ join: null }); S.joinTries = 0;
          text($('joinMsg'), 'The event is full.');
        } else if (code === 'BUSY') {
          text($('joinMsg'), 'Check-in is busy. Trying again…');
          if (S.joinTries++ < 8) again = Math.min(30e3, 2e3 * Math.pow(2, S.joinTries - 1)) * (0.8 + Math.random() * 0.4);
          else { S.joinTries = 0; S.pending = null; setLocal({ join: null }); text($('joinMsg'), 'Could not check you in. Try again.'); }
        } else if (code === 'OFFLINE' || code === 'QUOTA') {
          setPending(d);
          text($('joinMsg'), 'Saved on this phone. It sends as soon as you\'re back online — keep this page open.');
          again = code === 'QUOTA' ? 60e3 : 15e3;
        } else if (code === 'NOT_FOUND') {
          gone();
        } else {
          // A refusal the guest can only fix by hand: no automatic retry.
          S.pending = null; setLocal({ join: null }); S.joinTries = 0;
          const known = ['That photo did not open. Try again.'];
          text($('joinMsg'), known.includes(e && e.message) ? e.message : 'Could not check you in. Try again.');
        }
      } finally {
        S.joinBusy = false;
        updateJoin();
      }
      if (again) S.joinTimer = setTimeout(() => { S.joinTimer = 0; if (S.pending) doCheckIn(S.pending); }, again);
    }

    // ====================================================================================== status, photos ===
    function revealAt() {
      const p = S.pub, dp = (p && p.dp) || {};
      if (!dp.on || !(dp.at > 0)) return 0;
      const rev = S.live && S.live.rev && +S.live.rev.at;
      return rev > 0 ? Math.min(dp.at, rev) : dp.at;
    }
    const revealed = (t) => { const r = revealAt(); return !r || t >= r; };
    const dispActive = (t) => !!(S.pub && S.pub.dp && S.pub.dp.on && revealAt() && !revealed(t));
    const isOpen = (t) => !!S.pub && t >= S.pub.o && t < S.pub.c;
    function shots(left) {
      const s = session(), p = S.pub;
      const pg = (ES.guest.photosEach && ES.guest.photosEach(S.code)) || (s && s.pg) || p.cap.pg || 0, sh = p.dp.sh > 0 ? p.dp.sh : pg; // (each: this guest's own photo count)
      return Math.min(left.photos, Math.max(0, sh - (pg - left.photos)));
    }
    // m: for a photo mission or the live challenge, which have one photo of their own (ES.guest.missionLeft)
    const photosFor = (left, m) => (m && ES.guest.missionLeft ? ES.guest.missionLeft(S.code) : left.photos);
    function canSendPhoto(t, m) {
      if (!session() || !isOpen(t)) return false;
      const left = ES.guest.slotsLeft(S.code);
      return (dispActive(t) ? shots(left) : photosFor(left, m)) > 0;
    }
    function galleryKey() { const s = session(); return (s && s.k) || (S.pub && S.pub.gk) || ''; }
    const galleryHref = (k) => `event-gallery.html?e=${encodeURIComponent(S.code)}#k=${k}`;

    // ---------- up to 10 wishes a guest: "+ Add another wish" before joining, "My wishes" after ----------
    let lastWish = null;
    const wishTarget = () => (lastWish && document.body.contains(lastWish) && lastWish.offsetParent ? lastWish : ($('wishIn').offsetParent ? $('wishIn') : ($('wishesEdit').querySelector('input') || $('wishIn'))));
    const moreValues = (box) => [...box.querySelectorAll('input')].map((i) => ES.clean(i.value, 80)).filter(Boolean);
    function wishRow(box, value) {
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = 80; inp.value = value || ''; inp.className = 'more-wish';
      inp.placeholder = T('Wish #{0}').replace('{0}', String(box.querySelectorAll('input').length + 2));
      inp.addEventListener('focus', () => { lastWish = inp; });
      box.append(inp);
      return inp;
    }
    function renderWishes() {
      const s = session(), box = $('wishesBox');
      if (!s || !box) return;
      const p = S.pub, open = p && !(p.x && Date.now() > p.x) && !S.mz; // a photo mosaic takes no wishes
      hide(box, !open);
      if (!open || box._made === s.n) return;
      box._made = s.n;
      text($('wishFirst'), s.wish ? `1. “${s.wish}”` : '');
      const ed = $('wishesEdit'); ed.textContent = '';
      const mm = moreMax();
      for (const w of (s.wx || []).slice(0, mm)) wishRow(ed, w);
      if (!(s.wx || []).length && mm > 0) wishRow(ed, '');
      hide($('wishesAdd'), ed.querySelectorAll('input').length >= mm);
      hide($('wishesSave'), mm < 1);
    }
    function renderStatus(t) {
      const s = session(), p = S.pub;
      if (!s) return;
      renderWishes();
      const loc = local();
      const me = $('meImg');
      if (loc.me && /^data:image\/jpeg;base64,/.test(loc.me)) { if (me.src !== loc.me) me.src = loc.me; hide(me, false); } else hide(me, true);
      const st = S.status, sel = st ? st.selfie : -1;
      let line, kind;
      if (sel === 2) { line = "The hosts didn't show this photo."; kind = 'hidden'; }
      else if (sel === 3) { line = ''; kind = 'erased'; }
      else if (sel === 1 || (sel === -1 && !p.ap)) {
        // st/{n}.t is when the newest item shows on the big screen (ES.media.decide's estimate, then the wall packer's slot).
        const due = sel === 1 && st.shownAt ? st.shownAt : (s.at || t) + LEAD;
        const eta = Math.ceil((due - t) / 1000);
        if (eta > 0) { line = fill("You'll light up the sky in about {0} s", eta); kind = 'soon'; } else { line = "You're on the big screen! Look up."; kind = 'shown'; }
      } else { line = 'Waiting for the hosts to check your photo'; kind = 'waiting'; }
      text($('meState'), line);
      if (S.stateKind !== kind) { S.stateKind = kind; text($('srLive'), line); }
      text($('keepLine'), fill('Photos are kept until {0}.', fmtDate(p.x)));
      const unsent = S.queue.filter((q) => !q.refused);
      const offline = unsent.length > 0 && (navigator.onLine === false || unsent.some((q) => q.tries > 0));
      hide($('offlineLine'), !offline);
    }
    const WHY = { CLOSED: 'Uploads have closed for this event.', FULL: 'Video slots for this event are full.', NOT_OPEN: 'Uploads open when the event opens',
      NOT_FOUND: "We couldn't find this event. Check the code on the card." };
    function chipFor(it, t) {
      if (it.queued) return it.refused ? ['Not sent', 'bad'] : ['Sending…', 'wait'];
      if (it.dev && !revealed(t)) return ['Developing', 'dev'];
      if (it.st === 1) return ['On screen', 'ok'];
      if (it.st === 2) return ['Not shown', 'off'];
      return ['Waiting', 'wait'];
    }
    function renderMine(t) {
      const items = (S.mine || []).filter((x) => x.st !== 3);
      hide($('mineBox'), !items.length);
      const sig = JSON.stringify(items.map((x) => [x.id || x.key, x.thumbUrl, chipFor(x, t), x.refused || '']));
      if (sig === S.sig.mine) return;
      S.sig.mine = sig;
      const list = $('mineList');
      list.textContent = '';
      for (const it of items) {
        const [label, cls] = chipFor(it, t);
        const li = document.createElement('li');
        if (cls === 'dev') li.className = 'dev';
        const th = document.createElement('div');
        th.className = 'thumb';
        if (it.thumbUrl) { const img = document.createElement('img'); img.alt = ''; img.src = it.thumbUrl; img.decoding = 'async'; th.appendChild(img); }
        if (it.kind === 'v') { const b = document.createElement('span'); b.className = 'play'; b.setAttribute('aria-label', 'Video'); b.textContent = '▶'; th.appendChild(b); }
        const chip = document.createElement('span');
        chip.className = `chip ${cls}`; chip.textContent = label;
        li.append(th, chip);
        if (it.queued && it.refused) {
          const why = document.createElement('span');
          why.className = 'why';
          why.textContent = WHY[it.refused] || 'Remove it and try again.';
          const rm = document.createElement('button');
          rm.type = 'button'; rm.className = 'es-btn link'; rm.textContent = 'Remove'; rm.dataset.key = it.key;
          li.append(why, rm);
        }
        list.appendChild(li);
      }
    }
    function renderSend(t) {
      const s = session(), p = S.pub;
      if (!s) return;
      const open = isOpen(t), left = ES.guest.slotsLeft(S.code), disp = dispActive(t);
      hide($('closedLine'), open);
      hide($('dispBox'), !(open && disp));
      let photosLine = '';
      if (open && disp) {
        const n = shots(left);
        text($('shotsLeft'), n === 1 ? '1 shot left' : fill('{0} shots left', n));
        text($('devLine'), fill('Developing… your photos appear at {0}', fmtSoon(revealAt())));
        if (!n) photosLine = 'No photos left. Thank you for sharing!';
        hide($('takeShot'), !(n > 0)); hide($('addPhotos'), true);
      } else {
        hide($('takeShot'), true);
        // A photo mosaic counts against the seat's photo slots: "2 of 3 photos left".
        if (open) photosLine = left.photos === 0 ? 'No photos left. Thank you for sharing!' : S.mz ? fill('{0} of {1} photos left', left.photos, s.pg || left.photos)
          : left.photos === 1 ? '1 photo left' : fill('{0} photos left', left.photos);
        hide($('addPhotos'), !(open && left.photos > 0));
      }
      const addText = $('addPhotosText');
      if (addText && (S.mz || addText._en)) text(addText, S.mz ? 'Add your photos to the picture' : 'Add photos');
      text($('photosLeft'), photosLine); hide($('photosLeft'), !photosLine);
      hide($('addVideo'), !!S.mz || !(open && !disp && p.cap.vg > 0 && ES.limitsOf(p).vn > 0 && left.videos > 0 && EM && EM.video));
      const k = galleryKey();
      const showReveal = !!(p.dp && p.dp.on && revealAt() && revealed(t) && k);
      hide($('revealLine'), !showReveal);
      if (showReveal) $('revealLink').href = galleryHref(k);
    }
    function renderMissions(t) {
      const ms = (S.pub.ms || []).filter((m) => m && m.id && m.t);
      const s = session();
      hide($('missionBox'), !(s && ms.length));
      if (!s || !ms.length) return;
      const done = new Set(S.mine.map((m) => m.m).concat(S.queue.map((q) => q.meta && q.meta.m)).filter(Boolean));
      const can = canSendPhoto(t, true);
      const sig = JSON.stringify([ms, [...done].sort(), can]);
      if (sig === S.sig.missions) return;
      S.sig.missions = sig;
      const list = $('missionList');
      list.textContent = '';
      for (const m of ms) {
        const li = document.createElement('li');
        const sp = document.createElement('span');
        sp.className = 't'; sp.textContent = exact(m.t); sp.setAttribute('data-no-i18n', '');
        li.appendChild(sp);
        if (done.has(m.id)) {
          const d = document.createElement('span'); d.className = 'done'; d.textContent = 'Done ✓'; li.appendChild(d);
        } else if (can) {
          const lab = document.createElement('label');
          lab.className = 'es-btn small ghost';
          const inp = document.createElement('input');
          inp.type = 'file'; inp.className = 'es-file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); inp.dataset.m = m.id;
          lab.append(inp, document.createTextNode('Take this one'));
          li.appendChild(lab);
        }
        list.appendChild(li);
      }
    }
    function renderGallery() {
      const s = session(), k = galleryKey();
      hide($('galleryBox'), !(s && k));
      if (s && k) {
        $('galleryLink').href = galleryHref(k);
        if (!s.k && S.pub.gk) ES.guest.saveKey(S.code, S.pub.gk);
      }
    }

    // ======================================================================================== photo mosaic ===
    // A photo mosaic event (es/{code}/mz/k, the packed mz; see the header). On every other event S.mz is null and none
    // of this runs or reads anything beyond mz/k.
    const MZ_FILES = ['event-mosaic.js', 'event-mosaic-view.js'];
    const MZ_HOME_AFTER = [8e3, 20e3, 45e3]; // after an approval: the leader places it within a publish or two (≥ 5 s apart)
    const MZ_DUP = 2.5; // mean ΔE of the 3×3 blocks under which a new square "looks like the same photo"
    const MZ_REGION = [
      ['Look near the top left of the big screen.', 'Look near the top of the big screen.', 'Look near the top right of the big screen.'],
      ['Look near the left side of the big screen.', 'Look near the middle of the big screen.', 'Look near the right side of the big screen.'],
      ['Look near the bottom left of the big screen.', 'Look near the bottom of the big screen.', 'Look near the bottom right of the big screen.'],
    ];
    const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const imgOf = (src) => { const im = new Image(); im.decoding = 'async'; im.src = src; return im.decode().then(() => im); };
    let mzLoading = null;
    // event-mosaic.js (ESM) and event-mosaic-view.js (ESMV), added only on a mosaic event; true once both are there.
    function loadMosaic() {
      if (window.ESM && window.ESMV) return Promise.resolve(true);
      if (mzLoading) return mzLoading;
      const one = (src, have) => (have() ? Promise.resolve() : new Promise((res) => {
        const el = document.createElement('script');
        el.src = src; el.async = false;
        el.onload = () => res(); el.onerror = () => { el.remove(); res(); };
        document.head.appendChild(el);
      }));
      mzLoading = one(MZ_FILES[0], () => !!window.ESM).then(() => one(MZ_FILES[1], () => !!window.ESMV)).then(() => {
        const ok = !!(window.ESM && window.ESMV);
        if (!ok) mzLoading = null; // a later need tries again (back online)
        return ok;
      });
      return mzLoading;
    }
    // mz/k: the packed mz or null (absent, or refused by rules from before photo mosaics). A dropped connection throws.
    function mzKind(code) {
      if (!ES.mosaic || typeof ES.mosaic.kind !== 'function') return Promise.resolve(null);
      return ES.mosaic.kind(code).catch((e) => { if (e && (e.code === 'OFFLINE' || e.code === 'QUOTA' || !e.code)) throw e; return null; });
    }
    function setMz(k) {
      const v = Number.isInteger(k) && k >= 1000 && k <= 1499 ? k : null;
      if (v === S.mz) return;
      S.mz = v;
      if (ES.guest.mosaic) ES.guest.mosaic(S.code, !!v); // (a mosaic's guests keep the plan's photo count)
      mzStop();
      if (!v) return;
      const h = local().mzh;
      S.mzH = typeof h === 'string' ? h : '';
      loadMosaic().then(() => { if (S.mz) renderAll(); });
    }
    // The packed flags without event-mosaic.js: bit 1 is "check-in selfies are tiles" (ESM.packMz).
    const mzSelfies = () => !!S.mz && (((S.mz - 1000) % 10) & 2) === 2;
    function mzDims() {
      if (!S.mz || !window.ESM) return null;
      try { const i = ESM.unpackMz(S.mz); return i ? ESM.gridDims(i.grid, i.portrait) : null; } catch (e) { return null; }
    }
    // This seat's cells (mz/h/{seat}), home first: ESM.decodeCells, or the same base64 of little-endian uint16 without it.
    function mzCells() {
      const h = S.mzH;
      if (!h) return [];
      try {
        if (window.ESM) return ESM.decodeCells(h);
        const b = atob(h), out = [];
        for (let i = 0; i + 1 < b.length; i += 2) out.push(b.charCodeAt(i) | (b.charCodeAt(i + 1) << 8));
        return out;
      } catch (e) { return []; }
    }
    // What of this seat is approved and can be a tile: photo slots at 1 and, with selfie tiles on, the check-in selfie.
    function mzApproved() {
      const st = S.status, s = session(), out = [];
      if (!st || !s) return out;
      if (mzSelfies() && st.selfie === 1) out.push('s');
      st.slots.forEach((v, k) => { if (v === 1 && k < (s.pg || 0)) out.push(k); });
      return out;
    }
    // Sent and not decided yet (or not seen by the status yet).
    function mzWaiting() {
      const st = S.status, sel = st ? st.selfie : -1;
      if (mzSelfies() && (sel === 0 || sel === -1)) return true;
      return S.queue.some((q) => q.kind === 'p' && !q.refused) || S.mine.some((m) => m.kind === 'p' && !m.queued && (m.st === 0 || m.st === -1));
    }
    function mzStatusChanged() {
      if (!S.mz || !session()) return;
      const sig = mzApproved().join(',');
      if (sig === S.mzOnes) return;
      const first = S.mzOnes === null;
      S.mzOnes = sig;
      // One-off reads, never a listener: on opening the page once now, after a change at +8, +20 and +45 s.
      if (sig || S.mzH) mzSchedule(first ? [800, 20e3] : MZ_HOME_AFTER);
    }
    function mzClear() { S.mzTimers.forEach(clearTimeout); S.mzTimers = []; }
    function mzSchedule(list) {
      mzClear();
      const code = S.code;
      S.mzTimers = list.map((ms) => setTimeout(() => { if (S.code === code) mzHome(false).catch(() => { /* the next one tries */ }); }, ms));
    }
    // mz/h/{seat}, a public one-off GET. Not at governor level 3 unless the guest tapped.
    async function mzHome(tap) {
      const s = session(), code = S.code;
      if (!S.mz || !s || !ES.mosaic || (!tap && govLevel() >= 3)) return;
      const h = await ES.mosaic.home(code, s.n);
      if (code !== S.code || !session()) return;
      S.mzAt = Date.now();
      const v = typeof h === 'string' ? h : '';
      if (v !== S.mzH) {
        S.mzH = v; setLocal({ mzh: v || null });
        if (S.mzView) { if (v) mzDraw(false); else mzCloseView(); }
      }
      renderAll();
    }
    function mzWhere(c) {
      const d = mzDims();
      if (!d || !(c >= 0 && c < d.cells)) return '';
      const x = Math.min(2, Math.floor((3 * (c % d.cols)) / d.cols)), y = Math.min(2, Math.floor((3 * Math.floor(c / d.cols)) / d.rows));
      return MZ_REGION[y][x];
    }
    function renderMz() {
      const box = $('mzBox');
      if (!box) return;
      const on = !!(S.mz && session() && S.screen === 'status');
      if (!on) { hide(box, true); if (S.mzView) mzCloseView(); return; }
      const cells = mzCells(), ones = mzApproved(), placed = cells.length > 0, cap = (window.ESM && ESM.LIMITS && ESM.LIMITS.hCells) || 128;
      let line = '';
      if (placed) {
        const n = cells.length, label = n >= cap ? `${cap}+` : String(n);
        line = n === 1 ? 'Your photo is in 1 place' : fill(ones.length > 1 ? 'Your photos are in {0} places' : 'Your photo is in {0} places', label);
      } else if (ones.length) line = 'Finding your place in the picture…';
      else if (mzWaiting()) line = S.pub.ap ? 'Waiting for the hosts to check your photo' : 'Finding your place in the picture…';
      hide(box, !line);
      if (!line) { if (S.mzView) mzCloseView(); return; }
      hide($('mzHead'), !placed);
      text($('mzLine'), line);
      const where = placed ? mzWhere(cells[0]) : '';
      text($('mzWhere'), where); hide($('mzWhere'), !where);
      if (!placed && S.mzView) mzCloseView();
      const V = S.mzView;
      hide($('mzShow'), !placed || !!V);
      hide($('mzFind'), !(placed && V && V.photo));
      if (V && V.photo) text($('mzFind'), V.find ? 'Show the whole picture' : 'Find my photo');
    }
    // The guest's own photo for "Find my photo": the full copy of an approved photo kept on this phone, else (selfie
    // tiles) the approved check-in selfie. Never one still waiting for the hosts.
    async function mzPhoto() {
      const code = S.code, st = S.status, s = session();
      let rec = null;
      if (st && s && ES.idb) {
        for (let k = 0; k < st.slots.length && !rec; k++) {
          if (st.slots[k] !== 1 || k >= s.pg) continue;
          const v = await ES.idb.get('blobs', `${code}/mzg/${k}`).catch(() => null);
          if (v && v.b && v.b.length) rec = v;
        }
      }
      let url = '', own = false;
      if (rec) { url = URL.createObjectURL(new Blob([rec.b], { type: 'image/jpeg' })); own = true; } else if (mzSelfies() && st && st.selfie === 1) {
        const me = local().me;
        if (me && /^data:image\/jpeg;base64,/.test(me)) url = me;
      }
      if (!url) return null;
      try { return { img: await imgOf(url), url, own }; } catch (e) { if (own) URL.revokeObjectURL(url); return null; }
    }
    // "See it in the picture": mz/tp (and mz/h again when the last read is old), read now, on the tap.
    async function mzOpen() {
      const code = S.code, btn = $('mzShow');
      if (!session() || !S.mz || S.mzView) return;
      btn.disabled = true; text($('mzMsg'), 'Loading…');
      try {
        if (!(await loadMosaic())) throw Object.assign(new Error('event-mosaic.js'), { code: navigator.onLine === false ? 'OFFLINE' : 'LOAD' });
        const [tp] = await Promise.all([S.mzTp ? S.mzTp : ES.mosaic.tp(code), Date.now() - S.mzAt > 20e3 ? mzHome(true) : null]);
        if (code !== S.code) return;
        if (tp) S.mzTp = tp;
        const [tpImg, photo] = await Promise.all([tp ? imgOf(tp).catch(() => null) : null, mzPhoto().catch(() => null)]);
        if (code !== S.code || !session() || !mzCells().length || S.mzView) {
          if (photo && photo.own) URL.revokeObjectURL(photo.url);
          text($('mzMsg'), ''); renderAll(); return;
        }
        S.mzView = { tp: tpImg, photo, find: false, fit: null, anim: 0, raf: 0 };
        hide($('mzView'), false);
        text($('mzMsg'), '');
        renderAll();
        mzDraw(true);
        try { $('mzFind').focus({ preventScroll: true }); } catch (e) { /* hidden: no photo of its own */ }
      } catch (e) {
        text($('mzMsg'), e && (e.code === 'OFFLINE' || e.code === 'QUOTA') ? 'No connection. Try again.' : 'Something went wrong. Try again.');
      } finally { btn.disabled = false; }
    }
    // Draws the colour blocks with this seat's cells lit (ESMV.blocks). animate: the photo flies into its home cell,
    // then its copies ripple out ring by ring (none under reduced motion).
    function mzDraw(animate) {
      const V = S.mzView, d = mzDims();
      if (!V || !d || !window.ESMV) return;
      const cells = mzCells().filter((c) => Number.isInteger(c) && c >= 0 && c < d.cells);
      if (!cells.length) return;
      clearTimeout(V.anim); cancelAnimationFrame(V.raf);
      const view = $('mzView'), zoom = $('mzZoom'), cv = $('mzCanvas'), ph = $('mzPhoto');
      let w = Math.max(120, Math.floor(($('mzBox').clientWidth || 320) - 36));
      let h = Math.round((w * d.rows) / d.cols);
      const maxH = Math.max(160, Math.round(window.innerHeight * 0.6));
      if (h > maxH) { h = maxH; w = Math.round((h * d.cols) / d.rows); }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const el of [view, zoom, cv]) { el.style.width = `${w}px`; el.style.height = `${h}px`; }
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      zoom.style.transform = ''; V.find = false; ph.style.opacity = '0'; hide(ph, true);
      // One approved source: every lit cell is that photo. Several: gold outlines (which cell holds which is not public).
      const photo = mzApproved().length === 1 && V.photo ? V.photo.img : null;
      const paint = (list) => ESMV.blocks(cv, V.tp, d.cols, d.rows, { highlight: list, photo, dim: 0.35, pad: 0 });
      Object.assign(V, { w, h, dpr, home: cells[0], cells, paint, fit: paint(cells) });
      if (!animate || reducedMotion()) { renderMz(); return; }
      const hb = V.fit.box(V.home), k = 1 / dpr, ring = (c) => Math.max(Math.abs((c % d.cols) - (V.home % d.cols)), Math.abs(Math.floor(c / d.cols) - Math.floor(V.home / d.cols)));
      const maxR = Math.max(1, ...cells.map(ring)), per = Math.min(40, 1200 / maxR);
      const ripple = () => {
        const t0 = performance.now();
        const step = () => {
          if (S.mzView !== V) return;
          const r = (performance.now() - t0) / per;
          paint(cells.filter((c) => ring(c) <= r));
          if (r < maxR) V.raf = requestAnimationFrame(step);
        };
        step();
      };
      paint([]);
      if (!V.photo) { ripple(); return; }
      const big = Math.round(Math.min(w, h) * 0.8);
      ph.src = V.photo.url; ph.style.transition = 'none'; ph.style.opacity = '1';
      ph.style.width = ph.style.height = `${big}px`;
      ph.style.transform = `translate(${(w - big) / 2}px, ${(h - big) / 2}px)`;
      hide(ph, false);
      void ph.offsetWidth; // the start position is drawn before the move begins
      ph.style.transition = '';
      ph.style.transform = `translate(${hb.x * k}px, ${hb.y * k}px) scale(${(hb.w * k) / big})`;
      V.anim = setTimeout(() => { if (S.mzView !== V) return; hide(ph, true); ripple(); }, 950);
    }
    // "Find my photo": zooms the picture into the home cell and fades in the phone's own copy there; again: back out.
    function mzFindToggle() {
      const V = S.mzView;
      if (!V || !V.fit || !V.photo) return;
      clearTimeout(V.anim); cancelAnimationFrame(V.raf);
      V.paint(V.cells); // a ripple still running ends now
      V.find = !V.find;
      const zoom = $('mzZoom'), ph = $('mzPhoto'), fast = reducedMotion();
      if (V.find) {
        const hb = V.fit.box(V.home), k = 1 / V.dpr, cw = hb.w * k;
        const side = Math.round(Math.min(V.w, V.h) * 0.62), z = Math.max(1, Math.min(40, side / Math.max(1, cw)));
        const cx = (hb.x + hb.w / 2) * k, cy = (hb.y + hb.h / 2) * k;
        zoom.style.transform = `translate(${V.w / 2 - cx * z}px, ${V.h / 2 - cy * z}px) scale(${z})`;
        ph.src = V.photo.url; ph.style.transition = 'none'; ph.style.opacity = '0';
        ph.style.width = ph.style.height = `${side}px`;
        ph.style.transform = `translate(${(V.w - side) / 2}px, ${(V.h - side) / 2}px)`;
        hide(ph, false);
        void ph.offsetWidth;
        ph.style.transition = '';
        V.anim = setTimeout(() => { if (S.mzView === V && V.find) ph.style.opacity = '1'; }, fast ? 0 : 650);
      } else {
        zoom.style.transform = '';
        ph.style.opacity = '0';
        V.anim = setTimeout(() => { if (S.mzView === V && !V.find) hide(ph, true); }, fast ? 0 : 600);
      }
      renderMz();
    }
    function mzCloseView() {
      const V = S.mzView;
      if (!V) return;
      S.mzView = null;
      clearTimeout(V.anim); cancelAnimationFrame(V.raf);
      if (V.photo && V.photo.own) URL.revokeObjectURL(V.photo.url);
      const ph = $('mzPhoto'); ph.removeAttribute('src'); hide(ph, true);
      $('mzZoom').style.transform = '';
      hide($('mzView'), true);
    }
    function mzStop() { mzClear(); mzCloseView(); S.mzOnes = null; S.mzH = ''; S.mzAt = 0; S.mzTp = ''; S.mzDesc.clear(); }
    // The phone's own full copies of this event (erase, the end, a deleted event).
    async function mzForget(code) {
      if (!code || !ES.idb) return;
      try { for (const x of await ES.idb.list('blobs', `${code}/mzg/`)) await ES.idb.del('blobs', x.key).catch(() => {}); } catch (e) { /* no storage: nothing kept */ }
    }

    // ---------- the square crop and the duplicate guard (compose sheet) ----------
    // The crop's position t (0..1) along the picture's long side → EM.image.prepare's crop {x, y, s}.
    function cropOf(it) {
      if (!(it.iw > 0 && it.ih > 0) || it.iw === it.ih) return { x: 0, y: 0, s: 1 };
      return it.iw > it.ih ? { x: (it.t * (it.iw - it.ih)) / it.iw, y: 0, s: 1 } : { x: 0, y: (it.t * (it.ih - it.iw)) / it.ih, s: 1 };
    }
    function cropSet(it, t) {
      it.t = Math.max(0, Math.min(1, +t || 0));
      const land = it.iw >= it.ih, r = land ? it.iw / it.ih : it.ih / it.iw, st = it.img.style;
      if (land) { st.width = `${r * 100}%`; st.height = '100%'; st.left = `${-it.t * (r - 1) * 100}%`; st.top = '0'; } else { st.width = '100%'; st.height = `${r * 100}%`; st.top = `${-it.t * (r - 1) * 100}%`; st.left = '0'; }
      it.crop = cropOf(it);
      it.cropEl.setAttribute('aria-valuenow', String(Math.round(it.t * 100)));
      // A moved square is a new photo for the duplicate guard: its question goes, and is asked again on Send.
      if (it.dupEl) { it.dupEl.remove(); it.dupEl = null; }
      it.dupOk = false;
      composeReady(S.compose);
    }
    function cropWire(it) {
      const el = it.cropEl;
      const travel = () => { const r = el.getBoundingClientRect(); return it.iw >= it.ih ? r.width * (it.iw / it.ih - 1) : r.height * (it.ih / it.iw - 1); };
      // While Send is making and sending the squares the crop holds still: what goes is what the guest saw.
      const busy = () => !!(S.compose && S.compose.busy);
      el.addEventListener('pointerdown', (e) => {
        if (!(it.iw > 0) || it.iw === it.ih || it.st !== 'ok' || busy()) return;
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        it.drag = { x: e.clientX, y: e.clientY, t: it.t, id: e.pointerId };
        el.classList.add('drag');
      });
      el.addEventListener('pointermove', (e) => {
        const d = it.drag;
        if (!d || d.id !== e.pointerId || busy()) return;
        const tr = travel();
        if (tr > 0) cropSet(it, d.t - (it.iw >= it.ih ? e.clientX - d.x : e.clientY - d.y) / tr);
      });
      const end = (e) => { if (it.drag && it.drag.id === e.pointerId) { it.drag = null; el.classList.remove('drag'); } };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
      el.addEventListener('keydown', (e) => {
        if (!(it.iw > 0) || it.iw === it.ih || it.st !== 'ok' || busy()) return;
        const step = { ArrowLeft: -0.1, ArrowUp: -0.1, ArrowRight: 0.1, ArrowDown: 0.1 }[e.key];
        if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        cropSet(it, e.key === 'Home' ? 0 : e.key === 'End' ? 1 : it.t + step);
      });
    }
    // The 3×3 Lab descriptor (ESM.describe) of a square thumbnail (bytes or an image URL), from a 30 px copy.
    async function mzDesc(src) {
      if (!window.ESM) return null;
      let url = '';
      try {
        if (typeof src !== 'string') url = src = URL.createObjectURL(new Blob([src], { type: 'image/jpeg' }));
        const im = await imgOf(src), w = im.naturalWidth, h = im.naturalHeight, side = Math.min(w, h), N = 30;
        if (!side) return null;
        const cv = document.createElement('canvas'); cv.width = N; cv.height = N;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(im, (w - side) / 2, (h - side) / 2, side, side, 0, 0, N, N);
        const d = ESM.describe(g.getImageData(0, 0, N, N).data, N, N);
        cv.width = cv.height = 0;
        return d;
      } catch (e) { return null; } finally { if (url) URL.revokeObjectURL(url); }
    }
    async function mzDescOf(key, src) {
      if (S.mzDesc.has(key)) return S.mzDesc.get(key);
      const d = await mzDesc(src);
      if (d) S.mzDesc.set(key, d);
      return d;
    }
    // Descriptors of this seat's photos so far: the kept copies, then queued and sent thumbnails the page kept none for.
    async function mzSeatDescs() {
      const code = S.code, out = [], have = new Set();
      try {
        for (const x of await ES.idb.list('blobs', `${code}/mzg/`)) {
          const v = x.value;
          if (v && v.d && v.d.length >= 27) { out.push(v.d); have.add(String(x.key).split('/').pop()); }
        }
      } catch (e) { /* none kept */ }
      for (const q of S.queue) {
        if (q.kind !== 'p' || q.refused || have.has(String(q.k)) || !q.thumb) continue;
        const d = await mzDescOf(`q:${q.key}:${q.at}`, q.thumb);
        if (d) { out.push(d); have.add(String(q.k)); }
      }
      for (const m of S.mine) {
        if (m.kind !== 'p' || m.queued || m.st === 3 || have.has(String(m.k)) || !m.thumbUrl) continue;
        const d = await mzDescOf(`m:${m.id}`, m.thumbUrl);
        if (d) { out.push(d); have.add(String(m.k)); }
      }
      return out;
    }
    // Before a mosaic batch goes: each photo is made again as the chosen square (its own full copy and thumbnail), and
    // one that looks like a photo already sent (or an earlier one of this batch) asks first. true: ready to send.
    async function mzReady(c) {
      for (const it of c.items) {
        if (it.st !== 'ok') continue;
        const key = JSON.stringify(it.crop || null);
        if (it.sq && it.sqKey === key) continue;
        it.sq = null; it.desc = null;
        it.stEl.className = 'st'; it.stEl.textContent = 'Preparing photo…';
        try {
          const r = await EM.image.prepare(it.file, it.crop ? { kind: 'photo', crop: it.crop } : { kind: 'photo' });
          if (S.compose !== c) return false;
          if (!r || !r.display || r.display.length < 1000 || r.display.length > 122880 || !r.thumb || r.thumb.length < 200) throw new Error('size');
          it.sq = r; it.sqKey = key;
          it.desc = await mzDesc(r.thumb);
          if (S.compose !== c) return false;
          it.stEl.textContent = '';
        } catch (e) {
          if (S.compose !== c) return false;
          it.st = 'err'; it.stEl.className = 'st err'; it.stEl.textContent = 'That photo did not open. Try again.';
        }
      }
      if (!window.ESM || !c.items.some((x) => x.st === 'ok')) return true;
      const seen = await mzSeatDescs();
      if (S.compose !== c) return false;
      let ask = null;
      for (const it of c.items) {
        if (it.st !== 'ok' || !it.desc) continue;
        if (!it.dupOk && seen.some((d) => ESM.deltaE(it.desc, 0, d, 0) < MZ_DUP)) { mzAsk(it); ask = ask || it; }
        seen.push(it.desc);
      }
      if (ask) { try { ask.dupEl.querySelector('button').focus(); } catch (e) { /* fine */ } }
      return !ask;
    }
    // The inline question (never window.confirm): "Send anyway" or "Leave it out".
    function mzAsk(it) {
      if (it.dupEl) return;
      const box = document.createElement('div');
      box.className = 'es-dup';
      const p = document.createElement('p');
      p.setAttribute('role', 'status'); p.textContent = 'Looks like the same photo. Send it anyway?';
      const row = document.createElement('div');
      row.className = 'es-row';
      const yes = document.createElement('button'), no = document.createElement('button');
      yes.type = no.type = 'button';
      yes.className = 'es-btn small'; yes.dataset.dup = 'yes'; yes.textContent = 'Send anyway';
      no.className = 'es-btn small ghost'; no.dataset.dup = 'no'; no.textContent = 'Leave it out';
      row.append(yes, no); box.append(p, row);
      it.right.appendChild(box);
      it.dupEl = box;
      composeReady(S.compose);
    }
    function mzAnswer(it, send) {
      if (!it.dupEl) return;
      it.dupEl.remove(); it.dupEl = null;
      if (send) it.dupOk = true;
      else { it.st = 'out'; it.row.classList.add('out'); if (it.cropEl) it.cropEl.tabIndex = -1; }
      const c = S.compose;
      // The last question answered: carry on with the Send the guest tapped.
      if (c && !c.items.some((x) => x.dupEl)) safe(sendCompose)();
      else composeReady(c);
    }
    // The kept full copy of a photo just queued: slot r.k (ES.guest.queueUpload's contract), or from the queue key
    // "<code>/<k>" when a cached older event-sky.js returns only the key.
    async function mzKeep(code, r, it) {
      const k = r && Number.isInteger(r.k) ? r.k : +String((r && r.key) || '').split('/').pop();
      if (!Number.isInteger(k) || !ES.idb || !it.sq) return;
      await ES.idb.put('blobs', `${code}/mzg/${k}`, { b: it.sq.display, d: it.desc || null, at: Date.now() }).catch(() => { /* full: no copy */ });
    }

    // ============================================================================================= banners ===
    function renderBanners(t) {
      const p = S.pub, live = S.live || {};
      const anns = [];
      if (live.ann && live.ann.t) anns.push(live.ann);
      (p.an || []).forEach((a) => { if (a && a.t) anns.push(a); });
      const key = (a) => `${a.id || ''}:${a.at}`;
      const vis = anns.filter((a) => +a.at <= t && t <= +a.at + (+a.cd || 0) * 1000 + 60e3 && !S.annClosed.has(key(a))).sort((a, b) => b.at - a.at);
      const a = vis[0];
      hide($('annBanner'), !a);
      if (a) {
        text($('annText'), a.t);
        const end = +a.at + (+a.cd || 0) * 1000;
        text($('annLeft'), a.cd > 0 && t < end ? fill('{0} left', dur(end - t)) : '');
        $('annBanner').dataset.key = key(a);
      }
      const ch = live.ch;
      const running = !!(ch && ch.t && +ch.end > t);
      hide($('chBanner'), !running);
      if (running) {
        text($('chText'), fill('Photo challenge: {0}', ch.t));
        text($('chLeft'), fill('{0} left', dur(+ch.end - t)));
        hide($('chJoin'), !canSendPhoto(t, true));
      }
      const over = !!(ch && ch.t && +ch.end <= t && t < +ch.end + OVER_SHOW);
      hide($('chOver'), !over);
      hide($('chWinner'), !(over && ch.win && /^[A-Za-z0-9-]{3,40}$/.test(String(ch.win))));
      renderPoll(t);
    }

    // ================================================================================================ poll ===
    // The host's opinion poll (live.po). Two steps, select then Vote, because a vote is final. After voting, a guest
    // sees bars only for rv 'l' and only from 3 votes up (fewer would let people guess who voted what); 'c' waits for the
    // close and 'h' never shows bars here. The card stays OVER_SHOW after the close with the final bars, then folds away.
    const THANKS = "Thanks, your vote is in. Other guests can't see how you voted.";
    const POLL_SAYS = { ok: THANKS, already: 'You already voted', closed: 'The poll closed before your vote was sent', busy: 'Busy, tap Vote again',
      offline: 'No connection. Try again.', noseat: 'Check in to vote' };
    const govLevel = () => { try { return +ES.gov.state().level || 0; } catch (e) { return 0; } };
    const curPoll = () => { try { return ES.polls ? ES.polls.norm(S.live && S.live.po) : null; } catch (e) { return null; } };
    // What this phone voted: an option index, -1 when the server said "already" and the phone did not know which, or null.
    const myVote = (pid) => { try { const m = ES.polls.mine(S.code); return pid in m ? +m[pid] : null; } catch (e) { return null; } };
    function pollState(po) {
      // Per event and poll: two events both have a p1, and this page can move from one to the other.
      if (!S.poll || S.poll.id !== po.id || S.poll.code !== S.code) { S.poll = { code: S.code, id: po.id, sel: -1, busy: false, msg: '' }; S.pollSig = ''; }
      return S.poll;
    }
    function renderPoll(t) {
      const card = $('pollCard'), po = curPoll();
      const on = !!(po && po.o.length >= 2 && S.screen !== 'ended' && t < po.end + OVER_SHOW);
      hide(card, !on);
      if (!on) { pollSchedule(); return; }
      const P = pollState(po), open = t < po.end, mine = myVote(po.id), voted = mine !== null, s = session();
      text($('pollQ'), po.q);
      text($('pollLeft'), open ? fill('{0} left', dur(po.end - t)) : 'Poll closed');
      const choosing = open && !voted;
      hide($('pollOpts'), !choosing);
      if (choosing) drawPollOpts(po, P, !s || P.busy);
      hide($('pollVote'), !(choosing && s));
      $('pollVote').disabled = P.busy || P.sel < 0;
      // Not checked in: the check-in form is on this same page while it is open (or about to open).
      const toForm = choosing && !s && (S.screen === 'join' || S.screen === 'pre');
      hide($('pollCheck'), !toForm);
      let msg = P.msg;
      // The button says it when there is a form to go to; once check-in has closed there is none.
      if (choosing && !s) msg = toForm ? '' : (S.screen === 'closed' ? 'Only checked-in guests can vote' : 'Check in to vote');
      else if (voted && (!msg || msg === POLL_SAYS.busy || msg === POLL_SAYS.offline)) msg = mine >= 0 ? THANKS : 'You already voted';
      text($('pollMsg'), msg);
      // Results.
      const lvl = govLevel(), tt = po.tt || 0;
      let bars = false, note = '';
      // tt is null until a leader (wall or host console) has counted once: no number rather than a wrong 0.
      const votes = (n) => (po.tt === null ? '' : n === 1 ? '1 vote so far' : fill('{0} votes so far', n));
      if (open && voted) {
        if (lvl >= 3) note = 'Results on the big screen';
        else if (po.rv === 'l') { if (po.t && tt >= 3) bars = true; else note = votes(tt); }
        else note = po.rv === 'c' ? 'Results when the poll closes' : 'The host will share the result';
      } else if (!open) {
        if (po.rv === 'h') note = 'The host will share the result';
        // final: bars from 3 votes up (below that the leader publishes no per-option counts), else just the number
        else if (po.fz) { if (po.t && tt >= 3) bars = true; else if (po.tt !== null) note = tt === 1 ? '1 vote' : fill('{0} votes', tt); }
        else {
          // Closed, the final count not here yet (the leader writes it a few seconds after the end; with no console or
          // big screen open, when the host next opens one). Say so, and keep the live bars this guest was watching.
          if (po.rv === 'l' && voted && lvl < 3 && po.t && tt >= 3) bars = true;
          note = 'Counting the final result…';
        }
      }
      hide($('pollBars'), !bars);
      if (bars) drawPollBars(po, mine, !open && po.fz);
      else S.pollSig = '';
      text($('pollNote'), note); hide($('pollNote'), !note);
      // No leader publishing (no wall or host console open): say why the numbers stand still. Only where live numbers
      // are promised (rv 'l'), only once this page has read live/po since voting, and only when tu is older than the
      // leader's 10 s heartbeat plus this page's own interval between reads plus a margin.
      const stale = pollWant(po) && po.rv === 'l' && S.pollGot === `${S.code}:${po.id}` && t - (po.tu || po.at) > 15e3 + pollEvery();
      text($('pollStale'), stale ? "Live results need the big screen or the host's console open" : '');
      hide($('pollStale'), !stale);
      pollSchedule();
    }
    function drawPollOpts(po, P, dis) {
      const box = $('pollOpts');
      const sig = JSON.stringify([S.code, po.id, po.o, P.sel, dis]);
      if (box._sig === sig) return;
      box._sig = sig;
      const had = box.contains(document.activeElement) ? +document.activeElement.dataset.i : -1;
      box.textContent = '';
      po.o.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'es-popt'; b.dataset.i = String(i);
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === P.sel));
        b.tabIndex = (P.sel < 0 ? i === 0 : i === P.sel) ? 0 : -1; // one tab stop for the group; arrows move inside it
        b.disabled = dis;
        const sp = document.createElement('span'); sp.setAttribute('data-no-i18n', ''); sp.textContent = o;
        b.appendChild(sp);
        box.appendChild(b);
      });
      if (had >= 0 && box.children[had] && !dis) { try { box.children[had].focus({ preventScroll: true }); } catch (e) { /* old WebView */ } }
    }
    function drawPollBars(po, mine, final) {
      const t = po.t || [], tt = po.tt || 0, top = Math.max(0, ...t);
      const sig = JSON.stringify([S.code, po.id, t, tt, mine, final]);
      if (S.pollSig === sig) return;
      S.pollSig = sig;
      const box = $('pollBars');
      box.textContent = '';
      po.o.forEach((o, i) => {
        const n = t[i] || 0, pct = tt ? Math.round((n * 100) / tt) : 0;
        const row = document.createElement('div');
        row.className = `es-pbar${final && top > 0 && n === top ? ' win' : ''}`;
        const head = document.createElement('div'); head.className = 'row';
        const lab = document.createElement('span'); lab.className = 'lab';
        const name = document.createElement('span'); name.setAttribute('data-no-i18n', ''); name.textContent = o;
        lab.appendChild(name);
        if (mine === i) { const y = document.createElement('span'); y.className = 'you'; y.textContent = 'Your vote'; lab.appendChild(y); }
        const num = document.createElement('span'); num.className = 'num'; num.setAttribute('data-no-i18n', ''); num.textContent = `${pct}% · ${n}`;
        head.append(lab, num);
        const track = document.createElement('div'); track.className = 'track';
        const fillEl = document.createElement('div'); fillEl.className = 'fill'; fillEl.style.width = `${pct}%`;
        track.appendChild(fillEl);
        row.append(head, track);
        box.appendChild(row);
      });
    }
    async function castVote() {
      const po = curPoll(), P = S.poll;
      if (!po || !P || P.id !== po.id || P.busy || P.sel < 0) return;
      if (!session()) { P.msg = POLL_SAYS.noseat; renderAll(); return; }
      // Vote is disabled while counting and hidden after it: keep a keyboard user's focus on the card's answer line.
      const card = $('pollCard'), hadFocus = card.contains(document.activeElement);
      const keepFocus = (el) => { if (hadFocus && !card.contains(document.activeElement)) { try { el.focus({ preventScroll: true }); } catch (e) { /* old WebView */ } } };
      P.busy = true; P.msg = 'Counting your vote…'; renderAll();
      keepFocus($('pollMsg'));
      let r;
      try { r = await ES.polls.vote(S.code, po, P.sel); } catch (e) { r = e && e.code === 'OFFLINE' ? 'offline' : ''; }
      // A refusal reads as "already voted" while the poll looked open here. But the host may have ended it early and the
      // doorbell not brought that yet: one look at live/po tells the two apart (an end earlier than the one we had is
      // that; the phone's clock, set from a Date header, can be a second behind the server's).
      if (r === 'already' && P.sel >= 0 && myVote(po.id) === -1) {
        try { const cur = await ES.polls.live(S.code); if (cur && cur.id === po.id && (cur.end < po.end || now() >= cur.end)) { r = 'closed'; S.live = Object.assign({}, S.live, { po: cur }); } } catch (e) { /* keep "already" */ }
      } else if (r === 'closed') {
        // Ended early, and the doorbell has not brought the new end yet: take it now, so the card stops offering Vote.
        try { const cur = await ES.polls.live(S.code); if (cur && cur.id === po.id) S.live = Object.assign({}, S.live, { po: cur }); } catch (e) { /* the bell brings it */ }
      }
      P.busy = false;
      P.msg = POLL_SAYS[r] || 'Something went wrong. Try again.';
      renderAll();
      // Still to tap again (busy, offline): back to Vote; otherwise the answer line keeps it.
      const again = $('pollVote');
      if (hadFocus && !again.hidden && !again.disabled && again.offsetParent) { try { again.focus({ preventScroll: true }); } catch (e) { /* old WebView */ } } else keepFocus($('pollMsg'));
      // Voted: read the live numbers now rather than in 6 s (the leader's PATCHes ring no bell).
      if (r === 'ok' || r === 'already') { clearTimeout(S.pollTimer); S.pollTimer = 0; pollFetch(); }
    }
    // Live numbers while this guest has voted and the poll is open: a GET of live/po every 6 s (15 s at governor level
    // 2, none at level 3), only while the page is visible. The close itself comes through the doorbell ('l').
    function pollWant(po) {
      if (!po || !S.code || S.screen === 'ended' || document.hidden || govLevel() >= 3) return false;
      return now() < po.end && myVote(po.id) !== null;
    }
    const pollEvery = () => (govLevel() >= 2 ? 15e3 : 6e3);
    function pollSchedule() {
      if (!pollWant(curPoll())) { clearTimeout(S.pollTimer); S.pollTimer = 0; return; }
      if (!S.pollTimer) S.pollTimer = setTimeout(pollFetch, pollEvery());
    }
    async function pollFetch() {
      S.pollTimer = 0;
      const code = S.code, was = curPoll();
      if (!pollWant(was)) return;
      let po;
      try { po = await ES.polls.live(code); } catch (e) { po = undefined; }
      if (code !== S.code) return;
      if (po !== undefined) {
        const l = Object.assign({}, S.live);
        if (po) l.po = po; else delete l.po;
        S.live = l;
        if (po) S.pollGot = `${code}:${po.id}`;
      }
      renderAll(); // schedules the next one
    }

    // ============================================================================================= guestbook ===
    // The messages this guest may leave (the event's bm, mirrored as pub.bm: 1 on Free, up to 5 on paid plans; ES.limitsOf reads it).
    const bookMax = () => { try { return Math.max(1, ES.limitsOf(S.pub).bm || 1); } catch (e) { return 1; } };
    // What this phone sent, by slot (0 is book/{n}, k is book/{n}-{k}); an older page kept one message as {tx, v, at}.
    function bookList() {
      const b = local().book;
      const list = Array.isArray(b) ? b : b && b.at ? [Object.assign({ s: 0 }, b)] : [];
      return list.filter((x) => x && x.at && Number.isInteger(x.s) && x.s >= 0 && x.s <= 4).sort((x, y) => x.s - y.s);
    }
    const bookOf = (slot) => bookList().find((x) => x.s === slot) || null;
    function nextBookSlot() {
      const used = new Set(bookList().map((x) => x.s));
      for (let k = 0; k < bookMax(); k++) if (!used.has(k)) return k;
      return -1;
    }
    function renderBook(t) {
      const s = session(), p = S.pub;
      const on = !!(s && !S.mz && p.ft && p.ft.gb && t >= p.o && t < p.c + DAY); // off on a photo mosaic (photos only)
      hide($('bookBox'), !on);
      if (!on) return;
      text($('bookHead'), fill('Leave a message for {0}', p.n || p.t || ''));
      const voiceOn = !!(p.cap.vo && p.ft.vo && EM && EM.voice && EM.voice.supported());
      hide($('voiceBox'), !voiceOn);
      const list = bookList(), B = bookMax(), multi = B > 1 || list.length > 1;
      const sent = list.length > 0 && !S.bookEditing; // what this phone sent (the seat session does not expose it)
      hide($('bookSent'), !sent); hide($('bookForm'), sent);
      hide($('bookCancel'), !(multi && S.bookEditing && list.length));
      if (sent) {
        // One message (Free, or a host who kept 1): the message and its Edit button, as always. More: each with its own.
        hide($('bookSentText'), multi); hide($('bookEdit'), multi); hide($('bookList'), !multi);
        if (!multi) text($('bookSentText'), list[0].tx || '');
        else renderBookList(list);
        const left = B - list.length;
        hide($('bookMore'), !(multi && left > 0));
        if (multi && left > 0) text($('bookMore'), fill('Add another message ({0} left)', left));
      }
      updateBookSend();
    }
    function renderBookList(list) {
      const sig = JSON.stringify(list.map((x) => [x.s, x.tx]));
      if (S.sig.book === sig) return;
      S.sig.book = sig;
      const box = $('bookList');
      box.textContent = '';
      for (const x of list) {
        const item = document.createElement('div');
        item.className = 'es-book-item';
        const tx = document.createElement('p');
        tx.className = 'es-sent'; tx.setAttribute('data-no-i18n', ''); tx.textContent = x.tx || '';
        const ed = document.createElement('button');
        ed.type = 'button'; ed.className = 'es-btn ghost'; ed.dataset.slot = String(x.s); ed.textContent = 'Edit your message';
        item.append(tx, ed);
        box.appendChild(item);
      }
    }
    // Opens the form for a slot: an edit fills in what was sent; a new slot starts empty.
    function openBook(slot) {
      S.bookEditing = true; S.bookSlot = slot;
      const b = bookOf(slot);
      $('bookText').value = (b && b.tx) || '';
      resetVoice();
      text($('bookMsg'), '');
      renderAll();
      $('bookText').focus();
    }
    function updateBookSend() {
      const has = !!ES.clean($('bookText').value, 500) || !!(S.voice && S.voice.bytes) || !!(S.bookEditing && bookOf(S.bookSlot));
      // Always shown at full colour (a dimmed button read as missing); an empty tap asks for the message instead.
      $('bookSend').disabled = !!S.rec || !!S.bookBusy;
      if (has && $('bookMsg')._en === 'Write your message first.') text($('bookMsg'), '');
    }
    async function sendBook() {
      const s = session();
      if (!s || S.bookBusy) return;
      // The slot: the one being edited or added; the first form (nothing sent yet) is slot 0.
      const slot = S.bookEditing ? S.bookSlot : (bookList().length ? nextBookSlot() : 0);
      if (slot < 0) { text($('bookMsg'), 'No more messages for this event'); return; }
      const has = !!ES.clean($('bookText').value, 500) || !!(S.voice && S.voice.bytes) || !!(S.bookEditing && bookOf(slot));
      if (!has) { text($('bookMsg'), 'Write your message first.'); try { $('bookText').focus(); } catch (e) { /* fine */ } return; }
      const o = { name: s.name, text: $('bookText').value, slot };
      const v = S.voice;
      if (v && v.bytes) { o.voice = v.bytes; o.mime = v.mime; o.du = v.du; }
      S.bookBusy = true; updateBookSend();
      text($('bookMsg'), 'Sending…');
      try {
        await ES.guest.book(S.code, o);
        const prev = bookOf(slot) || {};
        const entry = { s: slot, tx: ES.clean(o.text, 500), v: !!(v && v.bytes) || !!prev.v, at: Date.now() };
        setLocal({ book: bookList().filter((x) => x.s !== slot).concat([entry]).sort((x, y) => x.s - y.s) });
        S.bookEditing = false;
        resetVoice();
        $('bookText').value = '';
        text($('bookMsg'), '');
        text($('bookSentMsg'), 'Message sent ✓');
      } catch (e) {
        const c = e && e.code, msgs = ['Messages can be changed until a day after the event', 'Voice messages are not on for this event', 'That voice message is too long', 'No more messages for this event'];
        text($('bookMsg'), c === 'OFFLINE' || c === 'QUOTA' ? 'No connection. Try again.' : msgs.includes(e && e.message) ? e.message : 'Could not send. Try again.');
      } finally { S.bookBusy = false; renderAll(); }
    }
    function resetVoice() {
      if (S.rec) { try { S.rec.cancel(); } catch (e) { /* ended */ } S.rec = null; }
      clearInterval(S.recTimer);
      if (S.voice && S.voice.url) URL.revokeObjectURL(S.voice.url);
      S.voice = null;
      const a = $('voicePlay'); try { a.pause(); } catch (e) { /* not playing */ } a.removeAttribute('src');
      hide($('recBtn'), false); $('recBtn').disabled = false;
      hide($('stopBtn'), true); hide($('playBtn'), true); hide($('redoBtn'), true); hide($('recMeter'), true);
      text($('recTime'), ''); text($('voiceErr'), '');
    }
    async function startRec() {
      if (S.rec || !EM || !EM.voice) return;
      text($('voiceErr'), '');
      $('recBtn').disabled = true;
      let rec;
      try {
        rec = await EM.voice.record({ maxMs: 60000, onLevel: (l) => { const bar = $('recMeter').firstElementChild; if (bar) bar.style.width = `${Math.round(Math.min(1, l) * 100)}%`; } });
      } catch (e) {
        $('recBtn').disabled = false;
        text($('voiceErr'), e && e.code === 'NO_MIC' ? 'Allow the microphone to record a voice message.' : "Voice messages don't work on this phone.");
        return;
      }
      S.rec = rec;
      hide($('recBtn'), true); hide($('stopBtn'), false); hide($('recMeter'), false); hide($('playBtn'), true); hide($('redoBtn'), true);
      const tickRec = () => text($('recTime'), `${dur(rec.elapsed())} / 1:00`);
      tickRec(); S.recTimer = setInterval(tickRec, 250);
      updateBookSend();
      rec.done.then((r) => {
        if (S.rec !== rec) return;
        S.rec = null; clearInterval(S.recTimer);
        S.voice = { bytes: r.bytes, mime: r.mime, du: r.du, url: URL.createObjectURL(new Blob([r.bytes], { type: r.mime })) };
        hide($('stopBtn'), true); hide($('recMeter'), true); hide($('playBtn'), false); hide($('redoBtn'), false);
        text($('recTime'), dur(r.du));
        updateBookSend();
      }, (e) => {
        if (S.rec !== rec) return;
        S.rec = null; clearInterval(S.recTimer);
        hide($('stopBtn'), true); hide($('recMeter'), true); hide($('recBtn'), false); $('recBtn').disabled = false;
        text($('recTime'), '');
        if (!(e && e.code === 'CANCELLED')) text($('voiceErr'), 'Nothing was recorded. Try again.');
        updateBookSend();
      });
    }

    // ================================================================================================= RSVP ===
    const rsvpOn = () => !!(S.pub && S.pub.cap.rs && S.pub.ft.rs && now() < S.pub.c);
    function renderRsvp() {
      const on = rsvpOn() && ['pre', 'join', 'status'].includes(S.screen);
      hide($('rsvpBox'), !on);
      if (!on) return;
      const mine = ES.rsvp.mine(S.code);
      hide($('rsvpDone'), !mine);
      if (mine) text($('rsvpDone'), fill('Thank you! You can change this until {0}.', fmtDate(S.pub.c)));
    }
    function openRsvp() {
      if (!rsvpOn()) return;
      const p = S.pub, mine = ES.rsvp.mine(S.code) || {}, s = session();
      const list = $('rsvpFns');
      list.textContent = '';
      (p.fns || []).forEach((f) => {
        const li = document.createElement('li');
        const t = document.createElement('span');
        t.className = 't'; t.id = `rf-${f.id}`; t.textContent = f.n;
        if (+f.at > 0) { const w = document.createElement('span'); w.className = 'when'; w.textContent = fmtWhen(f.at); t.appendChild(w); }
        const st = document.createElement('span');
        st.className = 'es-stepper';
        const minus = document.createElement('button'), plus = document.createElement('button'), out = document.createElement('output');
        minus.type = plus.type = 'button';
        minus.textContent = '−'; plus.textContent = '+';
        minus.setAttribute('aria-label', 'Fewer people'); plus.setAttribute('aria-label', 'More people');
        minus.setAttribute('aria-describedby', t.id); plus.setAttribute('aria-describedby', t.id);
        minus.dataset.step = '-1'; plus.dataset.step = '1';
        out.dataset.fn = f.id; out.setAttribute('aria-live', 'polite'); out.setAttribute('aria-labelledby', t.id);
        const v = Math.max(0, Math.min(20, Math.round(+((mine.fns || {})[f.id]) || 0)));
        out.value = String(v); out.textContent = String(v);
        minus.disabled = v <= 0; plus.disabled = v >= 20;
        st.append(minus, out, plus);
        li.append(t, st);
        list.appendChild(li);
      });
      hide($('rsvpFnBox'), !(p.fns || []).length);
      $('rsvpName').value = mine.name || (s && s.name) || ES.clean($('nameIn').value, 40) || '';
      $('rsvpPhone').value = mine.phone || '';
      $('rsvpDiet').value = mine.diet || '';
      $('rsvpNote').value = mine.note || '';
      $('rsvpMsg').className = 'msg'; text($('rsvpMsg'), '');
      openSheet('sheetRsvp');
    }
    async function sendRsvp() {
      const name = ES.clean($('rsvpName').value, 40);
      const msg = $('rsvpMsg');
      msg.className = 'msg';
      if (!name) { text(msg, 'Please write your name.'); $('rsvpName').focus(); return; }
      const fns = {};
      document.querySelectorAll('#rsvpFns output[data-fn]').forEach((o) => { fns[o.dataset.fn] = Math.max(0, Math.min(20, +o.value || 0)); });
      const btn = $('rsvpSend');
      btn.disabled = true; text(msg, 'Sending…');
      try {
        await ES.rsvp.save(S.code, { name, phone: $('rsvpPhone').value, fns, diet: $('rsvpDiet').value, note: $('rsvpNote').value });
        msg.className = 'msg ok';
        text(msg, fill('Thank you! You can change this until {0}.', fmtDate(S.pub.c)));
        renderRsvp();
      } catch (e) {
        msg.className = 'msg err';
        const c = e && e.code, known = ['Check the phone number', 'Could not change your RSVP', 'Could not send your RSVP. Try again.'];
        text(msg, c === 'CLOSED' ? 'RSVP has closed' : c === 'OFFLINE' || c === 'QUOTA' ? 'No connection. Try again.'
          : known.includes(e && e.message) ? e.message : 'Could not send your RSVP. Try again.');
      } finally { btn.disabled = false; }
    }

    // ========================================================================================= compose sheet ===
    function fillMissions(sel, m) {
      const p = S.pub, ch = S.live && S.live.ch, t = now();
      sel.textContent = '';
      sel.add(new Option('No mission', ''));
      (p.ms || []).forEach((x) => { if (x && x.id && x.t) sel.add(hostOpt(x.t, x.id)); });
      if (ch && ch.id && ch.t && +ch.end > t) sel.add(new Option(fill('Photo challenge: {0}', ch.t), ch.id));
      sel.value = [...sel.options].some((o) => o.value === m) ? m : '';
      hide($('missionPick'), sel.options.length < 2);
    }
    function endCompose() {
      const c = S.compose;
      if (!c) return;
      S.compose = null;
      if (c.ac) { try { c.ac.abort(); } catch (e) { /* done */ } }
      (c.items || []).forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      if (c.url) URL.revokeObjectURL(c.url);
      const v = $('videoPrev'); try { v.pause(); } catch (e) { /* idle */ } v.removeAttribute('src'); try { v.load(); } catch (e) { /* idle */ }
      $('composeItems').textContent = '';
    }
    function openPhotos(files, m) {
      const t = now();
      if (!canSendPhoto(t, m)) { toast(isOpen(t) ? 'No photos left. Thank you for sharing!' : 'Uploads have closed for this event.'); return; }
      const left = ES.guest.slotsLeft(S.code), disp = dispActive(t);
      const max = disp ? shots(left) : photosFor(left, m);
      const list = [...files].slice(0, max);
      if (!list.length) return;
      closeSheet();
      // A photo mosaic: each photo is a square the guest drags into place (the uploaded square is the tile).
      const mz = !!S.mz;
      const c = S.compose = { kind: 'p', gen: ++S.composeGen, mz, items: list.map((file) => ({ file, st: 'prep' })) };
      text($('composeHead'), disp ? 'Take a photo' : 'Add photos');
      const n = max, pg = (session() || {}).pg || n;
      text($('composeLeft'), mz && !disp ? fill('{0} of {1} photos left', n, pg)
        : n === 1 ? (disp ? '1 shot left' : '1 photo left') : fill(disp ? '{0} shots left' : '{0} photos left', n));
      hide($('composeLeft'), false);
      hide($('videoBox'), true);
      hide($('mzConsent'), !mz);
      const box = $('composeItems');
      box.textContent = '';
      c.items.forEach((it, i) => {
        const row = document.createElement('div');
        row.className = mz ? 'es-item mz' : 'es-item';
        row.dataset.i = String(i);
        const img = document.createElement('img');
        img.className = 'pv'; img.alt = '';
        let crop = null;
        if (mz) {
          img.className = ''; img.draggable = false;
          crop = document.createElement('div');
          crop.className = 'es-crop still'; crop.tabIndex = 0;
          crop.setAttribute('role', 'slider'); crop.setAttribute('aria-label', T('Drag to choose the square'));
          crop.setAttribute('aria-valuemin', '0'); crop.setAttribute('aria-valuemax', '100'); crop.setAttribute('aria-valuenow', '50');
          crop.appendChild(img);
        }
        const right = document.createElement('div');
        const st = document.createElement('p');
        st.className = 'st'; st.textContent = 'Preparing photo…';
        const lab = document.createElement('label');
        lab.className = 'sr'; lab.htmlFor = `cap-${i}`; lab.textContent = 'Add a caption (optional)';
        const cap = document.createElement('input');
        cap.type = 'text'; cap.id = `cap-${i}`; cap.maxLength = 80; cap.placeholder = 'Add a caption (optional)';
        let hint = null;
        if (mz) { hint = document.createElement('p'); hint.className = 'hint'; hint.hidden = true; hint.textContent = 'Drag to choose the square'; right.append(hint); }
        right.append(st, lab, cap);
        row.append(crop || img, right);
        box.appendChild(row);
        Object.assign(it, { row, img, right, stEl: st, capEl: cap, cropEl: crop, hintEl: hint, t: 0.5 });
        if (crop) cropWire(it);
      });
      fillMissions($('composeM'), m);
      text($('composeMsg'), '');
      $('composeSend').disabled = true;
      openSheet('sheetCompose');
      prepPhotos(c);
    }
    async function prepPhotos(c) {
      for (const it of c.items) {
        if (S.compose !== c) return;
        try {
          if (!EM || !EM.image) throw new Error('no EM');
          const r = await EM.image.prepare(it.file, { kind: 'photo' });
          if (S.compose !== c) return;
          if (!r || !r.display || r.display.length < 1000 || r.display.length > 122880 || !r.thumb || r.thumb.length < 200) throw new Error('size');
          it.prep = r; it.st = 'ok';
          it.url = jpegUrl(r.display); it.img.src = it.url;
          it.stEl.textContent = '';
          if (it.cropEl) {
            // The whole upright picture to drag on; the square starts in the middle (EM.image.prepare's crop at Send).
            it.iw = r.w; it.ih = r.h;
            cropSet(it, 0.5);
            const still = r.w === r.h;
            it.cropEl.classList.toggle('still', still); it.hintEl.hidden = still;
          }
        } catch (e) {
          if (S.compose !== c) return;
          it.st = 'err';
          it.stEl.className = 'st err'; it.stEl.textContent = 'That photo did not open. Try again.';
        }
        composeReady(c);
      }
    }
    // Send waits for every photo to be prepared and, on a photo mosaic, for any "same photo?" question to be answered
    // (and stays off while a Send is making and sending the squares).
    function composeReady(c) {
      if (!c || S.compose !== c || c.kind !== 'p') return;
      $('composeSend').disabled = !!c.busy || !c.items.some((x) => x.st === 'ok') || c.items.some((x) => x.st === 'prep') || c.items.some((x) => x.dupEl);
    }
    async function openVideo(file, m) {
      const t = now();
      if (!session() || !isOpen(t) || !ES.guest.slotsLeft(S.code).videos) { toast(isOpen(t) ? 'Video slots for this event are full.' : 'Uploads have closed for this event.'); return; }
      closeSheet();
      const c = S.compose = { kind: 'v', gen: ++S.composeGen, file, url: URL.createObjectURL(file), dur: 0, prep: null, prepP: null, prepStart: -1, ac: null };
      text($('composeHead'), 'Add a 15-second video');
      hide($('composeLeft'), true);
      hide($('mzConsent'), true);
      $('composeItems').textContent = '';
      hide($('videoBox'), false); hide($('trimBox'), true); hide($('videoProg'), true);
      $('videoCap').value = '';
      const v = $('videoPrev');
      v.muted = false; v.controls = true; v.src = c.url; // the guest's own clip, played by their tap: with its sound
      fillMissions($('composeM'), m);
      text($('composeMsg'), '');
      $('composeSend').disabled = true;
      openSheet('sheetCompose');
      try {
        if (!EM || !EM.video) throw Object.assign(new Error('no EM'), { code: 'UNSUPPORTED' });
        const info = await EM.video.probe(file);
        if (S.compose !== c) return;
        c.dur = Math.round(info.duration * 1000);
      } catch (e) {
        if (S.compose !== c) return;
        text($('composeMsg'), e && e.code === 'UNSUPPORTED' ? "Videos can't be prepared on this phone." : 'That video did not open. Try again.');
        return;
      }
      if (c.dur > 15200) {
        const r = $('trimIn');
        r.min = '0'; r.max = String(Math.max(0, (c.dur - 15000) / 1000).toFixed(1)); r.value = '0';
        trimLabel();
        hide($('trimBox'), false);
      } else prepVideo(0).catch(() => { /* shown in the sheet */ });
      $('composeSend').disabled = false;
    }
    function trimLabel() {
      const c = S.compose; if (!c) return;
      const a = +$('trimIn').value * 1000, b = Math.min(c.dur, a + 15000);
      text($('trimOut'), `${dur(a)} – ${dur(b)}`);
    }
    function progress(pc) {
      hide($('videoProg'), false);
      text($('videoProgText'), fill('Preparing video… {0}%', Math.max(0, Math.min(100, Math.round(pc)))));
      $('videoProgBar').style.width = `${Math.max(0, Math.min(100, pc))}%`;
    }
    function prepVideo(startMs) {
      const c = S.compose;
      if (!c || c.kind !== 'v') return Promise.reject(new Error('no video'));
      if (c.prepP && c.prepStart === startMs) return c.prepP;
      if (c.ac) { try { c.ac.abort(); } catch (e) { /* done */ } }
      const ac = c.ac = new AbortController();
      c.prepStart = startMs; c.prep = null;
      progress(0);
      text($('composeMsg'), '');
      const mark = S.pub && (S.pub.mk || (S.pub.cap || {}).mk) ? { plan: 'free' } : null; // the brand mark in free events' videos
      c.prepP = EM.video.prepare(c.file, { startMs, maxMs: 15000, mark, signal: ac.signal, onProgress: (pc) => { if (S.compose === c && c.ac === ac) progress(pc); } })
        .then((r) => {
          if (S.compose !== c || c.ac !== ac) return null;
          c.prep = r; progress(100);
          if (r.flashy) text($('composeMsg'), 'This video flashes a lot, so it will play dimmed on the screen.');
          return r;
        }, (e) => {
          if (c.ac === ac) c.prepP = null; // a later tap tries again
          if (S.compose === c && c.ac === ac && !(e && e.code === 'CANCELLED')) {
            hide($('videoProg'), true);
            const code = e && e.code;
            text($('composeMsg'), code === 'TOO_BIG' ? 'That video is too big' : code === 'UNSUPPORTED' ? "Videos can't be prepared on this phone." : 'That video did not open. Try again.');
          }
          throw e;
        });
      c.prepP.catch(() => { /* awaited by sendCompose, or abandoned */ });
      return c.prepP;
    }
    async function sendCompose() {
      const c = S.compose;
      if (!c) return;
      const btn = $('composeSend');
      btn.disabled = true;
      const m = $('composeM').value, fn = currentFn();
      if (c.kind === 'p') {
        if (c.busy) return;
        if (c.mz) {
          // A photo mosaic: the chosen squares, and the duplicate question first (inline; answering it sends). One Send
          // at a time: until it has sent (or asks), the crops hold still and Send stays off, so a drag or a second tap
          // can neither start a second batch nor swap a square (or the uncropped photo) for the one on the screen.
          c.busy = true;
          let go = false;
          try { go = await mzReady(c); } finally { c.busy = false; }
          if (S.compose !== c) return;
          if (!go) { composeReady(c); return; }
          if (!c.items.some((x) => x.st === 'ok')) {
            if (c.items.some((x) => x.st === 'out')) closeSheet(); else btn.disabled = false; // all left out: nothing to send
            return;
          }
          c.busy = true;
        }
        let sent = 0;
        try {
          for (const it of c.items.filter((x) => x.st === 'ok')) {
            const P = c.mz ? it.sq : it.prep; // the mosaic square, else the photo as prepared
            try {
              const r = await ES.guest.queueUpload(S.code, { kind: 'p', blob: P.display, thumb: P.thumb, w: P.w, h: P.h, fn, m, cp: it.capEl.value });
              sent++;
              if (c.mz) await mzKeep(S.code, r, it);
            } catch (e) {
              text($('composeMsg'), e && e.code === 'FULL' ? 'No photos left. Thank you for sharing!' : 'Could not send. Try again.');
              break;
            }
          }
        } finally { c.busy = false; }
        if (sent) { closeSheet(); afterSend(); } else btn.disabled = false;
        return;
      }
      const start = c.dur > 15200 ? Math.round(+$('trimIn').value * 1000) : 0;
      let r;
      try { r = await prepVideo(start); } catch (e) { if (S.compose === c) btn.disabled = false; return; }
      if (!r || S.compose !== c) return;
      try {
        await ES.guest.queueUpload(S.code, { kind: 'v', blob: r.bytes, thumb: r.poster, w: r.w, h: r.h, du: r.du, fn, m, cp: $('videoCap').value });
      } catch (e) {
        text($('composeMsg'), e && e.code === 'FULL' ? 'Video slots for this event are full.' : e && /too big/.test(e.message || '') ? 'That video is too big' : 'Could not send. Try again.');
        btn.disabled = false;
        return;
      }
      closeSheet();
      toast(r.flashy ? 'This video flashes a lot, so it will play dimmed on the screen.' : r.audio ? 'Sent with its sound. The big screen plays videos without sound.' : 'This video was sent without sound.', 5000);
      afterSend();
    }
    function afterSend() {
      if (S.watch) S.watch.busy();
      refreshMine();
    }

    // ================================================================================== winner and report ===
    async function openWinner() {
      const ch = S.live && S.live.ch;
      if (!ch || !ch.win) return;
      const id = String(ch.win);
      S.winnerId = id;
      const box = $('winMedia');
      box.textContent = '';
      if (S.winnerUrl) { URL.revokeObjectURL(S.winnerUrl); S.winnerUrl = ''; }
      hide($('reportBtn'), true); hide($('reasons'), true);
      text($('reportMsg'), ''); text($('winMsg'), 'Loading…');
      openSheet('sheetWinner');
      let d = null, failed = '';
      try { [d] = await ES.media.get(S.code, [id], { select: ['d', 'kd', 'st', 'w', 'h'], auth: false }); } catch (e) { failed = e && e.code; }
      if (S.winnerId !== id || !S.sheet || S.sheet.id !== 'sheetWinner') return;
      if (!d || !d.d || !d.d.length) { text($('winMsg'), failed === 'OFFLINE' ? 'No connection. Try again.' : 'This photo is no longer available.'); return; }
      text($('winMsg'), '');
      const video = d.kd === 'v';
      const type = video ? ((EM && EM.sniff && EM.sniff.bytes && EM.sniff.bytes(d.d.subarray(0, 64))) || 'video/mp4') : 'image/jpeg';
      S.winnerUrl = URL.createObjectURL(new Blob([d.d], { type }));
      let el;
      if (video) { el = document.createElement('video'); el.muted = false; el.playsInline = true; el.controls = true; el.loop = true; el.setAttribute('playsinline', ''); }
      else { el = document.createElement('img'); el.alt = 'Winner!'; }
      el.className = 'es-winner'; el.src = S.winnerUrl;
      box.appendChild(el);
      let done = {};
      try { done = JSON.parse(localStorage.getItem(`luts:es-rep:${S.code}`) || '{}') || {}; } catch (e) { done = {}; }
      if (done[id]) text($('reportMsg'), 'Thanks — the hosts will check it.');
      else hide($('reportBtn'), false);
    }
    async function sendReport(why) {
      const id = S.winnerId;
      if (!id) return;
      document.querySelectorAll('#reasons button').forEach((b) => { b.disabled = true; });
      try {
        await ES.report(S.code, id, why);
        hide($('reasons'), true); hide($('reportBtn'), true);
        text($('reportMsg'), 'Thanks — the hosts will check it.');
      } catch (e) {
        text($('reportMsg'), e && (e.code === 'OFFLINE' || e.code === 'QUOTA') ? 'No connection. Try again.' : 'Could not send. Try again.');
      } finally { document.querySelectorAll('#reasons button').forEach((b) => { b.disabled = false; }); }
    }

    // ================================================================================================ erase ===
    async function doErase() {
      const go = $('delGo');
      go.disabled = true; text($('delMsg'), '');
      try { await ES.guest.erase(S.code); } catch (e) {
        text($('delMsg'), e && (e.code === 'OFFLINE' || e.code === 'QUOTA') ? 'No connection. Try again.' : 'Could not delete everything. Ask the hosts.');
        go.disabled = false;
        return;
      }
      go.disabled = false;
      mzStop();
      await mzForget(S.code); // a photo mosaic guest's full copies on this phone
      clearLocal();
      resetForm();
      resetVoice();
      S.status = null; S.mine = []; S.queue = []; S.bookEditing = false; S.stateKind = '';
      S.sig.mine = S.sig.missions = S.sig.book = '';
      closeSheet();
      route();
      refreshMine();
      toast('Deleted. Thank you for coming!', 6000);
      text($('joinMsg'), 'Deleted. Thank you for coming!');
    }
    function resetForm() {
      cancelPending();
      $('nameIn').value = ''; $('wishIn').value = '';
      setSelfie(null);
      text($('selfieText'), 'Tap to take a selfie');
      document.querySelectorAll('#ticks input').forEach((cb) => { cb.checked = false; });
      S.noticeVersion = -1;
      renderNotice();
      updateJoin();
    }
    function onEnded() {
      if (S.ended) return;
      S.ended = true;
      clearLocal();
      mzStop();
      mzForget(S.code);
      cancelPending();
      if (S.watch) { S.watch.stop(); S.watch = null; }
    }

    // ================================================================================================ render ===
    function renderPre(t) {
      if (S.screen !== 'pre') return;
      const left = S.pub.o - t;
      if (left > DAY) { text($('preIn'), fill('Check-in opens on {0}', fmtWhen(S.pub.o))); hide($('preWhen'), true); }
      else { text($('preIn'), fill('Check-in opens in {0}', dur(left))); text($('preWhen'), fmtWhen(S.pub.o)); hide($('preWhen'), false); }
    }
    function renderAll() {
      if (!S.pub) return;
      const t = now();
      try {
        renderPre(t);
        if (S.screen === 'pre' || S.screen === 'join') updateJoin();
        if (S.screen === 'status') { renderStatus(t); renderMine(t); renderSend(t); }
        renderMz();
        renderMissions(t);
        renderGallery();
        renderBook(t);
        renderRsvp();
        hide($('delBox'), !(session() && S.screen === 'status'));
        if (S.screen === 'ended') text($('endedText'), fill('This event has ended. Photos were kept until {0}.', fmtDate(S.pub.x)));
        renderBanners(t);
        hide($('foot'), !(S.pub.mk && !window.LUTSNative));
      } catch (e) { /* a render problem must not stop the page */ }
    }
    function tick() {
      if (!S.pub) return;
      if (wantScreen() !== S.screen) { route(); return; }
      const t = now();
      renderPre(t);
      if (S.screen === 'status') { renderStatus(t); renderSend(t); renderMine(t); if (S.mz) renderMz(); }
      renderBanners(t);
    }

    // ================================================================================================ sheets ===
    function openSheet(id) {
      if (S.sheet && S.sheet.id !== id) closeSheet(true);
      const el = $(id);
      if (!S.sheet) S.opener = document.activeElement;
      el.hidden = false; S.sheet = el;
      document.body.classList.add('es-locked');
      const h = el.querySelector('h2');
      if (h) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) { /* old WebView */ } }
    }
    function closeSheet(keepFocus) {
      const el = S.sheet;
      if (!el) return false;
      el.hidden = true; S.sheet = null;
      document.body.classList.remove('es-locked');
      if (el.id === 'sheetCompose') endCompose();
      if (el.id === 'sheetWinner') {
        const v = el.querySelector('video'); if (v) { try { v.pause(); } catch (e) { /* idle */ } }
        $('winMedia').textContent = '';
        if (S.winnerUrl) { URL.revokeObjectURL(S.winnerUrl); S.winnerUrl = ''; }
        S.winnerId = '';
      }
      const op = S.opener; S.opener = null;
      if (!keepFocus && op && document.contains(op) && op.focus) { try { op.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
      return true;
    }
    function trapFocus(e) {
      if (!S.sheet || e.key !== 'Tab') return;
      const f = [...S.sheet.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((x) => !x.disabled && !x.closest('[hidden]') && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !S.sheet.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    // ============================================================================================ language ===
    function initLang() {
      const sel = $('langPick');
      const langs = (window.LUTSLang && Array.isArray(LUTSLang.langs) && LUTSLang.langs.length) ? LUTSLang.langs
        : [['auto', 'Phone language'], ['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'],
          ['gu', 'ગુજરાતી'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ']];
      langs.forEach(([c, n]) => sel.add(new Option(c === 'auto' ? T(n) : n, c)));
      let cur = 'auto';
      try { cur = localStorage.getItem(LANG_KEY) || 'auto'; } catch (e) { /* blocked */ }
      sel.value = LANG_CODES.includes(cur) ? cur : 'auto';
      sel.setAttribute('aria-label', T('Language'));
      // An explicit choice is this page's own (luts:es-lang); the game's language (luts:lang) is never touched.
      sel.addEventListener('change', () => {
        try { localStorage.setItem(LANG_KEY, sel.value); } catch (e) { /* blocked: this visit only */ }
        location.reload();
      });
    }

    // ============================================================================== sparkles (§4.24: gentle) ===
    // Slow gold twinkles only: each dot's alpha drifts between 0.22 and 0.52 over 10–40 s, so nothing ever flashes.
    function initSparkles() {
      const cv = $('sparkle');
      const g = cv && cv.getContext && cv.getContext('2d');
      if (!g) return;
      const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      const dots = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.5 + 0.4, p: Math.random() * 6.283, s: 0.15 + Math.random() * 0.45 }));
      let w = 0, h = 0, dpr = 1, last = 0;
      function draw(tm) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        for (const d of dots) {
          const a = reduce ? 0.35 : 0.22 + 0.3 * (1 + Math.sin(d.p + (tm / 1000) * d.s)) / 2;
          g.fillStyle = `rgba(255,214,120,${a.toFixed(3)})`;
          g.beginPath(); g.arc(d.x * w, d.y * h, d.r, 0, 6.283); g.fill();
        }
      }
      function fit() {
        dpr = Math.min(2, window.devicePixelRatio || 1); w = window.innerWidth; h = window.innerHeight;
        cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
        draw(performance.now());
      }
      function loop(tm) { if (!document.hidden && tm - last > 66) { last = tm; draw(tm); } requestAnimationFrame(loop); }
      window.addEventListener('resize', fit);
      fit();
      if (!reduce) requestAnimationFrame(loop);
    }

    // ================================================================================================ events ===
    function bind() {
      $('scrCode').addEventListener('submit', safe((e) => {
        e.preventDefault();
        const c = ES.events.normCode($('codeIn').value);
        if (!ES.CODE_RE.test(c)) { codeError(); return; }
        $('codeIn').removeAttribute('aria-invalid'); text($('codeErr'), '');
        openEvent(c);
      }));
      $('codeIn').addEventListener('input', () => { $('codeIn').removeAttribute('aria-invalid'); text($('codeErr'), ''); });

      $('scrJoin').addEventListener('submit', safe((e) => { e.preventDefault(); return submitJoin(); }));
      ['nameIn', 'wishIn', 'fnIn'].forEach((id) => $(id).addEventListener('input', () => { cancelPending(); updateJoin(); }));
      $('wishIn').addEventListener('focus', () => { lastWish = $('wishIn'); });
      $('addWishBtn').addEventListener('click', () => {
        const box = $('moreWishes');
        if (box.querySelectorAll('input').length < moreMax()) wishRow(box, '').focus();
        hide($('addWishBtn'), box.querySelectorAll('input').length >= moreMax());
      });
      $('wishesAdd').addEventListener('click', () => { const ed = $('wishesEdit'); if (ed.querySelectorAll('input').length < moreMax()) wishRow(ed, '').focus(); hide($('wishesAdd'), ed.querySelectorAll('input').length >= moreMax()); });
      $('wishesSave').addEventListener('click', async () => {
        const code = S.code; text($('wishesMsg'), T('Saving…'));
        try { await ES.guest.setWishes(code, moreValues($('wishesEdit'))); text($('wishesMsg'), T('Wishes saved')); } catch (e) { text($('wishesMsg'), T('Could not save these wishes. Try again.')); }
      });
      $('fnIn').addEventListener('change', () => { cancelPending(); updateJoin(); });
      $('ticks').addEventListener('change', () => { cancelPending(); if ($('joinMsg')._en === 'Tick both boxes to continue.') text($('joinMsg'), ''); updateJoin(); });
      $('selfieIn').addEventListener('change', safe(() => { const f = $('selfieIn').files[0]; $('selfieIn').value = ''; return onSelfie(f); }));

      const pick = (inp, fn) => inp.addEventListener('change', safe(() => { const files = [...(inp.files || [])]; inp.value = ''; if (files.length) return fn(files); return undefined; }));
      pick($('photoIn'), (f) => openPhotos(f, ''));
      pick($('shotIn'), (f) => openPhotos(f, ''));
      pick($('chFile'), (f) => openPhotos(f, (S.live && S.live.ch && S.live.ch.id) || ''));
      pick($('videoIn'), (f) => openVideo(f[0], ''));
      $('missionList').addEventListener('change', safe((e) => {
        const inp = e.target;
        if (!inp || inp.type !== 'file') return undefined;
        const files = [...(inp.files || [])]; const m = inp.dataset.m || ''; inp.value = '';
        return files.length ? openPhotos(files, m) : undefined;
      }));
      $('mineList').addEventListener('click', safe(async (e) => {
        const b = e.target.closest('button[data-key]');
        if (!b) return;
        b.disabled = true;
        await ES.guest.drop(S.code, b.dataset.key);
        // a photo mosaic's kept full copy of that slot goes with it ("<code>/<k>")
        const k = String(b.dataset.key).split('/').pop();
        if (S.mz && ES.idb && /^\d+$/.test(k)) await ES.idb.del('blobs', `${S.code}/mzg/${k}`).catch(() => {});
        refreshMine();
      }));
      $('composeSend').addEventListener('click', safe(sendCompose));
      // photo mosaic: the "same photo?" answers in the compose sheet, the picture card's buttons
      $('composeItems').addEventListener('click', safe((e) => {
        const b = e.target.closest('button[data-dup]'), row = b && b.closest('.es-item'), c = S.compose;
        if (!b || !row || !c || c.kind !== 'p') return;
        const it = c.items[+row.dataset.i];
        if (it) mzAnswer(it, b.dataset.dup === 'yes');
      }));
      $('mzShow').addEventListener('click', safe(mzOpen));
      $('mzFind').addEventListener('click', safe(mzFindToggle));
      let mzResize = 0;
      window.addEventListener('resize', () => { clearTimeout(mzResize); if (S.mzView) mzResize = setTimeout(() => mzDraw(false), 200); });
      $('trimIn').addEventListener('input', () => {
        trimLabel();
        const c = S.compose;
        if (c && c.ac && c.prepStart !== Math.round(+$('trimIn').value * 1000)) { try { c.ac.abort(); } catch (x) { /* done */ } c.prepP = null; hide($('videoProg'), true); }
        const v = $('videoPrev');
        try { v.currentTime = +$('trimIn').value; } catch (x) { /* not seekable yet */ }
      });

      $('saveGallery').addEventListener('click', safe(async () => {
        const k = galleryKey();
        if (!k) return;
        const url = ES.urls.gallery(S.code, { k });
        const r = EM && EM.share ? await EM.share({ title: S.pub.t, text: ES.caption('gallery', { title: S.pub.t, url }) }) : 'unsupported';
        if (r === 'copied') toast('Link copied');
        else if (r === 'unsupported') { const inp = $('galleryUrl'); inp.value = url; hide(inp, false); inp.focus(); inp.select(); }
      }));

      $('bookForm').addEventListener('submit', safe((e) => { e.preventDefault(); return sendBook(); }));
      $('bookText').addEventListener('input', updateBookSend);
      $('bookEdit').addEventListener('click', () => { const l = bookList(); openBook(l.length ? l[0].s : 0); });
      $('bookList').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-slot]');
        if (b) openBook(+b.dataset.slot);
      });
      $('bookMore').addEventListener('click', () => { const k = nextBookSlot(); if (k >= 0) openBook(k); });
      $('bookCancel').addEventListener('click', () => { S.bookEditing = false; resetVoice(); $('bookText').value = ''; text($('bookMsg'), ''); renderAll(); });
      $('recBtn').addEventListener('click', safe(startRec));
      $('stopBtn').addEventListener('click', () => { if (S.rec) S.rec.stop().catch(() => { /* handled in done */ }); });
      $('playBtn').addEventListener('click', safe(() => {
        const a = $('voicePlay');
        if (!S.voice) return undefined;
        if (a.getAttribute('src') !== S.voice.url) a.src = S.voice.url;
        a.currentTime = 0;
        return a.play().catch(() => { /* autoplay refused */ });
      }));
      $('redoBtn').addEventListener('click', () => { resetVoice(); updateBookSend(); });

      $('rsvpBtn').addEventListener('click', safe(openRsvp));
      $('rsvpForm').addEventListener('submit', safe((e) => { e.preventDefault(); return sendRsvp(); }));
      $('rsvpFns').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-step]');
        if (!b) return;
        const out = b.parentElement.querySelector('output');
        const v = Math.max(0, Math.min(20, (+out.value || 0) + (+b.dataset.step)));
        out.value = String(v); out.textContent = String(v);
        const [minus, , plus] = b.parentElement.children;
        minus.disabled = v <= 0; plus.disabled = v >= 20;
      });

      $('delBtn').addEventListener('click', () => { text($('delMsg'), ''); openSheet('sheetDelete'); });
      $('delGo').addEventListener('click', safe(doErase));

      $('chWinner').addEventListener('click', safe(openWinner));
      $('reportBtn').addEventListener('click', () => { hide($('reportBtn'), true); hide($('reasons'), false); const f = $('reasons').querySelector('button'); if (f) f.focus(); });
      $('reasons').addEventListener('click', safe((e) => { const b = e.target.closest('button[data-why]'); return b ? sendReport(b.dataset.why) : undefined; }));
      $('pollOpts').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-i]');
        if (!b || b.disabled || !S.poll || S.poll.busy) return;
        S.poll.sel = +b.dataset.i;
        if (S.poll.msg !== POLL_SAYS.busy && S.poll.msg !== POLL_SAYS.offline) S.poll.msg = '';
        renderAll();
      });
      // Radio-group keys: the arrows move the choice (and focus) around the options.
      $('pollOpts').addEventListener('keydown', (e) => {
        const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        const b = e.target.closest('button[data-i]'), P = S.poll;
        if (!b || !(e.key in keys) || !P || P.busy) return;
        e.preventDefault();
        const n = $('pollOpts').children.length;
        P.sel = (+b.dataset.i + keys[e.key] + n) % n;
        renderAll();
        const nb = $('pollOpts').children[P.sel]; if (nb) nb.focus();
      });
      $('pollVote').addEventListener('click', safe(castVote));
      $('pollCheck').addEventListener('click', () => {
        const f = $('scrJoin');
        try { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* old WebView */ }
        try { $('nameIn').focus({ preventScroll: true }); } catch (e) { /* hidden */ }
      });
      // hidden: the poll's results stop; visible: they resume with a read at once. What live.po held while the page was
      // away is old, so the "no live results" line waits for that read (pollGot) instead of judging the old tu.
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) S.pollGot = '';
        renderAll();
        if (!document.hidden) { clearTimeout(S.pollTimer); S.pollTimer = 0; pollFetch(); } // now, not after a full interval
      });
      window.addEventListener('es:gov', () => renderAll());
      $('annClose').addEventListener('click', () => { const k = $('annBanner').dataset.key; if (k) S.annClosed.add(k); renderAll(); });

      document.querySelectorAll('.sheet').forEach((sh) => {
        sh.addEventListener('click', (e) => { if (e.target === sh || e.target.closest('[data-close]')) closeSheet(); });
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && S.sheet) { e.preventDefault(); closeSheet(); return; }
        trapFocus(e);
      });
      window.addEventListener('online', () => {
        renderAll();
        if (S.pending && S.pub && isOpen(now()) && !S.joinBusy) { clearTimeout(S.joinTimer); S.joinTimer = 0; doCheckIn(S.pending); }
        if (S.watch) S.watch.poke();
      });
      window.addEventListener('offline', () => renderAll());
      window.addEventListener('es:queue', (e) => { if (e.detail && e.detail.code === S.code) refreshMineSoon(); });
    }

    // ========================================================================================= back, hooks ===
    // §3.0: close the open sheet; otherwise back to the app's home screen, or the previous page on the web.
    window.LUTSBack = () => {
      if (closeSheet()) return true;
      if (window.LUTSNative) { location.replace('index.html'); return true; }
      history.back();
      return true;
    };
    window.EventGuest = Object.freeze({
      state() {
        const s = session();
        return {
          screen: S.screen, code: S.code, seat: s ? s.n : null,
          queued: S.queue.filter((q) => !q.refused).length, refused: S.queue.filter((q) => q.refused).map((q) => q.refused),
          status: S.status ? { selfie: S.status.selfie, slots: S.status.slots.slice(), shownAt: S.status.shownAt } : null,
          pending: !!S.pending, sheet: S.sheet ? S.sheet.id : '',
          mz: S.mz, mzCells: S.mz ? mzCells() : [], mzHome: S.mz && mzCells().length ? mzCells()[0] : -1,
        };
      },
      poke() { return S.watch ? S.watch.poke() : null; },
      refresh() { return S.code ? Promise.all([refreshPub(), refreshLive(), refreshStatus()]).then(() => true) : Promise.resolve(false); },
    });

    // ================================================================================================= start ===
    initLang();
    initSparkles();
    bind();
    setInterval(tick, 1000);
    const code = ES.events.normCode(params.get('e') || '');
    if (ES.CODE_RE.test(code)) openEvent(code, { fromUrl: true });
    else {
      show('code');
      if (params.get('e')) { $('codeIn').value = code; codeError(); }
    }
  }
})();
