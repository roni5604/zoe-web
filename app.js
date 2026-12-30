import { VIDEOS, SHOW_PRICE, FEATURED } from './videos.js?v=8';
import * as fx from './fx.js?v=8';

const $ = id => document.getElementById(id);
const video = $('video'), player = $('player'), stage = $('stage');
const phone = matchMedia('(max-width:860px),(max-height:500px)');
const calm = fx.calm;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const src = v => `videos/zoiki-${v.file}.mp4`;
/* Playing starts with a small copy, and moves up to a sharper one once the connection has proved fast. Saving always uses the original */
const net = navigator.connection;
let slow = sessionStorage.fast !== '1' || !!net?.saveData;
const setSlow = on => { slow = on; sessionStorage.fast = on ? '' : '1'; };
const watch = v => slow ? `videos/small/zoiki-${v.file}.mp4` : v.light ? `videos/watch/zoiki-${v.file}.mp4` : src(v);
const poster = v => `posters/${v.file}.jpg`;
const fileName = v => `zoiki-${v.file}.mp4`;
const mb = bytes => `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)}MB`;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const secs = v => `${Math.round(v.seconds)} שניות`;
const icon = (el, name) => el.querySelector('use').setAttribute('href', `#i-${name}`);

/* On iPhone the share sheet is the only way into Photos, so saving goes through it */
const toPhotos = isIOS && !!navigator.canShare?.({ files: [new File([''], 'a.mp4', { type: 'video/mp4' })] });
let bundle = null;               // all the files, fetched and waiting for the second tap
let filter = 'all', sort = 'n', shown = [], current = VIDEOS[0], wantSound = false;

/* ---------- list ---------- */
const sorters = {
  n: () => 0,
  new: (a, b) => VIDEOS.indexOf(b) - VIDEOS.indexOf(a),
  short: (a, b) => a.seconds - b.seconds,
  price: (a, b) => b.credits - a.credits,
};

function renderList() {
  shown = VIDEOS.filter(v => filter === 'all' || v.duo === (filter === 'duo')).sort(sorters[sort]);
  fx.deal($('grid'), () => $('grid').replaceChildren(...shown.map((v, i) => {
    const li = document.createElement('li');
    li.className = 'card';
    li.dataset.id = v.id;
    li.innerHTML = `<a href="#${v.id}"><span class="shot"><img src="${poster(v)}" alt="" width="480" height="854" decoding="async" ${i > 7 ? 'loading="lazy"' : ''}><span class="now">מתנגן</span></span>
      <span class="meta"><b>${v.title}</b><small>${secs(v)}</small>${SHOW_PRICE ? `<small>${v.credits} קרדיטים</small>` : ''}</span></a>
      <a class="round get" href="${src(v)}" download="${fileName(v)}" aria-label="הורדה: ${v.title}"><svg><use href="#i-down"/></svg></a>`;
    const link = li.firstElementChild;
    link.onclick = e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); wantSound = true; open(v); };
    li.querySelector('.get').onclick = e => save(e, v);
    preview(link, v);
    return li;
  })));
  bundle = null;
  $('zip').lastElementChild.textContent = `${phone.matches ? (toPhotos ? 'שמירת הכול' : 'הורדת הכול') : `הורדת ${shown.length} הסרטונים`} (${mb(shown.reduce((s, v) => s + v.bytes, 0))})`;
  mark();
}

function mark() {
  const on = !phone.matches || document.body.classList.contains('watching');
  for (const li of $('grid').children) li.toggleAttribute('aria-current', on && li.dataset.id === current.id);
}

/* a silent preview while the pointer rests on a card */
function preview(link, v) {
  if (calm || !matchMedia('(hover:hover)').matches) return;
  let timer, clip;
  link.onpointerenter = () => {
    timer = setTimeout(() => {
      if ((v === current && !video.paused) || !drained()) return;   // the main video comes first
      clip = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, src: watch(v) });
      clip.onplaying = () => link.querySelector('img').after(clip);
      clip.play().catch(() => {});
    }, 180);
  };
  link.onpointerleave = () => { clearTimeout(timer); if (clip) { clip.pause(); clip.remove(); clip.removeAttribute('src'); clip.load(); clip = null; } };
}

/* ---------- loading ---------- */
/* Once the current video is fully here, the next one is fetched, so moving on is instant */
const ahead = new Map();         // id -> blob url
let fetching = null;
const drained = () => { const b = video.buffered; return b.length && video.duration && b.end(b.length - 1) >= video.duration - .3; };
async function fetchNext() {
  const v = near(1);
  if (!v || v === current || ahead.has(v.id) || fetching || net?.saveData || !drained()) return;
  if (phone.matches && !document.body.classList.contains('watching')) return;
  const job = fetching = { id: v.id, stop: new AbortController() };
  try {
    const t = performance.now(), r = await fetch(watch(v), { signal: job.stop.signal, priority: 'low' });
    if (r.ok) {
      const file = await r.blob(), speed = file.size / (performance.now() - t);   // KB per second
      ahead.set(v.id, URL.createObjectURL(new Blob([file], { type: 'video/mp4' })));
      if (slow ? speed > 900 : speed < 500) setSlow(!slow);
    }
    for (const [id, url] of ahead) if (ahead.size > 4 && id !== current.id && id !== v.id) { URL.revokeObjectURL(url); ahead.delete(id); }
  } catch { /* it will simply load when it is opened */ }
  finally { if (fetching === job) fetching = null; }
}
let waitTimer, stallTimer, tries = 0, stalls = 0;
const waiting = on => {
  clearTimeout(waitTimer); clearTimeout(stallTimer);
  if (!on) return player.classList.remove('waiting');
  waitTimer = setTimeout(() => player.classList.add('waiting'), 300);
  if (!slow) stallTimer = setTimeout(() => {      // too slow for this copy: go on from the same moment in the small one
    if (video.paused || video.error || video.src.startsWith('blob:')) return;
    setSlow(true);
    swap(watch(current));
  }, stalls > 1 ? 0 : video.currentTime ? 1500 : 3000);
};
function swap(url) {                              // another file of the same video, from the same moment
  const at = video.currentTime;
  video.src = url;
  if (at) video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
  start();
}

/* ---------- player ---------- */
function show(v, play = true, dir = 0, from = 0) {
  if (dir) return fx.turn(dir, () => show(v, play), from);
  current = v;
  video.style.backgroundImage = `url(${poster(v)})`;
  video.poster = poster(v);
  if (fetching && fetching.id !== v.id) { fetching.stop.abort(); fetching = null; }   // the bandwidth belongs to what is on screen
  tries = stalls = 0;
  video.src = ahead.get(v.id) || watch(v);
  if (play) waiting(true); else waiting(false);
  fx.flipTitle($('title'), v.title);
  $('text').textContent = v.text;
  $('len').textContent = secs(v);
  $('price').textContent = `${v.credits} קרדיטים, כ-${v.usd.toFixed(2)}$`;
  $('pricebox').hidden = !SHOW_PRICE;
  $('by').textContent = `@${v.by}`;
  $('by').href = `https://www.instagram.com/reel/${v.reel}/`;
  $('download').href = src(v);
  $('download').download = fileName(v);
  $('download').lastElementChild.textContent = `${toPhotos ? 'שמירה' : 'הורדה'} (${mb(v.bytes)})`;
  $('seek').value = 0; $('seek').style.setProperty('--p', '0%'); $('time').textContent = clock(v.seconds);
  mark();
  if (play) start();
}

async function start() {
  video.muted = !wantSound;
  try { await video.play(); }
  catch (e) {
    if (e.name !== 'NotAllowedError') return;
    video.muted = true;              // the browser wants a tap before it allows sound
    video.play().catch(() => {});
  }
}

function open(v, dir = Math.sign(shown.indexOf(v) - shown.indexOf(current)), from = 0) {
  const wasOpen = document.body.classList.contains('watching');
  if (phone.matches && !wasOpen) {
    document.body.classList.add('watching');
    for (const el of outside) el.inert = true;
    history.pushState({ watching: true }, '', `#${v.id}`);
  } else history.replaceState(history.state, '', `#${v.id}`);
  const opening = phone.matches && !wasOpen;
  show(v, true, opening ? 0 : dir, from);
  if (opening) fx.grow(stage, cardOf(v));
  if (opening) $('close').focus({ focusVisible: false, preventScroll: true });
}

let closing = false;
const cardOf = v => document.querySelector(`[data-id="${v.id}"]`);
const outside = [document.querySelector('header'), $('list'), document.querySelector('footer')];
function shut() {
  if (!document.body.classList.contains('watching')) return;
  if (closing) return;
  if (filled()) full();
  closing = true;
  video.pause();
  for (const el of outside) el.inert = false;
  cardOf(current)?.scrollIntoView({ block: 'nearest' });
  fx.shrink(stage, cardOf(current), () => {
    closing = false;
    document.body.classList.remove('watching');
    mark();
    cardOf(current)?.firstElementChild.focus({ preventScroll: true });
  });
}
function leave() { history.state?.watching ? history.back() : (history.replaceState(null, '', location.pathname), shut()); }

const near = d => shown[(shown.indexOf(current) + d + shown.length) % shown.length];
const step = (d, from) => open(near(d), d, from);

const toggle = () => {
  if (video.error) { tries = 0; video.src = watch(current); }
  video.paused ? start() : video.pause();
};
function setSound(on) { wantSound = on; video.muted = !on; }

video.onplay = video.onpause = () => {
  player.classList.toggle('playing', !video.paused);
  icon($('pp'), video.paused ? 'play' : 'pause');
  $('pp').setAttribute('aria-label', video.paused ? 'ניגון' : 'עצירה');
};
video.onvolumechange = () => {
  icon($('mute'), video.muted ? 'mute' : 'sound');
  $('mute').setAttribute('aria-label', video.muted ? 'הפעלת סאונד' : 'השתקה');
  $('unmute').hidden = !video.muted;
};
video.ontimeupdate = () => {
  if (!video.duration) return;
  const p = video.currentTime / video.duration;
  fetchNext();
  $('seek').value = p * 1000;
  $('seek').style.setProperty('--p', `${p * 100}%`);
  $('seek').setAttribute('aria-valuetext', clock(video.currentTime));
  $('time').textContent = clock(video.currentTime);
};
video.onended = () => step(1);
video.onwaiting = () => { if (video.currentTime && !video.seeking) stalls++; waiting(true); };
video.onplaying = video.oncanplay = () => waiting(false);
video.onprogress = video.oncanplaythrough = fetchNext;
video.onerror = () => {
  if (++tries > 3) { waiting(false); toast('הסרטון לא נטען. כדאי לבדוק את החיבור ולהקיש עליו שוב.'); return; }
  const v = current;
  waiting(true);
  setTimeout(() => {              // the second try already goes to the original file
    if (v === current) swap(tries > 1 ? src(v) : watch(v));
  }, tries * 700);
};

$('seek').oninput = e => { if (video.duration) video.currentTime = e.target.value / 1000 * video.duration; };
$('pp').onclick = toggle;
$('mute').onclick = () => setSound(video.muted);
$('unmute').onclick = () => { setSound(true); if (video.paused) start(); };
/* Full screen. iPhone: Apple's own player. Everywhere else the video first fills the window,
   and then the browser is asked to hide its bars; if it refuses, the video is still as big as the window */
const page = document.documentElement, filled = () => document.body.classList.contains('filled');
const nativeEl = () => document.fullscreenElement || document.webkitFullscreenElement;
let scrolled = 0;
function fill(on) {
  if (on === filled()) return;
  if (on) scrolled = scrollY;
  document.body.classList.toggle('filled', on);
  if (!document.body.classList.contains('watching')) for (const el of outside) el.inert = on;
  if (on) $('tap').focus({ focusVisible: false, preventScroll: true });
  else scrollTo({ top: scrolled, behavior: 'instant' });
  $('full').setAttribute('aria-label', on ? 'יציאה ממסך מלא' : 'מסך מלא');
  awake();
}
function full() {
  if (filled()) {
    if (nativeEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    return fill(false);
  }
  if (video.paused) start();
  const ask = page.requestFullscreen || page.webkitRequestFullscreen;
  if (!ask && video.webkitEnterFullscreen) try { return video.webkitEnterFullscreen(); } catch { /* not loaded yet: fill the window */ }
  fill(true);
  try { ask?.call(page)?.catch?.(() => {}); } catch { /* the window is already filled */ }
}
$('full').onclick = $('big').onclick = full;
$('tap').ondblclick = () => { if (matchMedia('(hover:hover)').matches) full(); };
let pausedAt = 0, touchedAt = 0;
video.addEventListener('pause', () => pausedAt = performance.now());
addEventListener('pointerdown', () => touchedAt = performance.now(), true);
video.addEventListener('webkitendfullscreen', () => {      // iPhone pauses on the way out, sometimes twice; carry on where it was
  const left = performance.now();
  if (left - pausedAt > 700 && video.paused) return;       // it was paused by hand before leaving
  for (const ms of [650, 1100, 1700]) setTimeout(() => { if (video.paused && touchedAt < left && document.body.classList.contains('watching')) start(); }, ms);
});
let idle;
const awake = () => { $('screen').classList.remove('idle'); clearTimeout(idle); if (filled()) idle = setTimeout(() => { if (!video.paused) $('screen').classList.add('idle'); }, 2500); };
$('screen').addEventListener('pointermove', awake);
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { if (!nativeEl()) fill(false); });
$('close').onclick = () => filled() ? full() : leave();
$('next').onclick = () => step(1);
$('prev').onclick = () => step(-1);
$('playall').onclick = () => { wantSound = true; open(shown[0]); };

/* swipe up or down on the phone: the video follows the finger. A plain tap plays or pauses */
let y0 = null, swiped = false, deg = 0;
stage.addEventListener('pointerdown', e => { y0 = e.target.id === 'seek' || !phone.matches ? null : e.clientY; swiped = false; });
stage.addEventListener('pointermove', e => {
  if (y0 === null) return;
  const d = e.clientY - y0;
  if (Math.abs(d) > 10) { swiped = true; if (!calm) deg = fx.drag(d, poster(near(d < 0 ? 1 : -1))); }
});
const drop = () => { y0 = null; deg = 0; setTimeout(() => swiped = false, 50); };
stage.addEventListener('pointercancel', () => { if (deg) fx.letGo(deg); drop(); });
stage.addEventListener('pointerup', e => {
  if (y0 === null) return;
  const d = e.clientY - y0, from = deg;
  drop();
  if (Math.abs(d) > 60) { swiped = true; step(d < 0 ? 1 : -1, from); }
  else if (from) fx.letGo(from);
});
stage.addEventListener('click', e => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
$('tap').onclick = toggle;

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.key === ' ' && !/^(A|BUTTON)$/.test(e.target.tagName)) { e.preventDefault(); toggle(); }
  else if (e.key === 'j' || e.key === 'ArrowLeft') step(1);
  else if (e.key === 'k' || e.key === 'ArrowRight') step(-1);
  else if (e.key === 'f') full();
  else if (e.key === 'm') setSound(video.muted);
  else if (e.key === 'Escape' && filled()) full();
  else if (e.key === 'Escape' && document.body.classList.contains('watching')) leave();
});
addEventListener('popstate', () => {
  const v = VIDEOS.find(x => `#${x.id}` === location.hash);
  if (phone.matches && !history.state?.watching) {
    if (!v) return shut();
    history.replaceState(null, '', location.pathname);
    return open(v);
  }
  if (v && v !== current) show(v);
});
phone.addEventListener('change', () => {
  if (!phone.matches) { document.body.classList.remove('watching'); for (const el of outside) el.inert = false; }
  else if (!document.body.classList.contains('watching')) video.pause();
  renderList();
});

/* ---------- download and share ---------- */
let toastTimer;
function toast(text, stay) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer);
  if (!stay) toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4000);
}

/* On iPhone a plain download lands in Files. The share sheet offers "Save Video", which goes to Photos. */
const ready = new Map();
async function save(e, v) {
  if (!toPhotos) return;
  e.preventDefault();
  const wasPlaying = !video.paused;
  video.pause();                  // otherwise it moves on to the next video behind the share sheet
  try {
    if (!ready.has(v.id)) {
      toast('מכין את הקובץ…', true);
      const r = await fetch(src(v));
      if (!r.ok) throw new Error(r.status);
      ready.set(v.id, new File([await r.blob()], fileName(v), { type: 'video/mp4' }));
    }
    const files = [ready.get(v.id)];
    $('toast').classList.remove('on');
    await navigator.share({ files });
  } catch (err) {
    if (err.name === 'AbortError') return;
    toast(err.name === 'NotAllowedError' ? 'הקובץ מוכן. הקשה נוספת על השמירה, ואז ״שמירת וידאו״.' : 'השמירה נכשלה. כדאי לנסות שוב.');
  } finally { if (wasPlaying) start(); }
}
$('download').onclick = e => save(e, current);

$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${current.id}`;
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: current.title, url });
    else { await navigator.clipboard.writeText(url); toast('הקישור לסרטון הועתק'); }
  } catch (e) { if (e.name !== 'AbortError') toast(url); }
};

/* A ZIP without compression, built in the browser: MP4 is already compressed, and no server is needed. */
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function makeZip(files) {
  const parts = [], central = []; let at = 0;
  const now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  const put = (n, fields) => { const d = new DataView(new ArrayBuffer(n)); let o = 0; for (const [size, val] of fields) { size === 2 ? d.setUint16(o, val, true) : d.setUint32(o, val, true); o += size; } return d.buffer; };
  for (const { name, data } of files) {
    const nm = new TextEncoder().encode(name), crc = crc32(data);
    const same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc], [4, data.length], [4, data.length], [2, nm.length], [2, 0]];
    parts.push(put(30, [[4, 0x04034b50], ...same]), nm, data);
    central.push(put(46, [[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), nm);
    at += 30 + nm.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  return new Blob([...parts, ...central, put(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], { type: 'application/zip' });
}
$('zip').onclick = async () => {
  if (bundle) {
    try { await navigator.share({ files: bundle }); } catch (e) { if (e.name !== 'AbortError') toast('השמירה נכשלה. אפשר לשמור כל סרטון בנפרד.'); }
    return;
  }
  const list = [...shown], files = [];
  $('zip').disabled = true;
  try {
    for (const v of list) {
      fx.progress($('zip'), files.length / list.length);
      toast(`מוריד סרטון ${files.length + 1} מתוך ${list.length}…`, true);
      const r = await fetch(src(v));
      if (!r.ok) throw new Error(r.status);
      files.push({ name: fileName(v), data: new Uint8Array(await r.arrayBuffer()) });
    }
    if (toPhotos) {
      if (list.some((v, i) => v !== shown[i]) || list.length !== shown.length) return;   // the filter changed meanwhile
      bundle = files.map(f => new File([f.data], f.name, { type: 'video/mp4' }));
      $('zip').lastElementChild.textContent = `לשמור ${list.length} לגלריה`;
      toast('הכול מוכן. הקשה נוספת על הכפתור תפתח את השמירה.');
      return;
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(makeZip(files)), download: 'zoiki-videos.zip' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('הקובץ zoiki-videos.zip ירד');
  } catch { toast('ההורדה נעצרה באמצע. כדאי לבדוק את החיבור ולנסות שוב.'); }
  finally { $('zip').disabled = false; fx.progress($('zip'), null); }
};

/* ---------- start ---------- */
for (const b of document.querySelectorAll('[data-f]')) b.onclick = () => {
  filter = b.dataset.f;
  for (const x of document.querySelectorAll('[data-f]')) x.setAttribute('aria-pressed', x === b);
  fx.slidePill(b.parentElement);
  renderList();
};
$('sort').onchange = e => { sort = e.target.value; renderList(); };
if (!SHOW_PRICE) $('sort').querySelector('[value=price]').remove();

const credits = VIDEOS.reduce((s, v) => s + v.credits, 0), usd = VIDEOS.reduce((s, v) => s + v.usd, 0);
$('total').textContent = `${VIDEOS.length} סרטונים` + (SHOW_PRICE ? `, ${credits} קרדיטים להפקת כולם, כ-${Math.round(usd)}$` : '');

renderList();
const seg = document.querySelector('.seg');
fx.slidePill(seg);
new ResizeObserver(() => fx.slidePill(seg)).observe(seg);
const linked = VIDEOS.find(v => `#${v.id}` === location.hash);
if (linked && phone.matches) { history.replaceState(null, '', location.pathname); open(linked); }
else show(linked || VIDEOS.find(v => v.id === FEATURED), !phone.matches && !calm);
