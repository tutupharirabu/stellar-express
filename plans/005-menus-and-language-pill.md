# 005 — Animate the menus and the language switch

- **Commit:** a046eed plus uncommitted work
- **Severity:** MEDIUM
- **Category:** Missed opportunities, Cohesion & spatial consistency
- **Estimated scope:** 2 scripts, ~40 lines. All CSS is already in `src/styles/global.css` and is read-only for executors.

## Problem

Menus appear and vanish in one frame. The journey burger grew from 60 to 121 px and pushed the ticket down 61 px. A language switch loads a new page, closes the burger the visitor was using, and the gold pill jumps.

## What the CSS already does

- `.contact-menu`, `.share-menu`, `.home-panel`: fade and scale .97 to 1 in 200 ms, 150 ms out, driven only by the `hidden` attribute.
- `.results-head` (max-width 820 px): the menu row is always laid out; `.menu-open` animates `clip-path`. It reads `--menu-h`, the height of that row plus the 8 px gap above it (default 61 px).
- `html.lang-changed`: slides the pill from the old option and turns off the opening transition of the burger menus.

## Part A — `src/scripts/app.ts`

1. Measure the row, because it wraps on narrow phones: a `ResizeObserver` on `headActions` sets `--menu-h` on `resultsHead` to `calc(<headActions.offsetHeight>px + var(--s2))`.
2. `toggleShareMenu(true)`: after `shareMenu.hidden = false`, set `shareMenu.style.transformOrigin` to the horizontal centre of `#share` relative to the menu's left edge, `<n>px 0`. Use `share.getBoundingClientRect()` and the menu's layout position (`offsetParent.getBoundingClientRect().left + offsetLeft`), not the menu's own rect, which is scaled while it opens.
3. The `headActions` click listener closes the burger on any link. Leave it open for `[data-lang-link]`.
4. In the wiring, before `run(preset)`: when `document.documentElement` has the class `menu-restored`, call `setHeadMenu(true)`. The page is still hidden then, so focus stays where it is; say so in a comment.

## Part B — `src/components/HeaderControls.astro`

1. In the processed `<script>`: on a plain left click (no modifier key) on any `.lang-switch a` without `aria-current`, store `sessionStorage['se:lang'] = <menu open ? 'menu' : 'bar'>`. "Menu open" means `#home-panel` exists and is not hidden, or `.results-head` has `menu-open`. Wrap storage access in try/catch like `cacheSet` in `src/lib/apod.ts`.
2. Do not close `#home-panel` when the clicked link is a language link.
3. An `is:inline` script directly after the markup, so it runs before the first paint: read and remove `se:lang`; when present add `lang-changed` to `document.documentElement`; when it is `menu` also add `menu-restored`, and if `#home-panel` exists and `matchMedia('(max-width: 700px)')` matches, show it (`hidden = false`) and set `aria-expanded="true"` on `#home-menu-btn`. No focus change. try/catch.
4. In the processed script: when `lang-changed` is present, remove both classes after 1500 ms, so later openings animate again.
5. Clicking the option that is already active must not reload the page: `preventDefault()`.

## Out of scope

`global.css`, the share items, the warp, the 3D scene, new libraries.

## Verification

390x844 touch viewport and 1440x860.

- [ ] Journey burger: the first `.entry` keeps the same `top` before, during and after opening; `.results-head` closed looks 60 px high (screenshot), open shows all three controls. At 320 px wide the wrapped second row is fully visible.
- [ ] Share menu: per-frame opacity and scale go from 0/.97 to 1/1 in about 200 ms and back in about 150 ms; `transform-origin` x equals the centre of the icon within 2 px.
- [ ] Home burger and desktop contact menu: same curve; closing twice quickly does not leave a menu visible or clickable.
- [ ] Language switch inside either burger: the new page shows the burger still open, without a replayed opening; the pill starts at the old option and ends on the new one.
- [ ] Desktop language switch: pill slides, no menu opens. Reload and Back: no pill animation.
- [ ] Escape, outside tap, item selection and focus return still work as before. Closed controls are not reachable with Tab.
- [ ] `prefers-reduced-motion: reduce`: menus only fade, the pill does not slide.
