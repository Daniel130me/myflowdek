import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import mark from './brand-mark.json';

/**
 * The favicon and logo file are generated from brand-mark.json. If the mark
 * changes and the generator isn't rerun, the tab icon would show the old
 * logo: this catches that.
 */
for (const file of ['src/app/icon.svg', 'public/logo.svg']) {
  test(`${file} matches the shared logo mark`, () => {
    const svg = readFileSync(path.join(process.cwd(), file), 'utf8');
    assert.match(svg, new RegExp(`rx="${mark.tile.radius}"`), 'tile corner radius');
    assert.ok(svg.includes(mark.tile.from) && svg.includes(mark.tile.to), 'tile colours');
    for (const bar of mark.bars) {
      assert.ok(
        svg.includes(`<rect x="${bar.x}" y="${bar.y}" width="${bar.width}" height="${bar.height}"`),
        `bar at ${bar.x},${bar.y} — run node scripts/generate-brand-assets.mjs`,
      );
    }
  });
}

/**
 * favicon.ico serves browsers, bookmarks and search results that only ask for
 * /favicon.ico. Read its directory to check the expected sizes are packed.
 */
test('src/app/favicon.ico holds the 16, 32 and 48px icons', () => {
  const ico = readFileSync(path.join(process.cwd(), 'src/app/favicon.ico'));
  const ICON_TYPE = 1;
  const HEADER_BYTES = 6;
  const ENTRY_BYTES = 16;
  assert.equal(ico.readUInt16LE(2), ICON_TYPE, 'ICO header type');
  const count = ico.readUInt16LE(4);
  const sizes = Array.from({ length: count }, (_, i) => ico.readUInt8(HEADER_BYTES + i * ENTRY_BYTES));
  assert.deepEqual(sizes, [16, 32, 48]);
});

/**
 * Setting `icons` in the root layout's metadata replaces Next.js's file-based
 * icons (favicon.ico, icon.svg, apple-icon.png), which removed the tab icon
 * link from every page and left browsers showing the old logo.
 */
test('root layout leaves icons to the files in src/app', () => {
  const layout = readFileSync(path.join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
  assert.doesNotMatch(layout, /^\s*icons\s*:/m, 'remove `icons` from the root metadata');
});
