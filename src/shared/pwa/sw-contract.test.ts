import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import manifest from '@/app/manifest';
import { OFFLINE_PATH, OUTBOX_DB_NAME, OUTBOX_DB_VERSION, OUTBOX_STORE, OUTBOX_SYNC_TAG, SW_MESSAGES } from './pwa-constants';

const workerSource = readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8');

/** The literal a worker constant is set to, e.g. const OFFLINE_PATH = '/offline'; → '/offline'. */
function workerConstant(name: string): string | undefined {
  return workerSource.match(new RegExp(`const ${name} = ([^;]+);`))?.[1].trim();
}

test('the service worker uses the same names as the pages', () => {
  assert.equal(workerConstant('OFFLINE_PATH'), `'${OFFLINE_PATH}'`);
  assert.equal(workerConstant('OUTBOX_DB_NAME'), `'${OUTBOX_DB_NAME}'`);
  assert.equal(workerConstant('OUTBOX_DB_VERSION'), String(OUTBOX_DB_VERSION));
  assert.equal(workerConstant('OUTBOX_STORE'), `'${OUTBOX_STORE}'`);
  assert.equal(workerConstant('OUTBOX_SYNC_TAG'), `'${OUTBOX_SYNC_TAG}'`);
  for (const [key, value] of Object.entries(SW_MESSAGES)) {
    assert.match(workerSource, new RegExp(`${key}: '${value}'`), `message ${key}`);
  }
});

test('the manifest makes the app installable and its icons exist', () => {
  const app = manifest();
  assert.equal(app.display, 'standalone');
  assert.ok(app.start_url && app.name && app.short_name);
  const sizes = new Set(app.icons?.map((icon) => `${icon.sizes}:${icon.purpose}`));
  assert.ok(sizes.has('192x192:any') && sizes.has('512x512:any') && sizes.has('512x512:maskable'));
  for (const icon of app.icons ?? []) {
    assert.ok(existsSync(path.join(process.cwd(), 'public', icon.src)), `${icon.src} exists`);
  }
});
