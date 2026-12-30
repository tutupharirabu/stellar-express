# stellar-express design system

Status: **ACTIVE**, describes the code as of 2026-12-26.

Source of truth: `src/styles/global.css` (`:root` tokens, then components by commented section). `tokens.json` next to this file mirrors `:root`. If code and this file disagree, fix one of them in the same change.

## 1. Look

**Space-train HUD.** Deep navy night, brass line ornament, panels with two cut corners, and photographs as the only full-colour element. Dark only; there is no light theme.

1. **The photo is the subject.** Everything around it stays navy and brass, so an APOD picture is the most colourful thing on screen.
2. **One accent.** Brass (`--accent`) marks actions, the current choice, focus and key words. Violet appears only in the nebula, panel edges and thin shadows, never on a control.
3. **Cut corners carry the identity.** Main panels use `--chamfer` with a brass-to-violet hairline. Small controls use a 2px radius instead.
4. **The scene is continuous.** Home, warp and journey read as one trip: the page body changes under the stars. The home background runs unbroken to the footer and only fades in opacity: never a divider line, a hard edge or a separate background between sections.
   Why: the page should feel like one view, not stacked blocks.
   <!-- 2026-12-17: "hilangkan pemisah section itu dong"; 2026-12-25: "tetap menampilkan tapi opacity nya berkurang hingga batas ke footer nya" -->

## 2. Color

Components use the tokens below, never raw values.

| Token | Value | On `--bg` | On `--surface` | Use |
|---|---|---|---|---|
| `--bg` | `#070A15` | — | — | Page, photo placeholders inside tickets |
| `--surface` | `#0C1020` | — | — | Menus, toast, dialog, demo cards |
| `--text` | `#EEF1FF` | 17.55 | 16.80 | Headings, controls, values |
| `--text-secondary` | `#C8CCD6` | 12.29 | 11.76 | Body copy |
| `--muted` | `#9AA3C7` | 7.94 | 7.60 | Metadata only |
| `--year-dim` | `#7B84A6` | 5.35 | 5.13 | Years without a photo, placeholder text |
| `--accent` | `#FFCF6E` | 13.55 | 12.97 | Action, current choice, focus, key word |
| `--border-control` | `#6A7188` | 4.07 | 3.90 | Input borders, disabled arrow glyph |

Contrast is WCAG 2.x, computed from these pairs. Dark ink on `--accent` is 13.37.

Which border?

```text
Is it an input the visitor types into or picks from?
├── Yes → --border-control
└── No
    ├── Is it a button, menu or dialog? → --gold-line, --accent on hover
    ├── Is it a divider or a photo outline? → --gold-dim
    └── Is it a main panel? → --edge with --chamfer, no border
```

- **Text over a photo or video always has a scrim** (`.demo-shade`, `.hero-sky::after`) or the text shadow already on `.hero .lede` and `.demo-head`.
  Why: without it the words blend into the background.
  <!-- 2026-12-17: "agar tidak nyaru dengan background nya ya" -->
- **A control placed over the video in the page body always has an opaque fill**, and its disabled state changes colour, never opacity (`.demo-arrow:disabled`). The home header controls are the exception: they are translucent on purpose.
  Why: a see-through button looks like it sits underneath the background.
  <!-- 2026-12-26: "ditaruh dibawah background kah? kok kayaknya nembus gitu"; "header sengaja tembus pandang" -->

## 3. Typography

One family: **Familjen Grotesk**, weights 400 and 500, normal and italic. `font-synthesis: none`, so other weights do not render. `--font-mono` is an alias of the same family; `.mono` means "small label", not monospace.

| Token | Size | Use |
|---|---|---|
| `--text-label` | 12px | Uppercase labels and buttons. Nothing is smaller |
| `--text-caption` | 13px | Credits, hints, status, `.btn` and `.linkbtn` |
| `--text-ui` | 14px | Years, summary, toast, calendar |
| `--text-body` | 16px | Body, inputs |
| `--text-lede` | 18px | One intro per section |
| `--text-heading` | 20px | Card titles, ticket titles on phones |
| `--text-title` | 24px | Ticket and footer titles |
| `--text-headline` | 32px | Ticket year, dialog title |
| `--text-section` | 32–48px | Section `h2` |
| `--text-display` | 40–64px | Hero `h1` |

- Every `font-size` comes from this scale.
- Headings are weight 500 with negative tracking: `-.03em` from section size up, `-.02em` at headline, `-.01em` below.
- Uppercase is for short labels, always with `--track-label`. Sentences, names, credits and dates stay in natural case; add their class to the `:is(.archive, .journey-hint, …).mono` list.
- Numbers that line up or change use `tabular-nums`.
- Prose is capped at 48–60ch. Headings use `text-wrap: balance`, paragraphs `pretty`.
- Fields are 16px on touch, because iOS zooms into anything smaller.

## 4. Shape and spacing

- Spacing: `--s1` 4, `--s2` 8, `--s3` 16, `--s4` 24, `--s5` 40, `--s6` 64, `--s7` 104px.
- Radius: `--r-ctl` 2px for controls and menus, `--r-img` 4px for photos. Circles only for the avatar and page dots.
- `--cut` is 14px, 10px at ≤ 520px. `--chamfer` cuts the top-left and bottom-right corners.
- **Controls in one row always have the same box height, `--hit` (44px)**, borders and padding included. It is also the minimum target size.
  Why: boxes of different heights side by side look careless.
  <!-- 2026-12-25: "ini box pause nya beda dengan besar box id/en ga sih, tolong perbaiki" -->
- `clip-path` also cuts the focus ring: a chamfered control sets `clip-path: none` on `:focus-visible`.

## 5. Layout

- `.wrap` is 70rem wide (76rem in the hero stack) and respects `safe-area-inset-*`. Use logical properties (`inline-size`, `margin-block`).
- **Page actions sit on the right, and their menus open aligned to the right edge.** Floating buttons go bottom right. The one exception is the journey burger, which stays on the left.
  Why: it follows the hand holding the phone.
  <!-- 2026-12-18: "pop up nya di kanan agar menyesuaikan dengan ux tangan yang memegangnya"; 2026-12-25: "ganti tanggal taruh dikanan saja" -->
- **Switching language never moves an element.** A control whose label changes length gets a fixed minimum width that fits both languages (`#change-date`).
  Why: a layout that jumps looks broken.
  <!-- 2026-12-25: "ada layout & component shift setiap ganti id/en" -->

| Breakpoint | Change |
|---|---|
| ≥ 1200px | Hero photo column gets wider than the text |
| ≤ 1024px or touch | "Back to top" becomes available |
| ≤ 920px | Hero becomes one column |
| ≤ 820px | Journey: burger header, ticket at the bottom of the screen, pre-archive card hidden |
| ≤ 820px and touch | One swipe moves one year |
| ≤ 700px | Home header controls collapse into the burger |
| ≤ 640px | Demo arrows hidden, swipe and dots remain |
| ≤ 600px | Form button wraps below the field |
| ≤ 520px | Smaller cut and padding, excerpt clamps to 4 lines (3 at ≤ 360px) |
| Height ≤ 500px, width ≥ 600px | Landscape phone: two-column hero, compact ticket |

Stacking, low to high: 3D canvas 0 · page sections 1 · year strip 3 · journey header and footer 4 · share menu and header controls 5 · scroll cue 8 · warp 9 · contact menu 20 · back to top 30 · home panel and toast 40 · grain 50 · skip link 100. A new layer takes a place in this list.

## 6. Components

### Buttons

```text
Does it move the visitor to the next step of the page (start the ride, open the sample)?
├── Yes → .btn, one per section
└── No
    ├── Is it a text action inside a ticket? → .linkbtn
    ├── Is it a carousel arrow over the video? → .demo-arrow
    ├── Is it previous/next in the year strip? → .nudge
    ├── Does it close the dialog? → .close
    └── Otherwise → .btn-ghost
```

These are all the button styles.

- **A header control with a widely known symbol (pause, share) is icon-only**, `--hit` × `--hit`, always with `aria-label` and `title`. An action without such a symbol keeps its text ("Ganti tanggal").
  Why: it is shorter, and the controls fit one row on a phone.
  <!-- 2026-12-25: "gunakan ikon aja ga sih alih alih kata gitu", "bagikan menggunakan ikon aja ga sih" -->

```html
<!-- Correct: Journey.astro -->
<a class="btn-ghost" id="change-date" href={home}>{r.changeDate}</a>

<!-- Incorrect: .btn competes with the photo, and the text bypasses i18n -->
<a class="btn" href="/">Ganti tanggal</a>
```

### Surfaces

| Surface | Use for | Not for |
|---|---|---|
| Chamfered panel (`form`, `.ticket`, `.results-head`) | Main content panels | Menus: `clip-path` would cut their shadow |
| `.contact-menu`, `.share-menu`, `.home-panel` | Menus opened by a button | Content |
| `.demo-card` | A photo with text on top | Text without a photo |
| `dialog` | APOD details, full width minus `--s3` on each side | Menus |
| `.toast` | Result of a share or copy | Load status, which goes in `#status` |
| `.ph` | Missing, loading or failed photo | Decoration |

A new chamfered panel joins the `:is(form, .ticket, .results-head, .demo-arrow)` list.

- **A menu stays open while the visitor uses something inside it**: opening a submenu or switching language never closes it. It closes on Escape, a tap outside, or a choice that finishes the task.
  Why: the visitor is not done with it yet.
  <!-- 2026-12-25: "tahan dong bukaan burger nya, kok ini langsung collapese?" -->

### Other parts

- `.mark`: brass highlighter behind a few words. Used in the hero title, the archive line and the hero photo caption.
- `.eyebrow`: brass label with the four-point star, above a heading.
- `.plate`: hero photo with corner brackets.
- `.lang-switch`: ID/EN with flags; the brass pill slides to the current language.
- `HeaderControls page="home"` renders language, pause, contact menu and burger. `page="journey"` renders the language switch only; share and change date live in `Journey.astro`.
- **The journey header holds only language, share and change date**, never a pause button, avatar or contact menu.
  Why: the train always keeps running there. Reduced motion is the way to stop it.
  <!-- 2026-12-17: "di page perjalanan logo ku gausah aja dong"; 2026-12-25: "jangan ada ikon pause ya, ini harus jalan terus" -->
- Icons are inline SVG with `currentColor`. There is no icon library.
- `.scroll-cue`: see-through full-screen "scroll down" on the journey, four chevrons and an isometric arrow around one line of copy. The arrow (`.cue-arrow`, `cue-arrow.ts`) uses `--accent`, two mixes of it with `--bg`, and a `--surface` pad. The cue shows once per loaded page, takes no input, ends at the first wheel, tap or key, and is hidden in the card list (`no-3d`).

## 7. Motion

| Value | Use |
|---|---|
| 120ms | Calendar day hover |
| 150ms | Press (`scale: .96`), hover, menu and dialog exit |
| 160–200ms | Calendar, back to top, menu enter, language pill |
| 350ms | Dialog enter, 3D canvas fade |
| 350ms in, 200ms out | Scroll cue fade: starts 1.6s after the journey is ready, stays 4.5s |
| 1500ms × 3 | Scroll cue chevrons, lit top to bottom 150ms apart; they rest before 4.5s |
| 1500ms | Cue arrow loop: falls for 350ms, presses its pad and rebounds until 900ms, rises while turning 180°. 90° Echo blur, at most 8 copies; one still pose with reduced motion |
| 600ms after 500ms | Text and controls after a warp: the scene comes first |
| 1100ms | Warp dissolving into the page |
| 3.2s | Opening camera ride |

- Default easing is `--ease-out`. The language pill uses `cubic-bezier(.645, .045, .355, 1)`, the warp dissolve `cubic-bezier(.45, 0, .55, 1)`.
- Menus grow from the button that opened them (`scale: .97` with `transform-origin`).
- **Moving between home and journey is always one unbroken warp, equally smooth both ways.** One canvas, one build-up and one release: never a second burst, a dark gap or a snap at the end. Leaving home the stars stream forward; coming back they recede.
  Why: a warp that breaks feels like two pages instead of one trip.
  <!-- 2026-12-25: "kok warp masuknnya terlihat ada 2 sekarang?", "masih kek snap gitu", "harusnya se smooth kalau warp ke page perjalanan dong" -->
- The warp stays up until the destination is ready: at most 8s for the journey photos, 3s for the hero.
- The camera between years is a spring that keeps its speed when the target changes, so fast clicks never restart it.
- Hover styles live inside `@media (hover: hover)`.
- Reduced motion: cards replace the train, pages load without a warp, videos start paused, menus and dialog fade without scaling.
- Home has a pause control.

## 8. States

| State | Treatment |
|---|---|
| Loading a year | "Memuat APOD {tahun}…" in the ticket, `aria-busy` |
| Everything loaded | `#status` stays empty |
| Some photos missing or failed | `#status` gives the count, the ticket explains |
| Failed year | Message with a "Coba lagi" button |
| Birthday not reached yet | Ticket says when to come back |
| Closest date or leap-year shift | Note inside the ticket |
| Invalid date | `aria-invalid`, message in `#status`, focus returns to the field |
| Broken shared link | Back to home with one message (`?galat=tautan`) |
| No WebGL or context lost | Card list (`no-3d`) |

- **Status text appears only when something is missing, failed or needs an action.** Never announce that everything loaded.
  Why: news that all is normal does not help the visitor.
  <!-- 2026-12-25: "hilangkan ngapain kasih tahu semua foto tersedia?", "kata kata disana terlalu banyak tolong sederhanakan saja" -->

## 9. Voice

- Indonesian uses "kamu" and "kami", relaxed and complete sentences. English is written as its own copy, not translated line by line.
- The product metaphor is a train ride: "perjalanan" / "ride".
- **The photo's place is always "jendela gerbong" / "carriage window"**, never "jendela" or "window" alone.
  Why: it means the window of the train, not any window.
  <!-- 2026-12-17: "jendela ini tuh nge refer ke jendela gerbong yak jnangan jendel jendela doang" -->
- Buttons name the result: "Lihat langitku", "Ganti tanggal", "Buka detail".
- APOD titles and excerpts are quoted as published, with their credit.
- **Dates always spell the month out, in sentences and labels alike ("16 Juni 1995", "14 March 2023").** Where the row is too narrow, the text wraps to a second line.
  Why: the full date reads complete.
  <!-- 2026-12-17: "16 Juni 1995 dong biar lengkap"; 2026-12-26: "penulisan tanggal ini kalau bisa full ya, tapi kalau tidak memungkinkan dilipat saja tidak masalah" -->

## 10. Known deviations

Existing raw values without a token. Do not add more; the next change that needs one creates its token.

| Value | Uses | Role |
|---|---|---|
| `rgb(255 207 110 / .1)` | 9 | Hover and focus wash |
| `rgb(7 10 21 / .65)` | 4 | Header control fill over the video |
| `rgb(4 6 14 / .85)` | 4 | Field fill |
| `#0A0C16` | 4 | Ink on `--accent` |
| `#FF8A8A` | 1 | Invalid field border |

- `--violet` is defined but unused; violet is written as `rgb(124 104 230 / …)`.
- `.btn:disabled` and `.nudge:disabled` dim with opacity. Both sit on panels that are at least 97% opaque.
- The landscape-phone limit is 500px in CSS and 520px in `train3d.ts`.
- The demo page dots are 28px, below `--hit`.
