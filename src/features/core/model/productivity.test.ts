import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, Task } from './types';
import { blockedTasks, isOverdue, plannedHours, projectHealth, taskDateGroup } from './productivity';

const project: Project = { id: 'p', name: 'Project', start: '2026-12-07', end: '2026-12-31', color: '#123456' };
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, projectId: 'p', name: id, status: 'backlog', priority: 'medium', assignee: 'u', start: '', duration: 1, progress: 0, deps: [], ...patch,
});
const today = '2026-12-12';

test('deadline groups handle UTC date-only values, missing deadlines, boundary days and completed tasks', () => {
  assert.equal(taskDateGroup(task('a', { dueDate: '2026-12-11' }),today), 'Overdue');
  assert.equal(taskDateGroup(task('b', { dueDate: '2026-12-12T00:00:00.000Z' }),today), 'Today');
  assert.equal(taskDateGroup(task('c', { dueDate: '2026-12-26' }),today), 'Upcoming');
  assert.equal(taskDateGroup(task('d', { dueDate: '2026-12-27' }),today), 'Later');
  assert.equal(taskDateGroup(task('e', { start: today }),today), 'No due date');
  assert.equal(taskDateGroup(task('f', { dueDate: '2026-12-01', status: 'done' }),today), 'Completed');
  assert.equal(isOverdue(task('g', { dueDate: today }),today),false);
});
test('blocked tasks exclude resolved, unknown and completed dependencies', () => {
  const list = [task('a'),task('b',{status:'done'}),task('c',{deps:['a']}),task('d',{deps:['b']}),task('e',{deps:['missing']}),task('f',{status:'done',deps:['a']})];
  assert.deepEqual(blockedTasks(list).map(t=>t.id),['c']);
});
test('project health has clear precedence and does not classify an undated project as healthy', () => {
  assert.equal(projectHealth(project,[task('a')],today).label,'On track');
  assert.equal(projectHealth(project,[task('a',{dueDate:'2026-12-11'})],today).label,'At risk');
  assert.equal(projectHealth(project,[task('a'),task('b',{deps:['a']})],today).label,'At risk');
  assert.equal(projectHealth({...project,end:'2026-12-11'},[task('a')],today).label,'Off track');
  assert.equal(projectHealth({...project,end:'2026-12-11'},[task('a',{status:'done'})],today).label,'Completed');
  assert.equal(projectHealth({...project,end:''},[task('a')],today).label,'Not scheduled');
  assert.equal(projectHealth({...project,isArchived:true},[],today).label,'Archived');
});
test('capacity estimate counts only overlapping future weekdays, excluding completed and unscheduled tasks', () => {
  assert.equal(plannedHours(task('a',{start:'2026-12-07',duration:20}),today),30);
  assert.equal(plannedHours(task('b',{start:'2026-12-18',duration:3}),today),6);
  assert.equal(plannedHours(task('c',{start:'2026-12-12',duration:2}),today),0);
  assert.equal(plannedHours(task('d',{start:'2026-12-01',duration:5}),today),0);
  assert.equal(plannedHours(task('e'),today),0);
  assert.equal(plannedHours(task('f',{status:'done',start:'2026-12-14',duration:5}),today),0);
});
