import Papa from 'papaparse';
import { PRIORITY_META, STATUS_META } from '@/features/core/model/constants';
import type { CustomColumn, Section, Tag, Task } from '@/features/core/model/types';
import { toDateInputValue } from '@/shared/utils/date-only';

/**
 * CSV export (and the matching import headers) for a project's tasks.
 *
 * Pure functions so the format can be tested without a browser. The export
 * is meant to be read by people in Excel, Google Sheets or Numbers:
 *   - readable headers, labels instead of internal keys, names instead of ids;
 *   - dates as YYYY-MM-DD, which every spreadsheet recognises;
 *   - a UTF-8 byte order mark so Excel shows accents and "₦" correctly;
 *   - cells that start like a formula are prefixed so a spreadsheet never
 *     runs them (CSV/formula injection);
 *   - rows in plan order, each subtask right after its parent.
 */

const UTF8_BOM = '\uFEFF';

/** Characters that make spreadsheets treat a cell as a formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export interface TaskCsvContext {
  /** Display name for an assignee id ("" when unassigned). */
  memberName: (memberId: string) => string;
  tags: readonly Tag[];
  sections: readonly Section[];
  customColumns: readonly CustomColumn[];
}

/** Built-in columns: `key` is the import key, `header` what people see. */
export const TASK_CSV_COLUMNS = [
  { key: 'name', header: 'Task' },
  { key: 'description', header: 'Description' },
  { key: 'parent', header: 'Parent task' },
  { key: 'section', header: 'Section' },
  { key: 'status', header: 'Status' },
  { key: 'priority', header: 'Priority' },
  { key: 'assignee', header: 'Assignee' },
  { key: 'start', header: 'Start date' },
  { key: 'due_date', header: 'Due date' },
  { key: 'duration', header: 'Duration (days)' },
  { key: 'progress', header: 'Progress (%)' },
  { key: 'milestone', header: 'Milestone' },
  { key: 'tags', header: 'Tags' },
] as const;

type ColumnKey = (typeof TASK_CSV_COLUMNS)[number]['key'];

/** Keep a cell from being run as a formula when the file is opened. */
export function neutralizeFormula(value: string): string {
  return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

/** Plan order: roots by their saved order, each followed by its subtasks. */
export function orderTasksForExport(tasks: readonly Task[]): Task[] {
  const byOrder = (a: Task, b: Task) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  const ids = new Set(tasks.map((task) => task.id));
  const children = new Map<string, Task[]>();
  const roots: Task[] = [];
  for (const task of tasks) {
    // A parent outside this list (deleted, other project) makes it a root.
    if (task.parentId && ids.has(task.parentId)) {
      children.set(task.parentId, [...(children.get(task.parentId) ?? []), task]);
    } else {
      roots.push(task);
    }
  }
  const ordered: Task[] = [];
  const visited = new Set<string>();
  const visit = (task: Task) => {
    if (visited.has(task.id)) return; // guards against a parent cycle
    visited.add(task.id);
    ordered.push(task);
    for (const child of (children.get(task.id) ?? []).sort(byOrder)) visit(child);
  };
  for (const root of roots.sort(byOrder)) visit(root);
  // Anything only reachable through a cycle still gets exported.
  for (const task of tasks) if (!visited.has(task.id)) visit(task);
  return ordered;
}

/** Build the CSV text (with BOM) for a project's tasks. */
export function buildTaskCsv(tasks: readonly Task[], context: TaskCsvContext): string {
  const tagName = new Map(context.tags.map((tag) => [tag.id, tag.name]));
  const sectionName = new Map(context.sections.map((section) => [section.id, section.name]));
  const taskName = new Map(tasks.map((task) => [task.id, task.name]));

  const builtIn = (task: Task): Record<ColumnKey, string> => ({
    name: task.name,
    description: task.description ?? '',
    parent: task.parentId ? taskName.get(task.parentId) ?? '' : '',
    section: task.sectionId ? sectionName.get(task.sectionId) ?? '' : '',
    status: STATUS_META[task.status]?.label ?? task.status,
    priority: PRIORITY_META[task.priority]?.label ?? task.priority,
    assignee: task.assignee ? context.memberName(task.assignee) : '',
    start: toDateInputValue(task.start),
    due_date: toDateInputValue(task.dueDate),
    duration: String(task.duration ?? ''),
    progress: String(task.progress ?? 0),
    milestone: task.milestone ? 'Yes' : '',
    tags: (task.tags ?? []).map((id) => tagName.get(id)).filter(Boolean).join(', '),
  });

  const fields = [
    ...TASK_CSV_COLUMNS.map((column) => column.header),
    ...context.customColumns.map((column) => column.label),
  ];
  const data = orderTasksForExport(tasks).map((task) => {
    const values = builtIn(task);
    return [
      ...TASK_CSV_COLUMNS.map((column) => values[column.key]),
      ...context.customColumns.map((column) => task.customFields?.[column.key] ?? ''),
    ].map(neutralizeFormula);
  });

  return UTF8_BOM + Papa.unparse({ fields, data }, { newline: '\r\n' });
}

/** "Website launch" -> "website-launch-tasks-2026-12-21.csv". */
export function taskCsvFilename(projectName: string, today: string): string {
  const slug = projectName.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').toLowerCase();
  return `${slug || 'project'}-tasks-${today}.csv`;
}

/**
 * Map an imported header to its column key. Accepts the readable headers
 * written by buildTaskCsv as well as the older lower-case keys, so an
 * exported file can be imported again.
 */
export function importColumnKey(header: string): string {
  const normalized = header.replace(/^\uFEFF/, '').trim().toLowerCase();
  const match = TASK_CSV_COLUMNS.find((column) => column.header.toLowerCase() === normalized);
  return match ? match.key : normalized.replace(/\s+/g, '_');
}

/** Status or priority key from a key or its label ("In Progress" -> in_progress). */
export function metaKeyFromLabel(meta: Record<string, { label: string }>, value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (meta[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  return Object.keys(meta).find((key) => meta[key].label.toLowerCase() === lower);
}

/** Undo neutralizeFormula on import, so values round-trip unchanged. */
export function restoreFormulaPrefix(value: string): string {
  return value.length > 1 && value.startsWith("'") && FORMULA_PREFIX.test(value.slice(1)) ? value.slice(1) : value;
}
