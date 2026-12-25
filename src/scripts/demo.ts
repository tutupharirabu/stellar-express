// Landing demo gallery: arrow buttons + page dots for the horizontal APOD rail.
import { currentLang, strings } from '../i18n';

export function startDemo(signal: AbortSignal) {
  const rail = document.getElementById('demo-rail');
  if (!rail) return;
  const items = Array.from(rail.children) as HTMLElement[];
  const prev = document.getElementById('demo-prev') as HTMLButtonElement;
  const next = document.getElementById('demo-next') as HTMLButtonElement;
  const navDots = document.getElementById('demo-dots') as HTMLElement;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dots: HTMLButtonElement[] = [];

  const step = () => {
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    return (items[0]?.getBoundingClientRect().width ?? rail.clientWidth) + gap;
  };

  const scrollToPage = (page: number) => {
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    rail.scrollTo({ left: Math.min(page * step(), max), behavior: reduced() ? 'auto' : 'smooth' });
  };

  const update = () => {
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const pages = max <= 2 ? 1 : Math.ceil(max / step()) + 1;
    if (navDots.dataset.pages !== String(pages)) {
      navDots.dataset.pages = String(pages);
      navDots.replaceChildren(...Array.from({ length: pages }, (_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', strings[currentLang()].demo.dotAria(i + 1));
        dot.addEventListener('click', () => scrollToPage(i));
        return dot;
      }));
      dots = Array.from(navDots.querySelectorAll('button'));
    }
    prev.disabled = rail.scrollLeft <= 2;
    next.disabled = rail.scrollLeft >= max - 2;
    const page = max <= 2 ? 0 : Math.min(pages - 1, Math.round(rail.scrollLeft / step()));
    dots.forEach((dot, i) => dot.setAttribute('aria-current', i === page ? 'true' : 'false'));
  };

  let queued = false;
  const queueUpdate = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  };
  prev.addEventListener('click', () => scrollToPage(Math.max(0, Math.round(rail.scrollLeft / step()) - 1)));
  next.addEventListener('click', () => scrollToPage(Math.round(rail.scrollLeft / step()) + 1));
  rail.addEventListener('scroll', queueUpdate, { passive: true });
  addEventListener('resize', queueUpdate, { signal });
  update();
}
