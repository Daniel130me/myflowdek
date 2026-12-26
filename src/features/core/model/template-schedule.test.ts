import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleTemplateTasks } from './template-schedule';
import { PROJECT_TEMPLATES } from './templates';
import type { Task } from './types';

const START = '2026-01-05';

function templateTask(id: string, startOffsetDate: string, duration: number, deps: string[] = []): Task {
  return {
    id, projectId: 'p', name: id, status: 'backlog', assignee: '', start: startOffsetDate,
    duration, progress: 0, priority: 'medium', deps, createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('scheduleTemplateTasks', () => {
  test('keeps the template length and adds a due date when no finish date is given', () => {
    const { tasks, end } = scheduleTemplateTasks([
      templateTask('a', '2026-01-05', 3),
      templateTask('b', '2026-01-08', 2, ['a']),
    ], START);
    assert.equal(tasks[0].start, '2026-01-05');
    assert.equal(tasks[0].dueDate, '2026-01-07');
    assert.equal(tasks[1].start, '2026-01-08');
    assert.equal(tasks[1].dueDate, '2026-01-09');
    assert.equal(end, '2026-01-09');
    assert.deepEqual(tasks[1].deps, ['a']);
  });

  test('stretches the plan so it finishes on the requested day', () => {
    const { tasks, end } = scheduleTemplateTasks([
      templateTask('a', '2026-01-05', 5),
      templateTask('b', '2026-01-10', 5, ['a']),
    ], START, '2026-01-24'); // 20 days instead of 10
    assert.equal(end, '2026-01-24');
    assert.equal(tasks[1].start, '2026-01-15');
    assert.ok(tasks[0].dueDate < tasks[1].start, 'order is preserved');
  });

  test('squeezes a long plan into a short window without leaving it', () => {
    const { tasks, end } = scheduleTemplateTasks([
      templateTask('a', '2026-01-05', 30),
      templateTask('b', '2026-02-04', 30, ['a']),
    ], START, '2026-01-07'); // 3 days
    assert.ok(end <= '2026-01-07');
    for (const t of tasks) {
      assert.ok(t.duration >= 1);
      assert.ok(t.dueDate <= '2026-01-07');
      assert.ok(t.start >= START);
    }
  });

  test('ignores a finish date before the start', () => {
    const { end } = scheduleTemplateTasks([templateTask('a', '2026-01-05', 4)], START, '2025-12-01');
    assert.equal(end, '2026-01-08');
  });

  test('every built-in template schedules inside a one-month window', () => {
    for (const template of PROJECT_TEMPLATES) {
      const { tasks, end } = scheduleTemplateTasks(template.generateTasks('p', START), START, '2026-02-04');
      assert.equal(tasks.length, template.taskCount, template.id);
      assert.ok(end <= '2026-02-04', `${template.id} ends ${end}`);
    }
  });
});
