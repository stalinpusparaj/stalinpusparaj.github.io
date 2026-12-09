// Home in lights: the phone home dressed as Pass the Light's town at night (home-lights.css). After home-focus.js has
// laid out the front, this moves every show and game into one grid of big picture tiles, each framed by chasing LED
// bulbs; puts the guide with today's day flame and tonight's town at the top; strings serial lights between the
// sections; and lays a living night sky behind it all (twinkling stars, rising sky lanterns, small bursts and a street
// whose neon windows come on one by one). Each tile is the feature's own button, moved: on the page once, with its id,
// its handler and its row in the menu. What stays as it was: the next occasion, the Play row of today's dailies and
// More. A tile opened today is lit (a tick); the guide counts them. Phones and tablets; a TV and the website's card
// viewer keep their own Home. Under prefers-reduced-motion everything holds still.
(() => {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const home = document.querySelector('#intro');
    const inner = home?.querySelector('.intro-inner');
    if (!inner || !home.classList.contains('home-focused')) return; // (home-focus.js ran first: a TV or the viewer did not)
    home.classList.add('home-lights');
    const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
    const SVG = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs) => { const el = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); return el; };
    const litKey = 'luts:home-lit';
    let drawn = ''; // (what the guide and the chips last said)

    // The shows and games, in this order. Start the show and Pass the Light open it side by side, a row of their own
    // with taller pictures (hero); two more span the grid's width (wide). A picture for each that has none of its own
    // (Tonight's show, the story and Magic Spirals keep theirs: the landmark, the chapter, the drawn spiral).
    const TILES = [
      ['btnStart', 'assets/menu/thumb-show.webp', 'hero'],
      ['btnPassLight', 'assets/pass-light/bg-tall.webp', 'hero', 'assets/pass-light/b-teahouse.webp'],
      ['btnIntroCard', 'assets/menu/thumb-card.webp'],
      ['btnSparkName', 'assets/menu/tab-spark.webp'],
      ['homeWatch'],
      ['btnLiveSky', 'assets/menu/thumb-livesky.webp'],
      ['btnDuel', 'assets/menu/badges/rival.webp'],
      ['btnRush', 'assets/menu/badges/rush.webp'],
      ['btnGiftGlow', 'assets/menu/thumb-giftglow.webp'],
      ['btnChor', 'assets/menu/thumb-street.webp'],
      ['btnHeist', 'assets/menu/thumb-street.webp'],
      ['btnMela', 'assets/chor/thumb/chor-thanjavur.webp', 'wide'],
      ['homeStory'],
      ['btnDiya', 'assets/menu/thumb-diya.webp'],
      ['btnRocket', 'assets/menu/thumb-rocket.webp'],
      ['btnGears'],
      ['btnWallpapers', 'assets/menu/thumb-wallpapers.webp', 'wide'],
    ];
    const COLOURS = ['gold', 'pink', 'cyan', 'green'];

    // A phone with little memory or few cores gets the lite night: fewer stars and lanterns, no bursts, no picture
    // shine (home-lights.css .hl-lite). The rest only ever animates opacity and transform, on the GPU.
    const lite = (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
    home.classList.toggle('hl-lite', lite);
    // ----- the night behind Home -----
    const sky = make('div', 'hl-sky'); sky.setAttribute('aria-hidden', 'true');
    sky.append(make('i', 'hl-moon'));
    // Stars, sky lanterns and small bursts, drawn on one canvas about 24 times a second (as separate animated
    // elements each cost the page a style pass every frame): glows are drawn once into small sprites and then only
    // copied. Held still while Home is hidden or in the background; one still frame where the phone asks for less
    // motion. A seeded layout, so it looks the same each time.
    const cv = make('canvas', 'hl-canvas'); sky.append(cv);
    const cx = cv.getContext('2d');
    const sprite = (r, stops) => { const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'); const gr = g.createRadialGradient(r, r, 0, r, r, r); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return c; };
    const STAR = sprite(6, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]);
    const LANTERN = sprite(22, [[0, 'rgba(255,242,176,1)'], [0.25, 'rgba(255,179,71,.95)'], [0.45, 'rgba(216,100,28,.55)'], [1, 'rgba(255,150,60,0)']]);
    const SPARK = ['#ff4fa8', '#6ff0ff', '#ffd27a'].map((c) => sprite(5, [[0, '#fff'], [0.35, c], [1, 'rgba(0,0,0,0)']]));
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const stars = Array.from({ length: lite ? 16 : 34 }, () => ({ x: rnd(), y: rnd() * 0.5, p: rnd() * 6.28, s: 0.6 + rnd() * 0.8 }));
    const lanterns = Array.from({ length: lite ? 2 : 4 }, (_, i) => ({ x: 0.12 + i * 0.24 + rnd() * 0.06, t: rnd(), d: 16 + rnd() * 8, s: 0.55 + rnd() * 0.35 }));
    const bursts = lite ? [] : [{ x: 0.78, y: 0.13, c: 0, o: 0 }, { x: 0.24, y: 0.3, c: 1, o: 1.8 }];
    let W = 0, H = 0, dpr = 1;
    const fit = () => { dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5); W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
    const draw = (t) => {
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      for (const st of stars) { cx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.4 + st.p)); const r = 2.4 * st.s; cx.drawImage(STAR, st.x * W - r, st.y * H - r, r * 2, r * 2); }
      for (const l of lanterns) {
        const u = ((t / l.d) + l.t) % 1, y = H + 30 - u * (H + 80), x = l.x * W + Math.sin(u * 6.28) * 18, r = 22 * l.s;
        cx.globalAlpha = u < 0.08 ? u / 0.08 : u > 0.9 ? (1 - u) / 0.1 : 1;
        cx.drawImage(LANTERN, x - r, y - r, r * 2, r * 2);
      }
      for (const b of bursts) {
        const u = ((t + b.o) % 3.6) / 3.6; if (u > 0.45) continue;
        const k = u / 0.45, rad = 72 * (1 - (1 - k) * (1 - k)); cx.globalAlpha = u < 0.03 ? u / 0.03 : 1 - k;
        for (let i = 0; i < 12; i++) { const a = i * 0.5236; cx.drawImage(SPARK[b.c], b.x * W + Math.cos(a) * rad - 4, b.y * H + Math.sin(a) * rad - 4, 8, 8); }
      }
      cx.globalAlpha = 1;
    };
    let raf = 0, last = 0;
    const frame = (now) => { raf = requestAnimationFrame(frame); if (now - last < 40) return; last = now; draw(now / 1000); };
    const skyRun = () => {
      const on = !home.hidden && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (on && !raf) raf = requestAnimationFrame(frame);
      else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (!on && !home.hidden) draw(1); // (a still night where motion is not wanted)
    };
    fit();
    window.addEventListener('resize', () => { fit(); draw(performance.now() / 1000); });
    new MutationObserver(skyRun).observe(home, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', skyRun);
    window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', skyRun);
    skyRun();
    const town = make('div', 'hl-town');
    ['b-karaoke', 'b-bakery', 'b-arcade', 'b-noodle'].forEach((n, i) => { const im = make('img'); im.src = `assets/pass-light/${n}.webp`; im.alt = ''; im.decoding = 'async'; im.style.cssText = `left:${i * 25 - 1}%;animation-delay:${i * 0.6}s`; town.append(im); });
    town.append(make('i', 'hl-wall'));
    sky.append(town);
    home.prepend(sky);

    // ----- serial lights: a drooping wire, its bulbs chasing in four colours -----
    // Three layers, one for each step of the chase, each blinking as a whole (opacity on its own GPU layer: nothing
    // inside an SVG repaints). A soft halo ellipse stands in for a glow filter.
    const BULB = ['#ff4fa8', '#ffd27a', '#6ff0ff', '#7dff9a'];
    const garland = (cls) => {
      const g = make('div', `hl-garland ${cls || ''}`); g.setAttribute('aria-hidden', 'true');
      const W = 400, H = 40, n = 20, sag = 12;
      const wire = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
      wire.append(svg('path', { d: `M0 4 Q ${W / 2} ${4 + sag * 2} ${W} 4`, class: 'hl-wire' }));
      const layers = [0, 1, 2].map((k) => svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: `hl-phase p${k}` }));
      for (let k = 1; k < n; k++) {
        const u = k / n, x = W * u, y = 4 + 2 * (1 - u) * u * sag * 2, c = BULB[k % 4];
        const bulb = svg('g', { class: 'hl-bulb' });
        bulb.append(svg('ellipse', { cx: x, cy: y + 9, rx: 9, ry: 11, fill: c, class: 'hl-halo' }), svg('rect', { x: x - 2, y, width: 4, height: 4, class: 'hl-cap' }), svg('ellipse', { cx: x, cy: y + 9, rx: 4.2, ry: 6, fill: c }));
        layers[k % 3].append(bulb);
      }
      g.append(wire, ...layers);
      return g;
    };

    // ----- the guide, today's flame and tonight's town -----
    const guide = make('div', 'hl-guide');
    const face = make('img', 'hl-guide-face'); face.alt = ''; face.decoding = 'async'; face.src = 'assets/pass-light/c-player-wait.webp';
    const col = make('div', 'hl-guide-col');
    const say = make('p', 'hl-say'); say.setAttribute('role', 'status');
    const chips = make('div', 'hl-chips');
    const flame = make('div', 'hl-chip hl-flame-chip');
    const flameDay = make('b');
    flame.append(make('i', 'hl-flame'), flameDay);
    const townChip = make('div', 'hl-chip hl-town-chip');
    const townWords = make('small', '', 'Tonight’s town'), townN = make('b'), bar = make('span', 'hl-bar'), fill = make('i');
    bar.append(fill);
    const townCol = make('span', 'hl-town-col'); townCol.append(townWords, bar);
    townChip.append(townCol, townN);
    chips.append(flame, townChip);
    col.append(say, chips);
    guide.append(face, col);

    // ----- the shows and games -----
    const shows = make('section', 'hl-shows'); shows.id = 'homeShows'; shows.setAttribute('aria-labelledby', 'homeShowsHead');
    const head = make('h3', 'hl-head', 'Shows & games'); head.id = 'homeShowsHead';
    const grid = make('div', 'hl-grid');
    shows.append(head, grid);
    // The LED frame and the lit tick, last in the tile so they sit over its picture and words.
    function dress(el) {
      // (two rings of bulbs half a step apart, in the tile's two colours, blinking in turn: a marquee's chase with
      // only opacity animated)
      const leds = ['l1', 'l2'].map((c) => { const led = svg('svg', { class: `hl-led ${c}`, 'aria-hidden': 'true' }); led.append(svg('rect', { x: 0, y: 0, width: '100%', height: '100%', rx: 18, ry: 18 })); return led; });
      const tick = make('em', 'hl-lit', '✓'); tick.setAttribute('aria-hidden', 'true'); tick.hidden = true;
      el.append(...leds, tick);
    }
    TILES.forEach(([id, pic, wide, over], i) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add('hl-tile', `hl-${COLOURS[i % 4]}`);
      el.classList.remove('wide');
      if (wide === 'wide') el.classList.add('hl-wide');
      if (wide === 'hero') el.classList.add('hl-hero');
      if (pic) {
        const p = make('span', 'hl-pic'); p.setAttribute('aria-hidden', 'true');
        p.style.backgroundImage = `url("${pic}")`;
        if (over) { const o = make('img', 'hl-over'); o.src = over; o.alt = ''; o.decoding = 'async'; p.append(o); }
        el.prepend(p);
      }
      dress(el);
      // (a tile whose own script fills it again, as the story's chapter does, gets its frame and tick back)
      new MutationObserver(() => { if (!el.querySelector(':scope > .hl-led')) { dress(el); drawn = ''; paint(); } }).observe(el, { childList: true });
      grid.append(el);
    });

    // Where they go: the guide under the title, then the lights, the grid and the lights again, then the rest as it
    // was (the next occasion, Play's dailies, More). The four-tile box keeps only the website's Get it on Google Play.
    const title = inner.querySelector('.title');
    const actions = inner.querySelector('.intro-actions');
    title.after(guide);
    guide.after(garland('first'));
    guide.nextSibling.after(shows);
    shows.after(garland());
    if (actions && !actions.querySelector(':scope > :not([hidden])')) actions.hidden = true;
    inner.prepend(garland('top'));

    // ----- the chase: one beat for every string of lights and every LED frame -----
    // The bulbs and the marquee frames blink in steps, so one timer sets the step on Home (a class, three times a
    // second) and CSS shows it: a few style passes a second instead of one each frame. It stops while Home is hidden,
    // the app is in the background, or the phone asks for less motion.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let beat = 0, timer = 0;
    const step = () => { beat = (beat + 1) % 6; home.classList.remove('hl-s0', 'hl-s1', 'hl-s2', 'hl-a', 'hl-b'); home.classList.add(`hl-s${beat % 3}`, beat % 2 ? 'hl-b' : 'hl-a'); };
    const run = () => {
      const on = !home.hidden && !document.hidden && !still?.matches;
      if (on && !timer) { step(); timer = setInterval(step, 340); } else if (!on && timer) { clearInterval(timer); timer = 0; }
    };
    new MutationObserver(run).observe(home, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', run);
    still?.addEventListener?.('change', run);
    run();

    // ----- only what is on screen moves: tiles and strings of lights out of view hold still -----
    const inView = new IntersectionObserver((list) => { for (const e of list) e.target.classList.toggle('hl-run', e.isIntersecting); }, { root: home, rootMargin: '80px 0px' });
    const watch = () => { for (const el of [...grid.children, ...inner.querySelectorAll('.hl-garland')]) inView.observe(el); };
    watch();

    // ----- lit today: a tile tapped today, kept on this phone for the day -----
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const readLit = () => { try { const v = JSON.parse(localStorage.getItem(litKey) || 'null'); return v && v.day === today() && Array.isArray(v.ids) ? v.ids : []; } catch (_) { return []; } };
    grid.addEventListener('click', (e) => {
      const tile = e.target.closest?.('.hl-tile');
      if (!tile || tile.parentElement !== grid || !e.isTrusted) return; // (a scripted tap, as Live Sky's on Start the show, is not the player's)
      const ids = readLit();
      if (!ids.includes(tile.id)) { ids.push(tile.id); try { localStorage.setItem(litKey, JSON.stringify({ day: today(), ids })); } catch (_) { /* this visit only */ } }
      window.LUTSTrack?.('home_show', { id: tile.id.replace(/^btn/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase() });
      paint();
    }, true);

    // ----- painting: the ticks, the count, the guide's line, the flame -----
    const paint = () => {
      const lit = readLit();
      const tiles = [...grid.children].filter((el) => el.classList.contains('hl-tile') && !el.hidden);
      let n = 0;
      for (const el of tiles) { const on = lit.includes(el.id); el.classList.toggle('hl-on', on); el.querySelector(':scope > .hl-lit').hidden = !on; if (on) n++; }
      const all = tiles.length;
      // The day flame: the one streak Home has (Tonight's show's band, game.js paintStreak), its day and whether today's
      // is earned. No band, no flame.
      const st = (document.querySelector('#homeWatch .tile-streak')?.dataset.streak || '').split('|');
      const day = +st[2] || 0, done = st[1] === '1';
      const state = `${n}|${all}|${day}|${done ? 1 : 0}`;
      if (state === drawn) return;
      drawn = state;
      flame.hidden = !day;
      flame.classList.toggle('waiting', !done);
      flameDay.textContent = `Day ${day}`;
      townN.textContent = `${n} / ${all}`;
      fill.style.width = `${all ? Math.round((n / all) * 100) : 0}%`;
      say.textContent = n === 0 ? 'The town is dark tonight. Tap a show or a game to light the first home.'
        : n >= all ? 'Every home is lit tonight. Come back tomorrow for new lights!'
          : `${n} of ${all} homes lit tonight. Light one more!`;
      face.src = `assets/pass-light/c-player-${n > 0 ? 'happy' : 'wait'}.webp`;
      home.classList.toggle('hl-dark', n === 0);
    };
    // Painted when Home shows, when the app comes back, when the streak's band changes and when a tile comes or goes.
    new MutationObserver(() => { if (!home.hidden) paint(); }).observe(home, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
    const band = document.querySelector('#homeWatch .tile-streak');
    if (band) new MutationObserver(paint).observe(band, { attributes: true, attributeFilter: ['data-streak', 'hidden'] });
    for (const el of grid.children) new MutationObserver(paint).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    paint();
  });
})();
