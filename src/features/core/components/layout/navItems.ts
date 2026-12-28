'use client';

import {
  LayoutGrid, GanttChartSquare, KanbanSquare, ListChecks, Users, BarChart3,
  ShieldAlert, FolderOpen, BookOpen, Calendar as CalendarIcon, Table2, MoreHorizontal,
  CheckSquare, Link2, Inbox, Target, Zap, FileText, CheckCircle, DollarSign, Clock, Sparkles, BriefcaseBusiness, Sun,
  Home, Search, Mail, Handshake, UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';

/**
 * Typed navigation model.
 *
 * Before this refactor nav items carried opaque view-id strings
 * ('dashboard', 'deps', '_fav_<id>'…) that components translated to routes
 * through the string-switch `getRouteForView()` — a parallel routing system
 * layered on top of the App Router. Items now carry typed href builders from
 * the canonical `routes` module, so navigation is a plain `<Link href>` /
 * `router.push(routes.*)` and the active state is derived from the pathname.
 */

export interface NavItem {
  /** Stable identifier (tests, aria, keyboard shortcuts). Not a route. */
  id: string;
  label: string;
  icon: LucideIcon;
  /**
   * Canonical href. Project-scoped items require `projectId`; workspace-level
   * items ignore the argument. Project-scoped builders must degrade to the
   * workspace portfolio route when called without a project: disabled links
   * still render an href attribute, so it must stay a valid destination
   * (never a literal "undefined" segment).
   */
  href: (projectId?: string) => string;
  /**
   * True when the destination only exists inside an open project — such items
   * are disabled (not hidden) while no project is open (audit H-12).
   */
  requiresProject?: boolean;
}

/**
 * Whether a nav item should render as active for the given pathname.
 *
 * Prefix matching: a section stays highlighted on its detail pages
 * (`/projects/:id/tasks/:taskId` keeps "Tasks" lit). The workspace "All
 * Projects" entry is exact-match so it does not light up inside a project.
 */
export function isNavItemActive(item: NavItem, pathname: string, projectId?: string): boolean {
  const target = item.href(projectId);
  if (target === routes.projects()) return pathname === target;
  return pathname === target || pathname.startsWith(`${target}/`);
}

export const NAV: NavItem[] = [
  { id: 'today', label: 'Today', icon: Sun, href: () => routes.today() },
  { id: 'mytasks', label: 'My Tasks', icon: CheckSquare, href: () => routes.myTasks() },
  { id: 'talent', label: 'Talent Network', icon: BriefcaseBusiness, href: () => routes.talentDirectory() },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, href: p => (p ? routes.projectOverview(p) : routes.projects()), requiresProject: true },
  { id: 'timeline', label: 'Timeline', icon: GanttChartSquare, href: p => (p ? routes.projectTimeline(p) : routes.projects()), requiresProject: true },
  { id: 'board', label: 'Board', icon: KanbanSquare, href: p => (p ? routes.projectBoard(p) : routes.projects()), requiresProject: true },
  { id: 'sheet', label: 'Sheet', icon: Table2, href: p => (p ? routes.projectSheet(p) : routes.projects()), requiresProject: true },
  { id: 'tasks', label: 'Tasks', icon: ListChecks, href: p => (p ? routes.projectTasks(p) : routes.projects()), requiresProject: true },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon, href: p => (p ? routes.projectCalendar(p) : routes.projects()), requiresProject: true },
  { id: 'raid', label: 'RAID Log', icon: ShieldAlert, href: p => (p ? routes.projectRaid(p) : routes.projects()), requiresProject: true },
  { id: 'files', label: 'Files', icon: FolderOpen, href: p => (p ? routes.projectFiles(p) : routes.projects()), requiresProject: true },
  { id: 'documents', label: 'Documents', icon: BookOpen, href: p => (p ? routes.projectDocuments(p) : routes.projects()), requiresProject: true },
  { id: 'team', label: 'Team', icon: Users, href: p => (p ? routes.projectTeam(p) : routes.projects()), requiresProject: true },
  { id: 'reports', label: 'Reports', icon: BarChart3, href: p => (p ? routes.projectReports(p) : routes.projects()), requiresProject: true },
  { id: 'deps', label: 'Dependencies', icon: Link2, href: p => (p ? routes.projectDependencies(p) : routes.projects()), requiresProject: true },
  { id: 'inbox', label: 'Inbox', icon: Inbox, href: () => routes.inbox() },
  { id: 'goals', label: 'Goals', icon: Target, href: () => routes.goals() },
  { id: 'automations', label: 'Automations', icon: Zap, href: () => routes.automations() },
  { id: 'forms', label: 'Forms', icon: FileText, href: () => routes.forms() },
  { id: 'approvals', label: 'Approvals', icon: CheckCircle, href: () => routes.approvals() },
  { id: 'budget', label: 'Budget', icon: DollarSign, href: () => routes.budgets() },
  { id: 'timesheets', label: 'Timesheets', icon: Clock, href: () => routes.timesheets() },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles, href: () => routes.ai() },
];

/** Primary entries on the mobile bottom bar (a "More" button is appended). */
export const BOTTOM_NAV: NavItem[] = [
  { id: 'today', label: 'Today', icon: Sun, href: () => routes.today() },
  { id: 'mytasks', label: 'My Tasks', icon: CheckSquare, href: () => routes.myTasks() },
  { id: 'board', label: 'Board', icon: KanbanSquare, href: p => (p ? routes.projectBoard(p) : routes.projects()), requiresProject: true },
  { id: 'tasks', label: 'Tasks', icon: ListChecks, href: p => (p ? routes.projectTasks(p) : routes.projects()), requiresProject: true },
];

/** Overflow sections reached through the bottom bar's "More" sheet. */
export const MORE_NAV: NavItem[] = [
  // Calendar moved here so Today fits on the bottom bar (four items + More).
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon, href: p => (p ? routes.projectCalendar(p) : routes.projects()), requiresProject: true },
  { id: 'talent', label: 'Talent Network', icon: BriefcaseBusiness, href: () => routes.talentDirectory() },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, href: p => (p ? routes.projectOverview(p) : routes.projects()), requiresProject: true },
  { id: 'timeline', label: 'Timeline', icon: GanttChartSquare, href: p => (p ? routes.projectTimeline(p) : routes.projects()), requiresProject: true },
  { id: 'sheet', label: 'Sheet', icon: Table2, href: p => (p ? routes.projectSheet(p) : routes.projects()), requiresProject: true },
  { id: 'raid', label: 'RAID Log', icon: ShieldAlert, href: p => (p ? routes.projectRaid(p) : routes.projects()), requiresProject: true },
  { id: 'files', label: 'Files', icon: FolderOpen, href: p => (p ? routes.projectFiles(p) : routes.projects()), requiresProject: true },
  { id: 'documents', label: 'Documents', icon: BookOpen, href: p => (p ? routes.projectDocuments(p) : routes.projects()), requiresProject: true },
  { id: 'team', label: 'Team', icon: Users, href: p => (p ? routes.projectTeam(p) : routes.projects()), requiresProject: true },
  { id: 'reports', label: 'Reports', icon: BarChart3, href: p => (p ? routes.projectReports(p) : routes.projects()), requiresProject: true },
  { id: 'deps', label: 'Dependencies', icon: Link2, href: p => (p ? routes.projectDependencies(p) : routes.projects()), requiresProject: true },
  { id: 'inbox', label: 'Inbox', icon: Inbox, href: () => routes.inbox() },
  { id: 'goals', label: 'Goals', icon: Target, href: () => routes.goals() },
  { id: 'automations', label: 'Automations', icon: Zap, href: () => routes.automations() },
  { id: 'forms', label: 'Forms', icon: FileText, href: () => routes.forms() },
  { id: 'approvals', label: 'Approvals', icon: CheckCircle, href: () => routes.approvals() },
  { id: 'budget', label: 'Budget', icon: DollarSign, href: () => routes.budgets() },
  { id: 'timesheets', label: 'Timesheets', icon: Clock, href: () => routes.timesheets() },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles, href: () => routes.ai() },
];

/**
 * Navigation for freelancer accounts (no workspace). The same five entries
 * are the desktop sidebar and the mobile bottom bar, so a freelancer finds
 * everything in the same place on any device.
 */
export const FREELANCER_NAV: NavItem[] = [
  { id: 'freelancer-home', label: 'Home', icon: Home, href: () => routes.freelancerHome() },
  { id: 'find-work', label: 'Find work', icon: Search, href: () => routes.talentOpportunities() },
  { id: 'invitations', label: 'Invitations', icon: Mail, href: () => routes.talentInvitations() },
  { id: 'contracts', label: 'Contracts', icon: Handshake, href: () => routes.talentEngagements() },
  { id: 'profile', label: 'Profile', icon: UserRound, href: () => routes.talentProfile() },
];

/** Freelancer entries that only fit the desktop sidebar (the bell covers the inbox on phones). */
export const FREELANCER_EXTRA_NAV: NavItem[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox, href: () => routes.inbox() },
];

/**
 * Top bar title for pages outside a project. Talent pages used to say
 * "All Projects", which made no sense there (and none at all to freelancers).
 */
export function sectionTitleFor(pathname: string, freelancerView: boolean): string {
  const startsWith = (target: string) => pathname === target || pathname.startsWith(`${target}/`);
  if (freelancerView) {
    const match = [...FREELANCER_NAV, ...FREELANCER_EXTRA_NAV].find((item) => startsWith(item.href()));
    if (match) return match.label;
  }
  // Workspace-level pages (Inbox, Goals, Budget…) are titled by their own
  // nav label, so the phone top bar never calls them "All Projects".
  const workspacePage = NAV.find(item => !item.requiresProject && startsWith(item.href()));
  if (workspacePage) return workspacePage.label;
  if (startsWith(routes.settings())) return 'Settings';
  return 'All Projects';
}

/** Icon for the bottom bar's "More" button (kept beside the link items). */
export const MORE_ICON: LucideIcon = MoreHorizontal;
