import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { animationsDone, button, hold, openPage, savedGame, scores, seedGame, test, token } from './helpers.mjs';

// A life tap counts when the finger lifts; a hold counts nothing until 500ms, then one every 100ms, and nothing on
// lift (bindCounter in web/js/ui/press.js, design/polish/LIFE-TARGETS-SPEC.md §3.4). The page's clock is paused, so a
// hold of a given length gives an exact count.
const repeats = ms => (ms < 500 ? 0 : Math.floor((ms - 500) / 100) + 1);

// Chromium is the only engine Playwright can drive with several simultaneous touches.
test('chromium: several players can tap and hold their totals at the same time', async (t) => {
  const page = await openPage(t, chromium, { viewport: { width: 852, height: 393 }, orientation: 90, clock: true });
  const cdp = await page.context().newCDPSession(page);
  const fingers = new Map();
  async function touch(type) {
    const touchPoints = [...fingers].map(([id, point]) => ({ id, ...point }));
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : touchPoints });
  }
  async function center(name) {
    const box = await button(page, name).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  async function touchAt(id, point) {
    fingers.set(id, point);
    await touch('touchStart');
  }
  const press = async (id, name) => touchAt(id, await center(name));
  async function lift(id) {
    fingers.delete(id);
    await touch(fingers.size ? 'touchMove' : 'touchEnd');
  }
  async function liftAll() {
    fingers.clear();
    await touch('touchEnd');
  }
  const wait = ms => page.clock.runFor(ms);
  const changes = async (before) => (await scores(page)).map((score, i) => score - before[i]);
  const announced = () => page.locator('#announcer').textContent();

  // Three players hold buttons together. Each total keeps changing in its own direction, by one per repeat and nothing
  // on lifting: Player 1 holds for 1280ms, Player 2 for 1240ms and Player 3 for 1200ms.
  let before = await scores(page);
  const quiet = await announced();
  await press(1, 'Subtract one life from Player 1');
  await wait(40);
  await press(2, 'Add one life to Player 2');
  await wait(40);
  await press(3, 'Subtract one life from Player 3');
  await wait(1200);
  await liftAll();
  assert.deepEqual(await changes(before), [-repeats(1280), repeats(1240), -repeats(1200), 0], 'three simultaneous holds all repeat');
  // Screen readers hear nothing while the totals move.
  assert.equal(await announced(), quiet, 'nothing is announced during the holds');
  await wait(200);

  // Three players tap together. Each tap counts as its finger lifts, exactly once.
  before = await scores(page);
  await press(1, 'Add one life to Player 1');
  await press(2, 'Subtract one life from Player 2');
  await press(3, 'Add one life to Player 3');
  assert.deepEqual(await changes(before), [0, 0, 0, 0], 'nothing counts while the fingers are down');
  await wait(60);
  await lift(2);
  await lift(1);
  await lift(3);
  await wait(200);
  assert.deepEqual(await changes(before), [1, -1, 1, 0], 'three simultaneous taps count once each');

  // Two fingers on the same button: the second finishes the first press, which counts as the tap it was, and then
  // counts itself when it lifts. Fast alternating taps aren't dropped. (CDP can't say which finger a partial lift
  // releases, so tests/presses.test.mjs checks the order.)
  before = await scores(page);
  await press(1, 'Add one life to Player 2');
  await wait(60);
  await press(2, 'Add one life to Player 2');
  assert.deepEqual(await changes(before), [0, 1, 0, 0], 'the second finger counts the first press');
  await liftAll();
  assert.deepEqual(await changes(before), [0, 2, 0, 0], 'and counts itself as it lifts');
  await wait(800);

  // A touch the system cancels (Android cancels touches when several fingers land at once) counts nothing.
  before = await scores(page);
  await press(1, 'Subtract one life from Player 4');
  await touch('touchCancel');
  fingers.clear();
  await wait(800);
  assert.deepEqual(await changes(before), [0, 0, 0, 0], 'a cancelled touch counts nothing, and doesn\'t hold');

  // A finger that slides 12px before its hold starts counts nothing; a firm tap that moves a little still counts.
  before = await scores(page);
  const plus4 = await center('Add one life to Player 4').then(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  await touchAt(1, plus4);
  fingers.set(1, { x: plus4.x + 12, y: plus4.y });
  await touch('touchMove');
  assert.equal(await page.locator('.controls button[data-pressed]').count(), 0, 'the slide unpresses the button');
  await liftAll();
  await touchAt(1, plus4);
  fingers.set(1, { x: plus4.x + 6, y: plus4.y });
  await touch('touchMove');
  await liftAll();
  await wait(800);
  assert.deepEqual(await changes(before), [0, 0, 0, 1], 'a 12px slide counts nothing; a 6px one counts');

  // Every held button shows that it is pressed, not just the first finger's.
  await press(1, 'Subtract one life from Player 1');
  await press(4, 'Add one life to Player 4');
  assert.equal(await page.locator('.controls button[data-pressed]').count(), 2, 'both held buttons look pressed');
  await liftAll();
  assert.equal(await page.locator('.controls button[data-pressed]').count(), 0, 'no button looks pressed after lifting');
  await wait(600);

  // A tap during another player's hold still counts once.
  before = await scores(page);
  await press(1, 'Subtract one life from Player 1');
  await wait(700);
  await press(4, 'Add one life to Player 4');
  await wait(60);
  await lift(4);
  await wait(300);
  await lift(1);
  await wait(200);
  assert.deepEqual(await changes(before), [-repeats(1060), 0, 0, 1], 'the hold kept repeating, and the tap during it counted once');

  // Only the discs count, with a 4px ring round them: not beside them, not the total, not the tile's corners.
  const minus = await center('Subtract one life from Player 2');
  const plus = await center('Add one life to Player 2');
  const radius = (await button(page, 'Add one life to Player 2').boundingBox()).width / 2;
  const length = Math.hypot(minus.x - plus.x, minus.y - plus.y);
  const beyond = (from, away, distance) => ({
    x: from.x + (from.x - away.x) / length * distance,
    y: from.y + (from.y - away.y) / length * distance,
  });
  const middle = { x: (minus.x + plus.x) / 2, y: (minus.y + plus.y) / 2 };
  const tile2 = await page.locator('.player:nth-child(2)').boundingBox();
  // The corners away from the centre pill.
  const pill = await page.locator('#board-controls').boundingBox();
  const corners = [[8, 8], [tile2.width - 8, 8], [8, tile2.height - 8], [tile2.width - 8, tile2.height - 8]].map(([x, y]) => ({ x: tile2.x + x, y: tile2.y + y }))
    .filter(({ x, y }) => x < pill.x - 20 || x > pill.x + pill.width + 20 || y < pill.y - 20 || y > pill.y + pill.height + 20);
  before = await scores(page);
  for (const point of [beyond(minus, plus, radius + 8), beyond(plus, minus, radius + 8), middle, ...corners]) {
    await touchAt(1, point);
    await liftAll();
  }
  await wait(200);
  assert.deepEqual(await changes(before), [0, 0, 0, 0], 'beside a disc, the total and the corners change nothing');
  await touchAt(1, beyond(minus, plus, radius + 2));
  await liftAll();
  await touchAt(1, beyond(plus, minus, radius + 2));
  await liftAll();
  await touchAt(1, beyond(plus, minus, radius + 2));
  await liftAll();
  assert.deepEqual(await changes(before), [0, 1, 0, 0], 'a tap on a disc\'s ring counts');

  // A hold stops when the finger slides off the tile.
  before = await scores(page);
  await press(1, 'Add one life to Player 1');
  await wait(700);
  fingers.set(1, { x: 5, y: 380 });
  await touch('touchMove');
  const afterSlide = await changes(before);
  await wait(500);
  await liftAll();
  assert.deepEqual(afterSlide, [repeats(700), 0, 0, 0], 'the hold repeated before sliding off');
  assert.deepEqual(await changes(before), afterSlide, 'the hold stopped once the finger left the tile');

  // If Android loses a finger's pointerup, the next touch on that button finishes the old press, which counts as the
  // tap it was, and then counts its own tap.
  before = await scores(page);
  await page.locator('.player:nth-child(3) .add').evaluate(add => {
    add.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 999, isPrimary: false, bubbles: true }));
  });
  await press(1, 'Add one life to Player 3');
  await liftAll();
  await wait(800);
  assert.deepEqual(await changes(before), [0, 0, 2, 0], 'the stuck press counted once, then the new tap counted');

  // A single tap, a mouse click, and the keyboard each count exactly once.
  await wait(800);
  const settled = await announced();
  before = await scores(page);
  await button(page, 'Add one life to Player 2').tap();
  await button(page, 'Add one life to Player 2').click();
  await button(page, 'Add one life to Player 2').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await wait(200);
  assert.deepEqual(await changes(before), [0, 4, 0, 0], 'tap, click, Enter and Space');

  // Screen readers hear the settled totals once, 700ms after the last change, not every step of a hold.
  await wait(400);
  assert.equal(await announced(), settled, 'nothing is announced before the totals settle');
  await wait(100);
  assert.equal(await announced(), `Player 2, Sky, ${(await scores(page))[1]} life`);

  // Pinch and double-tap zoom are off across the board.
  assert.equal(await page.locator('.app').evaluate(element => getComputedStyle(element).touchAction), 'none');
});

test('chromium: a life total at 0 or below turns red', async (t) => {
  const page = await openPage(t, chromium, { game: { startingLife: 1, scores: [1, 1, 1, 1] } });
  const red = await token(page, '--life-out');
  const score = page.locator('.player:nth-child(1) .score');
  const color = () => score.evaluate(output => getComputedStyle(output).color);
  const normal = await color();
  assert.notEqual(normal, red, 'a total above 0 is not red');
  const subtract = button(page, 'Subtract one life from Player 1');
  const add = button(page, 'Add one life to Player 1');
  await subtract.click();
  assert.equal(await score.evaluate(output => output.value), '0');
  assert.equal(await color(), red, 'zero is red');
  await subtract.click();
  assert.equal(await score.evaluate(output => output.value), '−1');
  assert.equal(await color(), red, 'below zero is red');
  await add.click();
  await add.click();
  assert.equal(await color(), normal, 'back above zero is the usual colour');
  assert.equal(await page.locator('.score[data-out]').count(), 0, 'no other total is red');
});

// The life buttons are filled discs beside the total (design/polish/LIFE-TARGETS-SPEC.md §3.1), --control-size across:
// 74px on the target phone, 44px at 568 × 320 with 6 players and 123px on an iPad. Only a disc and the 4px ring round it
// count; the total, the badge chips and the rest of the tile don't. At rest a disc is the counter cells' quiet fill with
// the glyph in the seat colour; pressed, it lights toward the seat colour and the glyph turns the text colour, only
// while the press can still count.
async function checkDisc(t, engine) {
  const page = await openPage(t, engine, { clock: true, game: savedGame(4, { counters: { poison: true }, poison: [1, 2, 3, 4] }) });
  // A colour token as a tile resolves it, from its own palette.
  const tileToken = (locator, name) => locator.evaluate((node, name) => {
    const probe = document.createElement('i');
    probe.hidden = true;
    probe.style.color = `var(${name})`;
    node.parentElement.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, name);
  const look = locator => locator.evaluate((disc) => {
    const style = getComputedStyle(disc);
    const touch = getComputedStyle(disc, '::after');
    return {
      size: `${disc.offsetWidth}×${disc.offsetHeight}`, touch: `${touch.width}×${touch.height}`, radius: style.borderRadius, touchRadius: touch.borderRadius,
      fill: style.backgroundColor, glyph: style.color, edge: style.boxShadow, type: parseFloat(style.fontSize) / disc.offsetWidth,
    };
  });
  const add = button(page, 'Add one life to Player 3');
  const rest = await look(add);
  assert.equal(rest.size, '74×74', 'a 74px disc on the target phone');
  assert.equal(rest.touch, '82px×82px', 'with a 4px ring round it');
  assert.equal(rest.radius, '50%');
  assert.equal(rest.touchRadius, '50%');
  assert.equal(rest.fill, await tileToken(add, '--cell-fill'), 'filled like the counter cells');
  assert.equal(rest.glyph, await tileToken(add, '--seat'), 'the glyph in the seat colour');
  assert.equal(rest.edge, 'none', 'no edge in Material');
  assert.ok(Math.abs(rest.type - 0.44) < 0.01, `the glyph is 0.44 of the disc (${rest.type})`);

  await add.dispatchEvent('pointerdown', { button: 0, pointerId: 7, isPrimary: true });
  const pressed = await look(add);
  assert.equal(pressed.fill, await tileToken(add, '--cell-pressed'), 'pressed, it lights toward the seat colour');
  assert.equal(pressed.glyph, await token(page, '--text'), 'and the glyph turns the text colour');
  await add.dispatchEvent('pointerup', { button: 0, pointerId: 7, isPrimary: true });
  assert.equal((await look(add)).fill, rest.fill, 'it goes back when the finger lifts');

  // − sits on the reader's left of the total and + on the right, each --control-gap from it.
  const sides = await page.locator('.player:nth-child(4) .controls').evaluate((controls) => {
    const [minus, score, plus] = ['.subtract', '.score', '.add'].map(selector => controls.querySelector(selector));
    const gap = parseFloat(getComputedStyle(controls).columnGap);
    return { gap, before: score.offsetLeft - (minus.offsetLeft + minus.offsetWidth), after: plus.offsetLeft - (score.offsetLeft + score.offsetWidth) };
  });
  assert.ok(sides.before >= sides.gap - 0.5 && sides.after >= sides.gap - 0.5, `the discs keep their gap from the total (${JSON.stringify(sides)})`);

  // Taps on the total, on a poison chip and in the tile's outer corners change nothing.
  const before = await scores(page);
  const tile = await page.locator('.player:nth-child(3)').boundingBox();
  const pill = await page.locator('#board-controls').boundingBox();
  const centre = box => [box.x + box.width / 2, box.y + box.height / 2];
  const points = [
    centre(await page.locator('.player:nth-child(3) .score').boundingBox()),
    centre(await page.locator('.player:nth-child(3) .chip[data-kind="poison"]').boundingBox()),
    ...[[6, 6], [tile.width - 6, 6], [6, tile.height - 6], [tile.width - 6, tile.height - 6]].map(([x, y]) => [tile.x + x, tile.y + y])
      .filter(([x, y]) => x < pill.x - 20 || x > pill.x + pill.width + 20 || y < pill.y - 20 || y > pill.y + pill.height + 20),
  ];
  for (const [x, y] of points) {
    await page.touchscreen.tap(x, y);
    await page.clock.runFor(900);
  }
  assert.deepEqual(await scores(page), before, 'only the discs change life');

  // At the smallest board the discs are still 44px, and 123px on an iPad.
  for (const [width, height, count, size] of [[568, 320, 6, 44], [1366, 1024, 4, 123]]) {
    await page.setViewportSize({ width, height });
    await seedGame(page, savedGame(count));
    const discs = await page.locator('.controls button').evaluateAll(nodes => [...new Set(nodes.map(node => `${node.offsetWidth}×${node.offsetHeight}`))]);
    assert.deepEqual(discs, [`${size}×${size}`], `${width} × ${height}: ${size}px discs`);
  }
}

test('chromium: the life buttons are discs by the total, and only they count', t => checkDisc(t, chromium));
test('webkit: the life buttons are discs by the total, and only they count', t => checkDisc(t, webkit));

// Glass gives the discs the glass edge and top highlight, and presses them to 96% on its spring. Where the player asks
// for less transparency the edge is solid, and with more contrast it's Glass's 2px outline.
async function checkGlassDisc(t, engine) {
  const page = await openPage(t, engine, { style: 'glass' });
  const add = button(page, 'Add one life to Player 2');
  const edge = () => add.evaluate(disc => getComputedStyle(disc).boxShadow);
  const glass = await edge();
  assert.match(glass, /inset.*inset/, `the glass edge and highlight (${glass})`);
  await add.dispatchEvent('pointerdown', { button: 0, pointerId: 7, isPrimary: true });
  await animationsDone(add);
  assert.equal(await add.evaluate(disc => getComputedStyle(disc).transform), 'matrix(0.96, 0, 0, 0.96, 0, 0)', 'pressed to 96%');
  await add.dispatchEvent('pointercancel', { button: 0, pointerId: 7, isPrimary: true });
  await page.evaluate(() => window.setReduceTransparency(true));
  const border = await token(page, '--border');
  assert.equal((await edge()).replace(/\s*inset/, ''), `${border} 0px 0px 0px 1px`, 'reduced transparency: a solid edge');
  await page.evaluate(() => window.setReduceTransparency(false));
  await page.emulateMedia({ contrast: 'more' });
  assert.equal((await edge()).replace(/\s*inset/, ''), `${await token(page, '--control-border')} 0px 0px 0px 2px`, 'more contrast: the 2px outline');
}

test('chromium: Glass discs take the glass edge, and a solid one with less transparency or more contrast', t => checkGlassDisc(t, chromium));
test('webkit: Glass discs take the glass edge, and a solid one with less transparency or more contrast', t => checkGlassDisc(t, webkit));

// A player who is out says so (design/polish/FINAL-REVIEW.md #11): an "Out" tag under the total, a label that says why,
// and dimmed badges, except the lethal chip that put them out.
async function checkOut(t, engine) {
  const page = await openPage(t, engine, {
    game: {
      startingLife: 40, scores: [-3, 27, 40, 40], counters: { commander: true, poison: true }, poison: [0, 10, 0, 2], casts: [0, 1, 0, 0],
      commanderDamage: [[0, 0, 0, 0], [0, 0, 0, 0], [21, 0, 0, 0], [0, 0, 0, 0]],
    },
  });
  const state = await page.locator('.player').evaluateAll(players => players.map((player) => {
    const score = player.querySelector('.score');
    const tag = player.querySelector('.out-tag');
    const shown = tag.checkVisibility() && tag.offsetWidth > 0;
    // Under the total in the tile's own frame (the top row's tiles are turned), and centred on it.
    const middle = node => node.offsetLeft + node.offsetWidth / 2;
    return {
      label: score.getAttribute('aria-label'),
      tag: shown ? tag.textContent : '',
      under: !shown || (tag.offsetTop > score.offsetTop + score.offsetHeight / 2 && Math.abs(middle(tag) - middle(score)) < 2),
      dimmed: [...player.querySelectorAll('.badges .chip:not(.sword)')].filter(chip => chip.offsetWidth).map(chip => `${chip.dataset.kind ?? 'damage'} ${Number(getComputedStyle(chip).opacity) < 1 ? 'dim' : 'full'}`),
    };
  }));
  assert.deepEqual(state, [
    { label: '-3 life, out', tag: 'Out', under: true, dimmed: [] },
    { label: '27 life, out on poison', tag: 'Out', under: true, dimmed: ['poison full', 'casts dim'] },
    { label: '40 life, out on commander damage', tag: 'Out', under: true, dimmed: ['damage full'] },
    { label: '40 life', tag: '', under: true, dimmed: ['poison full'] },
  ]);
  // Back above 0, Player 1 is in again.
  for (let step = 0; step < 4; step++) await button(page, 'Add one life to Player 1').click();
  assert.equal(await page.locator('.player:nth-child(1) .score').getAttribute('aria-label'), '1 life');
  assert.equal(await page.locator('.player:nth-child(1) .out-tag').isVisible(), false);
}

test('chromium: a player who is out says so under the total and in its label', t => checkOut(t, chromium));
test('webkit: a player who is out says so under the total and in its label', t => checkOut(t, webkit));

// A life hold goes on when the finger drifts off the disc, stops when it leaves the tile, and lifting the finger there
// adds nothing: the click that follows a press is skipped however the press ended.
async function checkHoldLeavesTile(t, engine) {
  const page = await openPage(t, engine, { clock: true });
  const life = async () => (await scores(page))[3];
  const box = await button(page, 'Add one life to Player 4').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.runFor(600);
  assert.equal(await life(), 40 + repeats(600), 'the hold repeats');
  // Drifting off the disc but not off the tile, the hold goes on.
  await page.mouse.move(box.x + box.width / 2, box.y - 20, { steps: 4 });
  await page.clock.runFor(200);
  assert.equal(await life(), 40 + repeats(800), 'the hold goes on off the disc');
  const elsewhere = await page.locator('.player:nth-child(1)').boundingBox();
  await page.mouse.move(elsewhere.x + elsewhere.width / 2, elsewhere.y + elsewhere.height / 2);
  const left = await life();
  // Long enough after the press began that the shared 800ms window has run out.
  await page.clock.runFor(900);
  assert.equal(await life(), left, 'the hold stops once the finger leaves the tile');
  await page.mouse.up();
  await page.clock.runFor(100);
  assert.equal(await life(), left, 'lifting off the tile adds nothing');
}

test('chromium: a life hold stops when the finger leaves the tile and adds nothing on release', t => checkHoldLeavesTile(t, chromium));
test('webkit: a life hold stops when the finger leaves the tile and adds nothing on release', t => checkHoldLeavesTile(t, webkit));

// A press of a known length counts exactly: under 500ms it's a tap, one when it lifts; from 500ms it's a hold, one then
// and one every 100ms after, and nothing when it lifts. A slower or faster repeat changes the count.
async function checkHoldRate(t, engine) {
  const page = await openPage(t, engine, { clock: true });
  const add = button(page, 'Add one life to Player 2');
  for (const ms of [400, 499, 500, 1200]) {
    const before = (await scores(page))[1];
    await hold(page, add, ms);
    assert.equal((await scores(page))[1] - before, ms < 500 ? 1 : repeats(ms), `a ${ms}ms press`);
    await page.clock.runFor(1000);
  }
}

test('chromium: a life press under half a second is a tap, and a hold counts at half a second, then every 100ms', t => checkHoldRate(t, chromium));
test('webkit: a life press under half a second is a tap, and a hold counts at half a second, then every 100ms', t => checkHoldRate(t, webkit));

// The Pass in the active tile's near-right corner (design/polish/PASS-SPEC.md), Start on every tile before the first
// turn and the first player's flag in Rounds never touch the + disc beside the total, drawn or as touch areas, at every
// size the design sweep checks (design/polish/final-review.mjs), at 2–6 players, on a busy board with mana floating.
async function checkPassClearOfDisc(t, engine) {
  const page = await openPage(t, engine, { viewport: { width: 952, height: 427 } });
  const turnStates = {
    pass: { turns: 'turns', passButton: 'tile', turn: { first: 0, active: 0, round: 3 } },
    start: { turns: 'turns', passButton: 'tile', turn: { first: null, active: null, round: 1 } },
    round: { turns: 'rounds', passButton: 'tile', turn: { first: 0, active: null, round: 3 } },
  };
  const problems = [];
  const shown = new Set();
  for (const [width, height] of [[952, 427], [852, 393], [640, 360], [568, 320], [375, 667], [320, 568], [841, 701], [1366, 1024]]) {
    await page.setViewportSize({ width, height });
    for (const count of [2, 3, 4, 5, 6]) {
      for (const [state, turns] of Object.entries(turnStates)) {
        const zero = Array(count).fill(0);
        await seedGame(page, savedGame(count, {
          ...turns, counters: { commander: true, poison: true, energy: true }, poison: zero.map(() => 3), energy: zero.map(() => 5),
          commanderDamage: zero.map((_, d) => zero.map((__, a) => (a === d ? 0 : 4))), manaPool: true, pools: zero.map(() => [0, 2, 0, 3, 0, 0]),
        }));
        const found = await page.locator('.player').evaluateAll(players => players.flatMap((player, index) => {
          const pass = player.querySelector('.pass-button');
          const add = player.querySelector('.controls .add');
          if (!pass?.checkVisibility() || !pass.offsetWidth || !add?.offsetWidth) return [];
          const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
          // A touch area: the element's box grown on every side to its ::after (conservative for the Pass's corner one).
          const touch = (node) => {
            const box = node.getBoundingClientRect();
            const after = getComputedStyle(node, '::after');
            const grow = Math.max(0, (parseFloat(after.width) - node.offsetWidth) / 2, (parseFloat(after.height) - node.offsetHeight) / 2);
            return { left: box.left - grow, right: box.right + grow, top: box.top - grow, bottom: box.bottom + grow };
          };
          const kind = [...pass.classList].find(name => name !== 'pass-button');
          const out = [];
          if (overlaps(pass.getBoundingClientRect(), add.getBoundingClientRect())) out.push(`P${index + 1}: the ${kind} covers the + disc`);
          if (overlaps(touch(pass), touch(add))) out.push(`P${index + 1}: the ${kind}'s touch area meets the + disc's`);
          return [{ kind, out }];
        }));
        for (const { kind, out } of found) {
          shown.add(kind);
          problems.push(...out.map(line => `${width} × ${height}, ${count} players, ${state}: ${line}`));
        }
      }
    }
  }
  assert.deepEqual([...shown].sort(), ['pass', 'round', 'start'], 'the Pass, Start and the flag each showed');
  assert.deepEqual(problems, [], 'no Pass, Start or flag meets the + disc');
}

test('chromium: the Pass, Start and the round flag never meet the + disc', { timeout: 300000 }, t => checkPassClearOfDisc(t, chromium));
test('webkit: the Pass, Start and the round flag never meet the + disc', { timeout: 300000 }, t => checkPassClearOfDisc(t, webkit));
