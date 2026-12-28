/**
 * Centralized API client for task mutations.
 *
 * Each function calls the corresponding backend API endpoint. The caller
 * (the Zustand store) performs the optimistic local update first, then
 * calls these functions to persist to PostgreSQL. On failure, the store
 * can rollback + show an error toast.
 *
 * Functions that create server-owned records return the parsed JSON body so
 * the store can reconcile the optimistic temp id with the canonical server
 * id. Read-only mutations return `{ ok, error }`.
 */

import type { Task } from '@/features/core/model';
import { canQueueOffline, queueTaskPatch, takeWaitingTaskPatch } from '@/features/pwa/outbox';

/**
 * Translate the frontend Task shape into the field names the backend
 * `POST /api/projects/:id/tasks` and `PATCH /api/tasks/:id` endpoints
 * expect.
 *
 * The frontend Task type uses `assignee` and `start`; the API uses
 * `assigneeId` and `startDate`. This helper is the single source of truth
 * for that translation so the store never accidentally sends a
 * frontend-only field name to the API.
 *
 * Only fields that have a corresponding API column are emitted — `tags`,
 * `followers`, `customFields`, and `storyPoints` are intentionally NOT
 * included here because they have dedicated endpoints (or no API yet). The
 * Zod route schemas would silently strip them anyway, but going through
 * this mapping makes the contract explicit and keeps the network payload
 * minimal.
 *
 * Only keys whose value is `!== undefined` are emitted, so callers can
 * pass a sparse patch (e.g. `{ status: 'done' }`) without clearing every
 * other field on the server.
 */
export function taskToApiPayload(task: Partial<Task>): Record<string, unknown> {
  return {
    ...(task.name !== undefined ? { name: task.name } : {}),
    ...(task.description !== undefined ? { description: task.description } : {}),
    ...(task.status !== undefined ? { status: task.status } : {}),
    ...(task.priority !== undefined ? { priority: task.priority } : {}),
    ...(task.assignee !== undefined ? { assigneeId: task.assignee || null } : {}),
    ...(task.start !== undefined ? { startDate: task.start || null } : {}),
    ...(task.dueDate !== undefined ? { dueDate: task.dueDate || null } : {}),
    ...(task.parentId !== undefined ? { parentId: task.parentId || null } : {}),
    ...(task.sectionId !== undefined ? { sectionId: task.sectionId || null } : {}),
    ...(task.recurrence !== undefined ? { recurrence: task.recurrence || null } : {}),
    ...(task.progress !== undefined ? { progress: task.progress } : {}),
    ...(task.duration !== undefined ? { duration: task.duration } : {}),
    ...(task.sortOrder !== undefined ? { sortOrder: task.sortOrder } : {}),
    // Sheet formatting fields (audit H-04). Client `milestone` maps to the
    // server's `isMilestone` column; bold / colour / indent persist verbatim.
    ...(task.bold !== undefined ? { bold: task.bold } : {}),
    ...(task.color !== undefined ? { color: task.color } : {}),
    ...(task.level !== undefined ? { level: task.level } : {}),
    ...(task.milestone !== undefined ? { isMilestone: task.milestone } : {}),
  };
}

/**
 * Extract a human-readable message from any of the API's failure body
 * shapes (audit H-16). Three coexisting server envelopes evolved
 * independently:
 *   1. { error: string }                    — swifter-manager route handlers
 *   2. { message: string, issues?: {...} }  — validationError / apiError (http/responses.ts)
 *   3. { message: string }                  — talent + admin service routes
 * Reading only `error` degraded every `{message}` failure to a meaningless
 * "HTTP 4xx" toast. Field-level Zod issues surface the first field error.
 */
export function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const body = data as { error?: unknown; message?: unknown; issues?: unknown };
    if (typeof body.error === 'string' && body.error.trim()) return body.error;
    // Zod issues beat the generic envelope message — validationError always
    // sends message: 'Invalid request.', which tells the user nothing.
    const issues = body.issues;
    if (issues && typeof issues === 'object' && !Array.isArray(issues)) {
      for (const msgs of Object.values(issues as Record<string, unknown>)) {
        if (Array.isArray(msgs) && typeof msgs[0] === 'string' && msgs[0].trim()) return msgs[0];
      }
    }
    if (typeof body.message === 'string' && body.message.trim()) return body.message;
  }
  return `Request failed (HTTP ${status})`;
}

/** The error a request gets when it never reached the server. */
const NETWORK_ERROR = 'Network error';

/** Generic fetch wrapper that returns { ok, error } instead of throwing. */
async function apiCall(
  url: string,
  options?: RequestInit,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, options);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: extractErrorMessage(data, res.status) };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}

/**
 * Like `apiCall`, but parses + returns the JSON body on success. Used by
 * endpoints that return a newly-created record (e.g. POST /api/projects/:id/tasks)
 * so the store can reconcile optimistic temp ids with server ids.
 */
async function apiCallWithData<T = unknown>(
  url: string,
  options?: RequestInit,
): Promise<{ ok: boolean; error?: string; data?: T }> {
  try {
    const res = await fetch(url, options);
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return { ok: false, error: extractErrorMessage(data, res.status) };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}

function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/* ----------------------------- Task mutations ---------------------------- */

/**
 * Fields whose change can move a task into or out of someone's "open tasks
 * assigned to me" set. Only these make a PATCH worth announcing.
 */
const OPEN_SET_FIELDS = ['status', 'assigneeId'] as const;

type TaskMutationListener = () => void;
const taskMutationListeners = new Set<TaskMutationListener>();

/**
 * Subscribe to successful task writes that can change per-user task counts
 * (create, delete, bulk, and status/assignee edits). Returns an unsubscribe.
 *
 * This keeps derived UI such as the My Tasks badge honest without every
 * store mutation having to remember to refresh it — the old badge only
 * refreshed from the My Tasks page, so it went stale everywhere else.
 */
export function onTaskMutation(listener: TaskMutationListener): () => void {
  taskMutationListeners.add(listener);
  return () => { taskMutationListeners.delete(listener); };
}

function announceTaskMutation(): void {
  for (const listener of taskMutationListeners) listener();
}

/** Pass a result through, announcing it when the write succeeded. */
function announceOnSuccess<R extends { ok: boolean }>(result: Promise<R>): Promise<R> {
  return result.then((res) => {
    if (res.ok) announceTaskMutation();
    return res;
  });
}

/**
 * PATCH /api/tasks/:taskId — update a task's fields.
 *
 * Works offline: when there is no connection the change is kept on this
 * device and sent later (see features/pwa/outbox.ts), and the result says
 * `queued: true` so the screen keeps showing the change. A change to the
 * same task still waiting from earlier is sent along with this one.
 */
export function apiUpdateTask(taskId: string, patch: Record<string, unknown>) {
  const touchesOpenSet = OPEN_SET_FIELDS.some((field) => field in patch);
  const request = sendTaskPatch(taskId, patch);
  return touchesOpenSet ? announceOnSuccess(request) : request;
}

async function sendTaskPatch(taskId: string, patch: Record<string, unknown>): Promise<{ ok: boolean; error?: string; queued?: boolean }> {
  const queue = async () => (await queueTaskPatch(taskId, patch))
    ? { ok: true, queued: true }
    : { ok: false, error: NETWORK_ERROR };

  if (canQueueOffline() && typeof navigator !== 'undefined' && !navigator.onLine) return queue();

  const waiting = await takeWaitingTaskPatch(taskId, patch);
  const result = await apiCall(`/api/tasks/${taskId}`, json('PATCH', waiting.patch));
  if (result.ok) {
    await waiting.settled();
    return result;
  }
  // Only a failed connection is queued; a refusal from the server is reported as before.
  return result.error === NETWORK_ERROR && canQueueOffline() ? queue() : result;
}

/** DELETE /api/tasks/:taskId — delete a task. */
export function apiDeleteTask(taskId: string) {
  return announceOnSuccess(apiCall(`/api/tasks/${taskId}`, { method: 'DELETE' }));
}

/**
 * POST /api/projects/:projectId/tasks — create a task.
 *
 * Accepts the already-mapped API payload (i.e. the output of
 * `taskToApiPayload`). Callers should build the payload with that helper so
 * the frontend→API field-name translation (assignee → assigneeId, start →
 * startDate, …) stays in one place.
 *
 * Returns the server-created task so the store can replace the optimistic
 * temp id with the canonical server id.
 */
export function apiCreateTask(
  projectId: string,
  payload: Record<string, unknown>,
) {
  return announceOnSuccess(apiCallWithData<{ task: { id: string; [key: string]: unknown } }>(
    `/api/projects/${projectId}/tasks`,
    json('POST', payload),
  ));
}

/** POST /api/projects/:projectId/tasks/bulk — bulk operation. */
export function apiBulkAction(projectId: string, action: string, taskIds: string[], extra?: Record<string, unknown>) {
  return announceOnSuccess(apiCall(`/api/projects/${projectId}/tasks/bulk`, json('POST', { action, taskIds, ...extra })));
}

/**
 * POST /api/projects/:projectId/tasks/reorder
 * Transactionally updates sortOrder for multiple tasks.
 */
export function apiReorderTasks(
  projectId: string,
  tasks: Array<{ id: string; sortOrder: number }>,
) {
  return apiCall(`/api/projects/${projectId}/tasks/reorder`, json('POST', { tasks }));
}

/* -------------------------- Dependency mutations ------------------------- */

/** POST /api/tasks/:taskId/dependencies — add a blocking dependency. */
export function apiAddDependency(taskId: string, dependsOnId: string) {
  return apiCall(`/api/tasks/${taskId}/dependencies`, json('POST', { dependsOnId }));
}

/** DELETE /api/tasks/:taskId/dependencies?dependsOnId=xxx — remove a dep. */
export function apiRemoveDependency(taskId: string, dependsOnId: string) {
  return apiCall(
    `/api/tasks/${taskId}/dependencies?dependsOnId=${encodeURIComponent(dependsOnId)}`,
    { method: 'DELETE' },
  );
}

/* --------------------------- Comment mutations --------------------------- */

/**
 * POST /api/projects/:projectId/comments — add a comment.
 *
 * Returns the server-created comment so the store can reconcile the temp id
 * with the canonical server id (item 55: preserve parentId, editedAt,
 * reactions when mapping the response).
 */
export function apiAddComment(
  projectId: string,
  taskId: string,
  text: string,
  parentId?: string,
  fileIds: string[] = [],
  mentionedUserIds: string[] = [],
) {
  return apiCallWithData<{ comment: { id: string; [key: string]: unknown } }>(
    `/api/projects/${projectId}/comments`,
    json('POST', { taskId, text, parentId, fileIds, mentionedUserIds }),
  );
}

/** PATCH /api/comments/:commentId — edit a comment. */
export function apiEditComment(commentId: string, text: string) {
  return apiCall(`/api/comments/${commentId}`, json('PATCH', { text }));
}

/** DELETE /api/comments/:commentId — delete a comment. */
export function apiDeleteComment(commentId: string) {
  return apiCall(`/api/comments/${commentId}`, { method: 'DELETE' });
}

/** PATCH /api/files/:fileId — persist or clear a task attachment. */
export function apiLinkFile(fileId: string, taskId: string, linked = true) {
  return apiCall(`/api/files/${fileId}`, json('PATCH', { taskId, linked }));
}

/** POST /api/comments/:commentId/reactions — add a reaction. */
export function apiAddReaction(commentId: string, emoji: string) {
  return apiCall(`/api/comments/${commentId}/reactions`, json('POST', { emoji }));
}

/** DELETE /api/comments/:commentId/reactions?emoji=xxx — remove a reaction. */
export function apiRemoveReaction(commentId: string, emoji: string) {
  return apiCall(`/api/comments/${commentId}/reactions?emoji=${encodeURIComponent(emoji)}`, { method: 'DELETE' });
}

/* ----------------------------- Tag mutations ----------------------------- */

/** POST /api/tasks/:taskId/tags — apply a tag. */
export function apiAddTaskTag(taskId: string, tagId: string) {
  return apiCall(`/api/tasks/${taskId}/tags`, json('POST', { tagId }));
}

/** DELETE /api/tasks/:taskId/tags?tagId=xxx — remove a tag. */
export function apiRemoveTaskTag(taskId: string, tagId: string) {
  return apiCall(`/api/tasks/${taskId}/tags?tagId=${tagId}`, { method: 'DELETE' });
}

/* -------------------------- Follower mutations -------------------------- */

/** POST /api/tasks/:taskId/followers — follow a task. */
export function apiFollowTask(taskId: string) {
  return apiCall(`/api/tasks/${taskId}/followers`, { method: 'POST' });
}

/** DELETE /api/tasks/:taskId/followers — unfollow a task. */
export function apiUnfollowTask(taskId: string) {
  return apiCall(`/api/tasks/${taskId}/followers`, { method: 'DELETE' });
}

/* -------------------------- Section mutations -------------------------- */

/**
 * POST /api/projects/:projectId/sections — create a section.
 *
 * Returns the server-created section so the store can replace the optimistic
 * temp id with the canonical server id.
 */
export function apiCreateSection(projectId: string, name: string, position?: number) {
  return apiCallWithData<{ section: { id: string; [key: string]: unknown } }>(
    `/api/projects/${projectId}/sections`,
    json('POST', { name, ...(position !== undefined ? { position } : {}) }),
  );
}

/** PATCH /api/projects/:projectId/sections/:sectionId — rename/reorder/collapse. */
export function apiUpdateSection(
  projectId: string,
  sectionId: string,
  patch: { name?: string; position?: number; collapsed?: boolean },
) {
  return apiCall(`/api/projects/${projectId}/sections/${sectionId}`, json('PATCH', patch));
}

/** DELETE /api/projects/:projectId/sections/:sectionId — delete a section. */
export function apiDeleteSection(projectId: string, sectionId: string) {
  return apiCall(`/api/projects/${projectId}/sections/${sectionId}`, { method: 'DELETE' });
}

/* ------------------------------ Tag mutations ----------------------------- */

/**
 * POST /api/projects/:projectId/tags — create a project tag.
 * Returns the server-created tag so the store can reconcile the temp id.
 */
export function apiCreateTag(
  projectId: string,
  input: { name: string; color?: string },
) {
  return apiCallWithData<{ tag: { id: string; name: string; color: string } }>(
    `/api/projects/${projectId}/tags`,
    json('POST', input),
  );
}

/** DELETE /api/projects/:projectId/tags/:tagId — delete a project tag. */
export function apiDeleteTag(projectId: string, tagId: string) {
  return apiCall(`/api/projects/${projectId}/tags/${tagId}`, { method: 'DELETE' });
}

/* --------------------------- Time-log mutations ------------------------- */

/**
 * POST /api/tasks/:taskId/time-logs — log time on a task.
 *
 * Returns the server-created time-log so the store can reconcile the temp id.
 */
export function apiAddTimeLog(
  taskId: string,
  input: { minutes: number; note?: string; loggedAt?: string },
) {
  return apiCallWithData<{ timeLog: { id: string; [key: string]: unknown } }>(
    `/api/tasks/${taskId}/time-logs`,
    json('POST', input),
  );
}

/** DELETE /api/tasks/:taskId/time-logs/:logId — delete a time-log entry. */
export function apiDeleteTimeLog(taskId: string, logId: string) {
  return apiCall(`/api/tasks/${taskId}/time-logs/${logId}`, { method: 'DELETE' });
}

/* ------------------------- Project mutations ------------------------- */

interface CreateProjectPayload {
  name: string;
  description?: string;
  color?: string;
  startDate?: string;
  endDate?: string;
}

/** POST /api/workspaces/:workspaceId/projects — create a blank project. */
export function apiCreateProject(workspaceId: string, input: CreateProjectPayload) {
  return apiCallWithData<{ project: Record<string, unknown> }>(
    `/api/workspaces/${workspaceId}/projects`,
    json('POST', input),
  );
}

/** Create a project and its template contents atomically. */
export function apiCreateProjectFromTemplate(
  workspaceId: string,
  input: CreateProjectPayload & { templateId: string; startDate: string; endDate: string },
) {
  return apiCallWithData<{ project: Record<string, unknown> }>(
    `/api/workspaces/${workspaceId}/projects/from-template`,
    json('POST', input),
  );
}

/** PATCH /api/projects/:projectId — update project fields (name, description, color, dates). */
export function apiUpdateProject(projectId: string, patch: Record<string, unknown>) {
  return apiCall(`/api/projects/${projectId}`, json('PATCH', patch));
}

/** Set a user's per-project favourite preference idempotently. */
export function apiSetProjectFavorite(projectId: string, favorite: boolean) {
  return apiCall(`/api/projects/${projectId}`, json('PATCH', { favorite }));
}

/** DELETE /api/projects/:projectId — permanently remove a project. */
export function apiDeleteProject(projectId: string) {
  return apiCall(`/api/projects/${projectId}`, { method: 'DELETE' });
}

/** POST /api/projects/:projectId/archive — soft-delete (archive) a project. */
export function apiArchiveProject(projectId: string) {
  return apiCall(`/api/projects/${projectId}/archive`, { method: 'POST' });
}

/** POST /api/projects/:projectId/restore — restore an archived project. */
export function apiRestoreProject(projectId: string) {
  return apiCall(`/api/projects/${projectId}/restore`, { method: 'POST' });
}

/* ---------------------- Project member mutations --------------------- */

/** GET /api/projects/:projectId/members — list project members. */
export async function apiListProjectMembers(projectId: string) {
  try {
    const res = await fetch(`/api/projects/${projectId}/members`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as { members: { userId: string; role: string }[] };
    return { ok: true as const, members: data.members };
  } catch {
    return { ok: false as const, error: 'Network error' };
  }
}

/** POST /api/projects/:projectId/members — add a member. */
export function apiAddProjectMember(
  projectId: string,
  userId: string,
  role: string = 'MEMBER',
) {
  return apiCall(`/api/projects/${projectId}/members`, json('POST', { userId, role }));
}

/** DELETE /api/projects/:projectId/members/:userId — remove a member (or leave). */
export function apiRemoveProjectMember(projectId: string, userId: string) {
  return apiCall(`/api/projects/${projectId}/members/${userId}`, { method: 'DELETE' });
}

/** PATCH /api/projects/:projectId/members/:userId — update a member's role. */
export function apiUpdateProjectMember(projectId: string, userId: string, role: string) {
  return apiCall(`/api/projects/${projectId}/members/${userId}`, json('PATCH', { role }));
}

/* --------------------------- RAID log mutations ------------------------ */

export interface RaidItemPayload {
  type: string;
  description: string;
  owner?: string | null;
  impact: string;
  status: string;
  dateRaised?: string;
}

/** GET /api/projects/:projectId/raid — list RAID items. */
export async function apiListRaidItems(projectId: string) {
  try {
    const res = await fetch(`/api/projects/${projectId}/raid`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as {
      items: {
        id: string; type: string; description: string; ownerId: string | null;
        impact: string; status: string; dateRaised: string;
      }[];
    };
    // Map the server row (ownerId) onto the view model (owner: user id).
    return {
      ok: true as const,
      items: data.items.map((i) => ({
        id: i.id, type: i.type, description: i.description,
        owner: i.ownerId ?? '', impact: i.impact, status: i.status,
        dateRaised: typeof i.dateRaised === 'string' ? i.dateRaised.slice(0, 10) : '',
      })),
    };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : 'Network error' };
  }
}

/** POST /api/projects/:projectId/raid — log a RAID item. */
export function apiCreateRaidItem(projectId: string, input: RaidItemPayload) {
  return apiCallWithData<{ item: { id: string } }>(
    `/api/projects/${projectId}/raid`,
    json('POST', input),
  );
}

/** PATCH /api/projects/:projectId/raid/:itemId — update a RAID item. */
export function apiUpdateRaidItem(projectId: string, itemId: string, patch: Partial<RaidItemPayload>) {
  return apiCall(`/api/projects/${projectId}/raid/${itemId}`, json('PATCH', patch));
}

/** DELETE /api/projects/:projectId/raid/:itemId — remove a RAID item. */
export function apiDeleteRaidItem(projectId: string, itemId: string) {
  return apiCall(`/api/projects/${projectId}/raid/${itemId}`, { method: 'DELETE' });
}

/* ----------------- Project status update mutations ------------------- */

/** POST /api/projects/:projectId/status-updates — post a status update. */
export function apiCreateProjectStatusUpdate(
  projectId: string,
  input: { text: string; color: 'green' | 'yellow' | 'red' },
) {
  return apiCallWithData<{ update: { id: string; [key: string]: unknown } }>(
    `/api/projects/${projectId}/status-updates`,
    json('POST', input),
  );
}

/** DELETE /api/projects/:projectId/status-updates/:updateId — delete a status update. */
export function apiDeleteProjectStatusUpdate(projectId: string, updateId: string) {
  return apiCall(`/api/projects/${projectId}/status-updates/${updateId}`, { method: 'DELETE' });
}

/* --------------------- Key result mutations -------------------------- */

/** PATCH /api/workspaces/:wid/goals/:goalId/key-results/:krId — update a KR. */
export function apiUpdateKeyResult(
  workspaceId: string,
  goalId: string,
  krId: string,
  patch: Record<string, unknown>,
) {
  return apiCall(
    `/api/workspaces/${workspaceId}/goals/${goalId}/key-results/${krId}`,
    json('PATCH', patch),
  );
}

/** DELETE /api/workspaces/:wid/goals/:goalId/key-results/:krId — delete a KR. */
export function apiDeleteKeyResult(
  workspaceId: string,
  goalId: string,
  krId: string,
) {
  return apiCall(
    `/api/workspaces/${workspaceId}/goals/${goalId}/key-results/${krId}`,
    { method: 'DELETE' },
  );
}

/* ----------------------- Form mutations ------------------------------ */

/** PATCH /api/projects/:projectId/forms/:formId — update form fields/isActive. */
export function apiUpdateForm(projectId: string, formId: string, patch: Record<string, unknown>) {
  return apiCall(`/api/projects/${projectId}/forms/${formId}`, json('PATCH', patch));
}

/** GET /api/projects/:projectId/forms/:formId/submissions — list submissions. */
export async function apiListFormSubmissions(projectId: string, formId: string) {
  try {
    const res = await fetch(`/api/projects/${projectId}/forms/${formId}/submissions`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as { submissions: unknown[] };
    return { ok: true as const, submissions: data.submissions };
  } catch {
    return { ok: false as const, error: 'Network error' };
  }
}

/* -------------------- Custom-field value mutations -------------------- */

/**
 * POST /api/tasks/:taskId/custom-fields — set a custom-field value on a task.
 *
 * Accepts either `{ fieldId, value }` (server-side field id) or `{ key, value }`
 * (the project-unique key that the frontend `CustomColumn` carries). The
 * server resolves the field and verifies it belongs to the same project as
 * the task.
 */
export function apiSetTaskCustomField(
  taskId: string,
  input: { fieldId?: string; key?: string; value: string | null },
) {
  return apiCall(`/api/tasks/${taskId}/custom-fields`, json('POST', input));
}

/** DELETE /api/tasks/:taskId/custom-fields/:fieldId — clear a custom-field value. */
export function apiDeleteTaskCustomField(taskId: string, fieldId: string) {
  return apiCall(`/api/tasks/${taskId}/custom-fields/${fieldId}`, { method: 'DELETE' });
}

/** GET /api/tasks/:taskId/custom-fields — list custom-field values for a task. */
export async function apiListTaskCustomFields(taskId: string) {
  try {
    const res = await fetch(`/api/tasks/${taskId}/custom-fields`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as {
      values: { fieldId: string; value: string | null; field: { key: string } }[];
    };
    return { ok: true as const, values: data.values };
  } catch {
    return { ok: false as const, error: 'Network error' };
  }
}

/* -------------------- Custom-field definition mutations ------------------ */

/**
 * POST /api/projects/:projectId/custom-fields — create a project custom-field
 * definition. Returns the server-created field so the store can keep the
 * local `CustomColumn` in sync with the server-side `fieldId`.
 */
export function apiCreateCustomField(
  projectId: string,
  input: { key: string; label: string; type: 'text' | 'number' | 'date' | 'select'; options?: string[] },
) {
  return apiCallWithData<{ field: { id: string; [key: string]: unknown } }>(
    `/api/projects/${projectId}/custom-fields`,
    json('POST', input),
  );
}

/** DELETE /api/projects/:projectId/custom-fields/:fieldId — delete a field definition. */
export function apiDeleteCustomField(projectId: string, fieldId: string) {
  return apiCall(`/api/projects/${projectId}/custom-fields/${fieldId}`, { method: 'DELETE' });
}

/**
 * PATCH /api/projects/:projectId/custom-fields/:fieldId — rename a field
 * definition (label-only). Values on tasks are preserved: key and type are
 * untouched, so nothing cascades.
 */
export function apiRenameCustomField(projectId: string, fieldId: string, label: string) {
  return apiCallWithData<{ field: { id: string; key: string; label: string } }>(
    `/api/projects/${projectId}/custom-fields/${fieldId}`,
    json('PATCH', { label }),
  );
}

/** GET /api/projects/:projectId/custom-fields — list field definitions. */
export async function apiListCustomFields(projectId: string) {
  try {
    const res = await fetch(`/api/projects/${projectId}/custom-fields`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as {
      fields: { id: string; key: string; label: string; type: string; options?: string[] }[];
    };
    return { ok: true as const, fields: data.fields };
  } catch {
    return { ok: false as const, error: 'Network error' };
  }
}

/* --------------------- Budget mutations ------------------------------ */

/** PATCH /api/projects/:projectId/budgets/:budgetId — update budget fields. */
export function apiUpdateBudget(projectId: string, budgetId: string, patch: Record<string, unknown>) {
  return apiCall(`/api/projects/${projectId}/budgets/${budgetId}`, json('PATCH', patch));
}

/** GET /api/projects/:projectId/budgets/:budgetId — list expenses for a budget. */
export async function apiListExpenses(projectId: string, budgetId: string) {
  try {
    const res = await fetch(`/api/projects/${projectId}/budgets/${budgetId}`);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false as const, error: extractErrorMessage(errBody, res.status) };
    }
    const data = (await res.json()) as { expenses: unknown[] };
    return { ok: true as const, expenses: data.expenses };
  } catch {
    return { ok: false as const, error: 'Network error' };
  }
}

/** DELETE /api/projects/:projectId/budgets/:budgetId/expenses/:expenseId — delete an expense. */
export function apiDeleteExpense(projectId: string, budgetId: string, expenseId: string) {
  return apiCall(
    `/api/projects/${projectId}/budgets/${budgetId}/expenses/${expenseId}`,
    { method: 'DELETE' },
  );
}

/* --------------------- Timesheet mutations --------------------------- */

/** PATCH /api/timesheets/:entryId — update an entry (hours, note, date). */
export function apiUpdateTimesheetEntry(entryId: string, patch: Record<string, unknown>) {
  return apiCall(`/api/timesheets/${entryId}`, json('PATCH', patch));
}

/** DELETE /api/timesheets/:entryId — delete an entry (only if not yet submitted). */
export function apiDeleteTimesheetEntry(entryId: string) {
  return apiCall(`/api/timesheets/${entryId}`, { method: 'DELETE' });
}

/** POST /api/timesheets/submit — submit a batch of entries for approval. */
export function apiSubmitTimesheets(entryIds: string[]) {
  return apiCall('/api/timesheets/submit', json('POST', { entryIds }));
}

/** POST /api/timesheets/approve — approve a batch of submitted entries. */
export function apiApproveTimesheets(entryIds: string[]) {
  return apiCall('/api/timesheets/approve', json('POST', { entryIds }));
}
