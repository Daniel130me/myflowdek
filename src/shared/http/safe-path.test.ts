import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_SAFE_PATH_LENGTH, toSafePath } from './safe-path';

test('keeps only the path, never the query string or hash', () => {
  assert.equal(toSafePath('/reset-password?token=secret#x'), '/reset-password');
  assert.equal(toSafePath('/projects/abc/board'), '/projects/abc/board');
});

test('refuses anything that is not a same-site path', () => {
  for (const bad of ['https://evil.example/x', '//evil.example/x', '/\\evil', 'projects', '', '/a\nb', 42, null, undefined]) {
    assert.equal(toSafePath(bad), null, String(bad));
  }
});

test('caps the length', () => {
  assert.equal(toSafePath(`/${'a'.repeat(1000)}`)?.length, MAX_SAFE_PATH_LENGTH);
});
