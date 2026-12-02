// 30 Days of Gratitude Challenge: say thank you 100 times in 30 days, each thank-you a short fireworks show over today's
// landmark (game.js playThanks). Workplace wellness: it boosts happiness, improves relationships and increases mindfulness.
//  - A thank-you: who (Work, Family, Friends, Myself, Anyone), a name and a few words. Every Light someone up dedication
//    counts too, while a challenge is on. Up to 10 a day count, so it's a daily habit, not a race.
//  - The 30 days start with the first thank-you. A daily prompt rotates happiness, relationships and mindfulness; a streak
//    of days forgives one missed day a week. No failing: short of 100 at day 30, 5 catch-up days follow.
//  - Milestones 10, 25, 50, 75 and 100 pay gems, unlock a badge (game.js ACH grat10…grat100) and change the thank-you
//    show: a sparkler name, the gold-and-rose sky, heart crackers, golden willows, and at 100 the Grand Finale with
//    every name thanked.
//  - Workplace: a team link (#grat=<team name>) starts a colleague's challenge with the team's name on it.
//  - Kept in luts:gratitude (in cloud save). The pure rules are LUTSGratitudeCore, also loaded by the unit test.
(() => {
  const GOAL = 100, DAYS = 30, EXTRA = 5, DAY_CAP = 10, KEEP = 160;
  // [count, gems, badge id, the firework it unlocks]
  const MILES = [[10, 20, 'grat10', 'Sparkler name'], [25, 40, 'grat25', 'Gold-rose sky'], [50, 60, 'grat50', 'Heart crackers'],
    [75, 80, 'grat75', 'Golden willows'], [100, 150, 'grat100', 'Grand finale']];
  const THEMES = { h: ['😊', 'Happiness'], r: ['🤝', 'Relationships'], m: ['🧘', 'Mindfulness'] };
  // One a day, happiness, relationships and mindfulness in turn.
  const PROMPTS = [
    ['h', 'Thank someone who made you smile today.'],
    ['r', 'Thank a colleague who helped you this week.'],
    ['m', 'Notice one small good thing right now, and thank whoever made it possible.'],
    ['h', 'Thank someone for a good laugh you shared.'],
    ['r', 'Thank a family member for something they always do.'],
    ['m', 'Thank yourself for one thing you did well today.'],
    ['h', 'Thank someone whose work makes your day easier.'],
    ['r', 'Thank a friend you haven’t spoken to in a while.'],
    ['m', 'Take three slow breaths, then thank someone who supports you.'],
    ['h', 'Thank someone for good news they shared with you.'],
    ['r', 'Thank a teammate in front of others.'],
    ['m', 'Thank someone you usually forget to notice.'],
    ['h', 'Thank someone who cooked, cleaned or fixed something for you.'],
    ['r', 'Thank a mentor or teacher who shaped you.'],
    ['m', 'Thank someone for their patience with you.'],
    ['h', 'Thank someone who made a hard day lighter.'],
    ['r', 'Thank a new colleague for joining the team.'],
    ['m', 'Thank your body for carrying you through today.'],
    ['h', 'Thank someone for a kind word they said.'],
    ['r', 'Thank your manager or a leader for one thing they did right.'],
    ['m', 'Thank someone for a lesson you learned the hard way.'],
    ['h', 'Thank someone who shares your joy.'],
    ['r', 'Thank someone who disagreed with you kindly.'],
    ['m', 'Thank someone for a quiet moment of calm.'],
    ['h', 'Thank someone who believed in you.'],
    ['r', 'Thank someone from another team who helped you.'],
    ['m', 'Thank yourself for showing up every day.'],
    ['h', 'Thank someone who makes your workplace a happier place.'],
    ['r', 'Thank a neighbour or someone in your community.'],
    ['m', 'Look back at your 30 days, and thank the person you’re most grateful for.'],
  ];
  const WHO = [['work', '💼', 'Work'], ['family', '🏡', 'Family'], ['friends', '🤗', 'Friends'], ['self', '🌱', 'Myself'], ['any', '✨', 'Anyone']];

  // ---------- The rules (no page needed) ----------
  const dayKey = (dt = new Date()) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const toDate = (k) => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const between = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5); // days from a to b
  const addDays = (k, n) => { const t = toDate(k); t.setDate(t.getDate() + n); return dayKey(t); };
  const fresh = () => ({ v: 1, s: '', e: [], got: {}, team: '', rounds: [] });
  function normalise(raw) {
    const st = { ...fresh(), ...(raw && typeof raw === 'object' ? raw : {}) };
    if (!/^\d{4}-\d\d-\d\d$/.test(st.s)) st.s = '';
    st.e = Array.isArray(st.e) ? st.e.filter((x) => x && /^\d{4}-\d\d-\d\d$/.test(x.d) && typeof x.t === 'string' && x.t) : [];
    st.got = st.got && typeof st.got === 'object' ? st.got : {};
    st.team = typeof st.team === 'string' ? st.team.slice(0, 30) : '';
    st.rounds = Array.isArray(st.rounds) ? st.rounds.slice(-12) : [];
    return st;
  }
  const perDay = (st, day) => st.e.filter((x) => x.d === day).length;
  // Thank-yous that count: inside the 30 days (and the catch-up days), at most 10 a day.
  function counted(st) {
    if (!st.s) return 0;
    const by = {};
    for (const x of st.e) { const i = between(st.s, x.d); if (i >= 0 && i < DAYS + EXTRA) by[x.d] = Math.min(DAY_CAP, (by[x.d] || 0) + 1); }
    return Math.min(GOAL, Object.values(by).reduce((a, b) => a + b, 0));
  }
  // Days in a row with a thank-you, ending today (or yesterday while today is still to do); one missed day a week is forgiven.
  function streak(st, today = dayKey()) {
    const days = new Set(st.e.map((x) => x.d));
    let k = days.has(today) ? today : addDays(today, -1), n = 0, sinceGrace = 7;
    for (;;) {
      if (days.has(k)) { n++; sinceGrace++; }
      else if (n > 0 && sinceGrace >= 7 && days.has(addDays(k, -1))) sinceGrace = 0;
      else break;
      k = addDays(k, -1);
    }
    return n;
  }
  function status(st, today = dayKey()) {
    const n = counted(st), started = !!st.s, day = started ? between(st.s, today) + 1 : 0;
    const done = n >= GOAL, catchUp = started && !done && day > DAYS && day <= DAYS + EXTRA;
    const over = started && !done && day > DAYS + EXTRA; // the days ran out, short of 100
    const last = catchUp ? DAYS + EXTRA : DAYS, left = started ? Math.max(1, last - day + 1) : DAYS;
    const todayN = started ? perDay(st, today) : 0;
    const expected = started ? Math.min(GOAL, Math.round(GOAL * Math.min(day, DAYS) / DAYS)) : 0;
    return {
      n, day, started, done, over, catchUp, todayN, streak: streak(st, today),
      behind: Math.max(0, expected - n), perDay: Math.max(1, Math.ceil((GOAL - n) / left)),
      full: todayN >= DAY_CAP, active: !done && !over, lv: MILES.filter(([m]) => st.got[m]).length,
      prompt: PROMPTS[(Math.max(1, day) - 1) % PROMPTS.length],
    };
  }
  // A thank-you: starts the 30 days if need be. Returns { ok, st, miles: the milestones it reached } (ok false: today's 10
  // are done, or the challenge is over and needs a new start).
  function add(raw, entry, today = dayKey()) {
    let st = normalise(raw);
    let s = status(st, today);
    if (!st.s || s.done || s.over) {
      if (st.s) st.rounds.push({ s: st.s, n: s.n });
      st = { ...st, s: today, e: [], got: {} };
      s = status(st, today);
    }
    if (s.full) return { ok: false, st, miles: [] };
    const x = { d: today, t: String(entry.t || '').trim().slice(0, 20), c: WHO.some(([id]) => id === entry.c) ? entry.c : 'any' };
    if (!x.t) return { ok: false, st, miles: [] };
    if (entry.m) x.m = String(entry.m).slice(0, 120);
    if (entry.src) x.x = String(entry.src).slice(0, 8);
    st.e.push(x);
    if (st.e.length > KEEP) st.e = st.e.slice(-KEEP);
    const n = counted(st), miles = MILES.filter(([m]) => n >= m && !st.got[m]);
    for (const [m] of miles) st.got[m] = 1;
    return { ok: true, st, miles, n };
  }
  const names = (st) => [...new Map(st.e.slice().reverse().map((x) => [x.t.toLowerCase(), x.t])).values()].slice(0, 12).reverse();
  const core = { GOAL, DAYS, EXTRA, DAY_CAP, MILES, PROMPTS, THEMES, WHO, fresh, normalise, counted, streak, status, add, names, dayKey };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
  window.LUTSGratitudeCore = core;
  if (typeof document === 'undefined') return;

  // ---------- The screen ----------
  const KEY = 'luts:gratitude';
  const $ = (s) => document.querySelector(s);
  const D = () => window.LUTSDuel, G = () => window.LUTSGame && window.LUTSGame.grat;
  const t = (s) => (window.LUTSLang ? LUTSLang.t(s) : s);
  const fill = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[i]);
  const load = () => { try { return normalise(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return fresh(); } };
  const save = (st) => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full */ } };
  const toast = (s, ms = 3200) => { if (D() && D().toast) D().toast(s, ms); };
  let who = 'work';

  function record(entry, play) {
    const r = add(load(), entry);
    if (!r.ok) { if (play && status(r.st).full) toast('That’s 10 today. Come back tomorrow, gratitude grows day by day.', 3600); return null; }
    save(r.st);
    if (window.LUTSGoals) LUTSGoals.tick('thanks');
    r.miles.forEach(([m, gems, badge, reward], i) => setTimeout(() => {
      if (D() && D().addGems) D().addGems(gems, 'for your gratitude milestone');
      if (G()) G().achieve(badge);
      toast(m === GOAL ? '🏆 100 thank-yous! The Gratitude Grand Finale is yours' : fill('🎉 {0} thank-yous! New firework: {1}', m, reward), 4200);
    }, 1400 + i * 4400));
    render(); tile();
    return r;
  }
  // From Light someone up: counts while a challenge is on (never starts one by itself).
  function count(entry) {
    const s = status(load());
    if (!s.started || !s.active) return;
    record({ t: entry.t, m: entry.m, c: 'any', src: entry.src || 'joy' }, false);
  }
  function say() {
    const name = $('#gratName').value.trim(), fld = $('#gratName').closest('.field');
    if (!name) { fld.classList.remove('invalid'); void fld.offsetWidth; fld.classList.add('invalid'); $('#gratName').focus(); return; }
    const r = record({ t: name, m: $('#gratNote').value.trim(), c: who }, true);
    if (!r) return;
    $('#gratName').value = ''; $('#gratNote').value = '';
    const st = r.st, s = status(st);
    const note = r.st.e.at(-1).m;
    if (G()) G().play({ t: name, m: note ? `${name}, ${note}` : `${t('Thank you')}, ${name}`, n: r.n, lv: s.lv, h: t('Thank you'), names: r.n >= GOAL && r.miles.some(([m]) => m === GOAL) ? names(st) : null });
  }
  function full() {
    const name = $('#gratName').value.trim();
    if (!name) { say(); return; }
    if (status(load()).full) { toast('That’s 10 today. Come back tomorrow, gratitude grows day by day.', 3600); return; }
    const st = load(), s = status(st);
    if (!s.started || !s.active) { // a new 30 days starts today; the show itself is counted by Light someone up's hook
      if (st.s) st.rounds.push({ s: st.s, n: s.n });
      Object.assign(st, { s: dayKey(), e: [], got: {} }); save(st);
    }
    const note = $('#gratNote').value.trim();
    $('#gratName').value = ''; $('#gratNote').value = '';
    if (G()) G().lightUp(name, note);
  }

  function render() {
    if (!$('#gratModal')) return;
    const st = load(), s = status(st);
    $('#gratTeam').hidden = !st.team;
    $('#gratTeam').textContent = st.team ? fill(t('💼 {0} · team challenge'), st.team) : '';
    $('#gratCount').textContent = String(s.n);
    $('#gratRing').setAttribute('aria-label', fill(t('{0} of 100 thank-yous'), s.n));
    const c = 2 * Math.PI * 52;
    $('#gratRingFg').style.strokeDasharray = `${c}`;
    $('#gratRingFg').style.strokeDashoffset = `${c * (1 - s.n / GOAL)}`;
    $('#gratDay').textContent = !s.started ? t('Your 30 days start with your first thank-you')
      : s.done ? t('100 thank-yous! You did it 🏆') : s.over ? t('The 30 days are over')
      : s.catchUp ? fill(t('Catch-up day {0} of 5'), s.day - DAYS) : fill(t('Day {0} of 30'), s.day);
    $('#gratStreak').textContent = s.streak ? fill(t('🔥 {0}-day streak'), s.streak) : s.started ? t('Say one today to start your streak') : '';
    $('#gratPace').textContent = !s.started ? t('About 4 a day gets you to 100')
      : s.done || s.over ? fill(t('{0} thank-yous in this challenge'), s.n)
      : s.behind > 0 ? fill(t('{0} behind pace. Catch up gently today'), s.behind) : fill(t('On track: about {0} a day'), s.perDay);
    $('#gratPace').classList.toggle('behind', s.active && s.behind > 0);
    // Milestones
    const miles = $('#gratMiles');
    miles.innerHTML = '';
    for (const [m, gems, , reward] of MILES) {
      const li = document.createElement('li');
      li.className = st.got[m] ? 'got' : s.n >= m ? 'got' : '';
      const b = document.createElement('b'); b.textContent = String(m);
      const r = document.createElement('small'); r.textContent = t(reward);
      const g = document.createElement('i'); g.textContent = `💎${gems}`;
      li.append(b, r, g);
      miles.append(li);
    }
    // Today's prompt
    const [theme, text] = s.prompt, [ico, label] = THEMES[theme];
    $('#gratTheme').textContent = `${ico} ${t(label)}`;
    $('#gratPromptText').textContent = t(text);
    // Who
    for (const b of $('#gratChips').children) { const on = b.dataset.who === who; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    $('#gratCap').hidden = !s.full || !s.active;
    $('#btnGratSay').disabled = $('#btnGratFull').disabled = s.full && s.active;
    $('#btnGratAgain').hidden = !(s.done || s.over);
    // The last thank-yous
    const list = $('#gratHistory'), past = st.e.slice(-20).reverse();
    $('#gratHistoryWrap').hidden = !past.length;
    list.innerHTML = '';
    const fmt = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { day: 'numeric', month: 'short' });
    for (const x of past) {
      const w = WHO.find(([id]) => id === x.c) || WHO[4];
      const li = document.createElement('li'); li.className = 'sheet-row';
      const face = document.createElement('span'); face.className = 'row-avatar'; face.textContent = w[1];
      const tx = document.createElement('span'); tx.className = 'row-text';
      const b = document.createElement('b'); b.textContent = x.t;
      const sm = document.createElement('small');
      const cat = document.createElement('span'); cat.textContent = t(w[2]);
      sm.append(cat, ` · ${fmt.format(toDate(x.d))}${x.m ? ` · ${x.m}` : ''}`);
      tx.append(b, sm);
      li.append(face, tx);
      list.append(li);
    }
  }
  // The home tile and the line in Light someone up
  function tile() {
    const st = load(), s = status(st), el = $('#tileGrat');
    if (!el) return;
    el.textContent = !s.started ? t('Say thank you 100 times in 30 days')
      : s.done ? t('🏆 100 thank-yous · start again?') : s.over ? t('Start a new 30 days')
      : fill(t('🙏 {0}/100 · day {1}'), s.n, Math.min(s.day, DAYS + EXTRA));
    $('#badgeGrat').hidden = !!st.seen;
    $('#btnGrat').classList.toggle('soon', s.started && s.active && !s.todayN);
    const j = $('#joyGratLine');
    if (j) j.textContent = s.started && s.active ? fill(t('🙏 {0} of 100 thank-yous · day {1}'), s.n, s.day) : t('Every person you light up counts as a thank-you');
  }
  function open() {
    const st = load();
    if (!st.seen) { st.seen = 1; save(st); }
    render(); tile();
    if (D()) D().openSheet($('#gratModal'));
  }

  // ---------- Sharing ----------
  const KEYWORDS = '30 day gratitude challenge · say thank you 100 times · gratitude journal app · thank you messages · workplace wellness · employee appreciation · mindfulness and happiness';
  const TAGLINE = 'Celebrate your people by heart, every day. Deliver happiness daily. The feeling is the secret.'; // the feature's tagline, in every share
  const TAGS = '#GratitudeChallenge #30DaysOfGratitude #WorkplaceWellness #Gratitude #ThankYou #Mindfulness';
  const inviteLink = (team) => (G() ? G().link(`grat=${encodeURIComponent(team || '')}`) : '');
  // The words that go with a share (English, for search, like the game's other captions). withLinks: the invite and the
  // Play link too (the video share sends this alone; shareThing adds them itself).
  function caption(withLinks = true) {
    const st = load(), s = status(st);
    const head = s.started
      ? `🙏 ${s.n} thank-yous in ${Math.min(s.day, DAYS + EXTRA)} days: my 30 Days of Gratitude Challenge${st.team ? ` with ${st.team}` : ''}, every thank-you lit up in fireworks ✨`
      : '🙏 I’m starting the 30 Days of Gratitude Challenge: say thank you 100 times in 30 days, every thank-you lit up in fireworks ✨';
    const body = `${head}\n${TAGLINE}\nBoosts happiness, improves relationships, increases mindfulness. Join me:\n${KEYWORDS}\n${TAGS}`;
    if (!withLinks) return body;
    const play = D() && D().playLink ? D().playLink('gratitude') : '';
    return `${body}\n${inviteLink(st.team)}${play ? `\nGet the app: ${play}` : ''}\n#LightUpTheSkies`;
  }
  async function share() {
    if (!G()) return;
    const st = load(), s = status(st);
    const blob = G().shareCard({ art: 'assets/menu/glyphs/thanks.webp', kicker: t('30 Days of Gratitude'), title: st.team || t('Say thank you 100 times in 30 days'),
      big: `${s.n}/100`, line: s.started ? fill(t('Day {0} · 🔥 {1}-day streak'), Math.min(s.day, DAYS + EXTRA), s.streak) : t('Boosts happiness') });
    await G().shareThing({ title: '30 Days of Gratitude', text: caption(false), url: inviteLink(st.team), blob, name: '30-days-of-gratitude.png', src: 'gratitude' });
  }
  async function invite() {
    const team = $('#gratTeamName').value.trim().slice(0, 30);
    if (!team) { $('#gratTeamName').focus(); return; }
    const st = load(); st.team = team; save(st); render();
    if (!G()) return;
    const text = `💼 ${team}: let’s do the 30 Days of Gratitude Challenge together. Say thank you 100 times in 30 days, every thank-you lit up in fireworks 🎆\n${TAGLINE}\nGreat for workplace wellness: happier days, better relationships, more mindfulness.\n${KEYWORDS}\n${TAGS}\nJoin the team:`;
    await G().shareThing({ title: '30 Days of Gratitude', text, url: inviteLink(team), src: 'gratitude' });
    $('#gratTeamForm').hidden = true;
  }
  // A team link (#grat=<team>): in the app, join and open the challenge; on the website, the app (it isn't on the web).
  function fromLink() {
    const m = /^#grat=([^&]*)/.exec(location.hash || '');
    if (!m) return;
    if (G() && G().web()) { G().toApp(); return; }
    let team = '';
    try { team = decodeURIComponent(m[1]).replace(/[<>]/g, '').trim().slice(0, 30); } catch (e) { team = ''; }
    const st = load();
    if (team) { st.team = team; save(st); setTimeout(() => toast(fill(t('💼 You joined {0}’s 30 Days of Gratitude'), team), 4000), 900); }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    if (G()) G().closeSheets();
    const intro = $('#intro'); if (intro) intro.hidden = false;
    document.body.classList.add('home');
    open();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('#gratModal')) return;
    for (const [id, ico, label] of WHO) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'grat-chip'; b.dataset.who = id; b.setAttribute('role', 'radio');
      const i = document.createElement('span'); i.setAttribute('aria-hidden', 'true'); i.textContent = ico;
      const l = document.createElement('span'); l.textContent = label;
      b.append(i, l);
      b.addEventListener('click', () => { who = id; render(); });
      $('#gratChips').append(b);
    }
    $('#btnGrat').addEventListener('click', open);
    $('#joyGrat').addEventListener('click', open);
    const goal = $('#goalGrat');
    if (goal) goal.addEventListener('click', () => { if (D()) D().closeSheet($('#eventsModal')); open(); });
    $('#btnGratSay').addEventListener('click', say);
    $('#btnGratFull').addEventListener('click', full);
    $('#gratName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); say(); } });
    $('#btnGratShare').addEventListener('click', share);
    $('#btnGratTeam').addEventListener('click', () => { const f = $('#gratTeamForm'); f.hidden = !f.hidden; if (!f.hidden) { $('#gratTeamName').value = load().team; $('#gratTeamName').focus(); } });
    $('#btnGratTeamSend').addEventListener('click', invite);
    $('#gratTeamName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); invite(); } });
    $('#btnGratAgain').addEventListener('click', () => {
      const st = load(), s = status(st);
      st.rounds.push({ s: st.s, n: s.n }); st.s = ''; st.e = []; st.got = {};
      save(st); render(); tile();
    });
    tile();
    setTimeout(fromLink, 0);
    window.addEventListener('hashchange', fromLink); // (a team link opened while the app is already running)
  });

  window.LUTSGratitude = { count, caption, share, tile, open, status: () => status(load()), core };
})();
