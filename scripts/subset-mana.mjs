// Subsets the Mana font to the symbols LifePod draws: `npm run font:subset`.
//
// The source is the unmodified Mana release from npm, node_modules/mana-font/fonts/mana.woff2, which isn't served.
// mana-font is an exact devDependency, so Dependabot opens a pull request for each release. The output,
// web/fonts/mana.woff2, keeps the family name "Mana" that web/css/tokens.css uses: the font declares no Reserved Font
// Name, so the OFL allows a Modified Version to keep it. web/fonts/OFL.txt says the file is this subset.
//
// Run it again after adding a Mana symbol to a stylesheet in web/css/ or a script in web/, or when mana-font changes
// version. tests/font.test.mjs makes the subset again with manaSubset() and fails until web/fonts/mana.woff2 matches.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import { hex, manaCodePoints } from './mana-codepoints.mjs';

export const sourcePath = new URL('../node_modules/mana-font/fonts/mana.woff2', import.meta.url);
export const outputPath = new URL('../web/fonts/mana.woff2', import.meta.url);
export const manaVersion = createRequire(import.meta.url)('mana-font/package.json').version;

// The subset of the installed mana-font for the code points LifePod uses, as `npm run font:subset` writes it.
export async function manaSubset() {
  const codePoints = manaCodePoints();
  const original = readFileSync(sourcePath);
  const subset = await subsetFont(original, String.fromCodePoint(...codePoints), { targetFormat: 'woff2' });
  return { codePoints, original, subset };
}

if (import.meta.main) {
  const { codePoints, original, subset } = await manaSubset();
  writeFileSync(outputPath, subset);
  console.log(`${codePoints.length} code points: ${codePoints.map(hex).join(' ')}`);
  console.log(`web/fonts/mana.woff2: ${subset.length} bytes, from mana-font ${manaVersion}'s ${original.length}`);
}
