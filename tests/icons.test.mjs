import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from './helpers.mjs';

// The Phosphor icons are inlined as SVG paths: in web/index.html, in iconPaths in web/js/ui/dom.js, and in the mock-ups'
// design/polish/icons.mjs. The page can't fetch them (the CSP is default-src 'none', and the apps are offline), so the
// paths are copied from @phosphor-icons/core, an exact devDependency. These check that each one is still that
// package's path for its icon and weight, so when Dependabot bumps the package and an icon changes, the pull request
// fails until the path is copied again from node_modules/@phosphor-icons/core/assets/.

const packageDir = new URL('../node_modules/@phosphor-icons/core/', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', packageDir), 'utf8'));
const assets = new URL('assets/', packageDir);
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const lineOf = (source, index) => source.slice(0, index).split('\n').length;

// A package icon's file, by the name the mock-ups use: Bold weight, or Fill when the name ends in -fill.
const fileFor = name => (name.endsWith('-fill') ? `fill/${name}.svg` : `bold/${name}-bold.svg`);

// The one path in a 256 × 256 package icon. An icon drawn with more than one element couldn't be inlined as one path.
function onlyPath(svg, file) {
  const match = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256" fill="currentColor"><path d="([^"]+)"\/><\/svg>\s*$/.exec(svg);
  assert.ok(match, `@phosphor-icons/core ${version} draws ${file} as one path on a 256 × 256 grid`);
  return match[1];
}

function packagePath(name) {
  const file = fileFor(name);
  let svg;
  try {
    svg = readFileSync(new URL(file, assets), 'utf8');
  } catch {
    assert.fail(`@phosphor-icons/core ${version} has no ${file}; it may have been renamed`);
  }
  return onlyPath(svg, file);
}

// Every Bold and Fill icon in the package, by its path, for index.html's icons, which carry no name.
const byPath = new Map();
for (const weight of ['bold', 'fill']) {
  for (const file of readdirSync(new URL(`${weight}/`, assets))) {
    const svg = readFileSync(new URL(`${weight}/${file}`, assets), 'utf8');
    const match = /<path d="([^"]+)"\/><\/svg>\s*$/.exec(svg);
    if (match && svg.split('<path').length === 2) byPath.set(match[1], file.replace(/(-bold)?\.svg$/, ''));
  }
}

test('node: the package has the Bold and Fill icons the app looks its paths up in', () => {
  assert.ok(byPath.size > 2000, `read ${byPath.size} one-path Bold and Fill icons from @phosphor-icons/core ${version}`);
  assert.equal(byPath.get(packagePath('x')), 'x');
});

test('node: every icon in index.html is a Phosphor Bold icon, or one of the Fill icons its header names', () => {
  const html = read('web/index.html');
  // index.html's header comment: "the flags, the experience graduation cap and the initiative castle turret are Fill".
  const fill = new Set(['flag-fill', 'graduation-cap-fill', 'castle-turret-fill']);
  const found = new Set();
  let count = 0;
  for (const match of html.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)) {
    count++;
    const where = `web/index.html line ${lineOf(html, match.index)}`;
    assert.match(match[1], /\bclass="icon"/, `${where}: an inline SVG is a Phosphor icon`);
    assert.match(match[1], /\bviewBox="0 0 256 256"/, `${where}: on Phosphor's 256 × 256 grid`);
    const paths = [...match[2].matchAll(/<path d="([^"]+)"><\/path>|<path d="([^"]+)"\s*\/>/g)];
    assert.equal(paths.length, 1, `${where}: one path`);
    assert.equal(match[2].replace(paths[0][0], '').trim(), '', `${where}: nothing but the path`);
    const name = byPath.get(paths[0][1] ?? paths[0][2]);
    assert.ok(name, `${where}: the path isn't a Bold or Fill icon in @phosphor-icons/core ${version}; copy the icon's `
      + 'current path from node_modules/@phosphor-icons/core/assets/bold/ (or fill/)');
    assert.ok(!name.endsWith('-fill') || fill.has(name), `${where}: ${name} is Fill weight, which index.html's header doesn't list`);
    found.add(name);
  }
  assert.ok(count >= 50, `found index.html's icons (${count})`);
  assert.ok(found.has('arrow-counter-clockwise') && found.has('flag-fill'), 'among them Undo and the Track flag');
});

test('node: every icon in iconPaths (web/js/ui/dom.js) is its Phosphor icon\'s path', () => {
  const source = read('web/js/ui/dom.js');
  const block = /\nconst iconPaths = \{\n([\s\S]*?)\n\};/.exec(source);
  assert.ok(block, 'found iconPaths in web/js/ui/dom.js');
  // The names the app calls icons by, where they aren't Phosphor's: Bold unless the Phosphor name ends in -fill.
  const phosphorName = {
    undo: 'arrow-counter-clockwise',
    redo: 'arrow-clockwise',
    crown: 'crown-simple',
    lock: 'lock-simple-fill',
    flag: 'flag-fill',
    'graduation-cap': 'graduation-cap-fill',
    'castle-turret': 'castle-turret-fill',
  };
  const entries = [...block[1].matchAll(/^\s+'?([\w-]+)'?: '([^']+)',$/gm)];
  const lines = block[1].split('\n').filter(line => !/^\s*\/\//.test(line));
  assert.equal(entries.length, lines.length, 'read every entry in iconPaths');
  assert.ok(entries.length >= 18, `found iconPaths' icons (${entries.length})`);
  for (const [, name, path] of entries) {
    const phosphor = phosphorName[name] ?? name;
    assert.equal(path, packagePath(phosphor), `iconPaths['${name}'] is @phosphor-icons/core ${version}'s ${fileFor(phosphor)}; `
      + 'copy its path again (or, for a new icon whose name isn\'t Phosphor\'s, add it to phosphorName here)');
  }
});

test('node: every icon in design/polish/icons.mjs is its Phosphor icon\'s path', async () => {
  const { default: icons } = await import('../design/polish/icons.mjs');
  assert.ok(Object.keys(icons).length >= 30, 'found the mock-ups\' icons');
  for (const [name, path] of Object.entries(icons)) {
    assert.equal(path, packagePath(name), `design/polish/icons.mjs's ${name} is @phosphor-icons/core ${version}'s ${fileFor(name)}`);
  }
});
