/* All motion lives here. Every function also works with motion turned off: it then only applies the change. */
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const $ = id => document.getElementById(id);
const SPRING = CSS.supports('transition-timing-function', 'linear(0,1)')
  ? 'linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1.004 83.8%,1)'
  : 'cubic-bezier(.2,1.5,.4,1)';
const OUT = 'cubic-bezier(.2,.8,.2,1)';
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- the cube the videos turn on ---------- */
const cube = $('cube'), video = $('video'), old = $('old'), peek = $('peek');
let turning = null;
let axis = 'X';                                // X: turns up and down, Y: turns sideways
const side = () => axis === 'X' ? cube.clientHeight : cube.clientWidth, half = () => side() / 2;
const face = (el, a) => el.style.transform = `rotate${axis}(${a}deg) translateZ(${half()}px)`;
// perspective sits here and not on .screen, where it would trap the controls under the phone's text panel
const at = deg => `perspective(1500px) translateZ(${-half()}px) rotate${axis}(${deg}deg)`;

function settle() {
  if (turning) { clearTimeout(turning.timer); turning.anim.cancel(); turning = null; }
  cube.className = '';
  for (const el of [cube, video, old, peek]) el.style.transform = '';
}
export function drag(d, posterUrl, sideways) { // the finger holds the cube; the next poster shows on the coming face
  if (turning) settle();
  axis = sideways ? 'Y' : 'X';
  const deg = Math.max(-80, Math.min(80, (sideways ? d : -d) / side() * 90));
  if (peek.getAttribute('src') !== posterUrl) peek.src = posterUrl;
  cube.className = 'dragging';
  face(video, 0); face(peek, deg > 0 ? -90 : 90);
  cube.style.transform = at(deg);
  return deg;
}
function spin(from, to, ms, easing) {
  const anim = cube.animate([{ transform: at(from) }, { transform: at(to) }], { duration: ms, easing, fill: 'forwards' });
  turning = { anim, timer: setTimeout(settle, ms) };
}
export const letGo = deg => { if (deg) spin(deg, 0, 420, SPRING); else settle(); };
export function turn(dir, change, from = 0) {  // dir 1: next comes from below, -1: previous from above
  if (turning) settle();
  if (calm || !video.videoWidth || !cube.clientHeight) { settle(); return change(); }
  if (!from) axis = 'X';
  old.width = video.videoWidth; old.height = video.videoHeight;
  old.getContext('2d').drawImage(video, 0, 0);
  change();
  cube.className = 'turning';
  face(old, 0); face(video, -90 * dir);
  old.animate([{ opacity: 1 }, { opacity: .25 }], { duration: 560, easing: 'ease-in' });
  spin(from, 90 * dir, 560, OUT);
}

/* once, on the first visit: the cube leans a little, to show that it turns */
export function hint(posterUrl) {
  if (calm || turning || cube.className) return;
  const deg = drag(-1, posterUrl) && 24;
  const anim = cube.animate([{ transform: at(0) }, { transform: at(deg), offset: .35, easing: 'ease-in-out' }, { transform: at(deg), offset: .5, easing: SPRING }, { transform: at(0) }], { duration: 1300, easing: OUT });
  turning = { anim, timer: setTimeout(settle, 1300) };
}

/* on the phone a card swings open into the full screen, and folds back into its place */
const swing = (stage, card) => {
  const r = card.getBoundingClientRect();
  return `perspective(1400px) translate(${r.x + r.width / 2 - innerWidth / 2}px,${r.y + r.height / 2 - innerHeight / 2}px) scale(${r.width / innerWidth}) rotateY(${r.x + r.width / 2 > innerWidth / 2 ? 55 : -55}deg)`;
};
export function grow(stage, card) {
  if (calm || !card) return;
  stage.animate([{ transform: swing(stage, card), opacity: .4, borderRadius: '40px' }, { opacity: 1, offset: .4 }, { transform: 'perspective(1400px)', borderRadius: '0' }], { duration: 520, easing: OUT });
}
export function shrink(stage, card, done) {
  if (calm || !card) return done();
  stage.animate([{ transform: 'perspective(1400px)', opacity: 1 }, { opacity: 1, offset: .6 }, { transform: swing(stage, card), opacity: 0, borderRadius: '40px' }], { duration: 300, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
  setTimeout(() => { done(); for (const a of stage.getAnimations()) a.cancel(); }, 290);
}

/* ---------- titles: word by word, so Hebrew and English keep their order ---------- */
export function flipTitle(el, text) {
  el.setAttribute('aria-label', text);
  el.replaceChildren(...text.split(' ').flatMap((w, i) => {
    const s = document.createElement('span');
    s.textContent = w; s.ariaHidden = 'true';
    if (!calm) s.animate([{ transform: 'perspective(500px) rotateX(-95deg) translateY(.3em)', opacity: 0 }, { transform: 'perspective(500px)', opacity: 1 }], { duration: 700, delay: 60 + i * 70, easing: SPRING, fill: 'backwards' });
    return i ? [' ', s] : [s];
  }));
}

/* ---------- cards ---------- */
const seen = new IntersectionObserver(es => {
  let n = 0;
  for (const e of es) if (e.isIntersecting) {
    seen.unobserve(e.target);
    e.target.animate([{ transform: 'perspective(900px) translate3d(0,70px,-260px) rotateX(-48deg)', opacity: 0 }, { transform: 'perspective(900px)', opacity: 1 }], { duration: 800, delay: n++ * 60, easing: OUT, fill: 'backwards' });
  }
}, { rootMargin: '0px 0px -4% 0px' });
export function deal(grid, render) {           // cards that stay fly to their new place, new ones turn over
  const was = new Map([...grid.children].map(c => [c.dataset.id, c.getBoundingClientRect()]));
  render();
  if (calm) return;
  [...grid.children].forEach((c, i) => {
    const b = c.getBoundingClientRect(), a = was.get(c.dataset.id);
    if (!was.size || b.top > innerHeight || b.bottom < 0) return seen.observe(c);
    const o = { duration: 620, delay: Math.min(i, 10) * 22, easing: OUT, fill: 'backwards' };
    if (!a) c.animate([{ transform: 'perspective(900px) rotateY(100deg) scale(.8)', opacity: 0 }, { transform: 'perspective(900px)', opacity: 1 }], o);
    else {
      const x = a.x - b.x, y = a.y - b.y;
      if (x || y) c.animate([{ transform: `perspective(900px) translate3d(${x}px,${y}px,0)` }, { transform: `perspective(900px) translate3d(${x / 2}px,${y / 2}px,110px) rotateY(${x > 0 ? -28 : 28}deg)`, offset: .45 }, { transform: 'perspective(900px)' }], o);
    }
  });
}

/* tilt towards the pointer or the finger */
const TILT = '.shot,.screen';
let tilted = null;
const level = () => { if (tilted) { tilted.classList.remove('held'); for (const p of ['--rx', '--ry']) tilted.style.removeProperty(p); tilted = null; } };
function tilt(e, max) {
  const el = e.target.closest?.('.card')?.querySelector('.shot') || (e.pointerType === 'mouse' && innerWidth > 860 && e.target.closest?.('.screen'));
  if (el !== tilted) level();
  if (!el || calm || document.body.classList.contains('filled')) return;
  const r = el.getBoundingClientRect(), x = (e.clientX - r.x) / r.width, y = (e.clientY - r.y) / r.height;
  if (el.matches('.screen')) max = 4;
  tilted = el; el.classList.add('held');
  el.style.setProperty('--ry', `${(Math.min(1, Math.max(0, x)) - .5) * 2 * max}deg`);
  el.style.setProperty('--rx', `${(.5 - Math.min(1, Math.max(0, y))) * 2 * max}deg`);
  el.style.setProperty('--gx', `${x * 100}%`); el.style.setProperty('--gy', `${y * 100}%`);
}
document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') tilt(e, 13); }, { passive: true });
document.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') tilt(e, 18); }, { passive: true });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (e.pointerType !== 'mouse') level(); });
document.documentElement.addEventListener('pointerleave', level);

/* ---------- buttons ---------- */
const sky = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'sky', ariaHidden: 'true' }));
const COLORS = ['#fff', '#fff', '#cf1f2c', '#f2a93b'];
export function burst(x, y, n = 12, reach = 90) {   // the collar's dots, thrown towards you
  if (calm) return;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i'), a = (i + rnd(-.4, .4)) / n * Math.PI * 2, r = rnd(.5, 1) * reach, s = rnd(5, 12);
    d.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:${COLORS[i % 4]}`;
    const dx = Math.cos(a) * r, dy = Math.sin(a) * r, z = rnd(-120, 260), ms = rnd(520, 860);
    d.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 }, { transform: `translate(-50%,-50%) translate3d(${dx}px,${dy}px,${z}px)`, opacity: 1, offset: .55, easing: 'ease-in' }, { transform: `translate(-50%,-50%) translate3d(${dx * 1.15}px,${dy + 70}px,${z}px) scale(.3)`, opacity: 0 }], { duration: ms, easing: OUT, fill: 'forwards' });
    sky.append(d);
    setTimeout(() => d.remove(), ms);
  }
}
const through = (y1, y2) => [{ transform: 'none', opacity: 1 }, { transform: `translateY(${y1}px)`, opacity: 0, offset: .4 }, { transform: `translateY(${y2}px)`, opacity: 0, offset: .41 }, { transform: 'none', opacity: 1 }];
const MOVES = {
  down: through(24, -24), dn: through(20, -20), up: through(-20, 20), share: through(-24, 24),
  play: [{ transform: 'perspective(200px) rotateY(-180deg) scale(.5)' }, { transform: 'perspective(200px)' }],
  sound: [{ transform: 'scale(1)' }, { transform: 'rotate(-14deg) scale(1.35)', offset: .3 }, { transform: 'rotate(10deg) scale(1.1)', offset: .6 }, { transform: 'none' }],
  close: [{ transform: 'none' }, { transform: 'rotate(180deg)' }],
  full: [{ transform: 'none' }, { transform: 'scale(1.5)', offset: .4 }, { transform: 'none' }],
};
MOVES.pause = MOVES.play; MOVES.mute = MOVES.sound;
document.addEventListener('click', e => {
  const b = e.target.closest?.('button,a.btn,a.round,.card>a');
  if (!b || calm || b.disabled) return;
  const r = b.getBoundingClientRect(), key = !e.clientX && !e.clientY;
  const x = key ? r.x + r.width / 2 : e.clientX, y = key ? r.y + r.height / 2 : e.clientY;
  const svg = b.querySelector(':scope>svg');
  if (svg) {
    const name = svg.firstElementChild.getAttribute('href').slice(3);
    svg.animate(MOVES[name], { duration: 460, easing: OUT });
  }
  if (b.id === 'tap') return;
  if (b.matches('.btn,.seg button')) {
    const w = document.createElement('span'), size = Math.hypot(r.width, r.height) * 2;
    w.className = 'ripple';
    w.style.cssText = `--x:${x - r.x}px;--y:${y - r.y}px;--s:${size}px`;
    b.prepend(w);          // first, so the label stays the last child and is painted above it
    setTimeout(() => w.remove(), 650);
  }
  burst(x, y, b.matches('.btn,.tag') ? 16 : 9, b.matches('.btn,.tag') ? 110 : 64);
  if (e.isTrusted) navigator.vibrate?.(8);
}, true);

export function slidePill(group) {
  const on = group.querySelector('[aria-pressed=true]');
  group.style.setProperty('--px', `${on.offsetLeft}px`); group.style.setProperty('--pw', `${on.offsetWidth}px`);
}
export function progress(btn, part) {           // the collar closes along the button as files arrive
  btn.classList.toggle('busy', part !== null);
  btn.style.setProperty('--done', part ?? 0);
}

/* ---------- header: extruded name and the brass tag ---------- */
const name = $('name');
name.setAttribute('aria-label', name.textContent);
name.replaceChildren(...[...name.textContent].map((c, i) => {
  const s = document.createElement('span');
  s.textContent = c; s.ariaHidden = 'true';
  if (!calm) {
    s.animate([{ transform: 'perspective(600px) translate3d(0,-90px,200px) rotateX(100deg)', opacity: 0 }, { transform: 'perspective(600px)', opacity: 1 }], { duration: 1000, delay: i * 75, easing: SPRING, fill: 'backwards' });
    const hop = () => s.getAnimations().length || s.animate([{ transform: 'perspective(500px)' }, { transform: 'perspective(500px) translateY(-14px) rotateY(180deg)', offset: .5 }, { transform: 'perspective(500px) rotateY(360deg)' }], { duration: 700, easing: OUT });
    s.onpointerenter = hop;
  }
  return s;
}));

const tag = $('tag'), coin = tag.firstElementChild;
for (let z = -4; z <= 4; z++) {                 // the rim: thin discs stacked in depth
  const rim = document.createElement('i');
  rim.style.transform = `translateZ(${z * .8}px)`;
  coin.prepend(rim);
}
let angle = 0, speed = 0, last = scrollY, live = false, collarX = 0;
const collar = tag.parentElement;
function whirl() {                              // spins on, slows down, and always comes to rest face up
  speed *= .965;
  const rest = Math.round(angle / 360) * 360;
  if (Math.abs(speed) < 4) speed += (rest - angle) * .012;
  if (Math.abs(speed) < 4) speed *= .93;
  angle += speed;
  coin.style.transform = `rotateY(${angle}deg)`;
  if (Math.abs(speed) < .03 && Math.abs(rest - angle) < .2) { angle = 0; speed = 0; live = false; coin.style.transform = ''; return; }
  requestAnimationFrame(whirl);
}
const kick = v => { if (calm) return; speed += v; if (!live) { live = true; requestAnimationFrame(whirl); } };
tag.onclick = () => kick(34);
tag.onpointerenter = e => { if (e.pointerType === 'mouse') kick(12); };
if (!calm) {
  setTimeout(() => kick(26), 700);
  addEventListener('scroll', () => {
    const d = scrollY - last; last = scrollY;
    if (scrollY > 260) return;
    kick(Math.max(-3, Math.min(3, d * .12)));
    collarX = scrollY * .35; collar.style.setProperty('--c', `${collarX}px`);
  }, { passive: true });
}

/* ---------- light from the video spills around the player ---------- */
const glow = $('glow'), gx = glow.getContext('2d');
if (!calm) setInterval(() => {
  if (video.paused || document.hidden || !glow.offsetParent || video.readyState < 2) return;
  gx.globalAlpha = .35; gx.drawImage(video, 0, 0, glow.width, glow.height);
}, 90);
