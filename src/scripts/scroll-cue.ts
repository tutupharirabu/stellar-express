// The "scroll down" cue over the journey: once per loaded document, gone as soon as the visitor acts.
import { playCueArrow } from './cue-arrow';

const WAIT_MS = 1600; // the warp dissolves and the ticket fades in first
const SHOW_MS = 4500;
const FADE_MS = 200; // the fade-out in .scroll-cue
let seen = false;

export function showScrollCue(signal: AbortSignal) {
  const cue = document.getElementById('scroll-cue');
  if (seen || !cue || signal.aborted) return;
  seen = true;
  const done = new AbortController();
  let stopArrow: ((ms: number) => void) | undefined;
  const end = () => {
    clearTimeout(timer);
    done.abort();
    cue.classList.remove('on');
    stopArrow?.(signal.aborted ? 0 : FADE_MS);
  };
  let timer = window.setTimeout(() => {
    cue.classList.add('on');
    // Tickets differ in height with their title, so on phones the copy is placed from the real one.
    const ticket = document.querySelector('.entry.now .ticket');
    if (ticket) cue.style.setProperty('--below', `${Math.round(cue.getBoundingClientRect().bottom - ticket.getBoundingClientRect().top)}px`);
    const arrow = cue.querySelector<SVGSVGElement>('.cue-arrow');
    if (arrow) stopArrow = playCueArrow(arrow);
    timer = window.setTimeout(end, SHOW_MS);
  }, WAIT_MS);
  for (const type of ['wheel', 'pointerdown', 'keydown']) window.addEventListener(type, end, { capture: true, passive: true, signal: done.signal });
  signal.addEventListener('abort', end, { signal: done.signal });
}
