import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import './test-environment';
import { clearOutbox, countWaiting, queueTaskPatch, setOutboxUser, takeWaitingTaskPatch } from './outbox';

beforeEach(async () => {
  setOutboxUser('user-a');
  await clearOutbox();
});

test('changes to one task made offline become one change, latest values winning', async () => {
  assert.equal(await queueTaskPatch('task-1', { status: 'done', progress: 100 }), true);
  assert.equal(await queueTaskPatch('task-1', { dueDate: '2030-01-02' }), true);
  assert.equal(await queueTaskPatch('task-1', { status: 'in_progress' }), true);
  assert.equal(await countWaiting(), 1);

  const { patch } = await takeWaitingTaskPatch('task-1', {});
  assert.deepEqual(patch, { status: 'in_progress', progress: 100, dueDate: '2030-01-02' });
});

test('nothing is queued without a signed-in person', async () => {
  setOutboxUser(null);
  assert.equal(await queueTaskPatch('task-1', { status: 'done' }), false);
});

test("each person's changes stay their own on a shared device", async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  setOutboxUser('user-b');
  assert.equal(await countWaiting(), 0, "user B doesn't see user A's change");
  await queueTaskPatch('task-1', { status: 'blocked' });
  assert.equal(await countWaiting(), 1);
  setOutboxUser('user-a');
  const { patch } = await takeWaitingTaskPatch('task-1', {});
  assert.deepEqual(patch, { status: 'done' }, "user A's change was not merged with user B's");
});

test('a change sent directly carries the older waiting one, then removes it', async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  const waiting = await takeWaitingTaskPatch('task-1', { priority: 'high' });
  assert.deepEqual(waiting.patch, { status: 'done', priority: 'high' });
  await waiting.settled();
  assert.equal(await countWaiting(), 0);
});

test('a waiting change edited again meanwhile is not removed by the older send', async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  const waiting = await takeWaitingTaskPatch('task-1', {});
  await queueTaskPatch('task-1', { priority: 'low' });
  await waiting.settled();
  assert.equal(await countWaiting(), 1, 'the newer change still waits');
});

test('signing out clears every waiting change on the device', async () => {
  await queueTaskPatch('task-1', { status: 'done' });
  await queueTaskPatch('task-2', { status: 'done' });
  await clearOutbox();
  assert.equal(await countWaiting(), 0);
});
