// Landing page: date form, themed calendar, and navigation to /perjalanan/.
import flatpickr from 'flatpickr';
import { Indonesian } from 'flatpickr/dist/l10n/id.js';
import { todayIso } from '../lib/apod';
import { currentLang, routes, strings } from '../i18n';
import { warpJump } from './warp';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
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
}

const picker = flatpickr(input, {
  locale: lang === 'id' ? Indonesian : undefined, dateFormat: 'd-m-Y', minDate: new Date(1900, 0, 1), maxDate: todayDate,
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

function invalid(msg: string) {
  input.setAttribute('aria-invalid', 'true');
  status.textContent = msg;
  input.focus();
  picker.close(); // focus alone would pop the calendar over the message
}

function toIso(value: string): string | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const iso = `${yyyy}-${mm}-${dd}`;
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime()) || parsed.getFullYear() !== +yyyy || parsed.getMonth() + 1 !== +mm || parsed.getDate() !== +dd) return null;
  return iso;
}

function go() {
  input.removeAttribute('aria-invalid');
  const birth = toIso(input.value);
  if (!birth) {
    invalid(t.invalidFormat);
    return;
  }
  if (birth < '1900-01-01') {
    invalid(t.invalidOld);
    return;
  }
  if (birth > today) {
    invalid(t.invalidFuture);
    return;
  }
  const url = `${route.journey}?lahir=${encodeURIComponent(birth)}`;
  warpJump(() => location.assign(url));
}

form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
const demoCta = $<HTMLAnchorElement>('demo-cta');
demoCta?.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  warpJump(() => location.assign(demoCta.href));
});
// flatpickr swallows Enter in the field (parse, close, blur); submit once it has normalised the value.
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') setTimeout(() => form.requestSubmit()); });
