import assert from 'node:assert/strict';
import { button, engines, eventually, hold, openPage, reload, saved, savedGame, seedGame, test } from './helpers.mjs';

// Settings → Track → Pass button (design/polish/SPEC.md §8, PASS-SPEC.md's as-built note): Shared, the default, leaves
// the Pass to the pill's round button, with no Pass, Start or Rounds flag button on any tile and no row keeping room for
// one; On each tile adds alpha.22's corner Pass, which tests/turns.test.mjs covers.

const holdDelay = 500;
const tile = (page, number) => page.locator(`.player:nth-child(${number})`);
const mode = page => page.locator('#board').getAttribute('data-mode');
// The active tile's player number, or null.
const active = page => page.evaluate(() => {
  const index = [...document.querySelectorAll('.player')].findIndex(player => player.hasAttribute('data-active'));
  return index === -1 ? null : index + 1;
});
// What the tiles show of the Pass: how many tile Passes, which tiles keep room for one (data-pass), each near row's room
// on the Pass's side and its spacer, and which tiles show the first player's flag chip in their near row.
const passBoard = page => page.locator('.player').evaluateAll(players => ({
  buttons: players.reduce((count, player) => count + player.querySelectorAll('.pass-button').length, 0),
  reserved: players.filter(player => player.hasAttribute('data-pass')).map(player => player.dataset.pass),
  room: players.map((player) => {
    const row = player.querySelector('.badges.near');
    return [getComputedStyle(row).marginRight, getComputedStyle(row, '::before').content];
  }),
  flags: players.flatMap((player, index) => (player.querySelector('.badges.near > .flag-chip')?.checkVisibility() ? [index + 1] : [])),
}));
const noRoom = count => Array(count).fill(['0px', 'none']);
const passGroup = page => page.getByRole('group', { name: 'Pass button', exact: true });
const passChoice = (page, name) => page.locator('#pass-button-choices').getByRole('button', { name, exact: true });
const pressed = page => page.locator('#pass-button-choices button').evaluateAll(choices => choices.filter(choice => choice.getAttribute('aria-pressed') === 'true').map(choice => choice.textContent));
const openDialogs = page => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id));
// A busy near row on every tile, so the Pass's room would show if any row kept it.
const busy = { counters: { commander: true, poison: true, energy: true }, poison: [3, 3, 3, 3], energy: [5, 5, 5, 5], identities: ['WUBRG', 'UB', 'R', 'BG'] };

for (const [name, engine] of Object.entries(engines)) {
  // Turn by turn, Rounds and nobody's turn yet, from a save with no passButton (a save from before the setting).
  test(`${name}: the Pass button is Shared by default: no tile Pass or room, the flag in the near row, the pill passes`, async (t) => {
    const page = await openPage(t, engine, { clock: true, game: savedGame(4, { ...busy, turns: 'turns', turn: { first: 1, active: 1, round: 1 } }) });
    assert.equal(await page.evaluate(async () => (await import('/js/state/state.js')).game.passButton), 'shared', 'a save without the field loads as Shared');
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [2] }, 'Turn by turn: no tile Pass, no room kept, the flag chip on the first player');
    assert.equal(await active(page), 2, 'the active tile still lifts');
    const round = page.locator('#round-button');
    assert.equal(await round.getAttribute('aria-label'), "Round 1, Player 2's turn. Pass the turn");
    // Play order P1, P2, P4, P3: a tap on the pill passes, a hold steps back.
    await round.tap();
    assert.deepEqual([await active(page), (await saved(page)).turn], [4, { first: 1, active: 3, round: 1 }], 'a tap passes to P4');
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [2] }, 'and no Pass follows the turn');
    await hold(page, round, holdDelay);
    assert.deepEqual([await active(page), (await saved(page)).turn], [2, { first: 1, active: 1, round: 1 }], 'a hold steps back to P2');

    // Rounds: the flag chip leads the first player's near row, and the pill steps the round.
    await seedGame(page, savedGame(4, { ...busy, turns: 'rounds', turn: { first: 2, active: null, round: 4 } }));
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [3] }, 'Rounds: no flag button, the flag chip on the first player');
    assert.equal(await active(page), null, 'no tile lifts in Rounds');
    assert.equal(await round.getAttribute('aria-label'), 'Round 4. Next round');
    await round.tap();
    assert.equal((await saved(page)).turn.round, 5, 'a tap on the pill steps the round');
    await hold(page, round, holdDelay);
    assert.equal((await saved(page)).turn.round, 4, 'a hold steps it back');

    // Nobody's turn yet: no Start on any tile; the pill asks who goes first.
    await seedGame(page, savedGame(4, { ...busy, turns: 'turns', turn: { first: 0, active: null, round: 1 } }));
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [1] }, 'no Start on any tile');
    assert.equal(await round.getAttribute('aria-label'), 'Round 1. Choose who goes first');
    await round.tap();
    await eventually(() => mode(page), 'first', 'the pill asks who goes first');
    await tile(page, 3).locator('.first-go').tap();
    // The board comes back firstBeat (700ms) after the pick.
    await page.clock.runFor(700);
    await eventually(() => active(page), 3, 'P3 goes first and takes the turn');
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [3] }, 'still no tile Pass');
  });

  // Shown only while Turns isn't Off; each change redraws the board at once, behind settings, and makes no undo step.
  test(`${name}: switching the Pass button in settings redraws the board both ways and isn't an undo step`, async (t) => {
    const page = await openPage(t, engine, { game: savedGame(4, { ...busy, turns: 'off', turn: { first: 0, active: 0, round: 2 } }) });
    // A step to undo, so a setting that recorded one would show.
    await tile(page, 2).locator('.subtract').tap();
    await button(page, 'Settings').tap();
    const history = (await saved(page)).history;
    assert.equal(history.steps.length, 1, 'the life change is a step');
    assert.ok(await passGroup(page).isHidden(), 'hidden while Turns is Off');
    assert.ok(await page.locator('#pass-button-note').isHidden(), 'with its note');
    await page.locator('#turn-choices').getByRole('button', { name: 'Turn by turn', exact: true }).tap();
    assert.ok(await passGroup(page).isVisible(), 'shown once Turns is on');
    assert.deepEqual(await pressed(page), ['Shared'], 'Shared by default');
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [1] });

    await passChoice(page, 'On each tile').tap();
    assert.deepEqual(await pressed(page), ['On each tile']);
    assert.equal((await saved(page)).passButton, 'tile', 'saved at once');
    const tiled = await passBoard(page);
    assert.deepEqual([tiled.buttons, tiled.reserved], [1, ['pass']], 'the active tile has its Pass at once, and keeps room for it');
    assert.ok(await tile(page, 1).locator('.near-edge > .pass-button.pass').isVisible(), 'in P1’s corner, behind settings');
    assert.notEqual(tiled.room[0][0], '0px', 'P1’s near row keeps the Pass’s room');
    assert.deepEqual(tiled.room.slice(1), noRoom(3), 'and no other row does');

    await passChoice(page, 'Shared').tap();
    assert.deepEqual(await pressed(page), ['Shared']);
    assert.equal((await saved(page)).passButton, 'shared');
    assert.deepEqual(await passBoard(page), { buttons: 0, reserved: [], room: noRoom(4), flags: [1] }, 'the Pass and its room go at once');

    assert.equal((await saved(page)).turn.active, 0, 'whose turn it is stays');
    assert.deepEqual((await saved(page)).history.steps, history.steps, 'neither change is an undo step');
    await button(page, 'Close settings').tap();
    await eventually(() => openDialogs(page), [], 'settings closes');
    await page.locator('#undo-button').tap();
    assert.deepEqual((await saved(page)).scores, [40, 40, 40, 40], 'Undo takes back the life change, not the setting');
    assert.equal((await saved(page)).passButton, 'shared');
  });

  // The save: an unknown value loads as Shared, On each tile survives a relaunch, and a new game keeps it.
  test(`${name}: the Pass button saves, loads an unknown value as Shared and survives a new game`, async (t) => {
    const page = await openPage(t, engine, { game: savedGame(4, { turns: 'turns', passButton: 'corner', turn: { first: 0, active: 0, round: 1 } }) });
    const passButton = () => page.evaluate(async () => (await import('/js/state/state.js')).game.passButton);
    assert.equal(await passButton(), 'shared', 'an unknown value loads as Shared');
    assert.equal(await page.locator('.pass-button').count(), 0);
    await seedGame(page, savedGame(4, { turns: 'turns', passButton: 'tile', turn: { first: 0, active: 0, round: 1 } }));
    assert.equal(await passButton(), 'tile');
    assert.equal(await page.locator('.pass-button.pass').count(), 1, 'On each tile shows the Pass');
    await reload(page);
    assert.equal(await passButton(), 'tile', 'kept across a relaunch');
    await button(page, 'Settings').tap();
    await button(page, 'New game').tap();
    await page.locator('#restart').getByRole('button', { name: 'Start new game' }).tap();
    await eventually(() => mode(page), 'first', 'the new game asks who goes first');
    assert.equal((await saved(page)).passButton, 'tile', 'a new game keeps it');
    await tile(page, 2).locator('.first-go').tap();
    await eventually(() => page.locator('.pass-button.pass').count(), 1, 'and the new game’s first turn has its Pass');
  });

  // The group is named by its label and described by its note, which says what the choice does; each segment is a
  // toggle button named by its words.
  test(`${name}: the Pass button choice has an accessible name, a description and pressed states`, async (t) => {
    const page = await openPage(t, engine, { game: savedGame(4, { turns: 'rounds', turn: { first: 0, active: null, round: 1 } }) });
    await button(page, 'Settings').tap();
    const group = passGroup(page);
    assert.ok(await group.isVisible());
    const described = await group.getAttribute('aria-describedby');
    const note = () => page.locator(`#${described}`).textContent();
    assert.equal(await note(), 'The round button in the middle passes the turn for everyone. Hold it to step back.');
    assert.equal(await page.locator(`#${described}`).getAttribute('aria-live'), 'polite', 'a change is read out');
    assert.deepEqual(await page.locator('#pass-button-choices button').evaluateAll(choices => choices.map(choice => [choice.textContent, choice.type, choice.getAttribute('aria-pressed')])),
      [['Shared', 'button', 'true'], ['On each tile', 'button', 'false']]);
    await passChoice(page, 'On each tile').click();
    assert.equal(await note(), 'The player whose turn it is also has a Pass in their tile\'s corner. Hold it to step back.');
    assert.equal(await passChoice(page, 'On each tile').getAttribute('aria-pressed'), 'true');
    // On each tile, Rounds' flag button keeps its name; Shared, the pill's round button carries it.
    assert.equal(await tile(page, 1).locator('.pass-button.round').getAttribute('aria-label'), 'Round 1. Next round');
    await passChoice(page, 'Shared').press('Enter');
    assert.equal(await passChoice(page, 'Shared').getAttribute('aria-pressed'), 'true', 'the keyboard switches it too');
    assert.equal(await page.locator('#round-button').getAttribute('aria-label'), 'Round 1. Next round');
  });
}
