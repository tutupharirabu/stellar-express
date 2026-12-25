// Landing page ⇄ journey without loading a new document, so one warp canvas runs through the whole trip.
// The first page starts with boot(); from there travel() and back/forward swap the body in place.
import { routes } from '../i18n';
import { startMotion } from './motion';
import { warpStart } from './warp';

export interface Page {
  /** Start the page now in the document. Resolves when it can be shown; `jumped`: a warp covers it until then. */
  enter(jumped: boolean): Promise<void>;
  /** Undo enter(): listeners, timers and classes on <html>. */
  leave(): void;
}

const root = document.documentElement;
const here = () => location.pathname + location.search;
const isJourney = (url: URL) => url.pathname === routes.id.journey || url.pathname === routes.en.journey;

let page: Page | null = null;
let stopMotion = () => {};
let shown = here(); // what the body shows; back/forward between hashes leaves it alone
let trip = 0; // a newer trip cancels the one in flight
let endWarp: (() => void) | null = null;
// The journey keeps its elements between visits: app.ts and the 3D scene hold on to them.
let journeyBody: ChildNode[] | null = null;

const docs = new Map<string, Promise<Document>>();
export function loadPage(path: string) {
  let doc = docs.get(path);
  if (!doc) {
    doc = fetch(path).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new DOMParser().parseFromString(await r.text(), 'text/html');
    });
    doc.catch(() => docs.delete(path));
    docs.set(path, doc);
  }
  return doc;
}

export function setHead(from: Document) {
  root.lang = from.documentElement.lang;
  document.title = from.title;
  const description = 'meta[name="description"]';
  document.querySelector(description)?.setAttribute('content', from.querySelector(description)?.getAttribute('content') ?? '');
}

/** Change the address of the page on screen. */
export function replaceUrl(url: string) {
  history.replaceState(history.state, '', url);
  shown = here();
}

export function boot(first: Page) {
  page = first;
  stopMotion = startMotion();
  void first.enter(false);
}

/** Warp to the other page. `reverse`: the way home. */
export async function travel(href: string, reverse = false) {
  const url = new URL(href, location.href);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { location.assign(url); return; }
  const id = ++trip;
  const stars = warpStart(reverse);
  endWarp = stars.end;
  try {
    const [doc] = await Promise.all([loadPage(url.pathname), stars.covered]);
    if (id !== trip) return;
    history.replaceState({ ...history.state, y: scrollY }, '');
    history.pushState(null, '', url);
    await show(url, doc, id, true);
  } catch {
    if (id === trip) location.assign(url); // offline or a failed script: load it the normal way
  }
}

addEventListener('popstate', async (e) => {
  if (here() === shown) return;
  const url = new URL(location.href);
  const id = ++trip;
  try {
    const doc = await loadPage(url.pathname);
    if (id === trip) await show(url, doc, id, false, e.state?.y);
  } catch {
    if (id === trip) location.reload();
  }
});

async function show(url: URL, doc: Document, id: number, jumped: boolean, y = 0) {
  page?.leave();
  page = null;
  stopMotion();
  root.classList.toggle('arriving', jumped);
  setHead(doc);
  swapBody(url, doc);
  shown = here();
  // app.ts looks up its elements while it loads, so the import comes after the swap.
  const next: Page = await (isJourney(url) ? import('./app') : import('./landing'));
  if (id !== trip) return;
  page = next;
  stopMotion = startMotion();
  scrollTo({ top: 0, behavior: 'instant' });
  const ready = next.enter(jumped);
  if (y) scrollTo({ top: y, behavior: 'instant' });
  // Keyboard and screen reader start at the new content, as after a page load.
  const main = document.querySelector('main');
  if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
  await ready;
  if (id !== trip) return;
  endWarp?.();
  endWarp = null;
  root.classList.remove('arriving');
}

function swapBody(url: URL, doc: Document) {
  const old = [...document.body.childNodes].filter((n) => !(n instanceof Element && n.matches('.warp')));
  for (const n of old) n.remove();
  if (old.some((n) => n instanceof Element && n.id === 'results')) journeyBody = old;
  const next = (isJourney(url) && journeyBody)
    || [...document.importNode(doc.body, true).childNodes].filter((n) => n.nodeName !== 'SCRIPT');
  document.body.prepend(...next);
}
