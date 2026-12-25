// Landing page: date form, themed calendar, and navigation to /perjalanan/.
import flatpickr from 'flatpickr';
import { Indonesian } from 'flatpickr/dist/l10n/id.js';
import { todayIso } from '../lib/apod';
import { currentLang, routes, strings } from '../i18n';
import { loadPage, replaceUrl, travel } from './nav';
import { startDemo } from './demo';
import { startHomeMenu } from './home-menu';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let activePicker: flatpickr.Instance | null = null;
let abort: AbortController | null = null;

export async function enter(jumped: boolean) {
  const lang = currentLang();
  const t = strings[lang].landing;
  const route = routes[lang];
  const form = $<HTMLFormElement>('form');
  const input = $<HTMLInputElement>('lahir');
  const status = $('status');
  const today = todayIso();
  const todayDate = new Date(`${today}T00:00:00`);

  // A shared link that still points at the landing page goes to the journey page.
  const preset = new URLSearchParams(location.search).get('lahir');
  if (preset) {
    location.replace(`${route.journey}?lahir=${encodeURIComponent(preset)}`);
    return;
  }

  const controller = new AbortController();
  abort = controller;

  const picker = flatpickr(input, {
    locale: lang === 'id' ? Indonesian : undefined, dateFormat: 'd-m-Y', minDate: new Date(1900, 0, 1), maxDate: todayDate,
    allowInput: true, disableMobile: true,
    onChange: () => clearError(),
  });
  activePicker = picker;
  // flatpickr's month/year header controls lack id/name; label them so DevTools'
  // form-field audit stays quiet (they sit outside the form).
  for (const [sel, attr] of [
    ['.flatpickr-monthDropdown-months', 'lahir-month'],
    ['.cur-year', 'lahir-year'],
  ] as const) {
    const field = picker.calendarContainer.querySelector<HTMLElement>(sel);
    if (field) { field.id = attr; field.setAttribute('name', attr); field.tabIndex = 0; }
  }
  // Touch: calendar only, so the keyboard does not cover it (the year field in the header still types).
  if (matchMedia('(pointer: coarse)').matches) {
    input.inputMode = 'none';
    $('lahir-hint').textContent = t.touchHint;
  }
  // Fetch the 3D scene while the date is being filled in, so the journey can start right after the warp.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    input.addEventListener('focus', () => {
      import('./train3d').catch(() => {});
      loadPage(route.journey).catch(() => {});
    }, { once: true });
  }

  function dmy(iso: string) { return `${iso.slice(8)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`; }

  // Accepts D-M-YYYY (separator - / . or space) or the YYYY-MM-DD that browser autofill uses.
  function parseBirth(value: string): { iso: string } | { error: string } {
    const v = value.trim();
    const dmyMatch = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/.exec(v);
    const parts = dmyMatch ? dmyMatch.slice(1).reverse() : /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v)?.slice(1);
    if (!parts) return { error: t.invalidFormat };
    const [y, m, d] = parts.map(Number);
    const date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return { error: t.invalidDate };
    const iso = parts.map((p) => p.padStart(2, '0')).join('-');
    if (iso < '1900-01-01') return { error: t.invalidOld };
    if (iso > today) return { error: t.invalidFuture };
    return { iso };
  }

  // flatpickr re-reads typed text on blur and outside clicks and guesses (31-02 became 3 March).
  // Only dates that pass our own check get through; anything else stays as typed for go() to explain.
  const setDate = picker.setDate;
  picker.setDate = (value, triggerChange, format) => {
    if (typeof value !== 'string' || !value) return setDate(value, triggerChange, format);
    const birth = parseBirth(value);
    if ('iso' in birth) setDate(dmy(birth.iso), triggerChange, 'd-m-Y');
  };
  const birth = history.state?.birth;
  if (birth) picker.setDate(birth, false, 'd-m-Y');

  function clearError() {
    input.removeAttribute('aria-invalid');
    status.textContent = '';
  }

  function go() {
    const birth = parseBirth(input.value);
    if ('error' in birth) {
      input.setAttribute('aria-invalid', 'true');
      status.textContent = birth.error;
      input.focus();
      picker.close(); // focus alone would pop the calendar over the message
      return;
    }
    clearError();
    input.value = dmy(birth.iso);
    history.replaceState({ ...history.state, birth: input.value }, '');
    void travel(`${route.journey}?lahir=${birth.iso}`);
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  const demoCta = $<HTMLAnchorElement>('demo-cta');
  demoCta?.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void travel(demoCta.href);
  });
  // Enter in the field submits the form; flatpickr would blur the field and cancel that.
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.stopImmediatePropagation();
    if (e.key === 'ArrowDown') { // the way into the calendar without a mouse
      e.preventDefault();
      picker.setDate(input.value);
      picker.open();
      picker.calendarContainer.querySelector<HTMLElement>('.flatpickr-day:is(.selected, .today)')?.focus();
    }
  }, { capture: true });
  // Editing clears the previous error; the message belongs to the attempt that failed.
  input.addEventListener('input', clearError);
  // Shift+Tab from a day reaches the month and year controls; flatpickr would jump back to the field.
  picker.daysContainer?.addEventListener('keydown', (e) => { if (e.key === 'Tab') e.stopPropagation(); });
  // flatpickr's month arrows are spans: make them keyboard buttons that keep the calendar open.
  picker.calendarContainer.querySelectorAll<HTMLElement>('.flatpickr-prev-month, .flatpickr-next-month').forEach((el) => {
    const prev = el.classList.contains('flatpickr-prev-month');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', prev ? t.prevMonth : t.nextMonth);
    el.tabIndex = 0;
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      picker.changeMonth(prev ? -1 : 1);
      // changeMonth rebuilds the header; keep keyboard focus on the same arrow.
      picker.calendarContainer.querySelector<HTMLElement>(prev ? '.flatpickr-prev-month' : '.flatpickr-next-month')?.focus();
    });
  });
  // The journey page sends bad links here; say so once, then drop the param so a reload stays quiet.
  if (new URLSearchParams(location.search).get('galat') === 'tautan') {
    status.textContent = t.badLink;
    replaceUrl(location.pathname);
  }

  startDemo(controller.signal);
  startHomeMenu(controller.signal);

  // nav.ts holds the warp over the page until the hero can be shown (3 s at most).
  if (!jumped) return;
  const wait = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const poster = new Image();
  poster.src = document.querySelector<HTMLVideoElement>('.hero-sky video')?.poster ?? '';
  await Promise.race([
    Promise.allSettled([
      poster.decode(), $<HTMLImageElement>('hero-img').decode(), document.fonts.ready,
    ]),
    wait(3000),
  ]);
}

export function leave() {
  abort?.abort();
  abort = null;
  activePicker?.destroy();
  activePicker = null;
}
