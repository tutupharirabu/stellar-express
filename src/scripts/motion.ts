// Pause/resume the decorative background videos and CSS twinkle animation,
// and only play videos while they are on screen in a visible tab.
import { currentLang, strings } from '../i18n';

export function startMotion(): () => void {
  const t = strings[currentLang()];
  const root = document.documentElement;
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]'));
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('.hero-sky video, .foot-sky video'));
  const inView = new Set<HTMLVideoElement>();

  const canPlay = (video: HTMLVideoElement) =>
    !root.classList.contains('motion-paused')
    && document.visibilityState === 'visible'
    && (inView.has(video) || !('IntersectionObserver' in window));

  const syncVideos = () => {
    for (const video of videos) {
      if (canPlay(video)) void video.play().catch(() => { /* autoplay blocked or video not ready */ });
      else video.pause();
    }
  };

  const setPaused = (paused: boolean) => {
    root.classList.toggle('motion-paused', paused);
    syncVideos();
    buttons.forEach((btn) => {
      const text = paused ? (btn.dataset.labelResume ?? t.motion.resume) : (btn.dataset.labelPause ?? t.motion.pause);
      const label = btn.querySelector('[data-motion-label]');
      if (label) label.textContent = text;
      else {
        btn.setAttribute('aria-label', text);
        btn.title = text;
      }
    });
  };

  let io: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (el instanceof HTMLVideoElement) {
          if (entry.isIntersecting) inView.add(el);
          else inView.delete(el);
        } else {
          // Off-screen sections stop their speckle twinkle animation.
          el.classList.toggle('offscreen', !entry.isIntersecting);
        }
      }
      syncVideos();
    }, { rootMargin: '0px' });
    for (const video of videos) io.observe(video);
    for (const section of document.querySelectorAll('.hero-band, .foot')) io.observe(section);
  }

  document.addEventListener('visibilitychange', syncVideos);

  setPaused(matchMedia('(prefers-reduced-motion: reduce)').matches);
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => setPaused(!root.classList.contains('motion-paused')));
  });

  return () => {
    io?.disconnect();
    document.removeEventListener('visibilitychange', syncVideos);
  };
}
