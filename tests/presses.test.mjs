import assert from 'node:assert/strict';
import { animationsDone, button, engines, openPage, saved, savedGame, test } from './helpers.mjs';

// A press and the board redrawing under it (docs/review/DEEP-DIVE.md D1–D3): an extra tap on the mana strip, a Turn
// press that a redraw lands in the middle of, and a hold that a dialog opens over. Each press keeps acting on what the
// finger is on, or stops, but never acts on something that moved under it.

// Timers in web/js/logic/data.js: a strip keeps its buttons in place for stripHoldTime after its last tap, a Pass
// held for holdDelay steps back.
const stripHoldTime = 800;
const holdDelay = 500;

const tile = (page, number) => page.locator(`.player:nth-child(${number})`);
// The game as the page holds it, from its own module instance (web/js/state/state.js), saved or not.
const liveGame = page => page.evaluate(async () => (await import('/js/state/state.js')).game);
// Each tile's strip as it reads: 'R3 C1 clear', or '' with no strip.
const strips = page => page.locator('.mana-strip').evaluateAll(rows => rows.map(row => (row.hidden ? '' : [...row.children]
  .filter(item => !item.matches('.chip') && item.checkVisibility())
  .map(item => (item.matches('.strip-clear') ? 'clear' : `${item.dataset.colour}${item.textContent}`)).join(' '))));

// D1: P1 taps their blue (3) four times, one more than they have, at the same spot. Nothing slides under the finger: the
// fourth tap lands on a spent blue, not on the next colour, the eraser or the life total under the strip. The strip
// reflows once nobody has tapped it for a moment.
async function checkStripBurst(t, engine) {
  const cases = [
    { pool: [0, 3, 0, 0, 0, 0], after: '', what: 'an empty pool doesn’t uncover the life total' },
    { pool: [0, 3, 0, 2, 0, 0], after: 'R2 clear', what: 'the next colour doesn’t slide under the finger' },
    { pool: [2, 3, 0, 0, 0, 0], after: 'W2 clear', what: 'the eraser doesn’t slide under the finger' },
  ];
  for (const { pool, after, what } of cases) {
    const pools = [pool, ...Array(3).fill([0, 0, 0, 0, 0, 0])];
    const page = await openPage(t, engine, { clock: true, game: savedGame(4, { manaPool: true, pools }) });
    const blue = await tile(page, 1).locator('.strip-spend[data-colour="U"]').boundingBox();
    for (let tap = 0; tap < 4; tap++) await page.touchscreen.tap(blue.x + blue.width / 2, blue.y + blue.height / 2);
    const game = await saved(page);
    assert.deepEqual(game.pools[0], pool.map((amount, colour) => (colour === 1 ? 0 : amount)), `${what}: only blue is spent`);
    assert.equal(game.scores[0], 40, `${what}: no life is taken`);
    assert.deepEqual((await strips(page))[0], pool.map((amount, colour) => (colour === 1 ? 'U0' : amount ? `${'WUBRGC'[colour]}${amount}` : '')).filter(Boolean).concat('clear').join(' '),
      `${what}: the strip keeps its buttons in place while it's being tapped`);
    assert.equal(await tile(page, 1).locator('.strip-spend[data-colour="U"]').getAttribute('aria-disabled'), 'true', 'the spent colour says it can’t be spent');
    await page.clock.runFor(stripHoldTime - 1);
    assert.match((await strips(page))[0], /U0/, 'still in place just before the strip reflows');
    // Neither the strip's row nor the totals that make room for it move while it's being tapped.
    assert.deepEqual(await tile(page, 1).locator('.strip-spend[data-colour="U"]').boundingBox(), blue, `${what}: the spent colour hasn't moved`);
    await page.clock.runFor(1);
    assert.equal((await strips(page))[0], after, `${what}: the strip reflows once the taps stop`);
    // Taps resume as normal once it has reflowed.
    await page.touchscreen.tap(blue.x + blue.width / 2, blue.y + blue.height / 2);
    await page.close();
  }
}

// D1: a double tap on the eraser clears the pool once: the strip holds its place, so the second tap lands on the eraser
// again, which then does nothing. Undo in the centre puts the pool back, in one step.
async function checkEraserDoubleTap(t, engine) {
  const page = await openPage(t, engine, { clock: true, game: savedGame(4, { manaPool: true, pools: [[2, 0, 0, 0, 0, 0], ...Array(3).fill([0, 0, 0, 0, 0, 0])] }) });
  const eraser = await tile(page, 1).locator('.strip-clear').boundingBox();
  for (let tap = 0; tap < 2; tap++) await page.touchscreen.tap(eraser.x + eraser.width / 2, eraser.y + eraser.height / 2);
  assert.deepEqual((await saved(page)).pools[0], [0, 0, 0, 0, 0, 0], 'the pool stays cleared');
  assert.equal((await strips(page))[0], 'W0 clear', 'the strip holds its place');
  assert.equal((await saved(page)).history.steps.length, 1, 'one clear, one step');
  await page.clock.runFor(stripHoldTime);
  await page.locator('#undo-button').tap();
  assert.deepEqual((await saved(page)).pools[0], [2, 0, 0, 0, 0, 0], 'Undo puts the pool back');
}

// D2: P1 has the turn and clears their pool, so the strip holds its place for stripHoldTime. P1 presses Pass just before
// it ends and lifts just after: the strip going redraws P1's rows, and the turn still passes.
async function checkTurnSurvivesRedraw(t, engine) {
  const page = await openPage(t, engine, {
    clock: true,
    game: savedGame(4, { turns: 'turns', passButton: 'tile', turn: { first: 0, active: 0, round: 1 }, manaPool: true, pools: [[2, 0, 0, 0, 0, 0], ...Array(3).fill([0, 0, 0, 0, 0, 0])] }),
  });
  await tile(page, 1).locator('.strip-clear').tap();
  await page.clock.runFor(stripHoldTime - 50);
  const chip = tile(page, 1).locator('.pass-button.pass');
  const before = await chip.elementHandle();
  const box = await chip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.runFor(100);
  assert.equal((await strips(page))[0], '', 'the strip went during the press');
  assert.ok(await before.evaluate(node => node.isConnected), 'the Pass is the same element after the redraw');
  await page.mouse.up();
  assert.equal((await liveGame(page)).turn.active, 1, 'the turn passed to P2');
  await page.clock.runFor(holdDelay);
  assert.equal((await liveGame(page)).turn.active, 1, 'and nothing stepped it back');
}

// D3: a hold stops when a dialog opens over it. In counters mode, P1 holds their poison cell, which takes one away every
// 100ms; ✕ (here Android back) opens "Discard 1 change?" (the taps and the hold are one burst, one undo step), and the
// count stays at what the question says.
async function checkHoldUnderDialog(t, engine) {
  const page = await openPage(t, engine, { clock: true, game: savedGame(4, { counters: { poison: true } }) });
  await page.getByRole('button', { name: 'Counters', exact: true }).tap();
  const poison = tile(page, 1).locator('.counter-cell[data-kind="poison"]');
  for (let tap = 0; tap < 8; tap++) await poison.tap();
  const box = await poison.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.runFor(650);
  // The hold took away two: one at 500ms and one at 600ms.
  assert.equal(await poison.locator('b').textContent(), '6');
  await page.evaluate(() => window.closeOpenDialog());
  assert.equal(await page.locator('#discard-title').textContent(), 'Discard 1 change?');
  await page.clock.runFor(400);
  assert.equal(await poison.locator('b').textContent(), '6', 'the hold stops under the dialog');
  await page.mouse.up();
  assert.equal(await page.locator('#discard-title').textContent(), 'Discard 1 change?');

  // The same for a life hold when settings opens over it.
  await page.getByRole('button', { name: 'Discard', exact: true }).tap();
  const add = tile(page, 2).locator('.add');
  const plus = await add.boundingBox();
  await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
  await page.mouse.down();
  await page.clock.runFor(650);
  const held = (await liveGame(page)).scores[1];
  assert.equal(held, 42, 'two repeats, at 500ms and 600ms');
  await page.locator('#setup-button').evaluate(setup => setup.click());
  await page.clock.runFor(400);
  await page.mouse.up();
  assert.equal((await liveGame(page)).scores[1], 42, 'the hold stops when settings opens');
}

// ---- Keyboard focus through redraws (docs/review/ACCESSIBILITY.md M4) ------------------------------------------------

// Where focus is: 'P1 strip-clear', or the element's tag outside the tiles.
const focused = page => page.evaluate(() => {
  const node = /** @type {HTMLElement} */ (document.activeElement);
  const player = node.closest('.player');
  return player ? `P${[...player.parentElement.children].indexOf(player) + 1} ${node.classList[node.classList.length - 1]}` : node.id || node.tagName;
});

// A chip that stays through a redraw keeps focus. One that goes hands focus to a control nearby in the same tile: the
// next in its row, or another of the tile's badge controls, or its subtract button, never <body> or the pill.
async function checkFocusThroughRedraws(t, engine) {
  const page = await openPage(t, engine, {
    clock: true,
    game: savedGame(4, {
      turns: 'turns', passButton: 'tile', turn: { first: 1, active: 0, round: 1 }, counters: { initiative: true }, initiative: 0,
      manaPool: true, pools: [[2, 1, 0, 0, 0, 0], ...Array(3).fill([0, 0, 0, 0, 0, 0])],
    }),
  });
  // On this short tile a reminder covers the near row, but the Pass is in its own corner, clear of the reminder, so it
  // keeps focus through the reminder and after it.
  await tile(page, 1).locator('.pass-button.pass').focus();
  await page.evaluate(async () => (await import('/js/actions/reminders.js')).remind(0, 'initiative'));
  assert.equal(await tile(page, 1).getAttribute('data-reminder'), 'over');
  assert.equal(await focused(page), 'P1 pass', 'a reminder over the near row leaves the focused Pass');
  assert.ok(await tile(page, 1).evaluate((player) => {
    const [reminder, pass] = ['.reminder-chip', '.pass-button'].map(selector => player.querySelector(selector).getBoundingClientRect());
    return reminder.right <= pass.left + 0.5 || pass.right <= reminder.left + 0.5 || reminder.bottom <= pass.top + 0.5 || pass.bottom <= reminder.top + 0.5;
  }), 'the reminder keeps clear of the Pass');
  await page.clock.runFor(3000);
  assert.equal(await focused(page), 'P1 pass', 'and when the reminder ends');
  // The Pass keeps focus, as the same element, while another player's finger spends from the strip and redraws the
  // tile's rows.
  const chip = await tile(page, 1).locator('.pass-button.pass').elementHandle();
  await page.evaluate(() => document.querySelector('.player:nth-child(1) .strip-spend[data-colour="W"]')
    .dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 5, isPrimary: true, bubbles: true })));
  assert.deepEqual((await saved(page)).pools[0], [1, 1, 0, 0, 0, 0]);
  assert.ok(await chip.evaluate(node => node === document.activeElement), 'the Pass keeps focus through the redraw');

  // The eraser clears, and keeps focus while the strip holds its place; when the strip goes, focus moves to the next
  // control on the tile, the Pass.
  await tile(page, 1).locator('.strip-clear').focus();
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'P1 strip-clear');
  await page.clock.runFor(stripHoldTime);
  assert.equal(await focused(page), 'P1 pass', 'the strip going hands focus to the Pass');
}

// Spending the last mana from the keyboard: focus stays on the spent colour while the strip holds still, then moves to
// the tile's subtract button when the strip goes, not to the pill.
async function checkLastManaFocus(t, engine) {
  const page = await openPage(t, engine, { clock: true, game: savedGame(4, { manaPool: true, pools: [[0, 1, 0, 0, 0, 0], ...Array(3).fill([0, 0, 0, 0, 0, 0])] }) });
  await tile(page, 1).locator('.strip-spend[data-colour="U"]').focus();
  await page.keyboard.press('Enter');
  assert.deepEqual((await saved(page)).pools[0], [0, 0, 0, 0, 0, 0]);
  assert.equal(await focused(page), 'P1 strip-spend', 'focus stays on the spent colour while the strip holds still');
  await page.clock.runFor(stripHoldTime);
  assert.equal((await strips(page))[0], '');
  assert.equal(await focused(page), 'P1 subtract', 'the strip going hands focus to the tile, not the pill');
}

// B1 (docs/review/FINAL.md): the pill's Settings button opens settings on click, so the second tap of a double tap
// lands inside the page that just opened, on whatever control sits under the pill. A dialog ignores pointer input for
// its first moments (showDialog), so that tap changes nothing, while keys work at once. The guard is held while the
// test taps (its animation paused), so the check doesn't race the clock; at the sizes where a second tap changed a
// setting before: Rad, Turns or Identity's colour disc in Chromium, the player count or Style in WebKit.
async function checkDoubleTapOnSettings(t, engine) {
  for (const [width, height] of [[952, 427], [841, 701], [1366, 1024]]) {
    const view = `${width} × ${height}`;
    const page = await openPage(t, engine, { viewport: { width, height }, game: savedGame(4, { turns: 'rounds', passButton: 'tile', style: 'material' }) });
    const before = await saved(page);
    const box = await button(page, 'Settings').boundingBox();
    const centre = [box.x + box.width / 2, box.y + box.height / 2];
    await page.touchscreen.tap(...centre);
    await page.evaluate(() => document.querySelector('#settings').getAnimations().forEach(animation => animation.pause()));
    await page.touchscreen.tap(...centre);
    assert.deepEqual(await saved(page), before, `${view}: the second tap changes nothing`);
    assert.equal(await page.locator('#save-setup').textContent(), 'Done', `${view}: and starts no new game`);
    // Keys aren't held up.
    const awake = page.getByRole('switch', { name: 'Keep awake', exact: true });
    const wasAwake = await awake.isChecked();
    await awake.focus();
    await page.keyboard.press('Space');
    assert.equal(await awake.isChecked(), !wasAwake, `${view}: a key works at once`);
    // Once the guard ends, a tap works as ever.
    await page.evaluate(() => document.querySelector('#settings').getAnimations().forEach(animation => animation.finish()));
    await animationsDone(page.locator('#settings'));
    await page.locator('#settings label', { has: awake }).tap();
    assert.equal(await awake.isChecked(), wasAwake, `${view}: a tap works once the page has opened`);
    await page.close();
  }
}

// ---- Life presses count when the finger lifts (design/polish/LIFE-TARGETS-SPEC.md §3.4) ---------------------------

// Player 2's life, as the page holds it.
const life2 = async page => (await liveGame(page)).scores[1];
// A pointer event on a life button, as a finger sends it.
const send = (locator, type, pointerId, extra = {}) => locator.dispatchEvent(type, { button: 0, pointerId, isPrimary: pointerId === 1, pointerType: 'touch', bubbles: true, ...extra });

// A tap counts as the finger lifts, not as it lands. A press that slides 12px before its hold starts counts nothing,
// and one that moves less still counts. A hold counts at holdDelay, then every 100ms, and nothing on lift.
async function checkLifeOnLift(t, engine) {
  const page = await openPage(t, engine, { clock: true });
  const add = tile(page, 2).locator('.add');
  const box = await add.boundingBox();
  const centre = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.down();
  await page.clock.runFor(100);
  assert.equal(await life2(page), 40, 'nothing counts while the finger is down');
  assert.equal(await add.getAttribute('data-pressed'), '', 'but the button looks pressed');
  await page.mouse.up();
  assert.equal(await life2(page), 41, 'the tap counts as the finger lifts');
  await page.clock.runFor(900);

  // 12px before the hold starts: no tap. 8px: still a tap.
  for (const [distance, counts] of [[12, 0], [8, 1]]) {
    const before = await life2(page);
    await page.mouse.move(centre.x, centre.y);
    await page.mouse.down();
    await page.mouse.move(centre.x, centre.y - distance);
    assert.equal(await add.getAttribute('data-pressed'), counts ? '' : null, `${distance}px: ${counts ? 'still pressed' : 'no longer pressed'}`);
    await page.mouse.up();
    await page.clock.runFor(900);
    assert.equal(await life2(page) - before, counts, `a ${distance}px slide ${counts ? 'still taps' : 'counts nothing'}`);
  }

  // A hold: nothing before holdDelay, one then, one every 100ms, and nothing when it lifts.
  const before = await life2(page);
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.down();
  await page.clock.runFor(holdDelay - 1);
  assert.equal(await life2(page), before, 'nothing before the hold starts');
  await page.clock.runFor(1);
  assert.equal(await life2(page), before + 1, 'the hold counts as it starts');
  await page.clock.runFor(300);
  assert.equal(await life2(page), before + 4, 'then every 100ms');
  // Once the hold has started, sliding doesn't stop it; only leaving the tile does.
  await page.mouse.move(centre.x, centre.y - 30);
  await page.clock.runFor(100);
  assert.equal(await life2(page), before + 5, 'a slide during the hold keeps it going');
  await page.mouse.up();
  await page.clock.runFor(900);
  assert.equal(await life2(page), before + 5, 'nothing on lift');
}

// A second finger on a button finishes the first press, counting it if it was a tap, then counts itself as it lifts;
// the first finger's lift adds nothing more. A touch the system cancels counts nothing, and neither does one whose
// pointer capture is lost. A stuck press (no pointerup) that a new touch finishes after it became a hold adds nothing.
async function checkLifeFingers(t, engine) {
  const page = await openPage(t, engine, { clock: true });
  const add = tile(page, 2).locator('.add');
  await send(add, 'pointerdown', 1);
  await page.clock.runFor(60);
  await send(add, 'pointerdown', 2);
  assert.equal(await life2(page), 41, 'the second finger counts the first press');
  await send(add, 'pointerup', 1);
  assert.equal(await life2(page), 41, 'the first finger lifting adds nothing more');
  await page.clock.runFor(60);
  await send(add, 'pointerup', 2);
  assert.equal(await life2(page), 42, 'the second finger counts as it lifts');
  await page.clock.runFor(900);

  for (const type of ['pointercancel', 'lostpointercapture']) {
    await send(add, 'pointerdown', 3);
    await page.clock.runFor(60);
    await send(add, type, 3);
    assert.equal(await add.getAttribute('data-pressed'), null, `${type}: the button no longer looks pressed`);
    await page.clock.runFor(900);
    assert.equal(await life2(page), 42, `${type}: counts nothing, and doesn't go on to hold`);
  }

  await send(add, 'pointerdown', 4);
  await page.clock.runFor(holdDelay + 100);
  assert.equal(await life2(page), 44, 'a stuck press holds');
  await send(add, 'pointerdown', 5);
  await send(add, 'pointerup', 5);
  assert.equal(await life2(page), 45, 'the next touch finishes it, adding only its own tap');
}

// Keyboards and assistive technology activate a life button with one click, with no pointer events before it (a
// screen reader's double tap on Android, Switch Control, Voice Control): each counts exactly once.
async function checkLifeClicks(t, engine) {
  const page = await openPage(t, engine, { clock: true });
  const add = tile(page, 2).locator('.add');
  await add.focus();
  await page.keyboard.press('Enter');
  assert.equal(await life2(page), 41, 'Enter');
  await page.keyboard.press('Space');
  assert.equal(await life2(page), 42, 'Space');
  await add.dispatchEvent('click');
  assert.equal(await life2(page), 43, 'an assistive click');
  // A finger's tap and the click that follows it count once.
  await page.clock.runFor(900);
  await add.tap();
  assert.equal(await life2(page), 44, 'a tap and its click');
}

for (const [name, engine] of Object.entries(engines)) {
  test(`${name}: a double tap on Settings changes nothing in the page it opens`, t => checkDoubleTapOnSettings(t, engine));
  test(`${name}: an extra tap on the mana strip spends nothing else and takes no life`, t => checkStripBurst(t, engine));
  test(`${name}: a double tap on the eraser clears once, and Undo puts it back`, t => checkEraserDoubleTap(t, engine));
  test(`${name}: a Turn press survives its row redrawing`, t => checkTurnSurvivesRedraw(t, engine));
  test(`${name}: a hold stops when a dialog opens over it`, t => checkHoldUnderDialog(t, engine));
  test(`${name}: keyboard focus stays on chips that survive a redraw, and moves nearby from ones that go`, t => checkFocusThroughRedraws(t, engine));
  test(`${name}: spending the last mana from the keyboard keeps focus on the tile`, t => checkLastManaFocus(t, engine));
  test(`${name}: a life tap counts as the finger lifts, a slide cancels it, and a hold counts from half a second`, t => checkLifeOnLift(t, engine));
  test(`${name}: a second finger finishes a life press, and a cancelled one counts nothing`, t => checkLifeFingers(t, engine));
  test(`${name}: a keyboard or assistive click on a life button counts once`, t => checkLifeClicks(t, engine));
}
