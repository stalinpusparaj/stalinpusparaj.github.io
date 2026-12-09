// Home's front: Start the show, Create a love card, Sparkler Name, Tonight's show and the next occasion on the first
// screen, then Play: every game Home has, in one row that scrolls sideways, and More for everything else (cards,
// wishes, birthdays, Event Sky, the shop). Shortcuts forward to the original controls, keeping navigation and unlock
// rules in one place. Phones and tablets; a TV and the website's card viewer keep their own Home.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const home = document.querySelector('#intro');
    const inner = home?.querySelector('.intro-inner');
    if (!inner || document.documentElement.classList.contains('tv') || document.body.classList.contains('web-viewer')) return;
    home.classList.add('home-focused');
    const t = (text) => window.LUTSLang?.t(text) || text;
    const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    const key = 'luts:home-last-activity', moreKey = 'luts:home-more';
    // Play: what a player plays from Home (a daily sky or puzzle, the story, the street, the puzzles' levels, Magic
    // Spirals, Live Sky's shows, a game against a friend), in Home's own order. Each is its own button, moved here.
    const PLAY = ['btnDailySky', 'btnChDiya', 'btnChRocket', 'homeStory', 'btnGiftGlow', 'btnChor', 'btnHeist', 'btnDiya', 'btnRocket', 'btnPassLight', 'btnGears', 'btnLiveSky', 'btnMela', 'btnDuel', 'btnRush'];
    const DAILY = ['btnDailySky', 'btnChDiya', 'btnChRocket']; // (a new one each day)
    const activities = ['btnStart', 'btnIntroCard', 'btnSparkName', ...PLAY];
    // (A closed More hides what is inside it, but a tile there is still one tap away: only its own state counts.)
    const available = (source) => source && !source.hidden && !source.closest('[hidden]:not(#homeMore)') && !source.disabled;
    const actions = inner.querySelector('.intro-actions');

    // Sparkler Name on the front: the tile itself moves, so it is on the page once and keeps its handler and its row
    // in the menu. It sits beside the other three as a tile of their size (not the full-width row it was).
    const spark = document.getElementById('btnSparkName');
    if (spark) { spark.classList.remove('wide'); actions.append(spark); }

    // Tonight's show: one Live Sky show a day, the same for everyone, free to its end (game.js chooses it, fills the
    // tile and plays it: paintTonight, playTonight).
    const watch = make('button', 'home-tile');
    watch.type = 'button'; watch.id = 'homeWatch';
    const watchArt = make('span', 'tile-ico tile-art');
    const watchPic = make('img'); watchPic.alt = ''; watchPic.width = 40; watchPic.height = 40; watchPic.decoding = 'async'; watchPic.src = 'assets/menu/thumb-livesky.webp';
    watchPic.setAttribute('aria-hidden', 'true');
    // The one streak, along the foot of the picture, so the tile keeps the size of the other three: the day in a row
    // and today's gift, waiting or done (game.js paintStreak fills it; hidden where the gift still comes on opening).
    const watchStreak = make('span', 'tile-streak'); watchStreak.hidden = true;
    watchArt.append(watchPic, watchStreak);
    const watchText = make('span', 'tile-text');
    watchText.append(make('b', '', t('Tonight’s show')), make('small'));
    const watchDone = make('span', 'tile-badge', '✓'); watchDone.setAttribute('aria-hidden', 'true'); watchDone.hidden = true;
    watch.append(watchArt, watchText, watchDone);
    watch.addEventListener('click', () => window.LUTSGame?.playTonight?.());
    actions.append(watch);
    // (The website's Get it on Google Play stays last, under the four tiles.)
    const getApp = actions.querySelector('.get-app');
    if (getApp) actions.append(getApp);

    // Play: under the next-occasion row, the Play section's own heading (with Leaderboards beside it, from the
    // Challenges row) and one row of cards that scrolls sideways, each game's own button moved in: on the page once,
    // with its id, its handler and its row in the menu. Street Heist's challenge card goes in too, out of sight: the
    // Street Heist tile forwards to it (chor.js), so the row has one Street Heist. The rival's line (this week's best
    // heist to beat, chor.js) goes under the row.
    const play = make('section', 'home-play');
    play.id = 'homePlay';
    const head = inner.querySelector('#homePlayHead')?.parentElement, rest = head?.closest('.home-sec');
    if (head) {
      play.setAttribute('aria-labelledby', 'homePlayHead');
      rest.removeAttribute('aria-labelledby'); // (what stays of its section, inside More, is named by its tiles)
      play.append(head);
      const boards = document.getElementById('btnChBoards');
      if (boards) head.append(boards);
    }
    const row = make('div', 'home-play-row');
    for (const id of [...PLAY, 'btnChRace']) { const el = document.getElementById(id); if (el) row.append(el); }
    play.append(row);
    const rival = document.getElementById('homeRival');
    if (rival) play.append(rival);
    // Daily Diya and Daily Rocket say Today, and ✓ once played, as Daily Sky's own badge does (game.js), read out the
    // same way. Today's Daily Sky is read from what the game keeps, not from its badge, which can be yesterday's.
    const doneToday = {
      btnDailySky: () => (window.LUTSGame?.dailyPlayed ? !!window.LUTSGame.dailyPlayed() : !!document.querySelector('#badgeDaily')?.classList.contains('done')),
      btnChDiya: () => !!window.DiyaPath?.playedToday?.(),
      btnChRocket: () => !!window.RocketRush?.playedToday?.(),
    };
    const badges = ['btnChDiya', 'btnChRocket'].map((id) => row.querySelector(`#${id}`)).filter(Boolean).map((card) => { // (the row is not on the page yet)
      const badge = make('em', 'play-today'); card.append(badge); return [card.id, badge];
    });
    // The Daily Sky streak's pill (events.js: the streak, at risk until today's sky is played) stands under the row, on
    // the front, as More no longer opens for a Daily Sky habit. As the Light-someone-up prompt (its other face) it is
    // one of More's, where it was.
    const pill = document.getElementById('homeToday');
    // A tap on a card (or on the rival's line, or the streak's pill) is counted, by the game's name as feature_open
    // has it: daily_sky, ch_diya, home_story. A scripted tap, as Street Heist's on its challenge card, or a row of the
    // menu, is not.
    play.addEventListener('click', (e) => {
      const card = e.isTrusted && e.target.closest?.('button');
      if (card && (card.parentElement === row || card === rival || card === pill)) window.LUTSTrack?.('home_play', { id: card.id.replace(/^btn/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase() });
    });
    // The order: today's dailies still to play, then the last game played, then the rest as Home has them, and last
    // today's dailies already played. Laid out when Home shows (from a game, a puzzle, a show), and when the app comes
    // back on a new day; never under the player's finger otherwise (a sheet opened and closed over Home, a badge
    // changing): there the row keeps its place. Where the order changed the row goes back to its start, a move of the
    // page's own and not a scroll of the player's (home-thumbs.js: the next tap is taken), and a card that had the
    // keyboard's focus keeps it.
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; // (game.js dayKey)
    let arrangedOn = '';
    const badge = () => { for (const [id, el] of badges) { const done = doneToday[id](); el.textContent = done ? '✓' : t('Today'); el.classList.toggle('done', done); } };
    const arrange = () => {
      window.LUTSGame?.syncDaily?.(); // (Daily Sky's badge, for the day it is now)
      badge();
      arrangedOn = today();
      let last = '';
      try { last = localStorage.getItem(key) || ''; } catch (_) { /* optional local preference */ }
      const cards = PLAY.map((id) => document.getElementById(id)).filter((el) => el?.parentElement === row);
      const played = (el) => DAILY.includes(el.id) && doneToday[el.id]();
      const todo = cards.filter((el) => DAILY.includes(el.id) && !played(el));
      // (a daily played today is not offered again as the last game: it is done until tomorrow)
      const again = cards.find((el) => el.id === last && !DAILY.includes(el.id));
      const want = [...todo, ...(again ? [again] : []), ...cards.filter((el) => !DAILY.includes(el.id) && el !== again), ...cards.filter(played)];
      if (want.every((el, i) => row.children[i] === el)) return;
      const focused = row.contains(document.activeElement) ? document.activeElement : null;
      row.prepend(...want);
      row.scrollLeft = 0;
      window.LUTSHomeThumbs?.rest?.(row);
      focused?.focus({ preventScroll: true });
    };

    // More: one button under Play; everything else of Home goes inside, in the order it had. Each button keeps its id
    // and its handler (the nodes themselves move).
    const moreBtn = make('button', 'home-more-btn');
    moreBtn.type = 'button'; moreBtn.id = 'homeMoreBtn';
    moreBtn.setAttribute('aria-expanded', 'false'); moreBtn.setAttribute('aria-controls', 'homeMore');
    // The dot: something inside is on today. A picture to a screen reader, with words.
    const dot = make('span', 'home-more-dot'); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', t('New today')); dot.hidden = true;
    const arrow = make('span', 'home-more-arrow'); arrow.setAttribute('aria-hidden', 'true');
    moreBtn.append(make('span', 'home-more-text', t('More features')), dot, arrow);
    const more = make('div', 'home-more');
    more.id = 'homeMore'; more.hidden = true;
    more.setAttribute('role', 'group'); more.setAttribute('aria-labelledby', 'homeMoreBtn');
    // Labels can wrap naturally here, including Tamil; offers no longer sit over the title.
    const utilities = make('div', 'home-utilities');
    home.querySelectorAll('.home-side').forEach((nav) => utilities.append(nav));
    for (const q of ['#homeToday', '#homePass', '.home-shop']) { const el = inner.querySelector(q); if (el) more.append(el); }
    inner.querySelectorAll('.home-sec, .home-ch').forEach((sec) => more.append(sec));
    // (The Challenges row's cards are all in Play now, and its Leaderboards beside Play's heading: nothing is left.)
    const challenges = more.querySelector('.home-ch');
    if (challenges && !challenges.querySelector('button')) challenges.hidden = true;
    more.append(utilities);
    const keys = inner.querySelector('.keys'); // (the show's keyboard shortcuts, where there is a keyboard)
    if (keys) more.append(keys);
    // Under the next-occasion row (game.js fills it), which sits directly under the four tiles; then More.
    (inner.querySelector('#homeOccasion') || actions).after(play);
    play.after(moreBtn);
    moreBtn.after(more);

    // The streak's pill: under Play's row as the streak, in More as the Light-someone-up prompt (first, as it was).
    const placePill = () => {
      if (!pill) return;
      const front = !pill.hidden && !pill.classList.contains('joy');
      if (front && pill.parentElement !== play) row.after(pill);
      else if (!front && pill.parentElement !== more) more.prepend(pill);
    };
    // What can change while Home is on screen, without moving anything: the badges, the dot, tonight's show.
    const render = () => {
      badge();
      placePill();
      // The dot on a closed More: the festival-week tile has a challenge for today still to do (game.js renderFest
      // marks it 'soon' then; not while it only counts down to the season, nor once today's is done).
      const fest = document.querySelector('#btnFest');
      dot.hidden = !more.hidden || !available(fest) || !fest.classList.contains('soon');
      window.LUTSGame?.paintTonight?.();
    };
    const setMore = (open) => {
      more.hidden = !open;
      moreBtn.setAttribute('aria-expanded', String(open));
      render();
      // (game.js counts an offer card as seen only once it can be: syncPassOffer listens)
      window.dispatchEvent(new CustomEvent('luts:home-more', { detail: { open } }));
    };
    // The games are all in Play, on the front. More starts open only for a player the phone reminds of something
    // inside it (a notification's tap opens plain Home, and what it names must not be behind a closed More): a saved
    // birthday, or anyone lit up with Light someone up, running streak or not. A new install starts closed.
    const stored = (k, empty) => { try { return JSON.parse(localStorage.getItem(k) || empty); } catch (_) { return JSON.parse(empty); } };
    const some = (k) => { const v = stored(k, '[]'); return Array.isArray(v) && v.length > 0; }; // (a stored "[]" is not a habit)
    const habit = () => some('luts:birthdays') || some('luts:joy');
    // The player's own tap is kept on the device and wins from then on.
    moreBtn.addEventListener('click', () => {
      const open = more.hidden;
      try { localStorage.setItem(moreKey, open ? 'open' : 'closed'); } catch (_) { /* storage unavailable: for this visit only */ }
      setMore(open);
      window.LUTSTrack?.('home_more', { open: open ? 1 : 0 });
      // What opened is under the fold on most phones: the button goes to the top, its content in view under it.
      if (open) moreBtn.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    let choice = '';
    try { choice = localStorage.getItem(moreKey) || ''; } catch (_) { /* storage unavailable */ }

    activities.forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => {
        // (Live Sky starts its show with a scripted tap on Start the show: that is not what the player chose. A show
        // from the list leaves Live Sky as the last thing played, and Tonight's show leaves what was there.)
        if (id === 'btnStart' && window.LUTSGame?.liveStarting?.()) return;
        try { localStorage.setItem(key, id); } catch (_) { /* storage unavailable */ }
      }, { capture: true });
    });
    // Home showing again (it was hidden: a game, a puzzle, a show): Play is laid out for what was played.
    let onScreen = !home.hidden;
    new MutationObserver(() => {
      const now = !home.hidden;
      if (now && !onScreen) { arrange(); render(); }
      if (now) fit();
      onScreen = now;
    }).observe(home, { attributes: true, attributeFilter: ['hidden'] });
    // The festival-week tile coming or going or done, Daily Sky played, the streak's pill turning: the badges, the
    // dot and the pill follow (the order waits for Home to show again).
    for (const q of ['#btnFest', '#badgeDaily', '#homeToday']) { const el = document.querySelector(q); if (el) new MutationObserver(render).observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] }); }
    // Back to the front: on a new day Play is laid out for it (today's dailies first again); else only the badges.
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (today() !== arrangedOn) arrange(); render(); });
    // Local midnight with Home on screen: the dailies' badges say Today again (the order follows when Home next shows,
    // or the app comes back).
    const midnight = () => { const now = new Date(); setTimeout(() => { window.LUTSGame?.syncDaily?.(); render(); midnight(); }, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2).getTime() - now.getTime()); };
    midnight();
    arrange();
    setMore(choice ? choice === 'open' : habit());

    // Fit. The front is laid out for the height the player can use: the screen's, less the phone's own bars (the
    // app draws edge to edge and hands their heights in as --safe-t and --safe-b after the page has loaded), less
    // the website's Get it on Google Play row and the update card when they show. home-focus.css takes the header
    // from the classes set here (front-mid, front-short, front-side) and the pictures' height from --front-h. It
    // does not use vh for it, which the app's WebView resolves to 0 (style.css, --app-h).
    const title = inner.querySelector('.title'), card = inner.querySelector('#updateCard');
    const bar = (name) => parseFloat(document.documentElement.style.getPropertyValue(name)) || 0; // (as game.js safeTop: 0 in a browser)
    const shown = (el) => !!el && el.getClientRects().length > 0;
    // The one-line title sits between the two corner buttons. A narrow screen or the phone's larger font size (which
    // CSS cannot see) makes it wider than the room they leave: the small icon goes first, then the letters get
    // smaller (to about 13px at the least), so that nothing of it lies under a button.
    const corners = ['#btnHomeMenu', '#btnIntroSettings'].map((q) => home.querySelector(q));
    const fitTitle = () => {
      title.classList.remove('no-ico'); title.style.removeProperty('--title-fit');
      if (!home.classList.contains('front-short')) return;
      const words = document.createRange(); words.selectNodeContents(title);
      const need = words.getBoundingClientRect().width, at = corners.filter(shown).map((b) => b.getBoundingClientRect());
      // (between the buttons with 4px of air each side; the title's own box where a button is not there)
      const room = at.length === 2 ? Math.max(at[0].left, at[1].left) - Math.min(at[0].right, at[1].right) - 8 : title.clientWidth;
      if (!need || room <= 0) return;
      if (need + 36 > room) title.classList.add('no-ico'); // (the icon and its gap)
      if (need > room) title.style.setProperty('--title-fit', Math.max(13 / (parseFloat(getComputedStyle(title).fontSize) || 18), room / need).toFixed(3));
    };
    const fit = () => {
      if (home.hidden || !shown(inner)) return; // (nothing to measure; done again when Home shows)
      const w = window.innerWidth, h = window.innerHeight, upright = h > w;
      let usable = h - bar('--safe-t') - bar('--safe-b');
      if (shown(getApp)) usable -= getApp.offsetHeight + 10; // (the row and the grid's gap above it)
      // The update card, on a phone held upright: the one-line header goes between the corner buttons and the card
      // under it, clear of both (as the column's first thing it lay under them, and Later could not be tapped).
      const cardOn = !!card && !card.hidden, under = cardOn && upright && w < 600;
      home.classList.toggle('front-card', under);
      if (card) {
        // Where its words are squeezed to a word a line beside the two buttons (French and German on a 360px
        // phone), the buttons go under the words: whichever of the two makes the lower card.
        card.classList.remove('stack');
        if (under) { const beside = card.offsetHeight; card.classList.add('stack'); if (card.offsetHeight >= beside) card.classList.remove('stack'); }
      }
      if (cardOn) usable -= card.offsetHeight + 10;
      // (Play's heading and its cards' tops are on the first screen too: the full header, with the tagline, is for a
      // tablet; on a phone the next occasion's row is the compact one up to 800px, which leaves the cards that room.)
      const short = upright && (usable <= 740 || under), side = !upright && h <= 640;
      home.classList.toggle('front-side', side); // (a phone held sideways has a layout of its own)
      home.classList.toggle('front-mid', !side && (usable <= 1000 || short));
      home.classList.toggle('front-short', short);
      home.classList.toggle('front-low', short || side || usable <= 800); // (the next occasion's compact row)
      home.style.setProperty('--front-h', `${Math.round(usable)}px`);
      fitTitle();
    };
    window.addEventListener('resize', fit);
    // The app sets the bars' heights on the page's root after loading, and again when the phone is turned.
    new MutationObserver(fit).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    for (const el of [card, getApp]) if (el) new MutationObserver(fit).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    document.fonts?.ready?.then(fit); // (the title's own letters are wider than the ones it starts with)
    fit();
  });
})();
