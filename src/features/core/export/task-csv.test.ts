import test from 'node:test';
import assert from 'node:assert/strict';
import Papa from 'papaparse';
import type { Task } from '@/features/core/model/types';
import {
  buildTaskCsv,
  importColumnKey,
  metaKeyFromLabel,
  neutralizeFormula,
  orderTasksForExport,
  restoreFormulaPrefix,
  taskCsvFilename,
} from './task-csv';
import { STATUS_META } from '@/features/core/model/constants';

const task = (overrides: Partial<Task>): Task => ({
  id: 't', projectId: 'p', name: 'Task', status: 'backlog', assignee: '', start: '2026-12-01',
  duration: 1, progress: 0, priority: 'medium', deps: [], ...overrides,
});

const context = {
  memberName: (id: string) => ({ u1: 'Ada Lovelace' } as Record<string, string>)[id] ?? '',
  tags: [{ id: 'g1', name: 'Design', color: '#000' }],
  sections: [{ id: 's1', projectId: 'p', name: 'Phase 1', position: 0 }],
  customColumns: [{ key: 'channel', label: 'Channel', type: 'text' as const }],
};

test('exports readable headers, labels, names and dates with a BOM', () => {
  const csv = buildTaskCsv([
    task({ id: 'a', name: 'Design homepage', status: 'in_progress', priority: 'high', assignee: 'u1', start: '2026-12-01T00:00:00.000Z', dueDate: '2026-12-05', tags: ['g1'], sectionId: 's1', milestone: true, customFields: { channel: 'Web' } }),
  ], context);
  assert.ok(csv.startsWith('\uFEFF'));
  const [header, row] = Papa.parse<string[]>(csv.slice(1)).data;
  assert.deepEqual(header.slice(0, 4), ['Task', 'Description', 'Parent task', 'Section']);
  assert.equal(header.at(-1), 'Channel');
  const cell = (name: string) => row[header.indexOf(name)];
  assert.equal(cell('Status'), 'In Progress');
  assert.equal(cell('Priority'), 'High');
  assert.equal(cell('Assignee'), 'Ada Lovelace');
  assert.equal(cell('Start date'), '2026-12-01');
  assert.equal(cell('Due date'), '2026-12-05');
  assert.equal(cell('Tags'), 'Design');
  assert.equal(cell('Section'), 'Phase 1');
  assert.equal(cell('Milestone'), 'Yes');
  assert.equal(cell('Channel'), 'Web');
});

test('escapes commas, quotes and new lines, and defuses formulas', () => {
  const csv = buildTaskCsv([task({ name: '=HYPERLINK("x")', description: 'Line 1\n"quoted", text' })], context);
  const [header, row] = Papa.parse<string[]>(csv.slice(1)).data;
  assert.equal(row[header.indexOf('Task')], `'=HYPERLINK("x")`);
  assert.equal(row[header.indexOf('Description')], 'Line 1\n"quoted", text');
  assert.equal(neutralizeFormula('-5'), "'-5");
  assert.equal(restoreFormulaPrefix("'=SUM(A1)"), '=SUM(A1)');
  assert.equal(restoreFormulaPrefix("'quoted"), "'quoted");
});

test('orders subtasks right after their parent and survives cycles', () => {
  const ordered = orderTasksForExport([
    task({ id: 'child', parentId: 'root2', sortOrder: 0 }),
    task({ id: 'root2', sortOrder: 2 }),
    task({ id: 'root1', sortOrder: 1 }),
    task({ id: 'x', parentId: 'y' }),
    task({ id: 'y', parentId: 'x' }),
  ]).map((t) => t.id);
  assert.deepEqual(ordered.slice(0, 3), ['root1', 'root2', 'child']);
  assert.equal(ordered.length, 5);
});

test('import accepts the exported headers and labels', () => {
  assert.equal(importColumnKey('\uFEFFTask'), 'name');
  assert.equal(importColumnKey('Due date'), 'due_date');
  assert.equal(importColumnKey('priority'), 'priority');
  assert.equal(metaKeyFromLabel(STATUS_META, 'In Progress'), 'in_progress');
  assert.equal(metaKeyFromLabel(STATUS_META, 'review'), 'review');
  assert.equal(metaKeyFromLabel(STATUS_META, 'Nope'), undefined);
});

test('builds a safe file name', () => {
  assert.equal(taskCsvFilename('Website Launch: Q1/2027', '2026-12-21'), 'website-launch-q12027-tasks-2026-12-21.csv');
  assert.equal(taskCsvFilename('???', '2026-12-21'), 'project-tasks-2026-12-21.csv');
});
