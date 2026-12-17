// Pause/resume the decorative background videos and CSS twinkle animation.
import { currentLang, strings } from '../i18n';

const t = strings[currentLang()];
const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]'));
const videos = () => document.querySelectorAll<HTMLVideoElement>('.hero-sky video, .foot-sky video');

const setPaused = (paused: boolean) => {
  document.documentElement.classList.toggle('motion-paused', paused);
  videos().forEach((video) => {
    if (paused) video.pause();
    else void video.play().catch(() => { /* autoplay blocked or video not ready */ });
  });
  window.dispatchEvent(new CustomEvent('motionchange', { detail: { paused } }));
  buttons.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(paused));
    btn.textContent = paused ? (btn.dataset.labelResume ?? t.motion.resume) : (btn.dataset.labelPause ?? t.motion.pause);
  });
};

setPaused(matchMedia('(prefers-reduced-motion: reduce)').matches);
buttons.forEach((btn) => {
  btn.addEventListener('click', () => setPaused(!document.documentElement.classList.contains('motion-paused')));
});
