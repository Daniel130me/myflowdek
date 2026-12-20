import type { LucideIcon } from 'lucide-react';
import {
  CalendarDays,
  ChartGantt,
  ClipboardCheck,
  Columns3,
  FileText,
  ShieldAlert,
  Sparkles,
  Table2,
  Target,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';

/**
 * Copy for the public landing page.
 *
 * Every claim here describes a feature that exists in the app today. Do not
 * add customer logos, testimonials, usage numbers or prices unless the
 * product can back them up.
 */

export interface LandingFeature {
  icon: LucideIcon;
  title: string;
  description: string;
}

/** The project views people can switch between, shown as a row of chips. */
export const PROJECT_VIEWS: ReadonlyArray<{ icon: LucideIcon; label: string }> = [
  { icon: Columns3, label: 'Board' },
  { icon: ChartGantt, label: 'Timeline' },
  { icon: Table2, label: 'Sheet' },
  { icon: CalendarDays, label: 'Calendar' },
];

export const LANDING_FEATURES: ReadonlyArray<LandingFeature> = [
  {
    icon: ChartGantt,
    title: 'Timelines with dependencies',
    description: 'Plan work on a timeline, link tasks that depend on each other and see the critical path.',
  },
  {
    icon: Columns3,
    title: 'Boards, sheets and calendars',
    description: 'Every project opens as a board, timeline, sheet or calendar, so each person works the way they like.',
  },
  {
    icon: ShieldAlert,
    title: 'Risks and issues',
    description: 'Keep a RAID log of risks, assumptions, issues and dependencies next to the work they affect.',
  },
  {
    icon: Target,
    title: 'Goals',
    description: 'Set goals and track progress toward them across your projects.',
  },
  {
    icon: Wallet,
    title: 'Budgets and timesheets',
    description: 'Track spending against budget and log time against tasks.',
  },
  {
    icon: ClipboardCheck,
    title: 'Forms and approvals',
    description: 'Collect requests with forms and route work for sign-off before it moves on.',
  },
  {
    icon: Workflow,
    title: 'Automations',
    description: 'Let rules handle routine updates, like acting on tasks as their due date arrives.',
  },
  {
    icon: FileText,
    title: 'Documents and files',
    description: 'Start project documents from templates and keep files with the project.',
  },
  {
    icon: Users,
    title: 'Team and talent',
    description: 'Invite your team with clear roles, and find outside professionals when you need extra hands.',
  },
  {
    icon: Sparkles,
    title: 'AI assistant',
    description: 'Ask questions about a project and get a summary of where things stand.',
  },
];

export const GETTING_STARTED_STEPS: ReadonlyArray<{ title: string; description: string }> = [
  { title: 'Create your workspace', description: 'Sign up and set up a workspace for your team in a couple of minutes.' },
  { title: 'Start a project', description: 'Begin from a blank project or a template, then add tasks, dates and owners.' },
  { title: 'Bring in your team', description: 'Invite teammates, assign work and follow progress from one place.' },
];
