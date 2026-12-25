# 001 — Aim the camera and year strip at the destination year

- **Commit:** a046eed
- **Severity:** HIGH
- **Category:** Interruptibility & springs
- **Estimated scope:** 1 file (`src/scripts/app.ts`), ~35 lines

## Problem

During a smooth scroll the scroll-spy (`spy()`) marks every year that passes as current, and each mark calls `train.focus()` and restarts the smooth centring of the year strip. A jump of ten years therefore restarts the camera move ten times: it holds almost still for 0.9 s, whips past, and settles at 1.9 s. A single step also starts about 150 ms late, because the camera waits for the spy. Motion that is re-triggered while running must head for the final target, not for every value on the way.

## Where

| Place in `src/scripts/app.ts` | What's there |
| --- | --- |
| `let stepIdx = -1;` near line 75 | Index (into `linkedYears()`) of a pending prev/next/link jump |
| `goTo()` and the `scrollend` listener near line 98 | Starts the glide, clears `stepIdx` |
| `spy()` and the window `scroll` listener near line 119 | Marks the year being read |
| `syncTrain()` near line 156 | Sends the camera to the current year |
| `toTop` click, `wheel`, `touchstart`, `touchmove` listeners near line 700 | Other programmatic glides |

### Current code

```ts
function goTo(i: number) {
  const link = linkedYears()[i];
  if (!link) return;
  stepIdx = i;
  document.getElementById(link.hash.slice(1))?.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
  edges();
}
addEventListener('scrollend', () => { stepIdx = -1; edges(); });
```

```ts
    centre(link, true);
    if (linkedYears()[stepIdx] === link) stepIdx = -1; // Safari before 26.2 has no scrollend
```

```ts
function syncTrain(immediate = false) {
  if (!train || !ctx || !current) return;
  const idx = ctx.indexByYear.get(Number(current.dataset.year));
  if (idx != null) train.focus(idx, immediate);
}
```

## Target

One state, `stepIdx`, says where a glide is heading. While it is set, the camera and the strip follow it and ignore the years in between. It is released when scrolling has been idle for 120 ms, or when the reader scrolls natively.

```ts
// Year a glide is heading for (index into the linked years), -1 when nothing glides.
// Prev/next count from it, so fast clicks advance one year each.
let stepIdx = -1;
let glideIdle = 0;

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
```

- `spy()`: call `centre(link, true)` only when `stepIdx < 0`; delete the `linkedYears()[stepIdx] === link` line. Everything else in `spy()` stays.
- Window `scroll` listener: additionally `clearTimeout(glideIdle); glideIdle = window.setTimeout(release, 120);`. Delete the `scrollend` listener (the idle timer covers every browser).
- `syncTrain()`: use the year of `linkedYears()[stepIdx]` (its `hash` is `#y2010`) when `stepIdx >= 0`, otherwise `current`. Unknown years do nothing, as today.
- Wheel and touch paging: right before their `scrollTo({ top: to, ... })`, call `aim(yearAt(to))`:

```ts
// Linked year whose entry fills the screen at scroll position `y`.
function yearAt(y: number) {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
  return Math.max(0, linkedYears().findLastIndex((a) => {
    const li = document.getElementById(a.hash.slice(1));
    return !!li && li.getBoundingClientRect().top + scrollY - pad <= y + 1;
  }));
}
```

  Only aim when a new scroll is really started: in the wheel listener that is after the `pageLock` check.
- `toTop` click: `aim(0)` before its `scrollTo`.
- Reader takes over: call `release()` in the wheel listener on the small-delta early return (`Math.abs(e.deltaY) < WHEEL_NOTCH`), and as the first line of the `touchstart` listener.

**Why these values:** 120 ms is longer than any gap between scroll events of a running glide and short enough to be unnoticed; 300 ms outlasts the ~50 ms before Chromium's first scroll event.

## Conventions to follow

- `reduced()` decides `'auto'` or `'smooth'`; keep using it.
- Short comments that say why, two spaces, single quotes.
- `Array.prototype.findLastIndex` needs lib ES2023; if the typecheck rejects it, loop backwards instead of changing tsconfig.

## Out of scope

- `src/scripts/train3d.ts` (plan 002), CSS, `warp.ts`, the wheel/touch thresholds and `pageLock`.
- No new library.

## Verification

**Build**: `npx -y -p typescript@5 tsc --noEmit -p .` shows only the two known `src/scripts/train3d/geometry.ts` errors.

**Behavior** (1440x860, `/perjalanan/?lahir=2001-03-14`)
- [ ] `#next` once: 2002. Three clicks 110 ms apart: 2004 from 2001.
- [ ] Link 2003, 60 ms later link 2008: ends on 2008. `#next`, 60 ms later link 2005: ends on 2005.
- [ ] Link +10 years: `train.focus` is called with the destination once at the start and never with a year in between (log it temporarily, then remove the log).
- [ ] Wheel notch (deltaY 120) moves one year; small wheel deltas (deltaY 8 repeated) scroll natively and the camera follows the year on screen.
- [ ] `#prev` is disabled on the first year, `#next` on the last.
- [ ] `/perjalanan/?lahir=2001-03-14#y2010` opens on 2010.

**Feel**
- [ ] The year strip glides once to the destination instead of twitching per year.
