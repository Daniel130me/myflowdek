/**
 * Areas of the app counted for usage analytics.
 *
 * Only these keys are ever stored, so the counts can't hold page addresses,
 * ids or anything a person typed. A path that matches no area isn't counted.
 */

/** Views inside a project, keyed by the path segment after /projects/:id/. */
const PROJECT_VIEWS = {
  overview: 'Project dashboard',
  board: 'Board',
  tasks: 'Task list',
  timeline: 'Timeline',
  sheet: 'Sheet',
  calendar: 'Calendar',
  raid: 'RAID log',
  files: 'Files',
  documents: 'Documents',
  team: 'Team',
  reports: 'Reports',
  dependencies: 'Dependencies',
  budgets: 'Project budgets',
  approvals: 'Project approvals',
  automations: 'Project automations',
  forms: 'Project forms',
} as const;

/** Top-level pages, keyed by their first path segment. */
const TOP_LEVEL = {
  today: 'Today',
  'my-tasks': 'My tasks',
  inbox: 'Inbox',
  goals: 'Goals',
  automations: 'Automations',
  forms: 'Forms',
  approvals: 'Approvals',
  budgets: 'Budgets',
  timesheets: 'Timesheets',
  ai: 'AI assistant',
  settings: 'Settings',
} as const;

/** Talent network pages, keyed by the segment after /talent/. */
const TALENT_VIEWS = {
  home: 'Freelancer home',
  opportunities: 'Opportunities',
  engagements: 'Contracts',
  invitations: 'Talent invitations',
  profile: 'Freelancer profile',
  professionals: 'Freelancer profiles (viewed)',
} as const;

const PORTFOLIO_AREA = 'projects';
const TALENT_DIRECTORY_AREA = 'talent';

/** Every area key with its label, for validation and the admin page. */
export const USAGE_AREA_LABELS: Readonly<Record<string, string>> = {
  [PORTFOLIO_AREA]: 'All projects',
  [TALENT_DIRECTORY_AREA]: 'Talent directory',
  ...TOP_LEVEL,
  ...Object.fromEntries(Object.entries(PROJECT_VIEWS).map(([view, label]) => [`project-${view}`, label])),
  ...Object.fromEntries(Object.entries(TALENT_VIEWS).map(([view, label]) => [`talent-${view}`, label])),
};

/** Own keys only: `in` would also match inherited names such as "constructor". */
function hasKey(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function isUsageArea(value: unknown): value is string {
  return typeof value === 'string' && hasKey(USAGE_AREA_LABELS, value);
}

/** The area a path belongs to, or null when it isn't one we count. */
export function usageAreaForPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const segments = pathname.split(/[?#]/, 1)[0].split('/').filter(Boolean);
  const [first, second, third] = segments;
  if (!first) return null;

  if (first === 'projects') {
    // /projects and /projects/new are the portfolio; /projects/:id/<view> is a view.
    if (!second || second === 'new') return PORTFOLIO_AREA;
    return third && hasKey(PROJECT_VIEWS, third) ? `project-${third}` : null;
  }
  if (first === 'talent') {
    if (!second) return TALENT_DIRECTORY_AREA;
    return hasKey(TALENT_VIEWS, second) ? `talent-${second}` : null;
  }
  return hasKey(TOP_LEVEL, first) ? first : null;
}
