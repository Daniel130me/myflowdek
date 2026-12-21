/**
 * Short, plain-language guides shown at the top of each page.
 *
 * Each guide says what the page is for in one sentence, then gives two or
 * three concrete first steps. No made-up sample data: the old banners mixed
 * example rows ("Backlog · Test on mobile devices") into the heading, which
 * read like real content and confused people.
 *
 * Keys are route segments; see pageGuideKey().
 */

export interface PageGuide {
  /** Page name as shown in the navigation. */
  title: string;
  /** What this page is for, in one sentence. */
  purpose: string;
  /** Two or three first steps, each starting with a verb. */
  steps: readonly string[];
}

export const PAGE_GUIDES: Readonly<Record<string, PageGuide>> = {
  projects: {
    title: 'All Projects',
    purpose: 'Every project in this workspace, with its progress and deadline.',
    steps: ['Click New Project to start one from scratch or from a template.', 'Open a project card to see its dashboard and tasks.', 'Star a project to pin it to Favorites in the sidebar.'],
  },
  overview: {
    title: 'Dashboard',
    purpose: 'A one-screen summary of how this project is doing.',
    steps: ['Check Progress, Done and Overdue at the top for the overall picture.', 'Look at Upcoming deadlines and Blocked tasks to see what needs attention.', 'Use Customize dashboard to show only the cards you care about.'],
  },
  board: {
    title: 'Board',
    purpose: 'Tasks as cards in columns, one column per status.',
    steps: ['Drag a card to another column to change its status.', 'Click a card to open the task and edit its details.', 'Use New Task at the top to add work.'],
  },
  tasks: {
    title: 'Tasks',
    purpose: 'Every task in this project as a list you can sort and filter.',
    steps: ['Type a name in the last row and press Enter to add a task quickly.', 'Click a task to set its owner, dates and priority.', 'Sort by start date or priority to decide what to do next.'],
  },
  sheet: {
    title: 'Sheet',
    purpose: 'Tasks in a spreadsheet, so you can edit many of them quickly.',
    steps: ['Click a cell to edit it, as you would in a spreadsheet.', 'Select rows to assign, move or delete several tasks at once.', 'Use Export CSV or Print in the toolbar to share the plan.'],
  },
  timeline: {
    title: 'Timeline',
    purpose: 'Tasks laid out over time, with the links between them.',
    steps: ['Give tasks a start date and duration so they appear as bars.', 'Drag a bar to move it, or drag its edge to change its length.', 'Turn on Critical Path to see which tasks decide the end date.'],
  },
  calendar: {
    title: 'Calendar',
    purpose: 'Tasks with dates, by month, week or day.',
    steps: ['Switch between Month, Week and Day at the top.', 'Click a task to open it and change its dates.', 'On a phone, use Agenda for a simple list of what is coming up.'],
  },
  team: {
    title: 'Team',
    purpose: 'Who works on this project and what they can do.',
    steps: ['Invite people to the workspace from Settings first.', 'Click Add Member to give a workspace member access to this project.', 'Check each person\u2019s role: owners and admins manage, members contribute.'],
  },
  reports: {
    title: 'Reports',
    purpose: 'Charts of how the work is actually going.',
    steps: ['Read the completion and status charts to spot trends.', 'Compare planned and finished work to see if you are on schedule.', 'Share the numbers in your next team update.'],
  },
  dependencies: {
    title: 'Dependencies',
    purpose: 'Which tasks must finish before others can start.',
    steps: ['Open a task and add the task it depends on.', 'Check here for chains of work that could delay the project.', 'Fix a blocked task first to unblock everything after it.'],
  },
  raid: {
    title: 'RAID log',
    purpose: 'Risks, assumptions, issues and dependencies for this project.',
    steps: ['Add an entry when something could go wrong, or already has.', 'Give it an owner and a severity so it gets handled.', 'Close entries as they are resolved to keep the log current.'],
  },
  files: {
    title: 'Files',
    purpose: 'Files linked to this project. They stay in your own Google Drive.',
    steps: ['Connect Google Drive in Settings if you have not yet.', 'Add a file here, or attach it from inside a task.', 'Click a file to preview it or open it in Drive.'],
  },
  documents: {
    title: 'Documents',
    purpose: 'Project documents such as briefs and plans, started from templates.',
    steps: ['Pick a template to create a document.', 'Edit it with your team; it is saved in your Google Drive.', 'Link the document from the tasks it relates to.'],
  },
  'my-tasks': {
    title: 'My Tasks',
    purpose: 'Everything assigned to you, across all your projects.',
    steps: ['Start with anything overdue or due today.', 'Click a task to update its status or progress.', 'Filter by project or priority to focus.'],
  },
  inbox: {
    title: 'Inbox',
    purpose: 'Mentions, assignments and updates that involve you.',
    steps: ['Open a notification to jump to the task it is about.', 'Use Mark all read once you have caught up.'],
  },
  goals: {
    title: 'Goals',
    purpose: 'Bigger targets your projects work towards.',
    steps: ['Create a goal with a clear target and end date.', 'Update its progress as work is finished.', 'Review goals that are behind and decide what to change.'],
  },
  automations: {
    title: 'Automations',
    purpose: 'Rules that update tasks for you.',
    steps: ['Choose a trigger, such as a due date arriving.', 'Choose what should happen, such as moving the task to In review.', 'Turn a rule off any time without deleting it.'],
  },
  forms: {
    title: 'Forms',
    purpose: 'Collect requests in a consistent format.',
    steps: ['Create a form with the questions you need answered.', 'Share it with the people who send you work.', 'Review the answers and turn them into tasks.'],
  },
  approvals: {
    title: 'Approvals',
    purpose: 'Work that needs someone\u2019s sign-off before it moves on.',
    steps: ['Request approval on a task and choose the approver.', 'The approver approves or rejects it.', 'Track the decisions you are waiting on here.'],
  },
  budgets: {
    title: 'Budget',
    purpose: 'What the project is allowed to spend and what it has spent.',
    steps: ['Create a budget with an amount and dates.', 'Log each expense against it as it happens.', 'Watch the remaining amount before committing to new costs.'],
  },
  timesheets: {
    title: 'Timesheets',
    purpose: 'Hours worked, recorded against tasks.',
    steps: ['Log the time you spent on a task.', 'Check your weekly total before submitting.', 'Submit the week for approval when it is complete.'],
  },
  ai: {
    title: 'AI Assistant',
    purpose: 'Ask questions about your project in plain language.',
    steps: ['Choose a project, then ask something like "What is blocked?".', 'Use the quick actions for a summary or a risk check.', 'Check the answer against your tasks before acting on it.'],
  },
  talent: {
    title: 'Talent Network',
    purpose: 'Find outside professionals for work your team needs help with.',
    steps: ['Browse professionals by skill and availability.', 'Post an opportunity describing the work and budget.', 'Invite a professional, agree milestones, then track the engagement.'],
  },
  settings: {
    title: 'Settings',
    purpose: 'Your profile, your workspace and its connections.',
    steps: ['Update your name, role and password.', 'Invite people to the workspace and set their roles.', 'Connect Google Drive so files can be attached.'],
  },
  shortcuts: {
    title: 'Shortcuts',
    purpose: 'Keyboard shortcuts for moving around faster.',
    steps: ['Learn the few you will use most, like creating a task.', 'Press the shortcut from any page to use it.'],
  },
  command: {
    title: 'Command palette',
    purpose: 'Jump to any page or action by typing its name.',
    steps: ['Type what you want, such as "board" or "new task".', 'Press Enter to go there.'],
  },
  share: {
    title: 'Sharing',
    purpose: 'Who can open this project, and what they can do.',
    steps: ['Add people by email.', 'Give each person the smallest role they need.'],
  },
  'custom-fields': {
    title: 'Custom fields',
    purpose: 'Extra columns for information only your project needs.',
    steps: ['Add a field and choose its type, such as text or date.', 'Fill it in from the Sheet or inside a task.'],
  },
};

/**
 * Which guide a URL shows, or null when the page has none (task detail
 * pages, the new-project form). Pure so the routing rules can be tested.
 */
export function pageGuideKey(pathname: string): string | null {
  const parts = pathname.split(/[?#]/, 1)[0].split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts[0] !== 'projects') return parts[0] in PAGE_GUIDES ? parts[0] : null;
  if (parts.length === 1) return 'projects';
  if (parts[1] === 'new') return null;
  const view = parts[2] === 'settings' ? parts[3] : parts[2] ?? 'overview';
  // /projects/:id/tasks/:taskId is a task detail page, not the task list.
  if (view === 'tasks' && parts.length > 3) return null;
  return view && view in PAGE_GUIDES ? view : null;
}
