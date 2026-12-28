/**
 * Canonical route definitions and helper utilities for Swifter Manager.
 */
import { ACCOUNT_FOCUS_QUERY_PARAM, FREELANCER_QUERY_VALUE } from '@/shared/account/account-focus';

export const routes = {
  /** Public landing page; signed-in people are redirected into the app. */
  home: () => '/',

  // Auth routes
  login: () => '/login',
  /** Opens the login page on its sign-up form (read by the login page's `mode` param). */
  signup: () => '/login?mode=signup',
  /** Sign-up form with "Find freelance work" pre-selected (read via ACCOUNT_FOCUS_QUERY_PARAM). */
  signupAsFreelancer: () => `/login?mode=signup&${ACCOUNT_FOCUS_QUERY_PARAM}=${FREELANCER_QUERY_VALUE}`,
  forgotPassword: () => '/forgot-password',
  resetPassword: () => '/reset-password',
  onboarding: () => '/onboarding',
  /** First-run setup for freelancers: a guided profile instead of a workspace. */
  freelancerOnboarding: () => '/onboarding/freelancer',
  verifyEmail: () => '/verify-email',
  /** Opened from the link sent to a new email address. */
  confirmEmailChange: () => '/confirm-email',
  /** Opened from the unsubscribe link in an optional email. */
  unsubscribe: () => '/unsubscribe',
  /** Prefix of invitation links (/invitations/:token). */
  invitations: () => '/invitations',

  /** Prefix of the public legal pages. */
  legal: () => '/legal',

  // Public legal pages (linked from the auth layouts; no session required)
  terms: () => '/legal/terms',
  privacy: () => '/legal/privacy',

  // Public marketing pages (linked from the landing header and footer)
  features: () => '/features',
  pricing: () => '/pricing',
  security: () => '/security',
  freelancers: () => '/freelancers',
  /** Public contact page: the support address and a contact form. */
  contact: () => '/contact',
  /** Public help centre. */
  help: () => '/help',
  helpArticle: (slug: string) => `/help/${encodeURIComponent(slug)}`,

  // Top-level product routes
  projects: () => '/projects',
  newProject: () => '/projects/new',
  myTasks: () => '/my-tasks',
  inbox: () => '/inbox',
  goals: () => '/goals',
  automations: () => '/automations',
  forms: () => '/forms',
  approvals: () => '/approvals',
  /** One-tap page opened from an approval nudge (push or email). Public: the token is the credential. */
  nudgeAction: (token: string) => `/act/${encodeURIComponent(token)}`,
  /** One-tap daily check-in page from a push or email. Public: the token is the credential. */
  checkIn: (token: string) => `/check-in/${encodeURIComponent(token)}`,
  /** The "needs you" home: what needs the signed-in person today. */
  today: () => '/today',
  budgets: () => '/budgets',
  timesheets: () => '/timesheets',
  ai: () => '/ai',
  shortcuts: () => '/shortcuts',
  command: () => '/command',
  settings: () => '/settings',
  admin: () => '/admin',
  talentDirectory: () => '/talent',
  /** A freelancer's home: what needs them, their proposals, contracts and pay. */
  freelancerHome: () => '/talent/home',
  talentInvitations: () => '/talent/invitations',
  talentOpportunities: () => '/talent/opportunities',
  talentOpportunity: (opportunityId: string) => `/talent/opportunities/${encodeURIComponent(opportunityId)}`,
  talentEngagements: () => '/talent/engagements',
  talentEngagement: (engagementId: string) => `/talent/engagements/${encodeURIComponent(engagementId)}`,
  talentProfessional: (slug: string) => `/talent/professionals/${encodeURIComponent(slug)}`,
  talentProfile: () => '/talent/profile',
  /** The bank details section of the professional profile. */
  talentPayouts: () => '/talent/profile#payouts',
  editTalentProfile: () => '/talent/profile/edit',

  // Project workspace routes
  projectOverview: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/overview`,
  projectTasks: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/tasks`,
  projectBoard: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/board`,
  projectTimeline: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/timeline`,
  projectSheet: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/sheet`,
  projectCalendar: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/calendar`,
  projectRaid: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/raid`,
  projectFiles: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/files`,
  projectDocuments: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/documents`,
  projectTeam: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/team`,
  projectReports: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/reports`,
  projectDependencies: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/dependencies`,
  projectAutomations: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/automations`,
  projectForms: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/forms`,
  projectApprovals: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/approvals`,
  projectBudgets: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/budgets`,
  projectShare: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/share`,
  projectCustomFields: (projectId: string) => `/projects/${encodeURIComponent(projectId)}/settings/custom-fields`,

  // Resource overlays / detail routes
  // `taskId` threads the parent for "Add subtask" (audit Table 5.1): the
  // new-task modal reads the `parent` query param and pre-selects it.
  newTask: (projectId: string, taskId?: string) =>
    `/projects/${encodeURIComponent(projectId)}/tasks/new${taskId ? `?parent=${encodeURIComponent(taskId)}` : ''}`,
  task: (projectId: string, taskId: string) => `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
  taskDuplicate: (projectId: string, taskId: string) => `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/duplicate`,
  file: (projectId: string, fileId: string) => `/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`,
};

/**
 * Sections whose path can carry a resource-id tail that belongs to a
 * specific project: /projects/:id/tasks/:taskId and /projects/:id/files/:fileId
 * (plus /duplicate). Switching projects while such a tail is present would
 * address the OLD project's resource under the NEW project's route — a
 * guaranteed 404 (audit Table 5.1) — so those tails collapse to the
 * section root. `new` is a form overlay, not a stored resource, and is
 * safe to keep.
 */
const RESOURCE_ID_SECTIONS = new Set(['tasks', 'files']);

export function replaceProjectInPath(pathname: string, projectId: string): string {
  const parts = pathname.split('/').filter(Boolean);
  // Not inside a project workspace (or malformed): land on the new
  // project's overview.
  if (parts[0] !== 'projects' || parts.length < 2 || !parts[1]) {
    return routes.projectOverview(projectId);
  }

  const section = parts[2];
  if (!section) {
    return routes.projectOverview(projectId);
  }

  // Collapse a resource-id tail (/tasks/<id>, /tasks/<id>/duplicate,
  // /files/<id>) to the section root; keep safe tails (section roots,
  // overlays like /tasks/new, /settings/custom-fields) so switching stays
  // context-preserving wherever it cannot 404.
  const hasResourceIdTail = parts.length > 3 && RESOURCE_ID_SECTIONS.has(section) && parts[3] !== 'new';
  if (hasResourceIdTail) {
    return `/${['projects', encodeURIComponent(projectId), section].join('/')}`;
  }

  parts[1] = encodeURIComponent(projectId);
  return `/${parts.join('/')}`;
}


/**
 * Whether the pathname is the Sheet section of a project workspace. Used to
 * scope keyboard shortcuts (Alt+Arrow indent/outdent) to the grid where they
 * have meaning, replacing the former stringly-typed `activeView === 'sheet'`
 * check. Sheet paths: /projects/:projectId/sheet
 */
export function isProjectSheetPath(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  return parts[0] === 'projects' && parts.length >= 3 && parts[2] === 'sheet';
}

/**
 * The open project id embedded in a project-workspace pathname
 * (/projects/:id/...), or undefined outside one. Consumers: the command
 * palette's active-state matching and project-scoped nav hrefs.
 */
export function getProjectIdFromPathname(pathname: string): string | undefined {
  const parts = pathname.split('/').filter(Boolean);
  return parts[0] === 'projects' && parts[1] ? decodeURIComponent(parts[1]) : undefined;
}
