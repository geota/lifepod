# A "Pass" button that stays in one place: design spec

**As built:**

- **alpha.22** shipped option A (§3, §7): the Pass in the active tile's near-right corner.
- **30 November 2026, configurable.** The owner made it a setting, Settings → Track → **Pass button**, shown while Turns isn't Off:
  - **Shared**, the default: option A's tile button is off in every state (Pass, Start and Rounds' "⚑ round"). The pill's round button is the Pass, as §1 describes it: it shows the round, a tap passes, a hold steps back, and with nobody's turn it asks who goes first. No tile has `data-pass`, so no row keeps `--pass-room` and the board fits as it did before the Pass. The first player keeps the small flag chip in their near row, in Rounds as well as Turn by turn, and the active tile still lifts.
  - **On each tile**: option A, unchanged.
  - It's saved as `game.passButton` (`'shared' | 'tile'`), a setting rather than a board field, so changing it is no undo step and a new game keeps it. An unknown value loads as `'shared'`. SPEC.md §8 has the details.

**Status:** proposal, 29 November 2026, against main `4e5ca70`. These were mock-ups only, and nothing in `web/` changed with the proposal.

- The mocks are drawn on the real app by `design-pass/tools/render.mjs` in the session's scratchpad. It uses Playwright with `bypassCSP` over the page `scripts/serve.mjs` serves, as `final-review.mjs` does. The mock Pass is a real button wired to the app's own `stepTurn`, `stepBack` and `startTurn` through `bindStep`. So the tap, hold and pressed frames are the app's behaviour, not drawings, and the badge rows are fitted by the app's own `fit.js`.
- The review page is `design-pass/index.html` in the same scratchpad, with the images in `img/`. The fit sweep is in `tools/sweep.json`: every reserve at 952 × 427, 852 × 393, 640 × 360, 568 × 320 and 1366 × 1024, 2 to 6 players, on a typical, an everything-on and a mana-floating board.
- The life halves are untouched. The Pass covers no more of a half than today's turn chip does (the same 64 × 44 minimum), so the life-target redesign that is going on in parallel is unaffected.

**The owner's words:**

> "passing turn button should just say "Pass" (prefixed with the turn symbol). This should always be in a single spot for each player, right now it sorta moves when different counters are on the board. And mock out what a shared pass button would look like instead. It could take one of each tile's corner if that helps to keep pos static."

## 1. Today

- **The turn symbol is Mana's untap glyph, `\e61b`** (`manaIcon('untap')`, SPEC.md §8).
- **Turn by turn:** the active tile's near row *leads* with a chip, "[untap] Turn 12" (`turnItems` in `render/badges.js`).
  - The row is centred (`.badges { justify-content: center }`), so the chip's position depends on how wide the rest of the row is: the identity chip, every counter that's set, the crown and the castle.
  - On the stress boards the chip is just the first chip of a wrapped row.
  - Auto-drop step 1 shortens it to "T12" (`.turn-word` hides and `.turn-round::before` adds "T").
- **Start:** with nobody's turn yet, every player who is still in gets "[untap] Start" in the same place.
- **Rounds:** the first player's row leads with "⚑ 4", which steps the round.
- **Tap passes:** `bindStep` takes the pointer-up as a tap.
- **Hold steps back:** a hold of 500ms (`holdDelay`) steps back one turn. It works on the chip and on the pill's round button, and it is a step of its own that Undo can take back (SPEC.md §8, MANA-UNDO-SPEC §6). Keyboards get the hidden `#round-back`.
- **The pill already has a shared pass.** The round button in the pill's centre does what the chip does: "Round 4, Player 1's turn. Pass the turn". Anyone can tap it, and a hold steps back.
- **Hit areas:** the chip's hit area is a 64 × 44 `::after`, centred on the chip, wherever the row puts it.

## 2. The options at a glance

| | **A. Per-player Pass in a fixed corner** (recommended) | B. Shared Pass in the pill | C. Shared disc at the board's centre |
|---|---|---|---|
| Where | The active tile's near-right corner (the player's right), outside the badge flow | The pill's round button becomes a "[untap] Pass" capsule | A 62px disc (83px on the iPad) over the pill's middle, overhanging the tiles |
| Moves? | Never within a tile. It goes from tile to tile with the turn, always to the same corner | Never | Never |
| Faces | Its player, since it's inside the tile face | Turns to face the active player | Turns to face the active player |
| Says "Pass" | At every size and every drop level | In words where the pill has room for two buttons; at 568 × 320 with 2 players, a 48px disc with "Pass" at 10.5px | Yes, with "Round 12" under it |
| Cost to the board | Only the holder's near row keeps room for it. That matches today's fit everywhere but the busiest 5- and 6-player board at 568 × 320 with mana floating (12.5px to 9.75px) | One more button's width in the pill; a third pill form | Covers the middle tiles' commander damage at 6 players and the pill's neighbouring buttons with 2 players; needs new clearances |
| Round number | Stays in the pill, printed twice as now | One copy, on a tag, facing the active player only | One copy, facing the active player only |
| Build | About a day | About 1.5 days | About 2 days |

**The "roaming corner" shared button the brief lists is A with non-active tiles hidden.** That is one Pass that travels seat to seat, always in the same corner of the tile whose turn it is. So the real choice is between a Pass in the active player's own tile (A) and a Pass in the middle of the table (B or C).

## 3. Option A: a per-player Pass in a fixed corner (recommended)

*Mocks: `fixed-*` (one tile with four badge loads, today against A), `p-*`, `glass-p-*`.*

### 3.1 What it is

- **One button, "[untap] Pass",** in the tile's **near-right corner** from its player's view. It sits on the near row's line (`bottom: max(8 × grow, --clear-near)`), 3px in from the side (`--clear-end` where the pill reaches past it).
- It is **not in the badge row.**
  - Nothing in the row can move it, and auto-drop never touches it. The word "Pass" stays at every drop level, where "Turn" goes at step 1 today.
  - Its type is the near row's **full** size (`--near-full-size` or `--near-row-size`), not `--near-badge-size`. So a busy row shrinking its type doesn't shrink the Pass.
- **Sizes, measured:**

  | Board | Visible | Hit area |
  |---|---|---|
  | 952 × 427, 4 players | 76 × 27 | 82 × 44 |
  | 6 players, and 568 × 320 | 61 × 21 | 67 × 44 |
  | iPad, 4 players | 115 × 42 | 121 × 66 |

  The hit area is anchored to the corner, so it runs to the tile's near edge and side. On the 4- and 6-player boards the outer tiles' near corners are the screen's corners.
- **Look:** today's active chip, a `--seat` fill with `--button` ink and a heavy weight. The tile's 14% lift and 3px ring still mark whose turn it is.

### 3.2 The rest of the near row

- **Only the tile that shows a Pass (or Start, or the Rounds flag) keeps room for it.** That's `--pass-room`, the "Start" chip's width plus the row's gap: 85px at 952 × 427 with 4 players, and 69px at 12.5px type.
- **The row stays centred under the total while it fits.** The Pass side gets a margin of `--pass-room`, and a shrinkable spacer of the same width on the other side (`::before`, `flex: 0 1 var(--pass-room)`) keeps the chips centred until the row needs the room. Then the chips slide away from the Pass instead of under it.
- `rowFits` already measures `row.clientWidth`, which the margin shrinks, and the spacer is a pseudo-element, so `chipsWidth` ignores it. The auto-drop steps, their order and the hysteresis are unchanged.
- **The cost, measured against today** (sweep.json, 75 boards):

  | Reserve | Boards that fit differently from today |
  |---|---|
  | **Holder's tile only** (recommended) | 2 of 75. Both are 568 × 320 at 5 and 6 players, everything on with mana floating: 12.5px down to 9.75px, still two lines. Everywhere else, today's chip already took about this much of the holder's row. |
  | Every tile, all the time | 40 of 75 take a further drop step or smaller type. Worst: 568 × 320 at 5 or 6 players, everything on, goes to 9px on three lines (today: 12.5px on two). |
  | Both sides of every tile (symmetric) | 52 of 75, and up to seven lines at 568 × 320. Rejected. |

- **What still moves:** as the turn passes, the old holder's row gives the room back and the new holder's row takes it. A row narrower than the tile less two `--pass-room` doesn't move at all, because it stays centred. A busier row slides by up to `--pass-room`. That's no more movement than today, where the chip itself leaves one row and joins another. The Pass is the part the owner asked to keep still, and it doesn't move.
- **The mana strip** keeps its own row above the near row, so it never meets the Pass. If the near row is empty, the strip comes down to the near row's line and takes the same margin (`.mana-strip:has(+ .badges.near[hidden])`).
- **Turn reminders:** a reminder that takes the near edge on a short tile (`data-reminder="over"`) keeps clear of the Pass. `placeReminders` measures it with the room taken, so it drops its label ("draw a card") rather than run under the button (`p-stress-6p-reminder`).

### 3.3 States

| State | What shows | Mock |
|---|---|---|
| The active player, at rest | "[untap] Pass" in their corner | `p-target-4p-typical`, `p-target-4p-typical-p1` |
| Non-active players | Nothing: the corner is empty. A dim placeholder was tried (`alt-ghost`); nothing shifts either way, so it only adds noise and reads as a disabled button. | `alt-ghost` |
| Every badge on | The row slides left, clear; the Pass doesn't move | `p-target-4p-everything`, `p-target-6p-everything`, `p-stress-6p-everything`, `fixed-*` |
| Mana strip | The strip keeps its row above; the Pass stays on the near row's line | `p-target-4p-floating` |
| Counters mode, commander damage mode | Hidden with the badge rows (`.board[data-mode] .near-edge` already hides). Turns don't step mid-edit today either: the pill swaps the round for Undo · ✓ · ✕. | `p-target-4p-counters`, `p-target-4p-damage` |
| Turn by turn, nobody's turn yet | "[untap] Start" in the same corner of every tile whose player is still in (outlined, as today) | `p-target-4p-start` |
| Rounds | The first player's flag, "⚑ 4", in the same corner. It steps the round and doesn't pass a turn, so it keeps the flag and the round, not "Pass" (Q5). No tile lifts. In Turn by turn the first player's small flag stays in the row as today. | `p-target-4p-rounds`, `p-target-4p-rounds-next` |
| A player who is out | If it's still their turn, their Pass shows at full strength (it is already excluded from the out-dimming, `tile.css:291`), and its name skips anyone out. Once they've passed, they never get a Pass or Start again. | `p-target-4p-out-active`, `p-target-4p-out` |
| Pressed | Today's press fill, `--cell-pressed` with `--text` ink | `p-target-4p-pressed` |
| Held 0.5s | **Kept as today:** steps back one turn, so the Pass goes to the previous player in play order. It's a step of its own, so Undo can take it back. No new visual; the hold isn't advertised, as today. | `p-target-4p-held` |
| Tapped | Next player in play order, skipping anyone who is out; the Pass is in the same corner of their tile | `p-target-4p-tapped` |
| Glass | Tile chips are identical in both styles; only the pill differs | `glass-p-target-4p-everything`, `glass-p-stress-6p-everything` |

### 3.4 Accessibility

- **Name:** "Pass the turn to Player 4", for the next player as `turnForward` finds them, skipping anyone who is out. It starts with the visible word (WCAG 2.5.3), so "tap Pass" works by voice.
- **Other names:** Start keeps "Start Player 3's turn". The Rounds flag keeps "Round 4. Next round".
- **Announcement:** a pass still announces "Player 4's turn, round 5" through `showTurn`.
- **Focus:** after a keyboard pass, focus follows the turn to the new holder's Pass. `restoreFocus` looks for `.pass-button.pass` instead of `.active-chip`.
- **Order:** the button sits in the tile face after the near edge in the markup, so it comes after the tile's badge controls in the Tab order.
- **Keyboard step-back:** `#round-back` is unchanged.

### 3.5 Alternatives inside A

- **Near-left corner** (`alt-start-corner`). This is where today's chip leads the row. It works the same, sits over the − half, and puts the action at the start of the reading line. The right reads as "done, pass", is a right thumb's corner, and is where a primary floating action usually sits.
- **A corner tab** (`alt-tab`, `alt-tab-stress-6p`). It is flush to the corner, with its full 44px drawn and only the inner corner rounded: "taking a corner of the tile" literally.
  - It's bolder, and its target is honest.
  - It's heavy on a 159px-tall 6-player tile at 568 × 320, and it covers the active ring's corner.
  - A good fallback if the chip reads too small at the table.
- **A reserved slot at the start of a start-aligned row** was rejected without a mock. The near row would stop being centred under the total, unlike the far row, and the identity chip and counters would shift with the slot's width.

## 4. Option B: the pill's round button becomes Pass (shared)

*Mocks: `s-pill-*`, `glass-s-pill-target-4p`.*

- **Where it fits:** where the pill has room for one more button (`pillFit` with the count plus one), the round button becomes a capsule two buttons long. It reads "[untap] Pass" in the active player's seat colour, with the round on a small tag. It turns to face the active player (0° or 180°, ±90° on the upright 2-player pill) in `--motion`.
- **Where it doesn't:** the 2-player pill at 568 × 320 uses 288 of 312px, and the 3-player pill there is already at 44px. There it stays a 48px disc: the untap symbol over "Pass" at 10.5px.
- **Reach:** everyone can reach the centre of a phone, and of an iPad lying in the middle of the table.
- **Costs:**
  - A third pill form (buttons, Track, and now a capsule or a disc). `restPillButtons`, `widestPill`, `pillFit` and `tests/track.test.mjs` would all have to count it.
  - The round loses today's card-index print: one copy faces the active player and reads upside down to the other side.
  - "Pass" at 10.5px on the small pill is small.
  - Undo still leads the pill and the capsule sits between the modes and the tools, near the centre as PILL-CENTER-SPEC asks. In modes the pill swaps to Undo · ✓ · ✕, as today.
- **Verdict:** the pill already passes the turn, and the new part (the word) costs the pill its fit and the round's two-sided print. Better kept as the quiet shared fallback it is today.

## 5. Option C: a disc at the board's centre (shared)

*Mocks: `s-disc-*`, `glass-s-disc-target-4p`.*

- **What it is:** a seat-coloured disc 1.3 times a pill button (62px on phones, 83px on the iPad), over the pill's middle, ringed in the pill's fill. It reads "[untap] / Pass / Round 12" and faces the active player.
- **At 4 players** it really does "take a corner of each tile": the four inner corners meet under it.
- **Reach:** the best of the three. It is at the centre and large.
- **Costs:**
  - **At 6 players** (952 × 427 and 568 × 320) the middle column's far rows sit straight under the pill, and the disc covers their commander damage. Those tiles' `--far-offset` would grow by about 8px, which costs their totals size.
  - **With 2 players** the disc overhangs Track and the magnifier on the upright pill. The pill would need a gap either side, and that costs `pillFit` room where it is tightest.
  - The round is one copy, facing the active player.
  - A disc that grows out of the pill is new in the app's language. The pill is one row, the same height throughout.
- **Verdict:** a striking moment for the table, but it fights the 6- and 2-player layouts that PILL-SPEC and the far-row clearances were tuned for.

## 6. The recommendation

**A: a per-player "[untap] Pass" in the active player's near-right corner, hidden on the other tiles.** Only the holder's near row keeps room for it, centred while it fits and sliding away when it doesn't.

- **Keep the pill's round button exactly as it is.** It is already the shared Pass that anyone can tap, with the round printed for both sides and the hold to step back.
- Together that gives the owner both things asked for: a Pass that never moves on any tile, and a shared one in the middle.
- Seen as "a shared button", A is the roaming corner. It travels with the turn and always lands in the same corner of the tile it's on.

## 7. Build changes (option A)

1. **`render/badges.js`**
   - `turnItems` stops returning the turn, start and round chips. The Turn by turn first-player flag stays in the row.
   - A new `syncPass(index)` keeps one `button.pass-button` in each `.player-face`, after `.near-edge`, keyed by state: `pass`, `start`, `round` or none.
     - Contents: `manaIcon('untap')` with "Pass" or "Start", or the flag and the round.
     - `bindStep(button, stepTurn, stepBack, turnNow)`. Start uses `bindTap` and `startTurn`, as now.
     - The `aria-label` follows §3.4.
     - `renderBadges` calls it. The tile's `data-pass` attribute says whether it shows.
   - `restoreFocus`: `lost.turn` targets `.pass-button.pass`, and `badgeFocus` treats `.pass-button` as a turn control.
2. **`css/badges.css`**
   - Add `.pass-button` (position, full-size type, seat fill, press, focus ring, the 64 × 44 minimum `::after` anchored to the corner).
   - Add the holder's reserve: `.player[data-pass] .badges.near` gets `margin-right: var(--pass-room)` and the `::before` spacer, with the same rule for the strip and `.reminders`.
   - Hide it in modes with the rows.
   - Remove `.turn-word`, `.turn-round`, the "T" rule and the drop-step tightening.
   - Rename the out-dimming exclusion from `.turn-chip` to `.pass-button`.
3. **`layout/fit.js`**
   - `measureBadgeRoom` writes `--pass-room` on `#board`: the "Start" button's width plus the row gap, once per layout and Badge size.
   - `scoreRoom` adds `.pass-button` to the near boxes, so a total never runs into it on a tile whose near row is empty.
   - `placeReminders` measures with the reserve taken.
4. **Copy and docs**
   - SPEC.md §8: the Pass, its corner and its name.
   - §3.2 step 1 loses "Turn", and the worst-case table drops "and Turn".
   - §2: the near row no longer holds the turn chips.
   - GUIDE.md ¶55 and ¶79.
   - `final-review.mjs`: its `.turn-chip` group becomes `.pass-button`, with the Pass added to the overlap pairs against the near row, the strip and the reminders.
5. **Tests**
   - The `.turn-chip`, `.active-chip`, `.start-chip` and `.round-chip` selectors in turns, presses, accessibility, monarch, mana, treasure, autodrop, undo and badge-size (about 50 references) move to `.pass-button` and its states.
   - New in `tests/turns.test.mjs`:
     - the Pass's box is the same, within 0.5px, across the four badge loads at every sweep size, in both styles;
     - it never overlaps a near-row chip, the strip, a reminder, the total or a glyph;
     - its hit area is at least 64 × 44;
     - its name names the next player still in.
   - The full suites run once before review.

**Estimate:** about a day. Half a day for the code, half for the tests and docs. Option B is about 1.5 days (a third pill form and its fit tests). Option C is about 2 days (the disc, its clearances in `measureBoard` and the far-offset for the middle tiles).

## 8. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q1 | **Per-player corner (A), or one shared Pass in the pill (B) or at the board's centre (C)?** | A. It never moves, it's on your own tile, it says "Pass" at every size, and it costs the fit almost nothing. The pill's round button already passes the turn for anyone, so A plus today's pill gives both. |
| Q2 | **Which corner: your near-right or your near-left?** | Near-right: "done, pass" at the end of the line, under a right thumb, where a primary action usually sits. |
| Q3 | **A chip in the corner, or a flush corner tab with its whole 44px target drawn?** | The chip: it matches the badge chips and stays light on short 6-player tiles. Keep the tab in mind if the chip reads too small at the table. |
| Q4 | **Non-active players: nothing in the corner, or a dim placeholder?** | Nothing. The layout doesn't shift either way, and a placeholder reads as a disabled button. |
| Q5 | **Rounds: keep "⚑ 4" (the round) in the same corner, or "⚑ Next round"?** | "⚑ 4". It steps the round rather than passing a turn, the flag marks who went first, and "Next round" is twice as wide on the smallest tiles. |
| Q6 | **The round number leaves the tile** (today "Turn 12" carries it) and stays only in the pill. Fine? | Yes. The pill prints it twice for both sides, and the tile's lift already says whose turn it is. |
| Q7 | **Should only the holder's row make room for the Pass, or every row all the time?** | Only the holder's. It matches today's fit on 73 of 75 boards, where every row costs a drop step or smaller type on 40. A light row doesn't move either way; only a busy row on the holder's tile slides. |
| Q8 | **Keep the hold (0.5s) to step back one turn on the Pass and on the pill?** | Keep it, unchanged and unadvertised. Undo takes back a pass too, and the hold is documented in the guide. |
| Q9 | **Keep the pill's round button passing the turn?** | Yes, unchanged. It's the shared Pass anyone can reach, and the reason C and B aren't needed. |
| Q10 | **"Pass" next to the monarch and initiative's "Pass it on" chip:** a clash? | Keep both. They look different (the untap symbol on a seat-coloured fill against a crown or castle with an arrow, outlined), and "Pass it on" shows only for an out holder, who never has the turn. |
