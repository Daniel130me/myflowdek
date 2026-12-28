/**
 * Help centre content (public pages /help and /help/:slug).
 *
 * Plain typed data, like the legal pages: copy can be edited here without
 * touching layout code. Each article is a few short sections; a section is
 * paragraphs, an ordered list of steps, or both.
 */

export interface HelpSection {
  heading: string;
  paragraphs?: string[];
  steps?: string[];
}

export interface HelpArticle {
  slug: string;
  title: string;
  /** One line shown in the list and used for search. */
  summary: string;
  category: HelpCategory;
  sections: HelpSection[];
}

export const HELP_CATEGORIES = ['Getting started', 'Working together', 'Talent network', 'Your account'] as const;
export type HelpCategory = (typeof HELP_CATEGORIES)[number];

export const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    slug: 'getting-started',
    title: 'Getting started with Swifter Manager',
    summary: 'Create your workspace, your first project and your first tasks.',
    category: 'Getting started',
    sections: [
      {
        heading: 'Your workspace',
        paragraphs: [
          'A workspace holds your team, your projects and their files. You create one when you sign up, and you can be a member of several. Switch between them from the workspace menu at the top of the sidebar.',
        ],
      },
      {
        heading: 'Create a project',
        steps: [
          'Open All Projects and choose New project.',
          'Give it a name, and optionally a start date, a deadline and a description.',
          'Open the project and add tasks from the Board or the Task list.',
        ],
      },
      {
        heading: 'Pick the view that suits the work',
        paragraphs: [
          'Every project has the same tasks in several views: Board (columns by status), Task list, Timeline, Sheet, Calendar and a Dashboard with progress and risks. Switch views from the sidebar, or from the bar at the bottom on a phone.',
        ],
      },
    ],
  },
  {
    slug: 'tasks-and-views',
    title: 'Tasks, filters and views',
    summary: 'Add tasks, set owners and dates, and find what matters with filters.',
    category: 'Getting started',
    sections: [
      {
        heading: 'Add and update tasks',
        paragraphs: [
          'Choose New task, or Add task under a Board column. Open a task to set who it is assigned to, its priority, start and due dates, tags and progress, and to add subtasks, comments and files.',
          'Change a task\'s status by dragging its card on the Board, or with the status menu on the card or in the task.',
        ],
      },
      {
        heading: 'Filter and search',
        paragraphs: [
          'The search box finds tasks and people in the current project. The filter button next to it narrows tasks by status, priority, assignee, tags and due date. On a phone, filters open full screen; tap Show results when you are done.',
        ],
      },
      {
        heading: 'Your own list',
        paragraphs: ['My Tasks gathers everything assigned to you across projects, grouped by when it is due.'],
      },
    ],
  },
  {
    slug: 'invite-your-team',
    title: 'Invite your team and set roles',
    summary: 'Add people by email and choose what each person can do.',
    category: 'Working together',
    sections: [
      {
        heading: 'Send an invitation',
        steps: [
          'Open Workspace Settings.',
          'Enter the person\'s email address and choose a role.',
          'They get an email with a link to join. You can resend or cancel a pending invitation from the same page.',
          'Once they have joined, add them to projects from each project\'s Team page.',
        ],
      },
      {
        heading: 'Roles',
        paragraphs: [
          'Owner: full control, including deleting the workspace. Admin: manages members and settings. Member: works on projects and tasks. Viewer: can look but not change anything.',
        ],
      },
    ],
  },
  {
    slug: 'files-and-google-drive',
    title: 'Files and Google Drive',
    summary: 'Attach files to tasks and comments, and connect your own Google Drive.',
    category: 'Working together',
    sections: [
      {
        heading: 'Your files stay in your cloud',
        paragraphs: [
          'Connect Google Drive from a project\'s Files page. Files you attach are stored in your own Drive; Swifter Manager keeps only their names and links.',
        ],
      },
      {
        heading: 'Who can open a file',
        paragraphs: [
          'You can attach files to tasks and to comments. By default everyone in the project can open them. You can also limit a file to chosen members; the uploader and project owners and admins can always open it, and nobody else sees it at all.',
        ],
      },
    ],
  },
  {
    slug: 'notifications-and-check-ins',
    title: 'Notifications and daily check-ins',
    summary: 'What you are told about, and the quick morning check-in.',
    category: 'Working together',
    sections: [
      {
        heading: 'Notifications',
        paragraphs: [
          'The bell at the top shows when you are assigned a task, mentioned in a comment, asked for an approval, and similar. You can also turn on phone notifications on supported devices.',
        ],
      },
      {
        heading: 'Daily check-ins',
        paragraphs: [
          'Each morning at 9am in your time zone, Swifter Manager can ask how your tasks are going: on track, blocked or done. Change your time zone or turn check-ins off in Settings.',
        ],
      },
    ],
  },
  {
    slug: 'hire-a-freelancer',
    title: 'Hire a freelancer',
    summary: 'Find a professional, agree milestones and pay safely through escrow.',
    category: 'Talent network',
    sections: [
      {
        heading: 'Find someone',
        paragraphs: [
          'Open Talent Network to browse freelancer profiles by role, skill, availability and rate, or post an opportunity and let freelancers send proposals.',
        ],
      },
      {
        heading: 'How payment works',
        steps: [
          'When you accept a proposal, a contract is created with its milestones.',
          'You pay for a milestone before work starts. The money is held, not sent to the freelancer yet.',
          'The freelancer delivers. When you approve the milestone, the money is released to them.',
          'If something goes wrong, open a dispute from the contract and the Swifter Manager team will review it.',
        ],
        paragraphs: ['The total, including any platform fee, is shown before you pay.'],
      },
    ],
  },
  {
    slug: 'work-as-a-freelancer',
    title: 'Work as a freelancer and get paid',
    summary: 'Set up your profile, win work and receive payouts to your bank.',
    category: 'Talent network',
    sections: [
      {
        heading: 'Set up',
        steps: [
          'Sign up and choose "Find freelance work". You do not need a workspace.',
          'Complete the short profile setup: your title, skills, rate and availability.',
          'Add your bank details under Payouts on your profile so you can be paid.',
        ],
      },
      {
        heading: 'Winning and doing the work',
        paragraphs: [
          'Your freelancer home shows invitations, opportunities that match your skills, your proposals and your contracts. You are notified in the app and by email when a client invites you or responds.',
        ],
      },
      {
        heading: 'Getting paid',
        paragraphs: [
          'Clients pay each milestone up front, and it is held until they approve your work. Once approved, the payout goes to the bank account on your profile.',
        ],
      },
    ],
  },
  {
    slug: 'account-and-security',
    title: 'Your account and security',
    summary: 'Change your details and email, turn on two-step sign-in, choose your emails, or download and delete your data.',
    category: 'Your account',
    sections: [
      {
        heading: 'Profile and password',
        paragraphs: [
          'Open Settings to change your name, job title and password. Changing your password signs you out everywhere, so you sign in again with the new one.',
        ],
      },
      {
        heading: 'Sign in with Google',
        paragraphs: [
          'You can sign in with the Google account that uses the same email address as your Swifter Manager account.',
        ],
      },
      {
        heading: 'Forgot your password?',
        paragraphs: ['Choose "Forgot password" on the sign-in page and we email you a link to set a new one. The link expires after an hour.'],
      },
      {
        heading: 'Install the app',
        paragraphs: [
          'On Android, or in Chrome or Edge on a computer, open your account menu (your picture at the top right) and choose Install app. On iPhone or iPad, tap Share in Safari, then Add to Home Screen.',
          'The installed app opens full screen and can show notifications. If you lose your connection, pages you have open keep working, and changes you make to tasks (status, dates, owner and so on) are kept on your device and sent as soon as you are back online. Creating or deleting things needs a connection.',
        ],
      },
      {
        heading: 'Two-step sign-in',
        paragraphs: [
          'In Settings, under Account and security, turn on two-step sign-in and scan the code with an authenticator app such as Google Authenticator or 1Password. After that, signing in with your password also asks for the 6-digit code the app shows.',
          'You get 10 backup codes when you turn it on. Keep them somewhere safe: each one signs you in once if you lose your phone. You can make a new set at any time.',
        ],
      },
      {
        heading: 'Change your email',
        paragraphs: [
          'Choose Change email in Settings and enter the new address. We send a link to the new address, and the change happens when you open it. We also tell your old address, so nobody can change it without you knowing.',
        ],
      },
      {
        heading: 'Choose which emails you get',
        paragraphs: [
          'Approval requests and Talent network updates can be turned off in Settings, or with the Unsubscribe link at the bottom of those emails. Sign-in, password and invitation emails always arrive.',
        ],
      },
      {
        heading: 'Download or delete your data',
        paragraphs: [
          'Download gives you a file with your account, your work, comments, time and Talent details.',
          'Delete account removes your account and personal details. If you own a workspace that has other members, or you have an open Talent contract or money still held, settle that first and Settings tells you what is left.',
        ],
      },
    ],
  },
  {
    slug: 'contact-support',
    title: 'Contact support',
    summary: 'How to reach the Swifter Manager team, and what to include.',
    category: 'Your account',
    sections: [
      {
        heading: 'From inside the app',
        paragraphs: [
          'Open your account menu (your initials at the top right) and choose Send feedback. Pick "Something is wrong" for a problem; the page you are on is included automatically.',
        ],
      },
      {
        heading: 'From anywhere',
        paragraphs: ['Use the contact page. We reply by email.'],
      },
      {
        heading: 'What helps us help you',
        paragraphs: ['Tell us what you were trying to do, what happened instead, and the project or page it happened on.'],
      },
    ],
  },
];

export function findHelpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((article) => article.slug === slug);
}
