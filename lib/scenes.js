/* ════════════════════════════════════════════════════════════
   The scroll scenes (GSAP + ScrollTrigger, driven by Lenis).

   I    the title comes apart as you leave the hero
   II   THE NAME: the letters of ΑΒΡΑΣΑΞ arrive one by one, their
        numbers adding up to 365
   III  the mission lights up word by word
   IV   THE ASCENT: a flight through the seven planetary spheres;
        Saturn is the last gate, then the Ogdoad opens
   V    the slate: an iris opens on the featured project, the other
        cards tip up out of the dark
   VI   a band of Greek names that slides with the scroll and leans
        with its speed; the sigil turns in its inscription

   With reduced motion, or if GSAP fails to load, nothing is pinned
   or hidden: every scene is laid out still and readable.
   ════════════════════════════════════════════════════════════ */

export function initScenes({ lenis, reduced, fx, letters = [] }){
  const gsap = globalThis.gsap, ST = globalThis.ScrollTrigger;
  const refreshers = [];
  const api = { onRefresh(fn){ refreshers.push(fn); } };
  const root = document.documentElement;

  if (!gsap || !ST || reduced){
    root.classList.add('still');
    // lenis still needs a clock when it exists
    if (lenis){ const raf = t => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); }
    addEventListener('load', () => refreshers.forEach(f => f()));
    return api;
  }

  gsap.registerPlugin(ST);
  root.classList.add('moving');
  if (lenis){
    lenis.on('scroll', ST.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  ST.addEventListener('refresh', () => refreshers.forEach(f => f()));

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mm = gsap.matchMedia();
  const phone = '(max-width: 760px)';

  /* ── I · the title comes apart ─────────────────────────── */
  const chars = $$('.hero__title span');
  if (chars.length){
    $('.hero__title').classList.add('is-split');
    gsap.to(chars, {
      yPercent: i => -60 - ((i * 47) % 7) * 22,
      rotate: i => ((i * 31) % 9 - 4) * 4,
      opacity: 0, filter: 'blur(6px)', ease: 'none',
      stagger: { each: .04, from: 'center' },
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 25%', scrub: .6 }
    });
    gsap.to('.hero .eyebrow, .hero__sub, .hero__byline, .hero__cue', {
      y: -60, opacity: 0, ease: 'none', stagger: .05,
      scrollTrigger: { trigger: '.hero', start: '10% top', end: '70% top', scrub: .6 }
    });
  }

  /* ── II · THE NAME ─────────────────────────────────────── */
  const name = $('.name');
  if (name){
    const gl = $$('.gl', name), totalEl = $('.name__total', name);
    const sums = letters.reduce((a, l) => (a.push((a.at(-1) || 0) + l.n), a), []);
    const final = sums.at(-1) || 0;
    const counter = { k: 0 };
    totalEl.textContent = '0';
    const show = () => {
      const k = Math.floor(counter.k + .001);
      totalEl.textContent = k <= 0 ? '0' : String(sums[Math.min(k, sums.length) - 1]);
    };
    mm.add({ phone, wide: '(min-width: 761px)' }, ctx => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: name, start: 'top top', end: () => '+=' + innerHeight * (ctx.conditions.phone ? 2.6 : 3.2),
          pin: '.name__pin', scrub: .8, anticipatePin: 1,
          onEnter: () => gsap.to(fx, { canvas: .2, duration: .8 }),
          onLeaveBack: () => gsap.to(fx, { canvas: 1, duration: .8 }),
          onLeave: () => gsap.to(fx, { canvas: 1, duration: .8 }),
          onEnterBack: () => gsap.to(fx, { canvas: .2, duration: .8 }) }
      });
      tl.from('.name__label, .name__intro', { y: 40, opacity: 0, stagger: .1, duration: .5 })
        .from('.name__sum', { opacity: 0, duration: .3 }, '<.2');
      gl.forEach((g, i) => {
        tl.from(g, { yPercent: 120, rotateX: -100, opacity: 0, filter: 'blur(10px)', duration: .6, ease: 'power2.out' }, .6 + i * .45)
          .from($('i', g), { opacity: 0, y: 12, duration: .3 }, '>-.15')
          .to(counter, { k: i + 1, duration: .3, onUpdate: show }, '<');
      });
      const at = .6 + gl.length * .45 + .4;
      tl.to(gl, { y: ctx.conditions.phone ? -20 : -50, opacity: .28, scale: .9, duration: .6, stagger: .03 }, at)
        .to('.name__intro', { opacity: 0, y: -30, duration: .4 }, at)
        .fromTo(totalEl, { scale: 1 }, { scale: ctx.conditions.phone ? 2.2 : 2.6, duration: .8, ease: 'power2.inOut' }, at)
        .to('.name__sum', { '--glow': 1, duration: .8 }, at)
        .from('.name__outro', { y: 40, opacity: 0, duration: .6 }, at + .6)
        .to({}, { duration: .5 });
      return () => { counter.k = final ? letters.length : 0; show(); };
    });
  }

  /* ── III · the mission lights up word by word ──────────── */
  const st = $('.mission__statement');
  if (st){
    const words = splitWords(st);
    gsap.fromTo(words, { opacity: .1, filter: 'blur(3px)' }, {
      opacity: 1, filter: 'blur(0px)', ease: 'none', stagger: .12,
      scrollTrigger: { trigger: st, start: 'top 82%', end: 'bottom 42%', scrub: .5 }
    });
  }

  /* ── IV · THE ASCENT ───────────────────────────────────── */
  const asc = $('.ascent');
  if (asc){
    const rings = $$('.ring', asc), nows = $$('.now', asc), ticks = $$('.ascent__meter i', asc);
    const n = rings.length;
    const flight = { z: 0 };
    let active = -1;
    const place = () => {
      const z = flight.z;
      rings.forEach((r, i) => {
        const d = (i + 1) - z;                           // distance ahead of us
        const s = d > .02 ? 1.15 / d : 60;
        const a = d <= .02 ? 0 : clamp(d / .35) * clamp((n + 1.5 - d) / 2.5);
        r.style.transform = `translate(-50%,-50%) rotateX(62deg) rotateZ(var(--r)) scale(${s.toFixed(4)})`;
        r.style.opacity = a.toFixed(3);
        r.classList.toggle('is-near', d > 0 && d < 1);
      });
      const k = z < .55 ? -1 : Math.min(n - 1, Math.floor(z - .55));
      if (k !== active){
        active = k;
        nows.forEach((el, i) => el.classList.toggle('on', i === k));
        ticks.forEach((t, i) => t.classList.toggle('on', i <= k));
        asc.classList.toggle('at-last', k === n - 1);
      }
      // the real Saturn comes back for the seventh gate
      const toSat = clamp((z - (n - .55)) / .55);
      if (asc.dataset.live === '1') fx.canvas = .04 + .96 * toSat * (1 - clamp((z - n - .05) / .4));
    };
    mm.add({ phone, wide: '(min-width: 761px)' }, ctx => {
      const per = ctx.conditions.phone ? .6 : .75;
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: asc, start: 'top top', end: () => '+=' + innerHeight * (n * per + 2.2),
          pin: '.ascent__pin', scrub: 1, anticipatePin: 1,
          onToggle: self => { asc.dataset.live = self.isActive ? '1' : '0'; if (!self.isActive) gsap.to(fx, { canvas: 1, duration: .6 }); } }
      });
      tl.from('.ascent__head', { opacity: 0, y: 50, duration: .6 })
        .to(flight, { z: n + .3, duration: n, onUpdate: place }, .2)
        .to('.ascent__head', { opacity: 0, y: -40, duration: .5 }, .9)
        .to('.ascent__flash', { opacity: 1, duration: .25, ease: 'power2.in' }, n + .1)
        .set('.beyond', { visibility: 'visible' })
        .fromTo('.beyond', { opacity: 0 }, { opacity: 1, duration: .2 })
        .fromTo('.beyond__img', { scale: 1.5, rotate: -8 }, { scale: 1, rotate: 0, duration: 1.2, ease: 'power2.out' }, '<')
        .to('.ascent__flash', { opacity: 0, duration: .6 }, '<.05')
        .to('.ascent__now, .ascent__meter, .ascent__rings', { opacity: 0, duration: .3 }, '<')
        .from('.beyond__num, .beyond__title, .beyond__body', { y: 50, opacity: 0, stagger: .12, duration: .5 }, '<.3')
        .to({}, { duration: .5 });
      place();
    });
  }

  /* ── V · the slate ─────────────────────────────────────── */
  const frame = $('.frame');
  if (frame){
    gsap.fromTo(frame, { clipPath: 'circle(6% at 50% 50%)' }, {
      clipPath: 'circle(75% at 50% 50%)', ease: 'none',
      scrollTrigger: { trigger: frame, start: 'top 92%', end: 'center 50%', scrub: .6 }
    });
    gsap.fromTo('.frame__img', { scale: 1.45 }, { scale: 1, ease: 'none',
      scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.frame__copy > *', { y: 50, opacity: 0, stagger: .08, ease: 'power3.out', duration: 1,
      scrollTrigger: { trigger: frame, start: 'center 70%' } });
  }
  $$('.card').forEach((c, i) => {
    gsap.fromTo(c, { rotateX: 32, y: 140, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 100%' },
      { rotateX: 0, y: 0, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: c, start: 'top 98%', end: 'top 55%', scrub: .7 } });
  });

  /* ── VI · the band and the sigil ───────────────────────── */
  const rows = $$('.band__row span');
  if (rows.length){
    gsap.fromTo(rows[0], { xPercent: 0 }, { xPercent: -50, ease: 'none',
      scrollTrigger: { trigger: '.band', start: 'top bottom', end: 'bottom top', scrub: .4 } });
    if (rows[1]) gsap.fromTo(rows[1], { xPercent: -50 }, { xPercent: 0, ease: 'none',
      scrollTrigger: { trigger: '.band', start: 'top bottom', end: 'bottom top', scrub: .4 } });
  }
  // everything that leans with the speed of the scroll
  const lean = gsap.quickTo('.band', '--lean', { duration: .5, ease: 'power3' });
  ST.create({ onUpdate: self => lean(clamp(self.getVelocity() / -260, -12, 12)) });

  const sig = $('.sigil');
  if (sig){
    gsap.fromTo('.sigil__ring', { rotate: -90 }, { rotate: 200, ease: 'none',
      scrollTrigger: { trigger: sig, start: 'top bottom', end: 'bottom top', scrub: .5 } });
    gsap.fromTo('.sigil__gem', { rotateY: -38, scale: .78, filter: 'brightness(.35)' },
      { rotateY: 18, scale: 1, filter: 'brightness(1)', ease: 'none',
        scrollTrigger: { trigger: sig, start: 'top bottom', end: 'center 45%', scrub: .6 } });
  }

  /* the gnomon: a thin gauge of how far up you have come */
  const g = document.createElement('div');
  g.className = 'gnomon'; g.setAttribute('aria-hidden', 'true');
  g.innerHTML = '<i></i><b></b>';
  document.body.appendChild(g);
  ST.create({ start: 0, end: 'max', onUpdate: self => g.style.setProperty('--p', self.progress.toFixed(4)) });

  // fonts and images change heights: re-measure once everything has landed
  addEventListener('load', () => ST.refresh());
  document.fonts?.ready?.then(() => ST.refresh());
  return api;
}

/* wrap each word in a span, keeping any <em>/<strong> around it */
function splitWords(el){
  const out = [];
  const walk = node => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3){
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const s = document.createElement('span');
          s.className = 'w'; s.textContent = part; frag.appendChild(s); out.push(s);
        });
        ch.replaceWith(frag);
      } else if (ch.nodeType === 1) walk(ch);
    });
  };
  walk(el);
  return out;
}
