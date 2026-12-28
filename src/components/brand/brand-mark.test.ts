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
