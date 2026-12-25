# 004 — Crossfade between pages instead of cutting to black

- **Commit:** a046eed
- **Severity:** MEDIUM
- **Category:** Cohesion & spatial consistency
- **Estimated scope:** 3 files (`src/styles/global.css`, `src/layouts/Base.astro`, `README.md`), net deletion

## Problem

Every page starts under an opaque dark sheet (`.page-veil`) that fades out in 350 ms. The page being left has no exit, so "Ganti tanggal" and ID/EN cut to black before the new page appears: a flash between two pages that look almost the same.

## Where

### Current code

```css
/* fresh page starts dark after a jump and fades in to the real page */
.page-veil { position: fixed; inset: 0; z-index: 60; background: #03040d; pointer-events: none; animation: page-in 350ms cubic-bezier(.2, 0, 0, 1) both; }
@keyframes page-in { from { opacity: 1; } to { opacity: 0; visibility: hidden; } }
```

```css
  .page-veil { display: none; }   /* inside @media (prefers-reduced-motion: reduce) */
```

```astro
    <div class="page-veil" aria-hidden="true"></div>
```

## Target

Delete all of the above and add one rule in its place:

```css
/* pages crossfade into each other; browsers without support simply switch */
@view-transition { navigation: auto; }
```

The browser default is the wanted motion: a 250 ms `ease` opacity crossfade of the whole page. Nothing moves, so it also stays on for `prefers-reduced-motion: reduce`.

`README.md`: rewrite the "Transisi halaman" bullet (Indonesian) to say that the warp keeps running while the journey loads and the browser crossfades between pages with `@view-transition`; keep the sentence about `pageshow`. Change "page veil" in the tree line of `layouts/Base.astro` accordingly.

**Why these values:** opacity over 250 ms is within the 200–300 ms budget for a full-screen change without travel.

## Out of scope

- Astro's `<ClientRouter />`, named transition elements, `.sky3d` and its fade.

## Verification

- [ ] `grep page-veil src README.md` finds nothing.
- [ ] In Chromium, `#change-date`, ID/EN and Back: screenshots every ~50 ms show no black frame.
- [ ] `addEventListener('pagereveal', e => e.viewTransition)` is non-null after a same-site navigation.
- [ ] No console errors on the four pages.
