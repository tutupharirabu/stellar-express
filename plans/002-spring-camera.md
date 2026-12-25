# 002 — Drive the camera with a spring and scale the pull-back to the distance

- **Commit:** a046eed
- **Severity:** HIGH
- **Category:** Interruptibility & springs, Easing & duration
- **Estimated scope:** 2 files (`src/scripts/train3d.ts`, `src/scripts/train3d/math.ts`), ~60 lines, net deletion

## Problem

`focus()` replaces the running camera move with a new 1.0 s tween that starts from zero speed, so every change of target is a visible stop. The tween also pulls back to the full overview (`cam.zoom = 1`) even for the neighbouring year, and its pan is ease-in-out after a 100 ms hold, so the camera arrives at 1.1 s while the ticket is in place at 0.5 s. Motion that gets re-triggered must retarget from its current position and speed; a symmetric ease-in-out on something the reader just clicked reads as lag.

## Where

| File | What's there |
| --- | --- |
| `src/scripts/train3d.ts`: `interface Anim`, `let anim` | Tween state, shared by the opening shot and every year change |
| `src/scripts/train3d.ts`: `finishAnim`, `stepAnim`, `focus`, `tick`, `resize`, `clearTrain` | Its consumers |
| `src/scripts/train3d/math.ts` | Easing helpers |

### Current code

```ts
    // Zoom out to see the train, glide along it, then zoom into the new window.
    anim = {
      t: 0, dur: 1.0,
      fx: cam.lookX, fy: cam.lookY, tx: lookTX, ty: lookTY,
      z0: cam.zoom, outB: 0.28, panA: 0.1, panB: 0.76, inA: 0.64,
    };
```

## Target

Two kinds of motion. The opening shot keeps its choreography exactly (2.8 s, from the locomotive to the first window). Every later move is a critically damped spring (no bounce) that keeps its velocity when the goal changes.

In `math.ts`:

```ts
/** One exact step of a critically damped spring; keeps its speed when the goal moves. */
export function springStep<K extends string>(pos: Record<K, number>, vel: Record<K, number>, key: K, goal: number, omega: number, dt: number) {
  const a = pos[key] - goal;
  const b = vel[key] + omega * a;
  const e = Math.exp(-omega * dt);
  pos[key] = goal + (a + b * dt) * e;
  vel[key] = (b - omega * (a + b * dt)) * e;
}
```

In `train3d.ts`:

- `const vel = { lookX: 0, lookY: 0, zoom: 0 };` next to `cam`; `let gliding = false;`, `let panOmega = 9;`.
- `Anim`/`anim` become `let intro: { t: number; fromX: number } | null = null;`. The intro formula with the values it has today, `p = Math.min(1, intro.t / 2.8)`:
  - `cam.zoom = p < 0.66 ? 1 : 1 - easeInOutCubic((p - 0.66) / 0.34)`
  - `cam.lookX = intro.fromX + (lookTX - intro.fromX) * easeInOutCubic(clamp01((p - 0.2) / 0.58))`
  - `cam.lookY = lookTY`
  - Record its speed so an interruption carries on from it: when `dt > 0`, `vel.lookX = (new lookX - old lookX) / dt`, same for `zoom`; `vel.lookY = 0`.
  - At `p >= 1` call `settle()`.
- `settle()` replaces `finishAnim()` and every copy of the three snap lines: `cam.lookX = lookTX; cam.lookY = lookTY; cam.zoom = 0;` all `vel` to 0, `intro = null`, `gliding = false`. Callers that ran `applyCamera()` afterwards still do.
- Glide step, once per frame while `gliding`:

```ts
  function stepGlide(dt: number) {
    springStep(cam, vel, 'lookX', lookTX, panOmega, dt);
    springStep(cam, vel, 'lookY', lookTY, panOmega, dt);
    // Pull back with the distance still to go: a hint for the next year, the full train for a long ride.
    const togo = Math.abs(lookTX - cam.lookX) / SPACING;
    springStep(cam, vel, 'zoom', Math.min(1, 0.35 * togo), 10, dt);
    if (togo < 0.001 && Math.abs(vel.lookX) < 0.01 && cam.zoom < 0.001) settle();
  }
```

- `focus()` for a new target (after `active = next; setTarget(); updateActiveVisuals(); pump();`): when `immediate || reduce`, `settle(); applyCamera(); return;`. Otherwise:

```ts
    intro = null;
    const years = Math.abs(lookTX - cam.lookX) / SPACING;
    panOmega = Math.max(5.5, 9 - 0.4 * Math.max(0, years - 1)); // longer rides take a little longer
    gliding = true;
```

- `focus()` with `next === active`: snap only when `immediate && !intro && !gliding`.
- First focus after building (`introPending`): unchanged in effect: `cam.lookX = LOCO_FRONT + 1.9 - shiftX`, `cam.lookY = lookTY`, `cam.zoom = 1`, `intro = { t: 0, fromX: cam.lookX }`, `gliding = false`.
- `tick()`: `if (reduce) { if (intro || gliding) settle(); } else if (intro) stepIntro(dt); else if (gliding) stepGlide(dt);`
- `resize()`: after `setTarget()`, snap with `settle()` only when neither `intro` nor `gliding`; a running move reads `lookTX/lookTY` live and needs nothing.
- `clearTrain()` also resets `gliding = false`.
- `SPACING` is the window spacing constant already used in this file (import it from `./train3d/constants` if it is not in scope).
- Delete `easeOutCubic` from `math.ts` and its import if nothing else uses it (grep `src/`).

**Why these values:** omega 9 covers 90 % of a one-year step in ~0.4 s, together with the ticket's 0.45 s scroll; the floor of 5.5 halves today's top speed on a ten-year jump. `0.35` per year gives a pull-back that peaks near 17 % for one year and 95 % for ten. Zoom omega 10 keeps the zoom just ahead of the pan. Zero bounce, because nothing was thrown.

## Conventions to follow

- Per-frame code allocates nothing. Closures inside `createSkyTrain`, two spaces, single quotes, short comments that say why.

## Out of scope

- Framing (`computeFraming`), `applyCamera`, shadows, textures, `passers`, `sky`, `track`, `src/scripts/app.ts` (plan 001).
- The two TypeScript errors in `src/scripts/train3d/geometry.ts` are known; leave them.

## Verification

**Build**: `npx -y -p typescript@5 tsc --noEmit -p .` shows only the two known `geometry.ts` errors.

**Behavior** (temporarily expose `cam` on `window`, sample it per frame, remove it afterwards)
- [ ] One year: starts within one frame, zoom peaks between 0.1 and 0.25, within 2 % of the target by ~0.65 s, no overshoot.
- [ ] Ten years: no frame after the start with near-zero speed before arrival, zoom peaks above 0.85, settled by ~1.7 s.
- [ ] A new target mid-glide: speed is continuous between frames (no drop to 0).
- [ ] A target change during the 2.8 s opening shot continues from the current position without a jump.
- [ ] Resizing at rest snaps to the new framing; resizing mid-glide does not jump.
- [ ] With `prefers-reduced-motion: reduce` switched on at runtime, the camera stands still at the target.

**Feel**
- [ ] Record a one-year step: it leaves at once and lands softly, without the "zoom out, wait, zoom in" pumping.
- [ ] Frame time stays near 16.7 ms on desktop. Test a swipe on a real phone.
