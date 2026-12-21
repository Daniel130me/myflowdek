import type { LucideIcon } from 'lucide-react';
import {
  Bot,
  Boxes,
  CalendarDays,
  ChartGantt,
  ClipboardCheck,
  Columns3,
  FileText,
  Files,
  FolderSync,
  Fingerprint,
  HardDrive,
  KeyRound,
  Lock,
  ReceiptText,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Table2,
  Target,
  UserPlus,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';

/**
 * Copy for the public marketing pages (landing, features, pricing, security).
 *
 * Every claim here describes a feature that exists in the app today. Do not
 * add customer logos, testimonials, usage numbers or invented prices unless
 * the product can back them up. Pricing claims come from the owner: the
 * product is free for everyone during launch, with no card required.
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

/**
 * Cloud storage providers for project files. Only Google Drive is enabled
 * in the app today (see ACTIVE providers in storage.service.ts); the others
 * are shown as "coming soon" so the page never promises a connection the
 * product cannot make. Flip `available` when a provider is turned on.
 */
export const FILE_STORAGE_PROVIDERS: ReadonlyArray<{ name: string; icon: LucideIcon; available: boolean }> = [
  { name: 'Google Drive', icon: HardDrive, available: true },
  { name: 'OneDrive', icon: HardDrive, available: false },
  { name: 'Dropbox', icon: HardDrive, available: false },
];

/**
 * Bento-grid features for the landing page. `visual` selects the small
 * hand-drawn illustration rendered inside the card; `wide` cards span two
 * columns on large screens.
 */
export interface BentoFeature {
  icon: LucideIcon;
  title: string;
  description: string;
  visual: 'timeline' | 'views' | 'automation' | 'budget' | 'ai' | 'raid' | 'approvals' | 'docs' | 'team' | 'goals';
  wide?: boolean;
}

export const BENTO_FEATURES: ReadonlyArray<BentoFeature> = [
  {
    icon: ChartGantt,
    title: 'Timelines with dependencies',
    description: 'Lay the plan out on a timeline, link tasks that depend on each other, and let the critical path show you what can slip and what cannot.',
    visual: 'timeline',
    wide: true,
  },
  {
    icon: Columns3,
    title: 'Every view your team wants',
    description: 'Board, timeline, sheet and calendar — same project, four ways to work it.',
    visual: 'views',
  },
  {
    icon: Workflow,
    title: 'Automations',
    description: 'Rules handle the routine updates, like acting on tasks as their due date arrives.',
    visual: 'automation',
  },
  {
    icon: Wallet,
    title: 'Budgets and timesheets',
    description: 'Track spending against budget and log hours against tasks, in the same place as the work.',
    visual: 'budget',
  },
  {
    icon: Sparkles,
    title: 'AI assistant',
    description: 'Ask a project a question and get a straight answer about where things stand.',
    visual: 'ai',
  },
  {
    icon: ShieldAlert,
    title: 'Risks and issues (RAID)',
    description: 'A living RAID log — risks, assumptions, issues, dependencies — next to the work it affects.',
    visual: 'raid',
  },
  {
    icon: ClipboardCheck,
    title: 'Forms and approvals',
    description: 'Collect requests with forms and route work for sign-off before it moves on.',
    visual: 'approvals',
    wide: true,
  },
  {
    icon: FileText,
    title: 'Documents from templates',
    description: 'Start briefs, specs and reports from ready-made templates instead of a blank page.',
    visual: 'docs',
  },
  {
    icon: Target,
    title: 'Goals',
    description: 'Set goals and watch progress roll up across your projects.',
    visual: 'goals',
  },
  {
    icon: Users,
    title: 'Teams with clear roles',
    description: 'Invite the team, assign work with clear roles, and keep outside professionals scoped to what they need.',
    visual: 'team',
  },
];

/** Steps for the landing "how it works" strip. */
export const GETTING_STARTED_STEPS: ReadonlyArray<{ title: string; description: string }> = [
  { title: 'Create your workspace', description: 'Sign up and set up a workspace for your team in a couple of minutes — no card, no plan picker.' },
  { title: 'Start a project', description: 'Begin from a blank project or a template, then add tasks, dates and owners.' },
  { title: 'Bring in your team', description: 'Invite teammates, assign work and follow progress from one place.' },
];

/** Landing FAQ, answered without spin. */
export const LANDING_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Can I make money on Swifter Manager?',
    answer: 'Yes. Sign up with "Find freelance work", make a professional profile and teams can invite you to their tasks or accept your proposals. Payments are held safely while you work and sent to your bank when the work is approved.',
  },
  {
    question: 'Is Swifter Manager really free?',
    answer: 'Yes — every feature is free for everyone right now. There is no credit card, no trial clock and no plan picker. When paid plans arrive someday, existing work stays yours and we will always tell you well in advance.',
  },
  {
    question: 'Do you store our files on your servers?',
    answer: 'No. Files live in your own connected Google Drive (OneDrive and Dropbox are coming). Swifter Manager stores only lightweight metadata (names, links, task associations) so the app can show what is where. Your file bytes never sit with us.',
  },
  {
    question: 'What can I actually manage in it?',
    answer: 'Projects with board, timeline, sheet and calendar views, task dependencies, RAID logs, goals, budgets, timesheets, forms, approvals, automations, documents and files — plus an AI assistant that answers questions about a project.',
  },
  {
    question: 'Do my teammates need training to use it?',
    answer: 'The views behave like the tools people already know: a board like a kanban, a sheet like a spreadsheet, a calendar like a calendar. Most teammates only need the view they prefer.',
  },
  {
    question: 'Can I use it solo, or is it team-only?',
    answer: 'Both. Plenty of people run their own projects solo; when the team grows you invite them with clear roles, and nobody collides in someone else\u2019s spreadsheet anymore.',
  },
  {
    question: 'What happens to my data if I stop using it?',
    answer: 'Your projects are yours. Files were always in your own cloud, and your workspace data can be deleted. We do not hold your work hostage.',
  },
];

/**
 * Pricing page data. The product is free for all during launch — owner
 * decision — so the page sells "free, honestly" instead of fake tiers.
 */
export const FREE_PLAN_INCLUDES: ReadonlyArray<{ icon: LucideIcon; title: string; items: string[] }> = [
  {
    icon: ChartGantt,
    title: 'Plan',
    items: ['Projects with board, timeline, sheet and calendar views', 'Task dependencies and the critical path', 'Goals that roll up across projects'],
  },
  {
    icon: Wallet,
    title: 'Track',
    items: ['Budgets with spending tracking', 'Timesheets with hours against tasks', 'Reports on where each project stands'],
  },
  {
    icon: ClipboardCheck,
    title: 'Control',
    items: ['Forms to collect structured requests', 'Approval routing before work moves on', 'RAID log for risks, assumptions, issues and dependencies'],
  },
  {
    icon: Workflow,
    title: 'Automate',
    items: ['Automation rules for routine updates', 'Due-date driven task actions', 'Inbox notifications for what changed'],
  },
  {
    icon: Files,
    title: 'Docs and files',
    items: ['Project documents from templates', 'Files connected to your own Google Drive', 'Files stay in your cloud — we keep metadata only'],
  },
  {
    icon: Users,
    title: 'Team',
    items: ['Clear roles for every teammate', 'Talent network to find outside professionals', 'AI assistant for project questions'],
  },
];

export const PRICING_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'What does "free" actually cover?',
    answer: 'Everything on this page. There are no feature gates, no seat limits to work around and no "upgrade to unlock" badges anywhere in the product.',
  },
  {
    question: 'Why is it free? What is the catch?',
    answer: 'The product is in its launch phase, and the owner wants teams using it before any pricing exists. No card is taken now, none is stored, and there is nothing to cancel.',
  },
  {
    question: 'Will I have to pay later?',
    answer: 'Paid plans may arrive one day — that is normal for software. If they do, we will tell you well in advance, and you will keep access to what you have already built.',
  },
  {
    question: 'Do I need a credit card to sign up?',
    answer: 'No. Sign-up asks for an email and a password. There is no billing page, no card field and no payment connection anywhere.',
  },
  {
    question: 'If it is free, is our data the product?',
    answer: 'No. Your files stay in your own cloud storage and are never uploaded to us. Your workspace content is yours to export or delete.',
  },
];

/** Security page: claims map to implemented behaviour (see docs/ARCHITECTURE.md). */
export const SECURITY_POINTS: ReadonlyArray<{ icon: LucideIcon; title: string; description: string }> = [
  {
    icon: FolderSync,
    title: 'Your files never live with us',
    description: 'Project files stay in your connected Google Drive. Swifter Manager stores metadata — names, links and task associations — so the app can show what is where, but the bytes themselves remain in your cloud, under your account.',
  },
  {
    icon: KeyRound,
    title: 'Provider credentials are encrypted',
    description: 'When you connect a storage provider, the access token is encrypted with a dedicated 32-byte key before it is stored, and it is only decrypted in-memory for the duration of a request.',
  },
  {
    icon: Users,
    title: 'Roles that mean something',
    description: 'Workspace and project permissions come from explicit member roles — owner, admin, contributor and guest — never from a job title or an email domain.',
  },
  {
    icon: ScrollText,
    title: 'An audit log that does not blink',
    description: 'Sensitive actions across the workspace are written to an audit log, so there is always a record of who did what, and when.',
  },
  {
    icon: Lock,
    title: 'Passwords the boring, correct way',
    description: 'Passwords are hashed with bcrypt, never stored in plain text, and sign-in is rate-limited per IP and per account with a widening backoff for repeated failures.',
  },
  {
    icon: Fingerprint,
    title: 'You decide who is inside',
    description: 'Nobody joins a workspace by accident. People get in because you invited them, and offboarding a member never erases the project history they contributed to.',
  },
];

/** Security page: the file-flow explanation, step by step. */
export const FILE_FLOW_STEPS: ReadonlyArray<{ title: string; description: string }> = [
  {
    title: 'You connect your own cloud',
    description: 'Link your Google Drive to your workspace. The connection token is encrypted before it is stored.',
  },
  {
    title: 'Files stay where they are',
    description: 'Anything you attach — or pick from Drive — is referenced, not copied. There is no bucket of ours holding your files.',
  },
  {
    title: 'The app shows you what is where',
    description: 'Lightweight metadata lets files appear beside tasks, timelines and documents, without the bytes ever passing through our servers.',
  },
  {
    title: 'Disconnect and it is done',
    description: 'Remove the connection and the app simply stops seeing the files. They remain in your cloud, exactly as they were.',
  },
];

/** Small chips used in the hero's product window, and on the features page. */
export const HERO_FLOATING_CHIPS: ReadonlyArray<{ icon: LucideIcon; label: string; position: string; delay: number }> = [
  { icon: ChartGantt, label: 'Timeline', position: '-left-6 top-8 lg:-left-10', delay: 0 },
  { icon: Sparkles, label: 'AI summary', position: '-right-4 top-20 lg:-right-8', delay: 1.2 },
  { icon: FolderSync, label: 'Files stay in your Drive', position: '-right-3 -bottom-5 lg:-right-6', delay: 2.1 },
];

export const MARKETING_NAV_LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/features', label: 'Features' },
  { href: '/freelancers', label: 'For freelancers' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/security', label: 'Security' },
  { href: '/#faq', label: 'FAQ' },
];

/*
 * --------------------------------------------------------------------------
 * Freelancers: the "earn on Swifter Manager" story. Every line describes
 * something the product does today (guided profile, invitations and
 * proposals, contract offers, protected payments, naira payouts).
 * --------------------------------------------------------------------------
 */

export const FREELANCER_STEPS: ReadonlyArray<{ title: string; description: string }> = [
  { title: 'Make your profile', description: 'Three short steps: what you do, your skills and your rate. No workspace, no setup beyond that.' },
  { title: 'Get invited or send proposals', description: 'Teams invite you to their tasks, or you answer open work with a proposal. We email you when anything needs you.' },
  { title: 'Agree a contract', description: 'Accept an offer with a clear price, scope and milestones before any work starts.' },
  { title: 'Get paid to your bank', description: 'Clients pay into protected holding first. When they approve your work, the money is sent to your bank account.' },
];

export const FREELANCER_BENEFITS: ReadonlyArray<string> = [
  'Free to join, with no workspace to set up',
  'Real tasks from teams already planning their work here',
  'Paid in naira, straight to your Nigerian bank account',
  'Money is held safely before you start each milestone',
  'Invitations, offers and payments land in your inbox and email',
  'Start your own team workspace any time, from the same account',
];

export const FREELANCER_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Do I need a workspace to freelance?',
    answer: 'No. Choose "Find freelance work" when you sign up and you only set up a professional profile. You can start a team workspace later if you ever want one.',
  },
  {
    question: 'How do I get paid?',
    answer: 'Add your bank account in your profile by picking your bank from the list and typing your account number; the bank confirms the account name. When a client approves your work, the payment for it is sent to that account.',
  },
  {
    question: 'Which currency are payments in?',
    answer: 'Naira. Contracts, proposals and payouts on Swifter Manager are in Nigerian naira for now.',
  },
  {
    question: 'Does it cost anything?',
    answer: 'Joining and making a profile are free. A service fee is taken from each payment, and every contract shows the fee and what you take home before money moves.',
  },
  {
    question: 'Who sees my profile?',
    answer: 'Your profile stays private until you publish it. Once published, signed-in Swifter Manager users can find you, invite you to tasks and read your proposals.',
  },
];
