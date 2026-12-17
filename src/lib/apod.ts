// APOD data layer: dates, fetching, normalising and caching. No DOM writes here.
import { MONTHS, type Lang } from '../i18n';

const API = 'https://science.nasa.gov/wp-json/wp/v2/apod-basic/';
export const ARCHIVE_START = '1995-06-16';
const PLACEHOLDER = 'news-thumbnail';
const CACHE_PREFIX = 'apod-v8:';
const GAP_OFFSETS = [1, -1, 2, -2, 3, -3];

export interface Birthday { age: number; date: string; year: number; leapShift: boolean; }
export interface Apod {
  date: string; title: string; type: string;
  image: string;   // best full image URL ('' for video without one)
  thumb: string;   // video thumbnail when there is no image
  video: string;   // embeddable video URL
  excerpt: string; credit: string; copyrighted: boolean; link: string;
}
export type Result = (Apod & { shifted: boolean }) | { missing: true; notYet?: boolean };

// ---------- dates (UTC so timezones never shift a day) ----------
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parseIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (s: string, n: number) => { const d = parseIso(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const human = (s: string, lang: Lang = 'id') => { const d = parseIso(s); return `${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const dayMonth = (s: string, lang: Lang = 'id') => { const d = parseIso(s); return `${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]}`; };
export const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const apiKey = (s: string) => s.slice(2, 4) + s.slice(5, 7) + s.slice(8, 10); // YYMMDD

function birthdayIn(birth: string, y: number): Birthday {
  const [by, bm, bd] = birth.split('-').map(Number);
  const leapShift = bm === 2 && bd === 29 && !isLeap(y);
  return { age: y - by, year: y, date: `${y}-${pad(bm)}-${pad(leapShift ? 28 : bd)}`, leapShift };
}

/** Every birthday up to today, plus the next one that has not happened yet. */
export function birthdays(birth: string, today: string) {
  const by = Number(birth.slice(0, 4)), ty = Number(today.slice(0, 4));
  const past: Birthday[] = [];
  let next: Birthday | null = null;
  for (let y = by; y <= ty + 1; y++) {
    const b = birthdayIn(birth, y);
    if (b.date <= today) past.push(b);
    else { next = b; break; }
  }
  return { past, next };
}

// ---------- images ----------
/** NASA's asset server resizes on the fly: /content/dam/… → /dynamicimage/assets/…?w= (2 MB → ~80 kB). */
export function sized(url: string, w: number) {
  if (!url || !resizable(url)) return url || '';
  if (url.includes('/content/dam/')) url = url.replace('/content/dam/', '/dynamicimage/assets/');
  if (!url.includes('/dynamicimage/')) return url;
  try { const u = new URL(url); u.searchParams.set('w', String(w)); u.searchParams.delete('h'); u.searchParams.set('fit', 'clip'); return u.href; } catch { return url; }
}
// The resizer only handles JPEG/PNG/WebP; GIFs (common before 2000) 404 there, so they load as-is.
export const resizable = (url: string) => /\/(content\/dam|dynamicimage)\//.test(url) && /\.(jpe?g|png|webp)(\?|$)/i.test(url);
export const srcset = (url: string) => resizable(url) ? [640, 1280, 1920].map(w => `${sized(url, w)} ${w}w`).join(', ') : '';

// ---------- normalising ----------
const absolute = (u: string | null | undefined) => {
  if (!u) return '';
  if (u.startsWith('//')) return 'https:' + u;
  try { return new URL(u, 'https://apod.nasa.gov/apod/').href; } catch { return ''; }
};
const textOf = (html: string | undefined) => {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Links in APOD HTML leave stray spaces: "Spain , where" → "Spain, where"
  return (doc.body.textContent || '').replace(/\s+/g, ' ').replace(/\s+([,;:.!?)])/g, '$1').replace(/\(\s+/g, '(').trim();
};
const excerpt = (t: string, max: number) => {
  if (!t || t.length <= max) return t || '';
  const cut = t.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,;:.]+$/, '') + '…';
};

function normalize(j: any): Apod {
  const doc = new DOMParser().parseFromString(j.basic_html || '', 'text/html');
  const img = doc.querySelector('img');
  const iframe = doc.querySelector('iframe');
  // Only the APOD's own picture: the <a> wrapping the <img>. A link inside the
  // explanation (joke link, related article) is not the APOD image.
  const imgLink = [...doc.querySelectorAll('a[href]')].filter(a => a.querySelector('img'))
    .map(a => a.getAttribute('href') || '')
    .find(h => /\.(jpe?g|png|gif|webp)(\?|$)/i.test(h));
  let image = j.hdurl && !j.hdurl.includes(PLACEHOLDER) ? j.hdurl : '';
  if (!image) image = absolute(imgLink) || absolute(img?.getAttribute('src'));

  let video = '', thumb = '';
  if (j.media_type !== 'image' && iframe) video = absolute(iframe.getAttribute('src'));
  const yt = video.match(/(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/)([\w-]{6,})/);
  if (yt) { video = `https://www.youtube-nocookie.com/embed/${yt[1]}`; thumb = `https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`; }
  if (video) image = '';

  const raw = textOf(j.credit);
  const copyrighted = /copyright|©/i.test(raw);
  // "Image Credit & Copyright: Daniel Lopez" → "© Daniel Lopez"
  // also "Image Processing & Copyright: …"
  const who = raw.replace(/^[^:]{0,60}(cred|copyright)[^:]*:\s*/i, '').trim();
  const credit = who ? (copyrighted ? `© ${who}` : who) : raw;

  return {
    date: j.date, title: textOf(j.title) || 'APOD', type: j.media_type || 'image',
    image, thumb, video, credit, copyrighted,
    excerpt: excerpt(textOf(j.explanation).replace(/^(?:explanation\s*:\s*)+/i, ''), 240),
    link: j.permalink || j.url || 'https://science.nasa.gov/apod/',
  };
}

// ---------- fetching ----------
const cacheGet = (k: string) => { try { const v = localStorage.getItem(CACHE_PREFIX + k); return v ? JSON.parse(v) : null; } catch { return null; } };
const cacheSet = (k: string, v: unknown) => { try { localStorage.setItem(CACHE_PREFIX + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

async function fetchDay(date: string): Promise<Apod | { missing: true }> {
  const cached = cacheGet(date);
  if (cached) return cached;
  let res: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { res = await fetch(API + apiKey(date)); } catch { res = null; }
    if (res && (res.ok || res.status === 404 || res.status === 400)) break;
    await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
  }
  if (!res) throw new Error('network');
  if (res.status === 404 || res.status === 400) return { missing: true };
  if (!res.ok) throw new Error('http ' + res.status);
  const data = normalize(await res.json());
  cacheSet(date, data); // archive entries never change
  return data;
}

/** The APOD for a birthday; if that day is empty, the nearest day within 3 days. */
export async function fetchBirthday(date: string, today: string): Promise<Result> {
  const exact = await fetchDay(date);
  if (!('missing' in exact)) return { ...exact, shifted: false };
  if (date === today) return { missing: true, notYet: true };
  for (const off of GAP_OFFSETS) {
    const alt = addDays(date, off);
    if (alt < ARCHIVE_START || alt > today) continue;
    const r = await fetchDay(alt);
    if (!('missing' in r)) return { ...r, shifted: true };
  }
  return { missing: true };
}
