# 003 — Let the warp run straight into the journey, without flash and blackout

- **Commit:** a046eed
- **Severity:** MEDIUM
- **Category:** Cohesion & spatial consistency, Easing & duration
- **Estimated scope:** 2 files (`src/scripts/warp.ts`, one line in `README.md`), net deletion
- **Depends on:** 004 (the crossfade that carries the warp into the next page)

## Problem

Leaving the landing page shows five separate states: stars stretch, a near-white flash, black, text, then the train. It takes about 1.2 s to reach the new page and 1.8 s to see the train. Nothing connects one state to the next, so it reads as cuts instead of one ride.

## Where

`src/scripts/warp.ts`, `warpJump()` and the `pageshow` listener.

### Current code

```ts
  const DUR = 1120;
...
    const raw = (now - start) / DUR;
    const t = Math.min(1, raw);
    const launch = Math.max(0, Math.min(1, (t - 0.1) / 0.55));
...
    if (!landed && t >= 0.94) {
      landed = true;
      land();
      return; // keep the dark canvas up until the next page takes over
    }
```

## Target

- Delete the flash block (`flashIn`, `flash`, `fg`) and the `blackout` block.
- `const RAMP = 700;` and `const LAND = 650;` (ms) replace `DUR`. `const launch = Math.min(1, (now - start) / RAMP);` The speed, glow and star formulas stay.
- When `now - start >= LAND`, call `land()` once and **keep drawing**: the stars keep streaming while the next page loads, and the browser crossfades from them (plan 004).
- `pageshow` with `e.persisted`: also `warpSeq++`, so a loop frozen in the back/forward cache stops.
- Update the comments that describe the flash and the dark hand-over.

**Why these values:** 650 ms is enough to read as acceleration and gives back about half a second; this runs once per visit, so it may stay longer than normal UI motion.

## Conventions to follow

- `prefers-reduced-motion: reduce` keeps skipping the warp entirely.

## Out of scope

- Star count, colours, `landing.ts`, the `.warp` styles. No new library.

## Verification

- [ ] Typecheck clean except the two known `geometry.ts` errors.
- [ ] Submit `14-03-2001`: URL is `/perjalanan/?lahir=2001-03-14`; click to new page about 0.7–0.9 s on the dev server.
- [ ] Screenshots every ~100 ms: no white frame, no fully black frame between stars and journey.
- [ ] Browser Back returns to a usable landing page without a warp canvas on top; submitting again works.
- [ ] With reduced motion emulated there is no canvas.

**Feel**
- [ ] The stars seem to carry you into the scene.
