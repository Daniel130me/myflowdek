import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from './escape-html';

test('escapes every HTML-significant character', () => {
  assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
});

test('leaves plain text unchanged', () => {
  assert.equal(escapeHtml('Acme Workspace'), 'Acme Workspace');
  assert.equal(escapeHtml(''), '');
});
