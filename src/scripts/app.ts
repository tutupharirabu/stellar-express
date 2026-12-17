// Page behaviour: form, year strip, birthday journey, detail dialog, 3D train sync.
import {
  ARCHIVE_START, birthdays, dayMonth, fetchBirthday, human, sized, srcset, todayIso,
  type Apod, type Birthday,
} from '../lib/apod';
import flatpickr from 'flatpickr';
import { Indonesian } from 'flatpickr/dist/l10n/id.js';
import type { SkyTrain, WindowInfo } from './train3d';

type Photo = Apod & { shifted: boolean };
const CONCURRENCY = 4;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- hyperdrift transition (after picking a date) ----------
let warpSeq = 0;
let warpCanvas: HTMLCanvasElement | null = null;

/** Star-Wars-style jump: stretch stars, flash, land on the results, fade out. */
function warpJump(land: () => void) {
  if (reduced()) {
    land();
    return;
  }
  // A newer date supersedes an in-flight jump.
  const seq = ++warpSeq;
  let canvas = warpCanvas;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'warp';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.hidden = true;
    document.body.append(canvas);
    warpCanvas = canvas;
  }
  const w = Math.max(1, innerWidth);
  const h = Math.max(1, innerHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    land();
    return;
  }
  const el = canvas;
  const dpr = Math.min(2, devicePixelRatio || 1);
  el.width = Math.round(w * dpr);
  el.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  el.hidden = false;
  el.classList.remove('on');
  void el.offsetWidth; // restart the fade-in transition
  el.classList.add('on');

  const count = Math.round(Math.max(140, Math.min(260, (w * h) / 5200)));
  const stars = Array.from({ length: count }, () => ({
    x: Math.random() * 2 - 1,
    y: Math.random() * 2 - 1,
    z: 0.08 + Math.random() * 0.92,
    warm: Math.random() < 0.16,
  }));
  const cx = w / 2;
  const cy = h / 2;
  const f = Math.max(w, h) * 0.5;
  const DUR = 1120;
  let start = 0;
  let last = 0;
  let landed = false;

  const frame = (now: number) => {
    if (seq !== warpSeq) return;
    if (!start) { start = now; last = now; }
    const dt = Math.min(0.035, (now - last) / 1000);
    last = now;
    const raw = (now - start) / DUR;
    const t = Math.min(1, raw);
    const launch = Math.max(0, Math.min(1, (t - 0.1) / 0.55));
    const speed = 0.3 + 17 * launch * launch;
    ctx.fillStyle = '#03040d';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, f * 1.1);
    glow.addColorStop(0, `rgba(104,142,255,${0.1 + 0.32 * launch})`);
    glow.addColorStop(0.55, `rgba(72,58,168,${0.08 + 0.16 * launch})`);
    glow.addColorStop(1, 'rgba(3,4,13,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const s of stars) {
      const pz = s.z + speed * dt;
      s.z -= speed * dt;
      if (s.z <= 0.035) {
        s.x = Math.random() * 2 - 1;
        s.y = Math.random() * 2 - 1;
        s.z = 0.8 + Math.random() * 0.2;
        continue;
      }
      const inv = f / s.z;
      const sx = cx + s.x * inv;
      const sy = cy + s.y * inv;
      if (sx < -80 || sx > w + 80 || sy < -80 || sy > h + 80) {
        s.x = Math.random() * 2 - 1;
        s.y = Math.random() * 2 - 1;
        s.z = 0.9;
        continue;
      }
      const px = cx + (s.x * f) / pz;
      const py = cy + (s.y * f) / pz;
      const near = 1 - s.z;
      const alpha = Math.min(1, 0.28 + launch * 0.72) * (0.35 + near * 0.85);
      ctx.strokeStyle = s.warm
        ? `rgba(255,223,156,${alpha})`
        : `rgba(214,228,255,${alpha})`;
      ctx.lineWidth = 0.7 + near * 1.9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
    const flashIn = Math.max(0, Math.min(1, (t - 0.62) / 0.14));
    const flash = flashIn * flashIn * (3 - 2 * flashIn);
    if (flash > 0) {
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.72);
      fg.addColorStop(0, `rgba(236,243,255,${flash * 0.96})`);
      fg.addColorStop(0.55, `rgba(184,208,255,${flash * 0.9})`);
      fg.addColorStop(1, `rgba(96,130,235,${flash * 0.82})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, h);
    }
    if (!landed && t >= 0.76) {
      landed = true;
      land();
    }
    if (t >= 0.84) el.classList.remove('on');
    if (raw >= 1.06) { // CSS fade (220ms after .84) is done
      el.hidden = true;
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Small element helper: text only, never innerHTML, because APOD text is outside data.
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string | null | false)[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && typeof v !== 'string') Object.assign(el, { [k]: v });
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid) el.append(kid);
  return el;
}

const form = $<HTMLFormElement>('form');
const input = $<HTMLInputElement>('lahir');
const status = $('status');
const heroImg = $<HTMLImageElement>('hero-img');
const heroCap = $('hero-cap');
const heroCredit = $('hero-credit');
const strip = $('strip');
const scroller = $('scroller');
const years = $('years');
const prev = $<HTMLButtonElement>('prev');
const next = $<HTMLButtonElement>('next');
const results = $('results');
const summary = $('summary');
const share = $<HTMLButtonElement>('share');
const rail = $('rail');
const canvas = $<HTMLCanvasElement>('sky-canvas');

const today = todayIso();
// Themed calendar replaces the native one. The value stays ISO (Y-m-d), which run() validates.
const picker = flatpickr(input, {
  locale: Indonesian, dateFormat: 'Y-m-d', minDate: '1900-01-01', maxDate: today,
  allowInput: true, disableMobile: true,
});
// flatpickr's month/year header controls lack id/name; label them so DevTools'
// form-field audit stays quiet (they sit outside the form).
for (const [sel, attr] of [
  ['.flatpickr-monthDropdown-months', 'lahir-month'],
  ['.cur-year', 'lahir-year'],
] as const) {
  const field = picker.calendarContainer.querySelector<HTMLElement>(sel);
  if (field) { field.id = attr; field.setAttribute('name', attr); }
}
// Touch: calendar only, so the keyboard does not cover it (the year field in the header still types).
if (matchMedia('(pointer: coarse)').matches) input.inputMode = 'none';
/** Programmatic set: sync the picker, but keep out-of-range text so run() can explain it. */
const setBirth = (v: string) => { picker.setDate(v, false); input.value = v; };
const ageLabel = (age: number) => (age === 0 ? 'hari lahir' : `umur ${age}`);

// ---------- 3D support ----------
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // free the probe context
    return !!gl;
  } catch {
    return false;
  }
}
let use3d = !reduced() && hasWebGL();
let train: SkyTrain | null = null;
let trainLoading = false;
let resultsVisible = false;
let resultsObserver: IntersectionObserver | null = null;

if (!use3d) document.documentElement.classList.add('no-3d');

// ---------- year strip ----------
function edges() {
  const l = scroller.scrollLeft > 2;
  const r = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
  scroller.classList.toggle('more-l', l);
  scroller.classList.toggle('more-r', r);
  prev.disabled = !l;
  next.disabled = !r;
}
function measure() {
  document.documentElement.style.setProperty('--strip-h', `${strip.offsetHeight}px`);
  edges();
}
function centre(link: HTMLElement, smooth: boolean) {
  const left = scroller.scrollLeft + link.getBoundingClientRect().left - scroller.getBoundingClientRect().left
    - (scroller.clientWidth - link.offsetWidth) / 2;
  scroller.scrollTo({ left, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}
const nudge = (dir: number) => scroller.scrollBy({ left: dir * scroller.clientWidth * 0.6, behavior: reduced() ? 'auto' : 'smooth' });
prev.addEventListener('click', () => nudge(-1));
next.addEventListener('click', () => nudge(1));
scroller.addEventListener('scroll', edges, { passive: true });
addEventListener('resize', () => { measure(); train?.resize(); });

// Scroll-spy: the active year is the entry whose ticket is most visible.
let current: HTMLElement | null = null;
let spyQueued = false;
function spy() {
  spyQueued = false;
  if (results.hidden) return;
  const vh = innerHeight;
  let cur: HTMLElement | null = null;
  let best = 0;
  let first: HTMLElement | null = null;
  for (const li of rail.querySelectorAll<HTMLElement>('.entry[data-year]')) {
    first ??= li;
    const card = li.querySelector<HTMLElement>('.ticket') ?? li;
    const r = card.getBoundingClientRect();
    const seen = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (seen <= 0) continue;
    const score = seen / Math.max(1, r.height);
    if (score > best + 0.001) { best = score; cur = li; }
  }
  cur ??= first;
  if (cur === current) return;
  current?.classList.remove('now');
  years.querySelector('[aria-current]')?.removeAttribute('aria-current');
  current = cur;
  if (!cur) return;
  cur.classList.add('now');
  const link = years.querySelector<HTMLElement>(`a[href="#y${cur.dataset.year}"]`);
  if (link) { link.setAttribute('aria-current', 'true'); centre(link, true); }
  syncTrain();
}
addEventListener('scroll', () => { if (!spyQueued) { spyQueued = true; requestAnimationFrame(spy); } }, { passive: true });

function syncTrain(immediate = false) {
  if (!train || !ctx || !current) return;
  const idx = ctx.indexByYear.get(Number(current.dataset.year));
  if (idx != null) train.focus(idx, immediate);
}

// ---------- dialog ----------
const dlg = $<HTMLDialogElement>('dlg');
const dMedia = $('d-media');
const dTitle = $('d-title');
const dDate = $('d-date');
const dText = $('d-text');
const dRights = $('d-rights');
const dCredit = $('d-credit');
const dLink = $<HTMLAnchorElement>('d-link');
const dHd = $<HTMLAnchorElement>('d-hd');
let opener: HTMLElement | null = null;
let closing = 0;

function openDetail(p: Photo, from: HTMLElement) {
  opener = from;
  clearTimeout(closing);
  dMedia.replaceChildren(p.video
    ? h('iframe', { src: p.video, title: `Video: ${p.title}`, allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true })
    : h('img', { src: sized(p.image || p.thumb, 1920), alt: '', referrerPolicy: 'no-referrer' }));
  const dImg = dMedia.querySelector('img');
  if (dImg) fallback(dImg, p.image || p.thumb, () => dImg.remove());
  dTitle.textContent = p.title;
  dDate.textContent = `APOD ${human(p.date)}${p.shifted ? ' · tanggal terdekat' : ''}`;
  dText.textContent = p.excerpt;
  dRights.hidden = !p.copyrighted;
  dCredit.textContent = p.credit;
  dLink.href = p.link;
  dLink.setAttribute('aria-label', `Sumber NASA: ${p.title}`);
  dHd.hidden = !p.image;
  if (p.image) { dHd.href = p.image; dHd.setAttribute('aria-label', `Resolusi penuh: ${p.title}`); }

  // Start from the "pre" state, flush styles, then transition in (no rAF timing involved).
  dlg.classList.remove('in');
  dlg.classList.add('pre');
  if (!dlg.open) dlg.showModal();
  void getComputedStyle(dlg).opacity;
  dlg.classList.remove('pre');
  dlg.classList.add('in');
  $('d-close').focus();
}
function shut() {
  if (!dlg.open || !dlg.classList.contains('in')) return;
  dlg.classList.remove('in');
  closing = window.setTimeout(() => dlg.close(), 150);
}
$('d-close').addEventListener('click', shut);
dlg.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
dlg.addEventListener('click', (e) => { if (e.target === dlg) shut(); }); // backdrop
dlg.addEventListener('close', () => {
  dlg.classList.remove('in', 'pre');
  dMedia.replaceChildren(); // stops a playing video
  opener?.focus();
});

// ---------- entry state + rendering ----------
type EntryState =
  | { kind: 'loading'; b: Birthday }
  | { kind: 'upcoming'; b: Birthday; nextDate: string }
  | { kind: 'missing'; b: Birthday; notYet?: boolean }
  | { kind: 'error'; b: Birthday }
  | { kind: 'ok'; b: Birthday; p: Photo };

interface RunCtx {
  id: number;
  states: Map<number, EntryState>;
  slots: Map<number, HTMLElement>;
  indexByYear: Map<number, number>;
  years: number[];
  retry: (b: Birthday) => void;
}

let ctx: RunCtx | null = null;
let runCounter = 0;

function when(b: Birthday) {
  return h('p', { class: 'when' },
    h('b', { text: String(b.year) }),
    h('span', { text: dayMonth(b.date) }),
    h('span', { text: ageLabel(b.age) }));
}
const placeholder = (text: string, short = true, ...extra: (Node | null)[]) =>
  h('div', { class: short ? 'ph short' : 'ph' }, h('p', { class: 'txt', text }), ...extra.filter((n): n is Node => n != null));
const statusNode = (text: string) => h('p', { class: 'mono status-line', text });

/** If the resized copy fails, try the original file once, then give up. */
function fallback(img: HTMLImageElement, original: string, giveUp: () => void) {
  img.addEventListener('error', function onError() {
    if (img.getAttribute('src') !== original) { img.removeAttribute('srcset'); img.src = original; return; }
    img.removeEventListener('error', onError);
    giveUp();
  });
}

function retryButton(b: Birthday) {
  const btn = h('button', { class: 'linkbtn', type: 'button', text: 'Coba lagi', 'aria-label': `Coba lagi memuat foto ${b.year}` });
  btn.addEventListener('click', () => {
    btn.disabled = true;
    ctx?.retry(b);
  });
  return btn;
}

function statusBody(b: Birthday, text: string, withRetry: boolean): Node[] {
  const btn = withRetry ? retryButton(b) : null;
  if (use3d) return [statusNode(text), btn].filter(Boolean) as Node[];
  return [placeholder(text, true, btn)];
}

function photoCard(b: Birthday, p: Photo): Node[] {
  const btn = h('button', {
    class: 'linkbtn detail', type: 'button', 'aria-haspopup': 'dialog',
    'aria-label': `Buka detail: ${p.title}`, text: 'Buka detail',
  });
  btn.addEventListener('click', () => openDetail(p, btn));
  return [
    h('div', { class: 'detail-row' },
      btn,
      p.video ? h('span', { class: 'tag-inline mono', text: '▶ Video' }) : null),
    h('h2', { lang: 'en', text: p.title }),
    h('p', { class: 'excerpt', lang: 'en', text: p.excerpt }),
    p.shifted ? h('p', { class: 'mono note', text: `Arsip kosong di hari itu. Ditampilkan ${human(p.date)}.` }) : null,
    b.leapShift ? h('p', { class: 'mono note', text: 'Bukan tahun kabisat, jadi dipakai 28 Februari.' }) : null,
    h('p', { class: 'credit mono' },
      h('span', { text: p.credit || 'NASA APOD' }),
      h('a', { href: p.link, target: '_blank', rel: 'noopener', 'aria-label': `Sumber NASA: ${p.title}`, text: 'Sumber NASA ↗' })),
  ].filter(Boolean) as Node[];
}

function photoBody(b: Birthday, p: Photo): Node[] {
  const src = p.image || p.thumb;
  const open = h('button', { class: 'open', type: 'button', 'aria-label': `Buka detail: ${p.title}` });
  open.addEventListener('click', () => openDetail(p, open));
  if (src) {
    const img = h('img', {
      src: sized(src, 1280), alt: '', width: 1280, height: 853, loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer',
      sizes: '(max-width: 820px) 100vw, 42rem',
    });
    const set = srcset(src);
    if (set) img.srcset = set;
    open.append(img);
    if (p.video) open.append(h('span', { class: 'tag mono', text: '▶ Video' }));
    fallback(img, src, () => open.replaceWith(placeholder('Foto tidak bisa dimuat di sini. Buka lewat Sumber NASA di bawah.')));
  } else {
    // e.g. a Vimeo video: no thumbnail to show, but the dialog can still play it
    open.append(h('span', { class: 'ph' }, h('span', { class: 'txt mono', text: p.video ? '▶ Putar video' : 'Buka detail' })));
  }

  return [
    open,
    h('h2', { lang: 'en', text: p.title }),
    h('p', { class: 'excerpt', lang: 'en', text: p.excerpt }),
    p.shifted ? h('p', { class: 'mono note', text: `Arsip kosong di hari itu. Ditampilkan ${human(p.date)}.` }) : null,
    b.leapShift ? h('p', { class: 'mono note', text: 'Bukan tahun kabisat, jadi dipakai 28 Februari.' }) : null,
    h('p', { class: 'credit mono' },
      h('span', { text: p.credit || 'NASA APOD' }),
      h('a', { href: p.link, target: '_blank', rel: 'noopener', 'aria-label': `Sumber NASA: ${p.title}`, text: 'Sumber NASA ↗' })),
  ].filter(Boolean) as Node[];
}

function renderEntry(year: number) {
  const c = ctx;
  if (!c) return;
  const st = c.states.get(year);
  const slot = c.slots.get(year);
  if (!st || !slot) return;
  const b = st.b;

  if (st.kind === 'loading') {
    slot.setAttribute('aria-busy', 'true');
    slot.replaceChildren(use3d ? statusNode(`Memuat APOD ${b.year}…`) : placeholder(`Memuat APOD ${b.year}…`, false));
    return;
  }
  slot.removeAttribute('aria-busy');

  if (st.kind === 'upcoming') {
    const text = `Ulang tahun ${b.year} belum terjadi. Kembali ${human(st.nextDate)}.`;
    slot.replaceChildren(use3d ? statusNode(text) : placeholder(text));
    return;
  }
  if (st.kind === 'missing') {
    slot.replaceChildren(...statusBody(b,
      st.notYet ? 'APOD hari ini belum terbit. Coba lagi nanti.' : 'Tidak ada APOD di sekitar tanggal ini.',
      !!st.notYet));
    return;
  }
  if (st.kind === 'error') {
    slot.replaceChildren(...statusBody(b, `Gagal memuat foto ${b.year}. Periksa koneksi lalu coba lagi.`, true));
    return;
  }
  slot.replaceChildren(...(use3d ? photoCard(b, st.p) : photoBody(b, st.p)));
}

function windowInfoFor(st: EntryState): WindowInfo {
  if (st.kind === 'ok') return { status: 'ok', src: st.p.image || st.p.thumb, video: !!st.p.video };
  if (st.kind === 'upcoming') return { status: 'upcoming' };
  if (st.kind === 'missing') return { status: st.notYet ? 'upcoming' : 'missing' };
  if (st.kind === 'error') return { status: 'error' };
  return { status: 'loading' };
}

function applyTrainWindows() {
  if (!train || !ctx) return;
  train.setWindows(ctx.years);
  ctx.states.forEach((st, year) => {
    const idx = ctx!.indexByYear.get(year);
    if (idx != null) train!.setWindow(idx, windowInfoFor(st));
  });
  syncTrain(true);
}

function updateTrainVisibility() {
  const on = !!train && resultsVisible && !results.hidden && document.visibilityState === 'visible';
  canvas.classList.toggle('on', on);
  train?.setVisible(on);
}

function ensureObserver() {
  if (resultsObserver || !('IntersectionObserver' in window)) return;
  resultsObserver = new IntersectionObserver((entries) => {
    resultsVisible = entries.some((e) => e.isIntersecting);
    updateTrainVisibility();
  }, { threshold: 0.01 });
  resultsObserver.observe(results);
  document.addEventListener('visibilitychange', updateTrainVisibility);
}

function fallbackToFlat() {
  use3d = false;
  train?.dispose();
  train = null;
  resultsObserver?.disconnect();
  resultsObserver = null;
  canvas.classList.remove('on');
  canvas.hidden = true;
  document.documentElement.classList.remove('has-3d');
  document.documentElement.classList.add('no-3d');
  if (ctx) for (const year of ctx.states.keys()) renderEntry(year);
}

async function ensureTrain() {
  if (train || trainLoading || !use3d) return;
  trainLoading = true;
  try {
    // Three.js is heavy and the scene only exists after a date is entered, so
    // its module is code-split instead of shipped with the first paint.
    const mod = await import('./train3d');
    if (!use3d) return;
    const t = mod.createSkyTrain(canvas);
    if (!t) throw new Error('webgl unavailable');
    train = t;
    canvas.hidden = false;
    document.documentElement.classList.add('has-3d');
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      fallbackToFlat();
    }, { once: true });
    applyTrainWindows();
    ensureObserver();
    requestAnimationFrame(() => { updateTrainVisibility(); syncTrain(true); });
  } catch {
    fallbackToFlat();
  } finally {
    trainLoading = false;
  }
}

// ---------- a run ----------
let heroYear = -1;

function setHero(b: Birthday, p: Photo) {
  const src = p.image || p.thumb;
  if (!src || b.year <= heroYear) return;
  heroYear = b.year;
  // Preload first so the caption never describes a photo that is not on screen yet.
  const pre = new Image();
  pre.referrerPolicy = 'no-referrer';
  pre.sizes = heroImg.sizes;
  const set = srcset(src);
  if (set) pre.srcset = set;
  pre.src = sized(src, 1280);
  pre.decode().then(() => {
    if (b.year !== heroYear) return; // a newer year arrived meanwhile
    if (set) heroImg.srcset = set; else heroImg.removeAttribute('srcset');
    heroImg.src = pre.src;
    heroImg.width = pre.naturalWidth;
    heroImg.height = pre.naturalHeight;
    heroImg.alt = `Foto APOD ${human(p.date)}: ${p.title}`;
    heroCap.textContent = `${human(b.date)} · ${ageLabel(b.age)}`;
    heroCredit.textContent = p.credit || 'NASA APOD';
  }).catch(() => { /* keep the previous photo */ });
}

async function run(birth: string, origin: 'form' | 'url') {
  input.removeAttribute('aria-invalid');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || birth < '1900-01-01') {
    return invalid('Isi tanggal lahir lengkap, mulai tahun 1900.');
  }
  if (birth > today) return invalid('Tanggal lahir tidak boleh setelah hari ini.');

  const myId = ++runCounter;
  heroYear = -1;
  current = null;
  history.replaceState(null, '', `?lahir=${birth}`);

  const { past, next: upcoming } = birthdays(birth, today);
  const pre = past.filter((b) => b.date < ARCHIVE_START);
  const post = past.filter((b) => b.date >= ARCHIVE_START);

  const states = new Map<number, EntryState>();
  const slots = new Map<number, HTMLElement>();
  const yearsList = post.map((b) => b.year);
  if (upcoming) yearsList.push(upcoming.year);
  const indexByYear = new Map(yearsList.map((y, i) => [y, i]));

  const runCtx: RunCtx = {
    id: myId, states, slots, indexByYear, years: yearsList,
    retry: (b) => { void load(b).then(report); },
  };
  ctx = runCtx;

  // Build the journey rail.
  const items: HTMLElement[] = [];
  if (pre.length) {
    const first = pre[0], last = pre[pre.length - 1];
    const range = first.year === last.year ? String(first.year) : `${first.year}–${last.year}`;
    items.push(h('li', { class: 'entry pre' },
      h('article', { class: 'ticket' },
        h('p', { class: 'when' }, h('b', { text: range }), h('span', { text: first === last ? ageLabel(first.age) : `umur ${first.age}–${last.age}` })),
        h('div', { class: 'body' }, statusNode(`${pre.length} ulang tahun terjadi sebelum arsip APOD dimulai (16 Juni 1995).`)))));
  }
  for (const b of post) {
    const body = h('div', { class: 'body', 'aria-busy': 'true' });
    slots.set(b.year, body);
    states.set(b.year, { kind: 'loading', b });
    items.push(h('li', { class: 'entry', id: `y${b.year}`, 'data-year': String(b.year) },
      h('article', { class: 'ticket' }, when(b), body)));
  }
  if (upcoming) {
    const body = h('div', { class: 'body' });
    slots.set(upcoming.year, body);
    states.set(upcoming.year, { kind: 'upcoming', b: upcoming, nextDate: upcoming.date });
    items.push(h('li', { class: 'entry', id: `y${upcoming.year}`, 'data-year': String(upcoming.year) },
      h('article', { class: 'ticket' }, when(upcoming), body)));
  }
  rail.replaceChildren(...items);
  for (const year of states.keys()) renderEntry(year);

  // Strip: every year from birth to the next birthday; years before the archive are plain text.
  const lastYear = upcoming ? upcoming.year : past[past.length - 1].year;
  const yearItems: HTMLElement[] = [];
  for (let y = Number(birth.slice(0, 4)); y <= lastYear; y++) {
    const linked = slots.has(y);
    yearItems.push(h('li', {}, linked ? h('a', { href: `#y${y}`, text: String(y) }) : h('span', { text: String(y) })));
  }
  years.replaceChildren(...yearItems);

  const span = post.length ? `${post[0].year}–${post[post.length - 1].year}` : '';
  summary.textContent = post.length ? `${post.length} ulang tahun di arsip · ${span}` : 'Belum ada ulang tahun di arsip APOD';
  if (pre.length) summary.append(h('span', { class: 'pre-inline', text: ` · ${pre.length} sebelum arsip` }));
  strip.hidden = false;
  results.hidden = false;
  measure();
  spy();
  // scrollIntoView honours scroll-padding and leaves a gap above the sticky
  // strip; land the strip exactly on the top edge instead. A form submit
  // hyperdrifts onto the journey; shared links land straight on it.
  const land = () => {
    const top = strip.getBoundingClientRect().top + scrollY;
    scrollTo({ top, behavior: 'auto' });
  };
  if (origin === 'form' && !reduced()) warpJump(land);
  else land();

  if (use3d) {
    if (train) applyTrainWindows();
    else void ensureTrain();
  }

  if (!post.length) {
    status.textContent = 'Semua ulang tahunmu terjadi sebelum arsip APOD dimulai.';
    if (train) train.setWindows([]);
    return;
  }

  // Load photos: newest first (hero), then outward from the oldest (the first window).
  const outcome = new Map<number, 'ok' | 'missing' | 'error'>();
  function report() {
    if (ctx !== runCtx) return;
    const ok = [...outcome.values()].filter((v) => v === 'ok').length;
    const failed = [...outcome.values()].filter((v) => v === 'error').length;
    status.textContent = `${ok} dari ${post.length} ulang tahun punya foto APOD.` + (failed ? ` ${failed} gagal dimuat.` : '');
  }

  async function load(b: Birthday) {
    if (ctx !== runCtx) return;
    const idx = runCtx.indexByYear.get(b.year) ?? -1;
    const prev = runCtx.states.get(b.year);
    if (prev && prev.kind !== 'loading' && prev.kind !== 'upcoming') {
      runCtx.states.set(b.year, { kind: 'loading', b });
      renderEntry(b.year);
    }
    train?.setWindow(idx, { status: 'loading' });
    try {
      const r = await fetchBirthday(b.date, today);
      if (ctx !== runCtx) return;
      if ('missing' in r) {
        outcome.set(b.year, 'missing');
        const notYet = !!r.notYet;
        runCtx.states.set(b.year, { kind: 'missing', b, notYet });
        renderEntry(b.year);
        train?.setWindow(idx, { status: notYet ? 'upcoming' : 'missing' });
      } else {
        outcome.set(b.year, 'ok');
        runCtx.states.set(b.year, { kind: 'ok', b, p: r });
        renderEntry(b.year);
        train?.setWindow(idx, { status: 'ok', src: r.image || r.thumb, video: !!r.video });
        setHero(b, r);
      }
    } catch {
      if (ctx !== runCtx) return;
      outcome.set(b.year, 'error');
      runCtx.states.set(b.year, { kind: 'error', b });
      renderEntry(b.year);
      train?.setWindow(idx, { status: 'error' });
    }
    edges();
  }

  status.textContent = `Memuat ${post.length} foto ulang tahun…`;
  const ordered: Birthday[] = [];
  if (post.length) {
    const rest = [...post];
    ordered.push(rest.pop()!);
    let lo = 0, hi = rest.length - 1;
    while (lo <= hi) {
      ordered.push(rest[lo++]);
      if (lo <= hi) ordered.push(rest[hi--]);
    }
  }
  const queue = ordered;
  const worker = async () => { while (queue.length && ctx === runCtx) await load(queue.shift()!); };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  report();
}

function invalid(msg: string) {
  input.setAttribute('aria-invalid', 'true');
  status.textContent = msg;
  input.focus();
  picker.close(); // focus alone would pop the calendar over the message
}

// ---------- wiring ----------
form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value, 'form'); });
$('sample').addEventListener('click', () => { setBirth('1995-03-14'); run(input.value, 'form'); });
// flatpickr swallows Enter in the field (parse, close, blur); submit once it has normalised the value.
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') setTimeout(() => form.requestSubmit()); });

share.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    share.textContent = 'Tautan disalin';
  } catch {
    share.textContent = 'Salin dari bilah alamat';
  }
  setTimeout(() => (share.textContent = 'Salin tautan'), 2000);
});

const preset = new URLSearchParams(location.search).get('lahir');
if (preset) { setBirth(preset); run(preset, 'url'); }
