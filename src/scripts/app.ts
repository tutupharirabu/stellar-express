// Page behaviour: year strip, birthday journey, detail dialog, 3D train sync.
import {
  ARCHIVE_START, birthdays, dayMonth, fetchBirthday, human, sized, srcset, todayIso,
  type Apod, type Birthday,
} from '../lib/apod';
import type { SkyTrain, WindowInfo } from './train3d';
import { currentLang, routes, strings, type Lang } from '../i18n';
import { loadPage, replaceUrl, setHead, travel } from './nav';
import { driftStart } from './warp';
import { showScrollCue } from './scroll-cue';

let lang = currentLang();
let trj = strings[lang].journey;
let trApp = strings[lang].app;
let route = routes[lang];
function setLang(to: Lang) {
  lang = to;
  trj = strings[to].journey;
  trApp = strings[to].app;
  route = routes[to];
}

type Photo = Apod & { shifted: boolean };
const CONCURRENCY = 8;
const PHOTOS_MS = 8000; // longest the warp waits for photos; a slow NASA server must not trap the visitor
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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

const status = $('status');
const strip = $('strip');
const scroller = $('scroller');
const years = $('years');
const prev = $<HTMLButtonElement>('prev');
const next = $<HTMLButtonElement>('next');
const results = $('results');
const summary = $('summary');
const share = $<HTMLButtonElement>('share');
const shareStatus = $('share-status');
const rail = $('rail');
const canvas = $<HTMLCanvasElement>('sky-canvas');
const resultsHead = document.querySelector<HTMLElement>('.results-head');
const journeyMenuBtn = $<HTMLButtonElement>('journey-menu-btn');
const headActions = $('head-actions');

const today = todayIso();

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
let trainLoading: Promise<void> | null = null;
let trainReady = false;
let resultsVisible = false;
let resultsObserver: IntersectionObserver | null = null;
let menuObserver: ResizeObserver | null = null;
let ctl: AbortController | null = null;

// ---------- year strip ----------
// Year a glide is heading for (index into the linked years), -1 when nothing glides.
// Prev/next count from it, so fast clicks advance one year each.
let stepIdx = -1;
let glideIdle = 0;
function linkedYears() { return [...years.querySelectorAll<HTMLAnchorElement>('a[href^="#y"]')]; }
function yearPos() {
  return stepIdx >= 0 ? stepIdx : linkedYears().findIndex((a) => a.hash === `#y${current?.dataset.year}`);
}
function edges() {
  const l = scroller.scrollLeft > 2;
  const r = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
  scroller.classList.toggle('more-l', l);
  scroller.classList.toggle('more-r', r);
  const i = yearPos();
  prev.disabled = i <= 0;
  next.disabled = i >= linkedYears().length - 1;
}
const syncMenuHeight = () => resultsHead?.style.setProperty('--menu-h', `calc(${headActions.offsetHeight}px + var(--s2))`);
function measure() {
  document.documentElement.style.setProperty('--strip-h', `${strip.offsetHeight}px`);
  syncMenuHeight();
  edges();
}
function centre(link: HTMLElement, smooth: boolean) {
  const left = scroller.scrollLeft + link.getBoundingClientRect().left - scroller.getBoundingClientRect().left
    - (scroller.clientWidth - link.offsetWidth) / 2;
  scroller.scrollTo({ left, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}
// Point the camera and the strip at the destination now, not at every year that scrolls past.
function aim(i: number) {
  const link = linkedYears()[i];
  if (!link) return;
  stepIdx = i;
  clearTimeout(glideIdle);
  glideIdle = window.setTimeout(release, 300); // the page may already be there and never scroll
  centre(link, true);
  syncTrain();
  edges();
}
// The glide ended or the reader took over: follow the year on screen again.
function release() {
  if (stepIdx < 0) return;
  stepIdx = -1;
  const link = years.querySelector<HTMLElement>('[aria-current]');
  if (link) centre(link, true);
  syncTrain();
  edges();
}
function goTo(i: number) {
  const link = linkedYears()[i];
  if (!link) return;
  aim(i);
  document.getElementById(link.hash.slice(1))?.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
}
prev.addEventListener('click', () => goTo(yearPos() - 1));
next.addEventListener('click', () => goTo(yearPos() + 1));
// The link still sets the hash; Chromium alone ignores the jump while another glide is running.
years.addEventListener('click', (e) => goTo(linkedYears().indexOf((e.target as Element).closest('a')!)));
scroller.addEventListener('scroll', edges, { passive: true });
let resizeQueued = false;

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
  const link = years.querySelector<HTMLAnchorElement>(`a[href="#y${cur.dataset.year}"]`);
  if (link) {
    link.setAttribute('aria-current', 'true');
    if (stepIdx < 0) centre(link, true);
  }
  syncTrain();
  syncLangLinks();
  edges();
}
function syncTrain(immediate = false) {
  if (!train || !ctx) return;
  const year = stepIdx >= 0 ? linkedYears()[stepIdx]?.hash.slice(2) : current?.dataset.year;
  if (!year) return;
  const idx = ctx.indexByYear.get(Number(year));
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
  if (p.video) {
    dMedia.replaceChildren(h('iframe', { src: p.video, title: trApp.videoTitle(p.title), allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true }));
  } else if (p.image || p.thumb) {
    const src = p.image || p.thumb;
    const img = h('img', { src: sized(src, 1920), alt: '', referrerPolicy: 'no-referrer' });
    fallback(img, src, () => img.replaceWith(placeholder(trApp.fallbackPhoto, false)));
    dMedia.replaceChildren(img);
  } else {
    dMedia.replaceChildren(placeholder(trApp.noPhoto, false));
  }
  dTitle.textContent = p.title;
  dDate.textContent = `APOD ${human(p.date, lang)}${p.shifted ? trApp.shiftedSuffix : ''}`;
  dText.textContent = p.excerpt;
  dRights.hidden = !p.copyrighted;
  dCredit.textContent = p.credit;
  dLink.href = p.link;
  dLink.setAttribute('aria-label', trApp.sourceAria(p.title));
  dHd.hidden = !p.image;
  if (p.image) { dHd.href = p.image; dHd.setAttribute('aria-label', trApp.fullResAria(p.title)); }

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
  pre: Birthday[];
  post: Birthday[];
  report: () => void;
  retry: (b: Birthday) => void;
}

let ctx: RunCtx | null = null;
let runCounter = 0;

function when(b: Birthday) {
  return h('p', { class: 'when' },
    h('span', { class: 'when-main' },
      h('b', { text: String(b.year) }),
      h('span', { class: 'when-date', text: dayMonth(b.date, lang) })),
    h('span', { class: 'when-age', text: trApp.age(b.age) }));
}
function preEntry(pre: Birthday[]) {
  const first = pre[0], last = pre[pre.length - 1];
  const range = first.year === last.year ? String(first.year) : `${first.year}–${last.year}`;
  return h('li', { class: 'entry pre' },
    h('article', { class: 'ticket' },
      h('p', { class: 'when' },
        h('span', { class: 'when-main' }, h('b', { text: range })),
        h('span', { class: 'when-age', text: trApp.ageRange(first.age, last.age) })),
      h('div', { class: 'body' }, statusNode(trApp.preStatus(pre.length)))));
}
function writeSummary(post: Birthday[]) {
  // Word joiners keep the range on one line.
  const span = post.length ? `${post[0].year}\u2060–\u2060${post[post.length - 1].year}` : '';
  summary.textContent = post.length ? trApp.summaryInArchive(post.length, span) : trApp.summaryEmpty;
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
  const btn = h('button', { class: 'linkbtn', type: 'button', text: trApp.retry, 'aria-label': trApp.retryAria(b.year) });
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
    'aria-label': trApp.detailAria(p.title), text: trApp.detail,
  });
  btn.addEventListener('click', () => openDetail(p, btn));
  return [
    p.video ? h('p', { class: 'tag-inline mono', text: trApp.videoTag }) : null,
    h('h2', { lang: 'en', text: p.title }),
    h('p', { class: 'excerpt', lang: 'en', text: p.excerpt }),
    p.shifted ? h('p', { class: 'mono note', text: trApp.shiftedNote(human(p.date, lang)) }) : null,
    b.leapShift ? h('p', { class: 'mono note', text: trApp.leapNote }) : null,
    h('p', { class: 'credit mono', text: p.credit || 'NASA APOD' }),
    h('div', { class: 'detail-row' },
      btn,
      h('a', { href: p.link, target: '_blank', rel: 'noopener', 'aria-label': trApp.sourceAria(p.title), text: trj.sourceLink })),
  ].filter(Boolean) as Node[];
}

function photoBody(b: Birthday, p: Photo): Node[] {
  const src = p.image || p.thumb;
  const open = h('button', { class: 'open', type: 'button', 'aria-label': trApp.detailAria(p.title) });
  open.addEventListener('click', () => openDetail(p, open));
  if (src) {
    const img = h('img', {
      src: sized(src, 1280), alt: '', width: 1280, height: 853, loading: 'eager', decoding: 'async', referrerPolicy: 'no-referrer',
      sizes: '(max-width: 820px) 100vw, 42rem',
    });
    const set = srcset(src);
    if (set) img.srcset = set;
    open.append(img);
    if (p.video) open.append(h('span', { class: 'tag mono', text: trApp.videoTag }));
    fallback(img, src, () => open.replaceWith(placeholder(trApp.fallbackPhoto)));
  } else {
    // e.g. a Vimeo video: no thumbnail to show, but the dialog can still play it
    open.append(h('span', { class: 'ph' }, h('span', { class: 'txt mono', text: p.video ? trApp.playVideo : trApp.detail })));
  }

  return [
    open,
    h('h2', { lang: 'en', text: p.title }),
    h('p', { class: 'excerpt', lang: 'en', text: p.excerpt }),
    p.shifted ? h('p', { class: 'mono note', text: trApp.shiftedNote(human(p.date, lang)) }) : null,
    b.leapShift ? h('p', { class: 'mono note', text: trApp.leapNote }) : null,
    h('p', { class: 'credit mono' },
      h('span', { text: p.credit || 'NASA APOD' }),
      h('a', { href: p.link, target: '_blank', rel: 'noopener', 'aria-label': trApp.sourceAria(p.title), text: trj.sourceLink })),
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
    slot.replaceChildren(use3d ? statusNode(trApp.loading(b.year)) : placeholder(trApp.loading(b.year), false));
    return;
  }
  slot.removeAttribute('aria-busy');

  if (st.kind === 'upcoming') {
    const text = trApp.upcoming(b.year, human(st.nextDate, lang));
    slot.replaceChildren(use3d ? statusNode(text) : placeholder(text));
    return;
  }
  if (st.kind === 'missing') {
    slot.replaceChildren(...statusBody(b, st.notYet ? trApp.notYet : trApp.missing, !!st.notYet));
    return;
  }
  if (st.kind === 'error') {
    slot.replaceChildren(...statusBody(b, trApp.error(b.year), true));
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

async function applyTrainWindows(photosMs = 0) {
  if (!train || !ctx) return;
  const ready = train.setWindows(ctx.years, photosMs);
  ctx.states.forEach((st, year) => {
    const idx = ctx!.indexByYear.get(year);
    if (idx != null) train!.setWindow(idx, windowInfoFor(st));
  });
  syncTrain(true);
  await ready;
}

function updateTrainVisibility() {
  const on = !!ctl && !!train && resultsVisible && !results.hidden && document.visibilityState === 'visible';
  canvas.classList.toggle('on', on && trainReady);
  train?.setVisible(on);
}

function ensureObserver() {
  if (resultsObserver || !('IntersectionObserver' in window)) return;
  resultsObserver = new IntersectionObserver((entries) => {
    resultsVisible = entries.some((e) => e.isIntersecting);
    updateTrainVisibility();
  }, { threshold: 0.01 });
  resultsObserver.observe(results);
}

function fallbackToFlat() {
  use3d = false;
  trainReady = false;
  train?.dispose();
  train = null;
  resultsObserver?.disconnect();
  resultsObserver = null;
  if (!ctl) return;
  canvas.classList.remove('on');
  canvas.hidden = true;
  document.documentElement.classList.remove('has-3d');
  document.documentElement.classList.add('no-3d');
  if (ctx) for (const year of ctx.states.keys()) renderEntry(year);
}

async function loadTrain() {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fallbackToFlat();
  }, { once: true });
  // Three.js is heavy and the scene only exists after a date is entered, so
  // its module is code-split instead of shipped with the first paint.
  const mod = await import('./train3d');
  const t = await mod.createSkyTrain(canvas);
  if (use3d) train = t;
  else t?.dispose(); // the context was lost while building
}

// The scene is built once; later visits only give it new windows. A visit can end during any wait.
async function showTrain(jumped: boolean) {
  const visit = ctl;
  // A reload or a direct link has no warp over it: calm stars behind the tickets until the train is there.
  const endStars = jumped || train ? null : driftStart();
  try {
    if (train) train.resize(); // the window may have changed since the last visit
    else await (trainLoading ??= loadTrain());
    if (visit !== ctl) return;
    if (!train) throw new Error('webgl unavailable');
    canvas.hidden = false;
    document.documentElement.classList.add('has-3d');
    ensureObserver();
    trainReady = jumped; // the warp hides the canvas, so its own fade can already be over
    await applyTrainWindows(jumped ? PHOTOS_MS : 0);
    if (visit !== ctl) return;
    trainReady = true;
    updateTrainVisibility();
  } catch {
    if (visit === ctl) fallbackToFlat();
  } finally {
    endStars?.();
  }
}

// ---------- a run ----------
async function run(birth: string, jumped: boolean) {
  const myId = ++runCounter;
  current = null;
  replaceUrl(`${route.journey}?lahir=${birth}${location.hash}`);

  const { past, next: upcoming } = birthdays(birth, today);
  const pre = past.filter((b) => b.date < ARCHIVE_START);
  const post = past.filter((b) => b.date >= ARCHIVE_START);

  const states = new Map<number, EntryState>();
  const slots = new Map<number, HTMLElement>();
  const yearsList = post.map((b) => b.year);
  if (upcoming) yearsList.push(upcoming.year);
  const indexByYear = new Map(yearsList.map((y, i) => [y, i]));

  const outcome = new Map<number, 'ok' | 'missing' | 'error'>();
  const runCtx: RunCtx = {
    id: myId, states, slots, indexByYear, years: yearsList, pre, post, report,
    retry: (b) => { void load(b).then(report); },
  };
  ctx = runCtx;
  if (use3d && train) {
    document.documentElement.classList.add('has-3d');
    canvas.hidden = false;
  }

  // Build the journey rail.
  const items: HTMLElement[] = [];
  if (pre.length) items.push(preEntry(pre));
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

  writeSummary(post);
  strip.hidden = false;
  results.hidden = false;
  measure();
  // Deep link: #y<year> opens on that year at once; an unknown year stays on the first one.
  if (/^#y\d{4}$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start', behavior: 'instant' });
  spy();

  const ready = use3d ? showTrain(jumped) : Promise.resolve();
  if (!post.length) {
    report();
    return ready;
  }

  // Load photos: newest first, then outward from the oldest (the first window).
  function report() {
    if (ctx !== runCtx) return;
    const ok = [...outcome.values()].filter((v) => v === 'ok').length;
    const failed = [...outcome.values()].filter((v) => v === 'error').length;
    // Only speak up when something is missing.
    status.textContent = !post.length ? trApp.allPre : ok === post.length ? '' : trApp.report(ok, post.length, failed);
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
  void Promise.all(Array.from({ length: CONCURRENCY }, worker)).then(report);
  return ready;
}

// ---------- wiring ----------
const shareTitle = () => (lang === 'en' ? import.meta.env.PUBLIC_SHARE_TITLE_EN : import.meta.env.PUBLIC_SHARE_TITLE) || trj.shareTitle;
const shareText = () => (lang === 'en' ? import.meta.env.PUBLIC_SHARE_TEXT_EN : import.meta.env.PUBLIC_SHARE_TEXT) || trj.shareText;
const shareMenu = $('share-menu');
const shareX = $<HTMLAnchorElement>('share-x');
const shareWa = $<HTMLAnchorElement>('share-wa');
const shareIg = $<HTMLButtonElement>('share-ig');
const shareCopy = $<HTMLButtonElement>('share-copy');
const menuItems = () => [...shareMenu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
let shareTimer = 0;

// Success clears after 4 s; a failure stays until the next input so its recovery step can be read.
function showShareStatus(text: string, sticky = false) {
  clearTimeout(shareTimer);
  shareStatus.textContent = text;
  if (!sticky) shareTimer = window.setTimeout(() => { shareStatus.textContent = ''; }, 4000);
}

function toggleShareMenu(open: boolean, focusTrigger = false) {
  shareMenu.hidden = !open;
  share.setAttribute('aria-expanded', String(open));
  if (open) {
    // Origin from layout position, not the menu's rect: that rect is scaled while it opens.
    const menuLeft = (shareMenu.offsetParent?.getBoundingClientRect().left ?? 0) + shareMenu.offsetLeft;
    const sr = share.getBoundingClientRect();
    shareMenu.style.transformOrigin = `${sr.left + sr.width / 2 - menuLeft}px 0`;
    const url = location.href;
    shareX.href = `https://x.com/intent/post?text=${encodeURIComponent(shareTitle())}&url=${encodeURIComponent(url)}`;
    shareWa.href = `https://wa.me/?text=${encodeURIComponent(`${shareText()}\n${url}`)}`;
    menuItems()[0]?.focus();
  } else if (focusTrigger) share.focus();
}

async function copyShareLink(success = trj.shareCopied) {
  const ac = ctl;
  try {
    await navigator.clipboard.writeText(location.href);
    if (ctl === ac) showShareStatus(success);
  } catch {
    if (ctl === ac) showShareStatus(trj.shareFailed, true);
  }
}

share.addEventListener('click', () => toggleShareMenu(shareMenu.hidden));
share.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !shareMenu.hidden) { e.preventDefault(); e.stopPropagation(); toggleShareMenu(false); } // the burger menu stays
  if (e.key === 'ArrowDown' && shareMenu.hidden) { e.preventDefault(); toggleShareMenu(true); }
});
shareMenu.addEventListener('keydown', (e) => {
  const items = menuItems();
  const i = items.indexOf(document.activeElement as HTMLElement);
  if (e.key === 'Escape') { e.preventDefault(); toggleShareMenu(false, true); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
  else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
  else if (e.key === 'Tab') toggleShareMenu(false);
});
for (const item of menuItems()) {
  if (item.id !== 'share-ig' && item.id !== 'share-copy') {
    item.addEventListener('click', () => toggleShareMenu(false, true));
  }
}
shareCopy.addEventListener('click', async () => {
  toggleShareMenu(false, true);
  await copyShareLink();
});
shareIg.addEventListener('click', async () => {
  toggleShareMenu(false, true);
  const ac = ctl;
  const url = location.href;
  if (navigator.share) {
    navigator.share({ title: shareTitle(), text: shareText(), url })
      .then(() => { if (ctl === ac) showShareStatus(trj.shared); })
      .catch((err: unknown) => {
        const aborted = typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError';
        if (!aborted && ctl === ac) void copyShareLink(trj.shareIgCopied);
      });
    return;
  }
  // Instagram has no web share endpoint: copy first, since the new tab takes focus and the clipboard write would fail.
  await copyShareLink(trj.shareIgCopied);
  if (ctl === ac) window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
});

// Mobile header: burger collapses the controls into a menu under the summary.
function setHeadMenu(open: boolean, returnFocus = false) {
  if (!resultsHead || !journeyMenuBtn) return;
  resultsHead.classList.toggle('menu-open', open);
  journeyMenuBtn.setAttribute('aria-expanded', String(open));
  if (open) headActions.querySelector<HTMLElement>('a, button')?.focus();
  else {
    if (!shareMenu.hidden) toggleShareMenu(false); // its button goes away with the menu
    if (returnFocus) journeyMenuBtn.focus();
  }
}
journeyMenuBtn?.addEventListener('click', () => {
  setHeadMenu(journeyMenuBtn.getAttribute('aria-expanded') !== 'true');
});
resultsHead?.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && resultsHead.classList.contains('menu-open')) { e.preventDefault(); setHeadMenu(false, true); }
});
headActions?.addEventListener('click', (e) => {
  const link = (e.target as HTMLElement).closest('a');
  // The language switch happens in place, so the menu stays open for it.
  if (resultsHead?.classList.contains('menu-open') && link && !link.hasAttribute('data-lang-link')) setHeadMenu(false);
});

// Back to top (mobile/tablet): shows once the reader has scrolled into the journey.
const toTop = $<HTMLButtonElement>('to-top');
let toTopQueued = false;
function syncToTop() {
  toTopQueued = false;
  toTop.classList.toggle('show', scrollY > innerHeight * 0.6);
}
syncToTop();
toTop.addEventListener('click', () => {
  aim(0);
  scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
});

// Desktop: one wheel gesture glides smoothly to the previous/next year.
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const coarseSnap = matchMedia('(max-width: 820px) and (pointer: coarse)');
function pageTargets(dir: number): number[] {
  if (!ctx) return [0];
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
  const list = [0];
  // Leaving the top goes straight to the second year: the first is already on screen. A running glide keeps its target.
  let skip = dir > 0 && (scrollY <= 6 || stepIdx >= 0);
  for (const li of rail.querySelectorAll<HTMLElement>('.entry')) {
    if (li.getClientRects().length === 0) continue; // the pre-archive note is hidden on narrow screens
    const top = Math.round(li.getBoundingClientRect().top + scrollY - pad);
    if (!skip) list.push(top);
    if (li.dataset.year) skip = false;
    // A ticket taller than the viewport also stops with its bottom in view, so it is read in full before the next year.
    const card = li.querySelector<HTMLElement>('.ticket') ?? li;
    const bottom = Math.ceil(card.getBoundingClientRect().bottom + scrollY - innerHeight);
    if (bottom > top + 24) list.push(bottom); // less than that only hides the ticket's own padding
  }
  const foot = document.querySelector<HTMLElement>('.foot');
  if (foot) list.push(Math.round(foot.getBoundingClientRect().top + scrollY));
  return list;
}
function nextTarget(dir: number, y: number, targets: number[]): number | null {
  if (dir > 0) {
    for (const t of targets) if (t > y + 6) return t;
    return null;
  }
  for (let i = targets.length - 1; i >= 0; i--) if (targets[i] < y - 6) return targets[i];
  return null;
}
// Linked year whose entry fills the screen at scroll position `y`.
function yearAt(y: number) {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
  return Math.max(0, linkedYears().findLastIndex((a) => {
    const li = document.getElementById(a.hash.slice(1));
    return !!li && li.getBoundingClientRect().top + scrollY - pad <= y + 1;
  }));
}

let pageLock = 0;
// Trackpads stream many small pixel deltas; a mouse wheel clicks one large
// notch (or line/page units). Only the latter should be paged by script, so
// trackpad scrolling keeps its native momentum and never gets swallowed.
const WHEEL_NOTCH = 50;
function onWheel(e: WheelEvent) {
  if (!finePointer.matches || !use3d || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (e.deltaMode === 0 && Math.abs(e.deltaY) < WHEEL_NOTCH) { release(); return; }
  if (dlg.open) return;
  const foot = document.querySelector<HTMLElement>('.foot');
  if (foot && scrollY > foot.getBoundingClientRect().top + scrollY + 2) return; // footer scrolls freely
  const dir = Math.sign(e.deltaY);
  if (!dir) return;
  const to = nextTarget(dir, scrollY, pageTargets(dir));
  if (to == null) return; // no next snap point: native
  e.preventDefault();
  if (performance.now() < pageLock) return; // a touch glide is still running
  aim(yearAt(to));
  scrollTo({ top: to, behavior: reduced() ? 'auto' : 'smooth' });
}

// Touch: a short vertical swipe glides to the previous/next year right away.
// Intercepting touchmove (instead of waiting for touchend) keeps the browser's
// snap-back from cancelling the programmatic scroll on a sub-half-screen swipe.
const TOUCH_SLOP = 14;
let touchStart: { x: number; y: number } | null = null;
let touchHandled = false;
let touchCancelled = false;
const footerStart = () => {
  const foot = document.querySelector<HTMLElement>('.foot');
  return foot ? foot.getBoundingClientRect().top + scrollY : null;
};

function onTouchStart(e: TouchEvent) {
  release();
  touchHandled = false;
  touchCancelled = false;
  touchStart = null;
  if (!coarseSnap.matches || !use3d || e.touches.length !== 1 || dlg.open) return;
  const target = e.target as Element | null;
  if (target?.closest('dialog, [role="menu"]')) return;
  const footTop = footerStart();
  if (footTop != null && scrollY > footTop + 2) return; // footer reads freely
  if (performance.now() < pageLock) return;
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}

function onTouchMove(e: TouchEvent) {
  if (!touchStart || touchCancelled || e.touches.length !== 1) return;
  if (touchHandled) {
    if (e.cancelable) e.preventDefault();
    return;
  }
  const t = e.touches[0];
  const dx = touchStart.x - t.clientX;
  const dy = touchStart.y - t.clientY;
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) { touchCancelled = true; return; } // horizontal gesture
  if (Math.abs(dy) < TOUCH_SLOP || Math.abs(dx) > Math.abs(dy)) return;
  const footTop = footerStart();
  if (footTop != null && scrollY > footTop + 2) { touchCancelled = true; return; } // footer reads freely
  const dir = dy > 0 ? 1 : -1;
  const to = nextTarget(dir, scrollY, pageTargets(dir));
  if (to == null) { touchCancelled = true; return; } // top/bottom: let native scroll
  e.preventDefault();
  touchHandled = true;
  pageLock = performance.now() + 700;
  aim(yearAt(to));
  scrollTo({ top: to, behavior: reduced() ? 'auto' : 'smooth' });
}
const onTouchEnd = () => { touchStart = null; };

function listen(signal: AbortSignal) {
  addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      if (signal.aborted) return;
      resizeQueued = false;
      measure();
      train?.resize();
    });
  }, { signal });
  addEventListener('scroll', () => {
    if (!spyQueued) { spyQueued = true; requestAnimationFrame(() => { if (!signal.aborted) spy(); }); }
    clearTimeout(glideIdle);
    glideIdle = window.setTimeout(release, 120); // a running glide sends scroll events; silence ends it
  }, { passive: true, signal });
  addEventListener('scroll', () => {
    if (!toTopQueued) { toTopQueued = true; requestAnimationFrame(() => { if (!signal.aborted) syncToTop(); }); }
  }, { passive: true, signal });
  addEventListener('wheel', onWheel, { passive: false, signal });
  addEventListener('touchstart', onTouchStart, { passive: true, signal });
  addEventListener('touchmove', onTouchMove, { passive: false, signal });
  addEventListener('touchend', onTouchEnd, { passive: true, signal });
  addEventListener('touchcancel', onTouchEnd, { passive: true, signal });
  document.addEventListener('pointerdown', (e) => {
    if (shareMenu.hidden) return;
    const target = e.target as Node;
    if (!shareMenu.contains(target) && !share.contains(target)) toggleShareMenu(false);
  }, { signal });
  document.addEventListener('pointerdown', (e) => {
    if (!resultsHead?.classList.contains('menu-open')) return;
    const target = e.target as Node;
    if (!resultsHead.contains(target) && !shareMenu.contains(target)) setHeadMenu(false);
  }, { signal });
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => { shareStatus.textContent = ''; }, { signal });
  document.addEventListener('visibilitychange', updateTrainVisibility, { signal });
  // The controls wrap on narrow phones: the clip-path reads the real row height.
  if (headActions) {
    menuObserver = new ResizeObserver(syncMenuHeight);
    menuObserver.observe(headActions);
  }
}

const langLinks = document.querySelectorAll<HTMLAnchorElement>('[data-lang-link]');
// The other language keeps the birth date and the year the reader is on.
function syncLangLinks() {
  // No hash for the first year: it would scroll the header, and an open burger, under the strip.
  const hash = current && linkedYears()[0]?.hash !== `#y${current.dataset.year}` ? `#y${current.dataset.year}` : '';
  langLinks.forEach((link) => {
    const target = link.dataset.langLink;
    if (target === 'id' || target === 'en') link.href = routes[target].journey + location.search + hash;
  });
}
syncLangLinks();

// ---------- language: swap the text in place, so the train, the tickets and the scroll position stay ----------
// Both pages come from one template: walk them side by side and take over text and labels.
function translate(el: Element, from: Element) {
  for (const name of ['aria-label', 'title', 'alt', 'href']) {
    const value = from.getAttribute(name);
    if (value != null) el.setAttribute(name, value);
  }
  if (el.childNodes.length !== from.childNodes.length) return; // filled by this script, translated below
  el.childNodes.forEach((node, i) => {
    const twin = from.childNodes[i];
    if (node.nodeType === Node.TEXT_NODE) node.nodeValue = twin.nodeValue;
    else if (node instanceof Element) translate(node, twin as Element);
  });
}

let wanted = lang;
let pillTimer = 0;
function applyLang(to: Lang, page: Document) {
  wanted = to;
  langLinks.forEach((l) => { if (l.dataset.langLink === to) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
  setLang(to);
  setHead(page);
  for (const part of ['.skip-link', '#strip', 'h1', '.results-head-wrap', '#to-top', '#scroll-cue', '.foot', '#dlg']) {
    const el = document.querySelector(part), from = page.querySelector(part);
    if (el && from) translate(el, from);
  }
  if (ctx) {
    for (const [year, st] of ctx.states) {
      document.querySelector(`#y${year} .when`)?.replaceWith(when(st.b));
      renderEntry(year);
    }
    if (ctx.pre.length) rail.querySelector('.entry.pre')?.replaceWith(preEntry(ctx.pre));
    writeSummary(ctx.post);
    if (status.textContent) ctx.report();
  }
  replaceUrl(`${route.journey}${location.search}${location.hash}`);
  syncLangLinks();
  measure();
}
async function switchLang(to: Lang, href: string) {
  const ac = ctl;
  wanted = to;
  // The pill answers the tap at once; the text follows when the other page is in.
  const root = document.documentElement;
  root.classList.remove('lang-changed', 'lang-live');
  langLinks.forEach((l) => { if (l.dataset.langLink === to) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
  void root.offsetWidth; // restart the slide on a quick second tap
  root.classList.add('lang-changed', 'lang-live');
  clearTimeout(pillTimer);
  pillTimer = window.setTimeout(() => root.classList.remove('lang-changed', 'lang-live'), 300);
  try {
    const page = await loadPage(routes[to].journey);
    if (ctl !== ac || wanted !== to) return; // the visit ended or a later tap chose the other language
    applyLang(to, page);
  } catch {
    if (ctl === ac && wanted === to) location.assign(href); // offline or a changed page: load it the normal way
  }
}
langLinks.forEach((link) => link.addEventListener('click', (e) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab or window
  e.preventDefault();
  const to = link.dataset.langLink;
  if ((to === 'id' || to === 'en') && to !== wanted) void switchLang(to, link.href);
}));

const validDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().startsWith(s); // rejects 2001-02-31, which Date would roll over
};

export async function enter(jumped: boolean): Promise<void> {
  const ac = new AbortController();
  ctl = ac;
  const root = document.documentElement;
  if (!use3d) root.classList.add('no-3d');
  syncLangLinks();
  syncToTop();
  listen(ac.signal);
  const to = currentLang();
  if (to !== lang) {
    wanted = to;
    try {
      const page = await loadPage(routes[to].journey);
      if (ctl !== ac || wanted !== to) return;
      applyLang(to, page);
    } catch {
      if (ctl === ac && wanted === to) location.assign(routes[to].journey + location.search + location.hash);
      return;
    }
  }
  const preset = new URLSearchParams(location.search).get('lahir');
  if (!preset || !/^\d{4}-\d{2}-\d{2}$/.test(preset) || !validDate(preset) || preset < '1900-01-01' || preset > today) {
    if (ctl === ac) location.replace(`${route.home}?galat=tautan`);
    return;
  }
  await run(preset, jumped);
  if (ctl === ac) showScrollCue(ac.signal);
}

export function leave(): void {
  ctl?.abort();
  ctl = null;
  resultsObserver?.disconnect();
  resultsObserver = null;
  menuObserver?.disconnect();
  menuObserver = null;
  resultsVisible = false;
  trainReady = false;
  runCounter++;
  ctx = null;
  current = null;
  stepIdx = -1;
  pageLock = 0;
  touchStart = null;
  touchHandled = false;
  touchCancelled = false;
  resizeQueued = false;
  spyQueued = false;
  toTopQueued = false;
  clearTimeout(glideIdle);
  glideIdle = 0;
  clearTimeout(pillTimer);
  pillTimer = 0;
  clearTimeout(shareTimer);
  shareTimer = 0;
  clearTimeout(closing);
  closing = 0;
  const root = document.documentElement;
  root.classList.remove('has-3d', 'no-3d', 'lang-changed', 'lang-live');
  root.style.removeProperty('--strip-h');
  train?.setVisible(false);
  void train?.setWindows([]); // frees the photos
  rail.replaceChildren();
  years.replaceChildren();
  strip.hidden = true;
  results.hidden = true;
  canvas.classList.remove('on');
  canvas.hidden = true;
  setHeadMenu(false);
  toggleShareMenu(false);
  shareStatus.textContent = '';
  status.textContent = '';
  scroller.scrollLeft = 0;
  opener = null;
  if (dlg.open) dlg.close();
  dlg.classList.remove('in', 'pre');
  dMedia.replaceChildren();
  wanted = lang;
  langLinks.forEach((l) => { if (l.dataset.langLink === lang) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
  toTop.classList.remove('show');
}

$<HTMLAnchorElement>('change-date').addEventListener('click', (e) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab or window
  e.preventDefault();
  void travel(route.home, true);
});
