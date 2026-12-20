'use client';

import { usePathname } from 'next/navigation';
import { BookOpen } from 'lucide-react';

type Example = { title: string; instruction: string; rows: [string, string][] };
const examples: Record<string, Example> = {
  projects: {title:'Projects',instruction:'Create a project to organize a shared goal, tasks and dates.',rows:[['Website launch','3 of 5 tasks planned'],['Marketing campaign','Due next month']]},
  overview: {title:'Dashboard',instruction:'Track progress, upcoming deadlines and workload.',rows:[['Tasks completed','1 of 5 (20%)'],['Upcoming milestone','Launch website']]},
  board: {title:'Board',instruction:'Move cards between columns to update their status.',rows:[['Backlog','Test on mobile devices'],['In progress','Design the homepage'],['In review','Review content'],['Done','Define launch goals']]},
  tasks: {title:'Tasks',instruction:'Create a task, assign it and set a due date. Open a task to edit its details.',rows:[['Design homepage','High priority · In progress'],['Launch website','Milestone · Not started']]},
  sheet: {title:'Sheet',instruction:'Edit task properties in cards or spreadsheet cells.',rows:[['Design homepage','High · 50% · 5 days'],['Test on mobile','High · 0% · 5 days']]},
  timeline: {title:'Timeline',instruction:'Set task start dates and durations to plan work over time.',rows:[['Design homepage','Days 1–5'],['Test website','Days 6–10']]},
  calendar: {title:'Calendar',instruction:'Set dates on tasks to see them in the calendar or agenda.',rows:[['Monday','Review content'],['Friday','Launch website']]},
  team: {title:'Team',instruction:'Invite members to your workspace, then add them to a project.',rows:[['Project owner','Owner · Manage access'],['Example collaborator','Member · Contribute tasks']]},
  reports: {title:'Reports',instruction:'Use reports to review actual task and project performance.',rows:[['Completion rate','20%'],['Remaining tasks','4']]},
  dependencies: {title:'Dependencies',instruction:'Link tasks to show what must finish before other work starts.',rows:[['Design homepage','Before test website'],['Test website','Before launch']]},
  raid: {title:'RAID log',instruction:'Record risks, assumptions, issues and dependencies.',rows:[['Risk: delayed feedback','High impact'],['Issue: missing images','Open']]},
  files: {title:'Files',instruction:'Attach files to your project or task.',rows:[['launch-checklist.pdf','Example attachment'],['homepage-mockup.png','Example design']]},
  documents: {title:'Documents',instruction:'Create a document for shared notes and plans.',rows:[['Launch brief','Draft'],['Meeting notes','Updated today']]},
  'my-tasks': {title:'My Tasks',instruction:'Tasks assigned to you appear here across projects.',rows:[['Design homepage','In progress'],['Review content','Due this week']]},
  inbox: {title:'Inbox',instruction:'Review real updates and mentions from your team.',rows:[['Example mention','Review the homepage'],['Example update','Task marked complete']]},
  goals: {title:'Goals',instruction:'Set measurable targets and monitor progress.',rows:[['Launch website','40% complete'],['Acquire first 100 customers','25 of 100']]},
  automations: {title:'Automations',instruction:'Create a rule with a trigger and an action.',rows:[['When status changes to Done','Notify the project owner'],['When due date arrives','Send reminder']]},
  forms: {title:'Forms',instruction:'Collect structured requests from people.',rows:[['Website feedback','Example form'],['New work request','Example form']]},
  approvals: {title:'Approvals',instruction:'Submit work for review and track the decision.',rows:[['Homepage design','Pending approval'],['Launch brief','Approved']]},
  budgets: {title:'Budget',instruction:'Track planned and actual project expenses.',rows:[['Design','Planned 500 · Actual 300'],['Hosting','Planned 100 · Actual 80']]},
  timesheets: {title:'Timesheets',instruction:'Record hours against tasks and submit them for approval.',rows:[['Design homepage','Monday: 2h'],['Review content','Tuesday: 1h']]},
  ai: {title:'AI Assistant',instruction:'Ask about your work or request help planning tasks.',rows:[['Example prompt','Summarize blockers in this project'],['Example prompt','Suggest next steps for launch']]},
  talent: {title:'Talent Network',instruction:'Explore profiles and opportunities; use real information when contacting people.',rows:[['Example opportunity','Website design'],['Example skill','Frontend development']]},
  settings: {title:'Settings',instruction:'Manage your profile, workspace and connections.',rows:[['Profile','Name and preferences'],['Connected storage','Connect Google Drive']]},
  shortcuts: {title:'Shortcuts',instruction:'Use shortcuts shown on this page to speed up navigation.',rows:[['Example','Open task creation'],['Example','Find work quickly']]},
  command: {title:'Command palette',instruction:'Search for commands and navigate to the right screen.',rows:[['Example search','New task'],['Example search','Board']]},
  share: {title:'Sharing',instruction:'Invite authorized people and choose appropriate roles.',rows:[['Owner','Full project access'],['Viewer','Read-only access']]},
  'custom-fields': {title:'Custom fields',instruction:'Add fields to track information specific to your project.',rows:[['Channel','Text'],['Launch date','Date']]},
};

export function PageExample() {
  const path = usePathname();
  const parts = path.split('/').filter(Boolean);
  const key = parts[0] === 'projects' ? (parts[2] === 'settings' ? parts[3] : parts[2] || 'projects') : parts[0];
  const example = examples[key];
  if (!example || (key === 'tasks' && parts.length > 3) || (parts[0] === 'projects' && parts[1] === 'new')) return null;
  return (
    <details key={key} className="mb-3 w-full shrink-0 rounded-xl border border-border bg-card text-card-foreground">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-semibold">
        <BookOpen size={16} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1">How to use {example.title}<span className="block truncate text-xs font-normal text-muted-foreground">{example.rows[0][0]} · {example.rows[0][1]}</span></span>
        <span className="shrink-0 text-xs font-normal text-muted-foreground">Example</span>
      </summary>
      <div className="border-t border-border px-3 py-3">
        <p className="mb-2 text-sm text-foreground">{example.instruction}</p>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Illustrative only — not saved to your project.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {example.rows.map(([label,value]) => <div key={label} className="min-w-0 rounded-lg border border-border bg-muted p-2 text-sm"><div className="break-words font-semibold">{label}</div><div className="break-words text-xs text-muted-foreground">{value}</div></div>)}
        </div>
      </div>
    </details>
  );
}
