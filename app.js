/* ════════════════════════════════════════════════════════════
   SATURN — Abraxas Productions
   · every word from content/*.json (editable at admin/)
   · a real Saturn: shadowed rings, ring shadows on the planet,
     Keplerian ring dust, a gold limb
   · one scroll-driven camera flight that crosses the ring plane
   · a trailer player that waits for its trailer
   ════════════════════════════════════════════════════════════ */

import * as THREE from './vendor/three.module.js';
import './vendor/lenis.js';
import { esc, inline, loadContent } from './lib/md.js';
import { openTrailer, trailerControl } from './lib/trailer.js';
import { initScenes } from './lib/scenes.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── CONTENT ──────────────────────────────────────────────── */
const [SITE, SLATE] = await Promise.all([loadContent('site'), loadContent('slate')]);
const projects = (SLATE.projects || []).filter(p => p.published).map((p, i) => ({ ...p, _key: String(i) }));
const featured = projects.find(p => p.featured) || projects[0];
const rest = projects.filter(p => p !== featured);

const src = s => /^https?:\/\//.test(s || '') ? s : (s || '');
const chips = p => [p.kind, p.status, p.year].filter(Boolean).map(c => `<span class="chip">${esc(c)}</span>`).join('');

document.title = SITE.meta.title;
document.querySelector('meta[name=description]')?.setAttribute('content', SITE.meta.description);

const H = SITE.hero, M = SITE.mission, A = SITE.about, C = SITE.credits, W = SITE.awards, K = SITE.contact;
const N = SITE.name || {}, X = SITE.ascent || {}, I = SITE.inscription || {}, G = SITE.gem || {};

/* Greek isopsephy: every letter is also a number */
const GREEK = { Α:1, Β:2, Γ:3, Δ:4, Ε:5, Ϝ:6, Ζ:7, Η:8, Θ:9, Ι:10, Κ:20, Λ:30, Μ:40, Ν:50, Ξ:60, Ο:70, Π:80, Ϙ:90,
  Ρ:100, Σ:200, Τ:300, Υ:400, Φ:500, Χ:600, Ψ:700, Ω:800 };
const letters = [...String(N.word || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()]
  .filter(ch => GREEK[ch]).map(ch => ({ ch, n: GREEK[ch] }));
const total = letters.reduce((t, l) => t + l.n, 0);
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const glyph = g => esc(g || '') + '︎';                 // text, not emoji
const spheres = (X.spheres || []).slice(0, 12);
const beyond = X.beyond || {};
const band = esc(I.words || '');

const app = document.getElementById('app');
app.innerHTML = `
  <section class="sec hero" id="top">
    <p class="eyebrow">${esc(H.eyebrow)}</p>
    <h1 class="display hero__title" aria-label="${esc(H.title)}">${[...String(H.title || '')].map(c => `<span aria-hidden="true">${esc(c)}</span>`).join('')}</h1>
    <p class="hero__sub">${esc(H.subtitle)}</p>
    <p class="hero__byline">${inline(H.byline)}</p>
    <p class="hero__cue"><span></span>${esc(H.cue)}</p>
  </section>

  ${N.show !== false && letters.length ? `
  <section class="name" id="name" aria-label="${esc(N.label)}">
    <div class="name__pin">
      <p class="label name__label">${esc(N.label)}</p>
      <p class="name__intro">${inline(N.intro)}</p>
      <div class="name__word" aria-label="${esc(N.word)}">
        ${letters.map(l => `<span class="gl" aria-hidden="true"><b>${esc(l.ch)}</b><i>${l.n}</i></span>`).join('')}
      </div>
      <p class="name__sum" aria-label="${total}"><span class="name__total">${total}</span><em>${esc(N.totalLabel)}</em></p>
      <p class="name__outro">${inline(N.outro)}</p>
    </div>
  </section>` : ''}

  <section class="sec mission" id="mission">
    <div>
      <p class="label" data-r>${esc(M.label)}</p>
      <p class="mission__statement">${inline(M.statement)}</p>
      ${M.body ? `<p class="mission__body" data-r>${inline(M.body)}</p>` : ''}
    </div>
  </section>

  ${X.show !== false && spheres.length ? `
  <section class="ascent" id="ascent" aria-label="${esc(X.label)}">
    <div class="ascent__pin">
      <div class="ascent__rings" aria-hidden="true">
        ${spheres.map((s, i) => `<div class="ring" style="--r:${(i * 37) % 360}deg"><span class="ring__tag">${glyph(s.glyph)} ${esc(s.vowel)}</span></div>`).join('')}
      </div>
      <div class="ascent__head">
        <p class="label">${esc(X.label)}</p>
        <p class="ascent__intro">${inline(X.intro)}</p>
      </div>
      <ol class="ascent__now">
        ${spheres.map((s, i) => `<li class="now">
          <span class="now__num">${ROMAN[i] || i + 1}</span>
          <span class="now__glyph" aria-hidden="true">${glyph(s.glyph)}</span>
          <h3 class="now__name">${esc(s.name)}</h3>
          <span class="now__vowel">${esc(s.vowel)}</span>
          ${s.note ? `<p class="now__note">${inline(s.note)}</p>` : ''}
        </li>`).join('')}
      </ol>
      <div class="ascent__meter" aria-hidden="true">${spheres.map(() => '<i></i>').join('')}<i class="o"></i></div>
      <div class="beyond">
        ${beyond.image ? `<img class="beyond__img" src="${esc(src(beyond.image))}" alt="" loading="lazy" decoding="async">` : ''}
        <div class="beyond__copy">
          <span class="beyond__num">${esc(beyond.numeral)}</span>
          <h3 class="beyond__title">${esc(beyond.title)}</h3>
          <p class="beyond__body">${inline(beyond.body)}</p>
        </div>
      </div>
      <div class="ascent__flash" aria-hidden="true"></div>
    </div>
  </section>` : ''}

  <section class="sec feature" id="slate">
    <div class="feature__head wrap">
      <p class="label" data-r>${esc(SITE.slate.label)}</p>
      <h2 class="h2 split-h" data-r>${esc(SITE.slate.headline)}</h2>
    </div>
    ${featured ? `
    <article class="frame">
      <img class="frame__img" src="${esc(src(featured.still))}" alt="" loading="lazy" decoding="async">
      <div class="frame__copy">
        <div class="chips">${chips(featured)}</div>
        <h3 class="frame__title">${esc(featured.title)}</h3>
        ${featured.role ? `<p class="frame__role">${esc(featured.role)}</p>` : ''}
        ${featured.logline ? `<p class="frame__logline">${inline(featured.logline)}</p>` : ''}
        ${trailerControl(featured, esc)}
      </div>
    </article>` : ''}
    ${rest.length ? `<div class="wrap" style="padding:0 var(--pad)"><div class="slate">
      ${rest.map((p, n) => `
        <article class="card">
          <div class="card__media">
            <img src="${esc(src(p.still))}" alt="" loading="lazy" decoding="async">
            ${trailerControl(p, esc)}
          </div>
          <div class="card__body">
            <div class="card__meta"><span class="card__aeon">${ROMAN[n + 1] || ''}</span>${[p.kind, p.year].filter(Boolean).map(esc).join('<span>·</span>')}</div>
            <h3 class="card__title">${esc(p.title)}</h3>
            ${p.role ? `<p class="card__role">${esc(p.role)}</p>` : ''}
            ${p.logline ? `<p class="card__logline">${inline(p.logline)}</p>` : ''}
            ${p.credits ? `<p class="card__credits">${inline(p.credits)}</p>` : ''}
          </div>
        </article>`).join('')}
    </div></div>` : ''}
  </section>

  ${I.show !== false && band ? `
  <div class="band" aria-hidden="true">
    <p class="band__row"><span>${band} ${band} ${band} ${band}</span></p>
    <p class="band__row band__row--b"><span>${band} ${band} ${band} ${band}</span></p>
  </div>` : ''}

  ${G.show !== false && G.image ? `
  <section class="sec sigil" id="sigil">
    <div class="wrap sigil__grid">
      <figure class="sigil__fig">
        <svg class="sigil__ring" viewBox="0 0 200 200" aria-hidden="true">
          <defs><path id="sigilPath" d="M100,100 m-88,0 a88,88 0 1,1 176,0 a88,88 0 1,1 -176,0"/></defs>
          <text><textPath href="#sigilPath" textLength="550">${esc(G.ring || '')}</textPath></text>
          <circle cx="100" cy="100" r="96"/><circle cx="100" cy="100" r="78"/>
        </svg>
        <img class="sigil__gem" src="${esc(src(G.image))}" alt="${esc(G.headline || 'Abrasax gem')}" loading="lazy" decoding="async">
      </figure>
      <div class="sigil__copy">
        <p class="label" data-r>${esc(G.label)}</p>
        <h2 class="h2" data-r>${esc(G.headline)}</h2>
        <p class="body" data-r style="margin-top:1.6rem">${inline(G.body)}</p>
      </div>
    </div>
  </section>` : ''}

  <section class="sec" id="company">
    <div class="wrap split">
      <div>
        <p class="label" data-r>${esc(A.label)}</p>
        <h2 class="h2" data-r>${esc(A.headline)}</h2>
        <p class="body" data-r style="margin-top:1.6rem">${inline(A.body)}</p>
        ${A.imdbUrl ? `<a class="imdb" data-r href="${esc(A.imdbUrl)}" target="_blank" rel="noopener noreferrer">${esc(A.imdbLabel || 'IMDb')} →</a>` : ''}
      </div>
      <div class="panel" data-r>
        ${W.show && W.items?.length ? `<p class="label">${esc(W.label)}</p>
          <ul class="rows">${W.items.map(i => `<li><b>${esc(i.kind)}</b><i>${esc(i.value)}</i><span>${inline(i.note)}</span></li>`).join('')}</ul>` : ''}
        ${C.show && C.items?.length ? `<p class="label" style="margin-top:2.6rem">${esc(C.label)}</p>
          <ul class="rows">${C.items.map(i => `<li><b>${esc(i.title)}</b><i>${esc(i.note)}</i><span>${esc(i.role)}</span></li>`).join('')}</ul>` : ''}
      </div>
    </div>
  </section>

  <section class="sec contact" id="contact">
    <div class="wrap">
      <p class="label" data-r>${esc(K.label)}</p>
      <h2 class="display contact__head" data-r>${esc(K.headline)}</h2>
      <p class="body" data-r style="margin-top:1.4rem">${inline(K.body)}</p>
      <ul class="links" data-r>
        ${(K.links || []).map((l, n) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
          <span>${String(n + 1).padStart(2, '0')}</span>${esc(l.label)}<em>${esc(l.note || '')}</em></a></li>`).join('')}
      </ul>
      <p class="end">${esc(K.end)}</p>
    </div>
  </section>`;

/* trailers */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-trailer]');
  if (!b) return;
  const p = projects.find(x => x._key === b.dataset.trailer);
  if (p) openTrailer({ src: src(p.trailer.src), title: p.title, poster: src(p.trailer.poster || p.still) });
});

/* reveals */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.sec, [data-r]').forEach(n => io.observe(n));

/* smooth scroll, and the scroll-driven scenes on top of it */
const lenis = (globalThis.Lenis && !reduced) ? new globalThis.Lenis({ duration: 1.15, wheelMultiplier: .9 }) : null;
const fx = { canvas: 1 };                     // the scenes can dim or restore the planet
const scenes = initScenes({ lenis, reduced, fx, letters });
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = document.querySelector(a.getAttribute('href'));
  if (t && lenis){ e.preventDefault(); lenis.scrollTo(t, { offset: 0 }); }
}));

/* ── THE PLANET ───────────────────────────────────────────── */
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x07060A, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .1, 400);

const R = 3, RING_IN = 3.85, RING_OUT = 7.6;
const SUN = new THREE.Vector3(-.82, .28, .5).normalize();
const uniforms = {
  uSun: { value: SUN }, uLight: { value: 0 }, uTime: { value: 0 },
  uCenter: { value: new THREE.Vector3() }, uRingN: { value: new THREE.Vector3(0, 1, 0) },
  uRadius: { value: R }, uIn: { value: RING_IN }, uOut: { value: RING_OUT },
  uRingTex: { value: null }, uMap: { value: null }
};

/* ring profile — drawn, not guessed: C ring, B ring, the Cassini Division, A ring, the Encke Gap */
function ringTexture(){
  const W = 2048, c = document.createElement('canvas'); c.width = W; c.height = 4;
  const g = c.getContext('2d'), img = g.createImageData(W, 4);
  const band = (u) => {
    if (u < .14) return .10 + u * .9;                 // C ring, faint
    if (u < .52) return .62 + .26 * Math.sin(u * 90) * .3 + (u - .14) * .7; // B ring, dense
    if (u < .58) return .03;                          // Cassini Division
    if (u > .86 && u < .875) return .05;              // Encke Gap
    if (u < .97) return .48 + .1 * Math.sin(u * 140); // A ring
    return .48 * (1 - (u - .97) / .03);               // soft outer edge
  };
  for (let x = 0; x < W; x++){
    const u = x / (W - 1);
    const noise = .82 + .18 * Math.sin(u * 900) * Math.sin(u * 377 + 1.3);
    const a = Math.max(0, Math.min(1, band(u) * noise));
    const warm = .88 + .12 * Math.sin(u * 23);
    for (let y = 0; y < 4; y++){
      const i = (y * W + x) * 4;
      img.data[i] = 236 * warm; img.data[i + 1] = 206 * warm; img.data[i + 2] = 158 * warm; img.data[i + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
uniforms.uRingTex.value = ringTexture();

const tex = new THREE.TextureLoader().load('assets/saturn-tex.webp', t => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
});
uniforms.uMap.value = tex;

const system = new THREE.Group();
system.rotation.z = THREE.MathUtils.degToRad(-26.7);   // Saturn's real axial tilt
system.rotation.x = .18;
scene.add(system);

/* planet: soft terminator, banded shadow from the rings */
const planet = new THREE.Mesh(
  new THREE.SphereGeometry(R, 160, 120),
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main(){
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D uMap, uRingTex; uniform vec3 uSun, uCenter, uRingN;
      uniform float uLight, uIn, uOut, uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 n = normalize(vN);
        float ndl = dot(n, uSun);
        float lit = smoothstep(-.08, .55, ndl);
        // ring shadow: follow the sunlight back to the ring plane
        float t = dot(uCenter - vW, uRingN) / dot(uSun, uRingN);
        float shade = 1.0;
        if (t > 0.0){
          float r = length(vW + uSun * t - uCenter);
          float u = (r - uIn) / (uOut - uIn);
          if (u > 0.0 && u < 1.0) shade = 1.0 - texture2D(uRingTex, vec2(u, .5)).a * .88;
        }
        vec3 col = texture2D(uMap, vec2(vUv.x + uTime * .004, vUv.y)).rgb;
        col = pow(col, vec3(1.08)) * vec3(1.06, 1.0, .9);
        vec3 c = col * (lit * shade * 1.18 + .015) * uLight;
        // night-side earthshine from the rings, very faint and warm
        c += col * .03 * (1.0 - lit) * uLight;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
);
planet.scale.y = .9;    // Saturn is the most oblate planet
system.add(planet);

/* gold limb — the thin atmosphere catching the sun */
const limb = new THREE.Mesh(
  new THREE.SphereGeometry(R * 1.012, 96, 72),
  new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal);
        vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uLight; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1. - abs(dot(vN, vV)), 2.6);
        float s = smoothstep(-.05, .65, dot(vN, uSun));
        gl_FragColor = vec4(vec3(1., .8, .5) * f * s * .75 * uLight, 1.); }`
  })
);
limb.scale.y = .9;
system.add(limb);

/* rings: lit from one face, darkened inside the planet's shadow */
const ringGeo = new THREE.RingGeometry(RING_IN, RING_OUT, 512, 1);
ringGeo.rotateX(-Math.PI / 2);
const rings = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform sampler2D uRingTex; uniform vec3 uSun, uCenter, uRingN;
    uniform float uIn, uOut, uRadius, uLight;
    varying vec3 vW;
    void main(){
      vec3 d = vW - uCenter;
      float u = (length(d) - uIn) / (uOut - uIn);
      vec4 s = texture2D(uRingTex, vec2(clamp(u, 0., 1.), .5));
      // planet shadow: does the ray toward the sun hit the sphere?
      float b = dot(-d, uSun);
      float c2 = dot(d, d) - b * b;
      float inShadow = (b > 0.0) ? smoothstep(uRadius * .97, uRadius * 1.02, sqrt(max(c2, 0.))) : 1.0;
      // the face toward the sun is lit; the far face glows faintly by forward scatter
      vec3 V = normalize(cameraPosition - vW);
      float sameSide = sign(dot(uSun, uRingN)) * sign(dot(V, uRingN));
      float face = sameSide > 0. ? 1.0 : .32;
      vec3 col = s.rgb * face * (.12 + .88 * inShadow) * uLight;
      gl_FragColor = vec4(col, s.a * .92);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
}));
system.add(rings);

/* ring dust — orbits faster on the inside, as it should */
const DUST = reduced ? 1400 : 4200;
const dGeo = new THREE.BufferGeometry();
const aR = new Float32Array(DUST), aT = new Float32Array(DUST), aY = new Float32Array(DUST), aS = new Float32Array(DUST);
for (let i = 0; i < DUST; i++){
  let r;
  do { r = RING_IN + Math.random() * (RING_OUT - RING_IN); }
  while ((r - RING_IN) / (RING_OUT - RING_IN) > .52 && (r - RING_IN) / (RING_OUT - RING_IN) < .58);   // keep the Cassini Division clear
  aR[i] = r; aT[i] = Math.random() * Math.PI * 2; aY[i] = (Math.random() - .5) * .05; aS[i] = .4 + Math.random();
}
dGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
dGeo.setAttribute('aR', new THREE.BufferAttribute(aR, 1));
dGeo.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
dGeo.setAttribute('aY', new THREE.BufferAttribute(aY, 1));
dGeo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
const dust = new THREE.Points(dGeo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aR, aT, aY, aS; uniform float uTime; varying float vA;
    void main(){
      float a = aT + uTime * 1.6 / pow(aR, 1.5);
      vec3 p = vec3(cos(a) * aR, aY, sin(a) * aR);
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_PointSize = aS * 26. / -mv.z;
      vA = aS;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform float uLight; varying float vA;
    void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
      gl_FragColor = vec4(vec3(1., .86, .6), (1. - d * 2.) * .34 * vA * uLight); }`
}));
dust.frustumCulled = false;
system.add(dust);

/* stars */
const STARS = 2600, sp = new Float32Array(STARS * 3), ss = new Float32Array(STARS);
for (let i = 0; i < STARS; i++){
  const v = new THREE.Vector3().randomDirection().multiplyScalar(120 + Math.random() * 120);
  sp.set([v.x, v.y, v.z], i * 3); ss[i] = Math.random();
}
const sGeo = new THREE.BufferGeometry();
sGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
sGeo.setAttribute('aS', new THREE.BufferAttribute(ss, 1));
scene.add(new THREE.Points(sGeo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false,
  vertexShader: `attribute float aS; uniform float uTime; varying float vT;
    void main(){ vT = .55 + .45 * sin(uTime * (.6 + aS * 2.) + aS * 40.);
      vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = 1. + aS * 1.8; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uLight; varying float vT;
    void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
      gl_FragColor = vec4(vec3(1., .95, .85), (1. - d * 2.) * vT * .8 * max(uLight, .25)); }`
})));

/* ── THE FLIGHT ───────────────────────────────────────────────
   One path, keyed to scroll: hero (planet stage right) → mission
   (closer, from above) → slate (grazing the ring plane) → company
   (beneath the rings) → contact (pulled far back). */
const path = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.5, 2.2, 19), new THREE.Vector3(-9, 5, 17), new THREE.Vector3(4.5, .55, 10.5),
  new THREE.Vector3(9.5, -2.2, 10), new THREE.Vector3(2, 7.5, 21), new THREE.Vector3(0, 9, 26)
], false, 'centripetal');
const look = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-6.2, -2.1, 0), new THREE.Vector3(7.5, 1, 0), new THREE.Vector3(-1.5, 0, 0),
  new THREE.Vector3(0, 0, 0), new THREE.Vector3(-4.5, .5, 0), new THREE.Vector3(-8.5, 2.5, 0)
], false, 'centripetal');

let prog = 0, target = 0;
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => {
  mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5;
}, { passive: true });
/* the camera flight is keyed to the sections, not to raw page height, so the
   long pinned scenes don't drag the planet out of step with the copy */
const KEYS = [['#top', 0], ['#name', .03], ['#mission', .2], ['#ascent', .22], ['#slate', .42],
  ['#sigil', .6], ['#company', .8]];
let anchors = [[0, 0], [1, 1]];
function measure(){
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const a = [];
  for (const [sel, v] of KEYS){
    const el = document.querySelector(sel);
    if (!el) continue;
    const y = Math.min(max, Math.max(0, el.getBoundingClientRect().top + scrollY - innerHeight * .35));
    if (!a.length || y > a[a.length - 1][0]) a.push([y, v]);
  }
  a.push([max, 1]);
  anchors = a;
  readScroll();
}
const readScroll = () => {
  const y = scrollY;
  let i = 0;
  while (i < anchors.length - 2 && y > anchors[i + 1][0]) i++;
  const [y0, v0] = anchors[i], [y1, v1] = anchors[i + 1];
  target = Math.min(1, Math.max(0, v0 + (v1 - v0) * Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0)))));
};
addEventListener('scroll', readScroll, { passive: true });
scenes.onRefresh(measure);

let narrow = false;
function resize(){
  narrow = innerWidth / innerHeight < .9;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = narrow ? 52 : 34;
  camera.updateProjectionMatrix();
  measure();
}
addEventListener('resize', resize); resize();

const tmp = new THREE.Vector3(), lk = new THREE.Vector3(), q = new THREE.Quaternion();
const t0 = performance.now();
const ease = x => 1 - Math.pow(1 - x, 3);
let lastDim = 1;

function frame(now){
  const t = (now - t0) / 1000;
  uniforms.uTime.value = t;
  // the sun comes up over the limb as the curtain lifts
  uniforms.uLight.value = reduced ? 1 : ease(Math.min(1, Math.max(0, (t - .9) / 2.6)));

  prog += (target - prog) * .07;
  mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;

  path.getPoint(prog, tmp); look.getPoint(prog, lk);
  // phones: the text column is the whole screen, so the planet rides high in
  // the hero and then steps back into a dimmer backdrop behind the reading
  let dim = 1;
  if (narrow){
    const h = Math.min(1, prog / .03);
    tmp.multiplyScalar(1.12); lk.x *= .1; lk.y += -2.6 * (1 - h) + 1.4 * h;
    dim = 1 - .6 * Math.min(1, Math.max(0, (prog - .015) / .03));
  }
  dim *= fx.canvas;
  if (Math.abs(dim - lastDim) > .004){ canvas.style.opacity = dim.toFixed(3); lastDim = dim; }
  // intro dolly: start a little further out and settle in
  const intro = reduced ? 0 : (1 - ease(Math.min(1, t / 4.2))) * 6;
  tmp.z += intro;
  camera.position.set(tmp.x + mouse.x * 1.2, tmp.y - mouse.y * .8, tmp.z);
  camera.lookAt(lk);

  planet.rotation.y = t * .03;
  limb.rotation.y = planet.rotation.y;

  // keep the shader's idea of the ring plane in step with the scene
  system.updateMatrixWorld();
  uniforms.uCenter.value.setFromMatrixPosition(system.matrixWorld);
  system.getWorldQuaternion(q);
  uniforms.uRingN.value.set(0, 1, 0).applyQuaternion(q).normalize();

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
