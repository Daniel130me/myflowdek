import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MOTION_DURATION_MS, MOTION_EASING } from './motion-tokens';

/**
 * globals.css and motion-tokens.ts hold the same timing values (CSS for the
 * utilities, TypeScript for animations started from code). Keep them equal so
 * every animation in the app shares one feel.
 */
const css = readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');

function cssVar(name: string): string {
  const match = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  assert.ok(match, `--${name} is defined in globals.css`);
  return match[1].trim();
}

for (const [name, ms] of Object.entries(MOTION_DURATION_MS)) {
  test(`--motion-${name} matches MOTION_DURATION_MS.${name}`, () => {
    assert.equal(cssVar(`motion-${name}`), `${ms}ms`);
  });
}

for (const [name, easing] of Object.entries(MOTION_EASING)) {
  test(`--motion-ease-${name} matches MOTION_EASING.${name}`, () => {
    assert.equal(cssVar(`motion-ease-${name}`), easing);
  });
}

test('reduced-motion setting turns animations off', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
