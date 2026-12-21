import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_UPLOAD_BYTES, uploadProblem } from './upload-rules';

test('accepts files from one byte up to the limit', () => {
  assert.equal(uploadProblem({ name: 'a.pdf', size: 1 }), null);
  assert.equal(uploadProblem({ name: 'a.pdf', size: MAX_UPLOAD_BYTES }), null);
});

test('rejects empty and oversized files with a readable reason', () => {
  assert.match(uploadProblem({ name: 'empty.txt', size: 0 }) ?? '', /empty/);
  assert.match(uploadProblem({ name: 'big.mov', size: MAX_UPLOAD_BYTES + 1 }) ?? '', /larger than 50 MB/);
});
