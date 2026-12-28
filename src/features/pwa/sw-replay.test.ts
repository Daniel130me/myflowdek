import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import './test-environment';
import { clearOutbox, countWaiting, queueTaskPatch, setOutboxUser } from './outbox';

/**
 * Runs public/sw.js in a sandbox with a fake network, and checks how it
 * sends the changes the page queued (same IndexedDB as the page).
 */
const ORIGIN = 'https://app.test';
const source = readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8');

interface FakeAnswer { status: number; body?: unknown }
type Network = (url: string, init?: RequestInit) => FakeAnswer | 'offline';

function loadWorker(network: Network) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const messages: unknown[] = [];
  const sent: Array<{ url: string; body: unknown }> = [];
  const fakeFetch = async (input: string, init?: RequestInit) => {
    const url = String(input);
    const answer = network(url, init);
    if (answer === 'offline') throw new TypeError('Failed to fetch');
    if (init?.method === 'PATCH') sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status });
  };
  const self = {
    location: { origin: ORIGIN },
    registration: { active: {} },
    clients: { matchAll: async () => [{ postMessage: (message: unknown) => messages.push(message) }], claim: async () => undefined },
    addEventListener: (type: string, handler: (event: unknown) => void) => { handlers[type] = handler; },
    skipWaiting: async () => undefined,
  };
  vm.runInNewContext(source, { self, fetch: fakeFetch, indexedDB: globalThis.indexedDB, caches: {}, URL, Response, Promise, Date, JSON, Object, Set, Error, TypeError });

  /** Fire a Background Sync event; resolves to whether the worker said "try again later". */
  const sync = async (): Promise<'done' | 'retry-later'> => {
    let work: Promise<unknown> = Promise.resolve();
    handlers.sync({ tag: 'swifter-outbox', waitUntil: (promise: Promise<unknown>) => { work = promise; } });
    return work.then(() => 'done' as const, () => 'retry-later' as const);
  };
  // Objects made inside the sandbox have its own prototypes; compare plain copies.
  const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
  return { sync, get messages() { return plain(messages); }, sent };
}

const session = (userId: string | null): FakeAnswer => ({ status: 200, body: userId ? { user: { id: userId } } : {} });

beforeEach(async () => {
  setOutboxUser('user-a');
  await clearOutbox();
});

test("sends the signed-in person's changes and leaves another person's", async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  setOutboxUser('user-b');
  await queueTaskPatch('task-2', { status: 'done' });
  setOutboxUser('user-a');

  const worker = loadWorker((url) => (url.endsWith('/api/auth/session') ? session('user-a') : { status: 200 }));
  assert.equal(await worker.sync(), 'done');
  assert.deepEqual(worker.sent, [{ url: '/api/tasks/task-1', body: { status: 'done' } }]);
  assert.equal(await countWaiting(), 0);
  setOutboxUser('user-b');
  assert.equal(await countWaiting(), 1, "user B's change still waits for user B");
  assert.deepEqual(worker.messages, [{ type: 'OUTBOX_REPLAYED', sent: 1, notSaved: [] }]);
});

test('a refused change is dropped and reported; a server error is kept for later', async () => {
  await queueTaskPatch('gone', { status: 'done' });
  await queueTaskPatch('busy', { status: 'done' });
  const worker = loadWorker((url) => {
    if (url.endsWith('/api/auth/session')) return session('user-a');
    return url.endsWith('/gone') ? { status: 404, body: { error: 'Task not found' } } : { status: 503 };
  });
  assert.equal(await worker.sync(), 'retry-later');
  assert.equal(await countWaiting(), 1, 'the 503 change waits');
  assert.deepEqual(worker.messages, [{ type: 'OUTBOX_REPLAYED', sent: 0, notSaved: [{ label: 'a task change', reason: 'Task not found' }] }]);
});

test('still offline: nothing is lost and the browser is asked to try again', async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  const worker = loadWorker(() => 'offline');
  assert.equal(await worker.sync(), 'retry-later');
  assert.equal(await countWaiting(), 1);
});

test('signed out: changes wait for their owner', async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  const worker = loadWorker((url) => (url.endsWith('/api/auth/session') ? session(null) : { status: 200 }));
  assert.equal(await worker.sync(), 'done');
  assert.deepEqual(worker.sent, []);
  assert.equal(await countWaiting(), 1);
});
