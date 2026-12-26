import { db } from '@/server/db/client';
import { Prisma } from '@prisma/client';
import { AuthError } from '@/server/auth/authorization';
import { PROJECT_TEMPLATES } from '@/features/core/model/templates';
import { scheduleTemplateTasks } from '@/features/core/model/template-schedule';
import { todayIn } from '@/shared/time/time-zone';
import type { ProjectTemplate } from '@/features/core/model/types';
import { randomUUID } from 'node:crypto';
import { DEFAULT_PROJECT_COLOR } from './constants';
import type {
  CreateProjectFromTemplateInput,
  CreateProjectInput,
  UpdateProjectInput,
} from './schemas';

/**
 * Project service — all project business logic lives here.
 *
 * The creator of a project is always the authenticated user (ownerId comes
 * from the session, never from the browser). A ProjectMember row with OWNER
 * role is created in the same transaction.
 */

/** Shape returned by list/detail queries — safe public fields + counts. */
const projectSelect = {
  id: true,
  name: true,
  description: true,
  color: true,
  startDate: true,
  endDate: true,
  isArchived: true,
  ownerId: true,
  workspaceId: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { members: true, tasks: true } },
} as const;

/**
 * Create a project within a workspace.
 *
 * Transaction:
 *   1. Create the Project (ownerId = session user, workspaceId from URL).
 *   2. Create a ProjectMember row with OWNER role for the creator.
 *
 * The caller must have already been verified as a workspace member with
 * permission to create projects (requireWorkspaceRole in the route).
 */
export async function createProject(
  workspaceId: string,
  ownerId: string,
  input: CreateProjectInput,
) {
  const project = await db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        color: input.color ?? DEFAULT_PROJECT_COLOR,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
        ownerId,
        workspaceId,
      },
      select: projectSelect,
    });

    await tx.projectMember.create({
      data: {
        projectId: project.id,
        userId: ownerId,
        role: 'OWNER',
        isFavorite: false,
      },
    });

    return project;
  });

  return { ...project, role: 'OWNER' as const, isFavorite: false };
}

/** Look up a built-in template by id, or fail with a 404. */
export function findProjectTemplate(templateId: string): ProjectTemplate {
  const template = PROJECT_TEMPLATES.find((candidate) => candidate.id === templateId);
  if (!template) throw new AuthError('Project template not found', 404);
  return template;
}

export interface SeedTemplateOptions {
  projectId: string;
  /** Recorded as the creator of every seeded task. */
  createdById: string;
  /** YYYY-MM-DD — the plan's day 0. */
  startDate: string;
  /** YYYY-MM-DD — when given, the plan is fitted to end on this day. */
  finishBy?: string | null;
  /**
   * Who the seeded tasks are assigned to. Template data carries demo ids
   * (`u1`, `u5`…) that are not real memberships, so they are never used;
   * callers pass a real member id or null.
   */
  assigneeId: string | null;
}

/**
 * Write a template's tags, custom fields, tasks and dependencies into an
 * existing project, inside the caller's transaction.
 *
 * Template task IDs only describe dependency edges. The database receives
 * fresh server-generated IDs, and dependency rows are remapped after every
 * new task ID is known. Four createMany calls in total, whatever the size.
 *
 * Returns the YYYY-MM-DD day the scheduled plan ends.
 */
export async function seedTemplateIntoProject(
  tx: Prisma.TransactionClient,
  template: ProjectTemplate,
  options: SeedTemplateOptions,
): Promise<string> {
  const { projectId, createdById, startDate, finishBy, assigneeId } = options;

  if (template.tags.length > 0) {
    await tx.tag.createMany({
      data: template.tags.map((tag) => ({ projectId, name: tag.name, color: tag.color })),
    });
  }

  if (template.customCols.length > 0) {
    await tx.customField.createMany({
      data: template.customCols.map((field) => ({
        projectId,
        key: field.key,
        label: field.label,
        type: field.type,
        options: field.options ?? undefined,
      })),
    });
  }

  const schedule = scheduleTemplateTasks(template.generateTasks(projectId, startDate), startDate, finishBy);
  const taskIds = new Map(schedule.tasks.map((task) => [task.templateTaskId, randomUUID()]));

  if (schedule.tasks.length > 0) {
    await tx.task.createMany({
      data: schedule.tasks.map((task, index) => ({
        id: taskIds.get(task.templateTaskId)!,
        projectId,
        name: task.name,
        status: 'backlog',
        priority: task.priority,
        startDate: new Date(task.start),
        dueDate: new Date(task.dueDate),
        duration: task.duration,
        progress: 0,
        sortOrder: index,
        isMilestone: task.milestone,
        createdById,
        assigneeId,
      })),
    });

    const dependencies = schedule.tasks.flatMap((task) =>
      task.deps
        .filter((dependencyId) => taskIds.has(dependencyId))
        .map((dependencyId) => ({
          taskId: taskIds.get(task.templateTaskId)!,
          dependsOnId: taskIds.get(dependencyId)!,
        })),
    );
    if (dependencies.length > 0) {
      await tx.taskDependency.createMany({ data: dependencies });
    }
  }

  return schedule.end;
}

/**
 * Create a project and all template-owned records atomically. The plan is
 * fitted between the chosen start and end dates.
 */
export async function createProjectFromTemplate(
  workspaceId: string,
  ownerId: string,
  input: CreateProjectFromTemplateInput,
) {
  const template = findProjectTemplate(input.templateId);

  const project = await db.$transaction(async (tx) => {
    const createdProject = await tx.project.create({
      data: {
        name: input.name,
        description: input.description ?? template.description,
        color: input.color ?? template.color ?? DEFAULT_PROJECT_COLOR,
        startDate: new Date(input.startDate),
        endDate: new Date(input.endDate),
        ownerId,
        workspaceId,
      },
      select: projectSelect,
    });

    await tx.projectMember.create({
      data: { projectId: createdProject.id, userId: ownerId, role: 'OWNER' },
    });

    await seedTemplateIntoProject(tx, template, {
      projectId: createdProject.id,
      createdById: ownerId,
      startDate: input.startDate.slice(0, 10),
      finishBy: input.endDate.slice(0, 10),
      assigneeId: null,
    });

    return createdProject;
  });

  return { ...project, role: 'OWNER' as const, isFavorite: false };
}

/**
 * List projects in a workspace that the user is a member of.
 *
 * Single query with a relation filter on ProjectMember — returns only
 * projects the user can access, with their per-user isFavorite flag.
 */
export async function listProjectsForUser(
  workspaceId: string,
  userId: string,
  includeArchived: boolean,
) {
  const memberships = await db.projectMember.findMany({
    where: {
      userId,
      project: {
        workspaceId,
        ...(includeArchived ? {} : { isArchived: false }),
      },
    },
    select: {
      role: true,
      isFavorite: true,
      project: {
        select: {
          ...projectSelect,
          // Member profiles ride along so project cards can render real
          // names/colours without one extra request per project.
          members: {
            select: {
              userId: true,
              user: { select: { name: true, email: true, avatarColor: true, jobTitle: true } },
            },
          },
        },
      },
    },
    orderBy: { project: { updatedAt: 'desc' } },
  });

  const projectIds = memberships.map(({ project }) => project.id);
  if (projectIds.length === 0) return [];

  // These grouped queries have constant query count and return aggregate rows
  // only; task bodies never cross the database boundary for portfolio cards.
  // Calendar deadlines are inclusive: tasks dated today are not overdue.
  // "Today" is the VIEWER's own calendar day (their time zone), compared with
  // due dates stored as calendar dates at UTC midnight — so a task due today
  // is not counted overdue in Tokyo while it is still yesterday in UTC.
  const viewer = await db.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  const today = new Date(`${todayIn(viewer?.timezone)}T00:00:00.000Z`);
  const [taskTotals, completedTotals, overdueTotals] = await Promise.all([
    db.task.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds } },
      _count: { _all: true },
      _avg: { progress: true },
    }),
    db.task.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds }, status: 'done' },
      _count: { _all: true },
    }),
    db.task.groupBy({
      by: ['projectId'],
      where: {
        projectId: { in: projectIds },
        status: { not: 'done' },
        dueDate: { lt: today },
      },
      _count: { _all: true },
    }),
  ]);

  const taskStats = new Map(taskTotals.map((row) => [row.projectId, row]));
  const completedByProject = new Map(
    completedTotals.map((row) => [row.projectId, row._count._all]),
  );
  const overdueByProject = new Map(
    overdueTotals.map((row) => [row.projectId, row._count._all]),
  );

  return memberships.map(({ project, role, isFavorite }) => {
    const { members, ...publicProject } = project;
    const totals = taskStats.get(project.id);
    return {
      ...publicProject,
      members: members.map(({ userId: memberId }) => memberId),
      memberProfiles: members.map(({ userId: memberId, user }) => ({
        id: memberId,
        name: user.name ?? user.email,
        avatarColor: user.avatarColor,
        jobTitle: user.jobTitle,
      })),
      role,
      isFavorite,
      portfolio: {
        taskCount: totals?._count._all ?? 0,
        completedTaskCount: completedByProject.get(project.id) ?? 0,
        averageProgress: Math.round(totals?._avg.progress ?? 0),
        overdueTaskCount: overdueByProject.get(project.id) ?? 0,
        memberCount: members.length,
      },
    };
  });
}

/** Get a single project's details. Assumes membership was already verified. */
export async function getProject(projectId: string) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: projectSelect,
  });
  if (!project) {
    throw new AuthError('Project not found', 404);
  }
  return project;
}

/** Update a project's editable fields. */
export async function updateProject(projectId: string, input: UpdateProjectInput) {
  try {
    const current = await db.project.findUnique({ where: { id: projectId }, select: { startDate: true, endDate: true } });
    if (!current) throw new AuthError('Project not found', 404);
    const start = input.startDate === undefined ? current.startDate : input.startDate ? new Date(input.startDate) : null;
    const end = input.endDate === undefined ? current.endDate : input.endDate ? new Date(input.endDate) : null;
    if (start && end && end.getTime() < start.getTime()) throw new AuthError('End date cannot be before start date', 400);
    return await db.project.update({
      where: { id: projectId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.startDate !== undefined
          ? { startDate: input.startDate ? new Date(input.startDate) : null }
          : {}),
        ...(input.endDate !== undefined
          ? { endDate: input.endDate ? new Date(input.endDate) : null }
          : {}),
      },
      select: projectSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AuthError('Project not found', 404);
    }
    throw err;
  }
}

/** Archive a project (soft-delete — data is preserved). */
export async function archiveProject(projectId: string) {
  try {
    return await db.project.update({
      where: { id: projectId },
      data: { isArchived: true },
      select: projectSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AuthError('Project not found', 404);
    }
    throw err;
  }
}

/** Restore an archived project. */
export async function restoreProject(projectId: string) {
  try {
    return await db.project.update({
      where: { id: projectId },
      data: { isArchived: false },
      select: projectSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AuthError('Project not found', 404);
    }
    throw err;
  }
}

/**
 * Delete a project permanently. Cascading deletes remove tasks, tags,
 * comments, files, etc. (per schema onDelete: Cascade on Project).
 *
 * This is a hard delete — prefer archiveProject for soft removal.
 */
export async function deleteProject(projectId: string) {
  try {
    await db.project.delete({ where: { id: projectId } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AuthError('Project not found', 404);
    }
    throw err;
  }
}

/** Set the per-user favourite flag idempotently in a single query. */
export async function setProjectFavorite(
  projectId: string,
  userId: string,
  isFavorite: boolean,
) {
  try {
    return await db.projectMember.update({
      where: { projectId_userId: { projectId, userId } },
      data: { isFavorite },
      select: { isFavorite: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new AuthError('Project membership not found', 404);
    }
    throw err;
  }
}
