# Life targets: touch closer to − and +

**Status:** design only, 29 November 2026, against main `4e5ca70`. Nothing is built.

- The mock-ups are drawn on the real app: Playwright with `bypassCSP`, over the page `scripts/serve.mjs` serves, with each option injected as CSS (and, for D, a few inert elements). The review page is `design-life/index.html` in the session's scratchpad, with its images in `design-life/img/` and the tools that drew them in `design-life/tools/`. Each figure below names its image there.
- **Touch maps are measured, not drawn.** `tools/core.mjs` hit-tests every tile every 2px with `document.elementFromPoint` and counts a point as live when it lands in `.subtract` or `.add`. So the maps include rotation, the pill's clearance and the chips that are real buttons. Target sizes come from the page (`tools/dims.mjs`).
- The pass/turn chip is left as it is in every frame.

**The owner's words:**

> "The life buttons are too large/sensitive, lets mock out what having to touch close/to the actual +- element would look like."

## 1. Today

*Mocks: `today-*`, `today-*-map`, `accidents-today`.*

- **Where a touch counts.** Each button's `::after` covers its half of the face (`css/tile.css`: `.controls .subtract::after { left: 0; right: 50% }`). The badge rows are `pointer-events: none`, so a tap on a poison or commander damage chip lands on the half beneath it. So does a tap on the total. Only the chips that are buttons (turn chip, strip, Pass it on, reminders, toasts) are outside the halves.
- **When it counts.** `bindCounter` (`ui/press.js`) counts on `pointerdown`. Commit `4944c5b` made that choice so a drifting finger or an Android multi-finger cancel can't drop a tap. After `500ms` a hold repeats ±1 every `100ms` until the finger lifts or leaves the tile. `changeLife` ignores how long the press was held, so **there is no ±10 hold**: a hold is ±1 ten times a second. Quick taps merge into one Undo step (`step: { key: 'life:i' }`, MANA-UNDO-SPEC §6.2a), and the second tap of a burst shows the running delta.
- **What goes wrong.** A resting finger counts once, then repeats ten times a second. Each of these changes life: a thumb on the case edge, a sleeve reaching across, a tap meant for a chip, a tap on the total, and the heel of a hand (`accidents-today`, touches 1–7).

| Board | Live share of the tile | Of that: on a chip (±6px) | on the total | within 12px of the edge |
|---|---|---|---|---|
| 952 × 427, 4 players | 93% | 11% | 9% | 13% |
| 952 × 427, 6 players | 93% | 11% | 13% | 16% |
| 568 × 320, 2 players (sideways seats) | 88% | 7% | 6% | 12% |
| 568 × 320, 6 players (stress) | 85% | 22% | 16% | 21% |
| iPad 1366 × 1024, 4 players | 97% | 6% | 14% | 7% |

## 2. The recommendation: A + C

1. **A: round − and + buttons beside the total.** Filled discs in the counter cells' `--cell-fill`, `--control-size` across (74px on the target phone, 44px at 568 × 320 with 6 players, 123px on the iPad), with a 4px invisible slop ring. Only the disc counts, and the rest of the face is inert.
2. **C: a tap counts when the finger lifts.** A press that moves 12px before the hold starts counts nothing. A hold still counts at `500ms`, then every `100ms`, and keeps going while the finger stays on the tile.
3. **Palm-sized contacts:** not in the first build. Probe contact sizes on both platforms first (§4.3).

A removes 83–92% of today's live area. None of what's left is on a chip or the total, and only on the stress board does a disc come within 12px of the case edge. Of the seven stray touches in `accidents-*`, A ignores six. C catches the seventh, a finger that lands on a disc and slides off.

## 3. The options, measured

*Mocks: `<option>-<size>` (at rest) and `<option>-<size>-map` (touch map) for every option and board.*

| Board | Today | **A. Buttons by the total** | B1. Discs round today's glyphs | B2. Band through the glyph row | D. Halves with dead zones |
|---|---|---|---|---|---|
| 952 × 427, 4 players | 93% · half 238 × 213 | **11% (−88%)** · 74 disc | 14% (−85%) · 92 disc | 23% (−75%) · 172 × 92 band | 40% (−57%) · ≥ 110 across |
| 952 × 427, 6 players | 93% · half 158 × 213 | **10% (−89%)** · 57 disc | 14% (−85%) · 76 disc | 14% (−85%) · 98 × 76 band | 39% (−58%) · ≥ 96 across |
| 568 × 320, 2 players | 88% · half 160 × 283 | **8% (−91%)** · 58 disc | 11% (−88%) · 77 disc | 15% (−83%) · 112 × 77 band | 51% (−42%) · ≥ 110 across |
| **568 × 320, 6 players** | 85% · half 94 × 159 | **15% (−83%) · 44 disc (52 with slop)** | 17% (−80%) · 56 disc | 16% (−81%) · 52 × 56 band | 24% (−72%) · ≥ 48 across |
| iPad 1366 × 1024, 4 players | 97% · half 341 × 511 | **8% (−92%)** · 123 disc | 12% (−87%) · 164 disc | 12% (−88%) · 199 × 164 band | 53% (−45%) · ≥ 208 across |

Percentages are the live share of the tile, with the share of today's live area each option removes in brackets. Every option keeps 44px at the stress size. A three-digit total at 568 × 320 shrinks every total as today, and A's discs stay 44px (`digits-*`).

### 3.1 A. Buttons by the total (recommended)

*Mocks: `A-*`, `Aring-*`, `press-A-*`, `press-Aring-*`, `ipad-A-glass`, `turned-A`, `digits-A`, `burst-A-*`, `mode-A-*`.*

- **Shape and place.** Each disc is a circle `--control-size` across (`clamp(44px, 18u, 74 × grow)`), in the grid cell beside the total (`justify-self: end` for −, `start` for +), `--control-gap` from the digits. The total's size formula already keeps `2 × control + 2 × gap` for the controls, so **no total changes size**. The glyph is the seat colour at 0.44 of the disc.
- **Touch.** The disc plus a 4px ring (`::after { inset: -4px; border-radius: 50% }`), so the stress board's 44px disc takes 52px. Nothing else on the face changes life.
- **At rest and pressed.** At rest it's `--cell-fill`, with no border. Pressed, it fills with `--cell-pressed` (the seat at 26%, as the turn and strip chips press) and the glyph turns `--text`. The whole-half wash is gone.
- **Material and Glass.** Material: flat tonal disc, full size when pressed. Glass: the glass edge and top highlight (`inset 0 1px 0 #ffffff22, inset 0 0 0 1px #ffffff1f`), pressing to 96% on its spring (`--press-scale`, `--ease-press`). These go into one new token, `--life-edge`, so no component rule branches on the style.
- **Outlined alternative** (`Aring-*`): no fill and a 1.5px ring in the seat colour at 45%. It's quieter and closer to today's chrome-free look (SPEC §1). I recommend filled (Q2).
- **Seats.** The discs sit inside the rotated face, so − is on the reader's left on every edge (`turned-A`: sideways, sideways, upright, upside-down; 4% of that board is live, against 93% today). The layout is mirror-symmetric, so left- and right-handed players reach the same way. On a sideways seat of a 4-player board, the + disc comes within a few px of the tile's far edge (652px² of live area within 12px).
- **Hold.** Unchanged in timing. Only where a press starts is stricter: a hold that drifts off the disc keeps repeating until the finger leaves the tile (Q7).
- **The running delta.** It still goes above the total first, and in the mocks it fits there on the target phone and the iPad (`burst-A-target-4`). Today's fallback, beside the total, is now the disc (`burst-A-stress-6`: today's `delta.js` puts +3 and −2 on the discs). **Proposed:** the fallback becomes the **shoulder of the button that made it**: a gain on the +, a loss on the −, at the disc's top outer edge, or its bottom outer edge where a row is in the way (`burst-A-stress-6-shoulder`). The last resort stays as it is.
- **Board modes.** Every mode already hides `.controls` (`css/modes.css`), so commander damage, counters, mana, identity, colours and "Who goes first?" don't change (`mode-A-counters`, `-damage`, `-mana`). Rotate seat puts its badge beside the total, where the + disc was (`mode-A-rotate`). The life discs share the counter cells' look, and their glyph (− or +, not an icon over a count) tells them apart.
- **Mana strip.** The strip sits in the near edge and never overlaps a disc on any measured board. The closest gap is under 6px, at 568 × 320 with 6 players. The strip guard (`stripTapped`: life ignores touches for 800ms after a strip tap, MANA-SPEC-v2 §1.3) stays, though it should almost never fire.
- **The pill and the turn chip:** untouched.

### 3.2 B1. Discs round today's glyphs

*Mocks: `B1-*`, `press-B1-*`, `a11y-B1`.*

- The glyphs stay 5u in from each side. The target is a faint solid disc twice the glyph (`max(56px, 2em)`), drawn in `--button` at 45% over the panel, and only the disc counts.
- It removes nearly as much as A (80–88%), but the targets sit at the tile's sides, where hands hold the phone. The heel of a hand (touch 6) lands on one. At 568 × 320 with 6 players, 11% of its live area is within 12px of the edge.
- Hold, modes, accessibility and the strip work as in A. The running delta's current fallback, beside the total, still works, because the discs stay out at the sides.

### 3.3 B2. A band through the glyph row

*Mocks: `B2-*`, `press-B2-*`, `a11y-B2`.*

- Each half keeps its width, from the tile's side to the total, but only a band twice the glyph's height around the glyph row counts. A faint band shows it, rounded toward the total, and it lights in the seat colour when pressed.
- It's the most forgiving across (172px on the target phone) and strict up and down, so chips and the total are inert. But it runs to the case edge: 23% of its live area at the stress size is within 12px of the edge, so a thumb at the side still hits it.
- On sideways seats the band sits across the tile's short axis, so it's small (`turned-B2`).

### 3.4 C. Today's look, safer input

*Mock: `c-timeline`.*

| Press | Today | C |
|---|---|---|
| A tap | +1 as the finger lands | The pressed state lights as the finger lands; +1 as it lifts |
| Moves 12px before 500ms | +1 already counted | Nothing; the pressed state fades |
| A hold | +1 at once, then at 500, 600, 700ms… | +1 at 500, 600, 700ms… (one fewer), nothing on lift |
| Drifts during a hold | Repeats until it leaves the tile | The same |
| A second finger on the same button | Ends the first press | Finishes the first press: it counts as a tap if it was one, then starts its own |
| The system cancels the touch (`pointercancel`) | Already counted | Nothing, as the turn chip does (`bindStep`) |
| Palm-sized contact | Counts | Ignored, once probed (§4.3) |
| Keyboard, screen-reader double-tap, Switch Control, Voice Control | One `click` | The same `click` path, so exactly one |

- **On its own** C keeps 85–97% of the tile live and doesn't stop a resting finger, because a still finger is a hold. It works best with A.
- **The trade-off.** Commit `4944c5b` counted on landing so a tap couldn't be lost. Under C, a cancelled touch is lost. But the presser sees a lost tap at once, on the disc and the total, while a wrong change on someone else's tile goes unnoticed. The second-finger rule above keeps fast alternating taps from dropping counts. **Check on an Android phone with three players tapping at once before shipping** (Q3).
- **Consistency.** Counter cells and map seats already count when a press ends (`bindSeat`), and the one-press buttons moved to lift for WCAG 2.5.2 (ACCESSIBILITY.md M3). C brings life in line with them. The 12px slide threshold is a little above the usual platform tap slop (about 8dp on Android, 10pt on iOS), so a firm tap doesn't cancel itself.

### 3.5 D. Today's halves with dead zones

*Mocks: `D-*`, `press-D-*`, `a11y-D`.*

- It keeps today's look and halves, but the total, each badge row and the strip (with 6px round them, out to the tile edge) and a 10px rim round every tile become inert.
- It fixes taps meant for chips or the total and a thumb on the edge. But 40–53% of the tile stays live (24% at the stress size), and the inert parts are invisible: a player can't tell why a tap did nothing.

## 4. Accessibility

*Mocks: `a11y-*` (dashed: each button's own box, which VoiceOver, TalkBack and Switch Control focus; tint: where a touch counts).*

### 4.1 Screen readers, Switch Control and Voice Control

- Today the focus frame is the glyph box while the touch area is the whole half. **With A they're the same disc.** B1 also matches; B2's frame is the band's box; D's is as today.
- The labels ("Subtract one life from Player 3", "Add one life to Player 3") and the `click` handler that keyboards and assistive technology use don't change, so a screen-reader double-tap, a Switch Control select and Voice Control's "Tap Add one life to Player 3" each count exactly once.
- Check on devices: VoiceOver's double-tap on iOS sends a synthesized touch at the element's centre. Under C it must pass as a tap (no movement, normal contact size).

### 4.2 Size and contrast

- A's smallest disc is 44px (52px with slop) at 568 × 320 with 6 players: the spec's floor (SPEC §3.2), with no less margin than today's other controls. It's 57–58px at 6 and 2 players, 74px on the target phone and 123px on the iPad.
- The glyph is the seat colour on a fill darker than the panel. The seat colour has 7.35:1 or more on every panel (TILES.md), so the glyph keeps at least that.

### 4.3 Palm-sized contacts (deferred)

`PointerEvent.width` and `height` give the contact size. Android's WebView reports it; I couldn't confirm what iOS WKWebView reports. Before adding a filter, add a hidden probe to the debug build that logs contact sizes for fingertips, thumbs and palms on a Pixel and an iPhone. Then set the threshold at roughly twice a measured fingertip, and leave the filter off on any platform that reports no size. A already moves the targets away from where palms land, so this is a refinement.

## 5. Accidents, touch by touch

*Mocks: `accidents-today`, `accidents-A`. Hit-tested on the target phone. A large contact counts if any part of it lands on a target.*

| Touch | Today | A | B1 | B2 | D | C adds |
|---|---|---|---|---|---|---|
| 1. Thumb resting on the case edge | counts, then repeats | ignored | ignored | ignored | ignored | nothing (a hold) |
| 2. Tap meant for the poison chip | counts | ignored | ignored | ignored | ignored | — |
| 3. Tap meant for a commander damage chip | counts | ignored | ignored | ignored | ignored | — |
| 4. Tap on the total | counts | ignored | ignored | ignored | ignored | — |
| 5. Sleeve or wrist reaching across | counts | ignored | ignored | ignored | at its edge | ignored if it slides |
| 6. Heel of a hand near the side | counts | ignored | **counts** | at its edge | counts | ignored once probed |
| 7. Lands on a target and slides off | counts | counts | counts | counts | counts | ignored |

## 6. Build changes (A + C)

1. **`css/tile.css`**
   - `.controls button`: `position: relative`, `width` and `height` set to `var(--control-size)`, `border-radius: 50%`, `background: var(--cell-fill)`, `box-shadow: var(--life-edge)`, and glyph `font-size: calc(var(--control-size) * .44)`. Drop the 5u margins; − gets `justify-self: end` and + gets `start`.
   - `::after`: `inset: -4px; border-radius: 50%`, with no half and no wash.
   - Pressed: `background: var(--cell-pressed); color: var(--text); transform: scale(var(--press-scale))`, on `--ease-press`.
   - `.rotate-badge`: `justify-self: start`, with no margin.
   - Update the comments that describe the halves.
2. **`css/tokens.css`**: `--life-edge: none` for Material; for Glass, the glass edge and highlight. Both fallbacks (reduced transparency, more contrast) take the solid edge.
3. **`ui/press.js` `bindCounter`**:
   - Count on `pointerup` when the press is a tap: not held, moved less than 12px, still current.
   - Start the hold at `holdDelay` (500ms), then repeat every 100ms as now.
   - Cancel without counting if the press moves 12px before the hold starts.
   - On a new `pointerdown`, finish the earlier press (counting it if it was a tap) instead of ending it.
   - `pointercancel` and `lostpointercapture` end the press without counting.
   - Keep the shared click-skip window, the tile-leave stop for holds and the strip guard.
   - Leave a `contactLimit` hook unused until the probe (§4.3).
4. **`layout/delta.js`**: the obstacle beside the total is the button's box, not its icon's width. The new fallback places the delta on the shoulder of the button that made it, at the top outer edge or the bottom where a row is in the way, before the existing last resort.
5. **Docs**:
   - SPEC.md §1 ("Life halves" becomes "Life buttons") and §3.2 ("both −/+ halves" becomes "both life buttons").
   - ARCHITECTURE.md's press paragraph and ACCESSIBILITY.md M3.
   - docs/GUIDE.md (lines 7 and 65: "anywhere on the left half", "counts as soon as your finger touches", and the delta "beside it").
   - README.md line 24, and `store/play/listing/full-description.txt`.
6. **Tests**:
   - `tests/counters.test.mjs`: rewrite "each half of a tile is a target" and the style B wash test as "only the disc counts; the total, the chips and the tile's corners don't", plus the disc's pressed look.
   - `tests/presses.test.mjs`, new cases: a tap counts on lift; a 12px slide counts nothing; a hold counts at 500ms then every 100ms, and nothing on lift; a second finger finishes the first press; `pointercancel` counts nothing; a keyboard or AT click counts once.
   - Delta placement on the stress board in `tests/history.test.mjs`.
   - Make sure `tileProblems` (`tests/helpers.mjs`) treats the discs as 44px targets, across the sizes suites in both styles.
   - `tests/design.test.mjs` snippets, where a design script taps a half away from its glyph.
7. **Device check:** three players tapping and holding at once on an Android phone, VoiceOver and TalkBack activation, and Glass on an iPhone.

**Estimate:** about 2.5 days.

| Part | Time |
|---|---|
| CSS and tokens | half a day |
| `bindCounter` and its tests | 1 day |
| `delta.js`, the other tests and docs | half a day |
| Device check | half a day |

B1 or D alone would be about a day each, since they leave `delta.js` and the press timing alone. C alone would be about 1.5 days.

## 7. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | Which shape: A (discs by the total), B1 (discs where the glyphs are now), B2 (bands) or D (today's halves with dead zones)? | **A.** It removes the most (83–92%) and keeps targets off the chips and the total. Except at 568 × 320 with 6 players, every disc is more than 12px from the case edge. Its discs match the counter cells. B1 puts targets where a resting hand sits; D keeps 40–53% live. |
| 2 | Filled discs or outlined rings? | **Filled.** The style says controls are filled, the counter cells are filled discs, and a filled disc reads from across the table. |
| 3 | Count a tap when the finger lifts (C)? | **Yes, with A.** A slide can cancel it, it meets WCAG 2.5.2, and it matches the cells and map seats. It costs about 0.1s before the count shows, and a system-cancelled touch counts nothing. Hold timing is unchanged. Test on Android with three players first. |
| 4 | Ignore palm-sized contacts? | **Not in the first build.** Probe contact sizes on a Pixel and an iPhone first. A already moves the targets away from palms. |
| 5 | Keep today's whole halves as a setting? | **No, not for now.** The smallest disc is 44px (52px with slop). Add it only if a player asks; it doubles the press tests. |
| 6 | Where does the running delta go on small tiles? | **On the shoulder of the button that made it**, wherever there's no room above the total. Above the total stays first. |
| 7 | Should a hold stop when the finger leaves the disc, or the tile? | **The tile, as today.** Only where a press starts gets stricter, so a long hold doesn't break off. |
| 8 | Add a faster hold (steps of 5 or 10)? | **No; it's a separate change.** Today a hold is ±1 ten times a second, and there's no ±10. |
