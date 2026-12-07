// Home: the two big buttons' pictures (still, so the home screen scrolls smoothly), and a guard so a scroll is never a tap. Start the show: three
// of the game's own crackers (their soft glow is CSS). Create a love card: AMMA written in fireworks over the palace.
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const show = document.querySelector('#btnStart .btn-ico'), card = document.querySelector('#btnIntroCard');
    if (!show || !card) return;
    show.innerHTML = ['anar', 'rocket', 'bomb'].map((k) => `<img src="assets/ground/${k}.webp" alt="">`).join('');
    const pic = document.createElement('span');
    pic.className = 'btn-ico card-pic'; pic.setAttribute('aria-hidden', 'true');
    card.prepend(pic);
  });

  // A scroll is not a tap: on Android a touch that stops a fling, or a swipe whose finger drifts, can still arrive as a
  // click on the button under it. On the home screen a click is dropped when the page scrolled in the last 250 ms, or
  // the finger travelled more than 10 px between down and up.
  document.addEventListener('DOMContentLoaded', () => {
    const intro = document.getElementById('intro');
    if (!intro) return;
    let scrolledAt = 0, down = null, moved = false;
    // A scroll is a box moving from where it was last seen: Home itself, or a row that scrolls sideways (Play's row of
    // games on a phone, home-focus.js; the Challenges row on a TV). Such a row reports a "scroll" each time it settles
    // on its snap point without having moved: when Home is arranged (home-focus.js moves the games into Play) and when
    // More opens. So a box's first report only says where it rests, and a report from the same place is nothing;
    // neither may swallow the tap that follows. A real scroll reports again a frame later, from somewhere else: a swipe
    // along Play's row is a scroll like Home's, and the tap after it, once the row is still, is taken.
    const seenAt = new WeakMap();
    // A box the page itself moved (Play's row back to its start when Home shows again, home-focus.js) rests where it
    // was put: its report of that move is not the player's scroll, and the tap that follows is taken.
    window.LUTSHomeThumbs = { rest: (box) => { if (box) seenAt.set(box, `${box.scrollLeft},${box.scrollTop}`); } };
    const scrolled = (e) => {
      const box = e.target && e.target.nodeType === 1 ? e.target : document.scrollingElement;
      if (box) { const at = `${box.scrollLeft},${box.scrollTop}`, was = seenAt.get(box); seenAt.set(box, at); if (was === undefined || was === at) return; }
      scrolledAt = performance.now();
    };
    intro.addEventListener('scroll', scrolled, { passive: true, capture: true });
    window.addEventListener('scroll', scrolled, { passive: true });
    intro.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, at: performance.now(), scrolling: performance.now() - scrolledAt < 120 }; moved = false; }, true);
    intro.addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) moved = true; }, true);
    intro.addEventListener('click', (e) => {
      if (!e.isTrusted || !down) return; // (the game's own .click() calls and keyboard presses pass)
      const recent = performance.now() - scrolledAt < 250 && scrolledAt > down.at - 120;
      if (moved || down.scrolling || recent) { e.preventDefault(); e.stopImmediatePropagation(); }
      down = null;
    }, true);
  });
})();
