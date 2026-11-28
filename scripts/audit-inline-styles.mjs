#!/usr/bin/env node
/**
 * Audit gate: no *static* inline styles in application code.
 *
 * The Tailwind centralization (see docs/refactor-walkthrough.md) removed
 * 2,668 inline `style={{ ... }}` occurrences. The only inline styles allowed
 * back are *dynamic* ones — values that are not known until runtime (resize
 * widths, computed geometry, the CSS-variable bridge for data-driven colors).
 * Every allowed site must be marked with the word `dynamic` on the style
 * line or an adjacent line — a `//` or block comment, including the JSX
 * comment form.
 *
 * Exit 0: all occurrences are marked. Exit 1: lists unmarked sites so the
 * author converts them to utility classes instead of reintroducing inline
 * styles. Run via `npm run lint:styles`; wired into CI alongside lint/tsc.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['src'];
const EXTENSIONS = new Set(['.ts', '.tsx']);
const MARKER = /dynamic/;
// Test files quote `style={{ ... }}` as assertion fixtures against real
// sources; the gate audits application code, not those literals.
const TEST_FILE = /\.test\.tsx?$/;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (EXTENSIONS.has(path.extname(entry.name)) && !TEST_FILE.test(entry.name)) yield full;
  }
}

const violations = [];
let total = 0;

for (const root of ROOTS) {
  for (const file of walk(root)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!line.includes('style={{')) return;
      total += 1;
      // The marker may sit on the style line itself or on an adjacent line,
      // because JSX attributes wrap across lines and multi-line style
      // objects open with `style={{` on its own line.
      const marked =
        MARKER.test(line) ||
        (i > 0 && MARKER.test(lines[i - 1])) ||
        (i < lines.length - 1 && MARKER.test(lines[i + 1]));
      if (!marked) violations.push(`${file}:${i + 1}`);
    });
  }
}

console.log(`audit-inline-styles: ${total} inline style occurrences, ${violations.length} unmarked.`);
if (violations.length > 0) {
  console.error('\nUnmarked inline styles — convert to utility classes, or mark with');
  console.error('`/* dynamic ... */` if the value is only known at runtime:\n');
  for (const site of violations) console.error(`  ${site}`);
  process.exit(1);
}
