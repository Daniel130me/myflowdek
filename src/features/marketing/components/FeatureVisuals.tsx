import React from 'react';
import { ArrowRight, CircleCheck, FileText, Sparkles, Zap } from 'lucide-react';
import { Columns3, ChartGantt, Table2, CalendarDays } from 'lucide-react';

/**
 * Small hand-drawn illustrations that live inside the bento feature cards.
 *
 * Each one sketches the real UI with the app's own tokens instead of using
 * screenshots, so it stays sharp on every display and follows light/dark
 * mode. Purely decorative — the parent marks them aria-hidden.
 */

function VisualShell({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 h-32 w-full overflow-hidden rounded-xl border border-border bg-muted/50 p-3">{children}</div>;
}

function TimelineVisual() {
  // Bar geometry uses Tailwind arbitrary values (left-[..], w-[..]) so the
  // inline-styles audit gate stays green; values are data-driven positions.
  const rows = [
    { label: 'Design', pos: 'left-[4%] w-[34%]', tone: 'bg-primary' },
    { label: 'Build', pos: 'left-[30%] w-[38%]', tone: 'bg-teal' },
    { label: 'Review', pos: 'left-[62%] w-[20%]', tone: 'bg-purple' },
    { label: 'Launch', pos: 'left-[84%] w-[12%]', tone: 'bg-green' },
  ];
  return (
    <VisualShell>
      <div className="relative flex h-full flex-col justify-center gap-2.5">
        {rows.map((row) => (
          <div key={row.label} className="relative h-5 rounded-md bg-card/80">
            <div className={`absolute inset-y-0 flex items-center rounded-md px-2 text-[10px] font-semibold text-white ${row.tone} ${row.pos}`}>
              <span className="truncate">{row.label}</span>
            </div>
          </div>
        ))}
        <span className="absolute right-4 top-3 inline-flex items-center gap-1 rounded-full bg-amber-wash px-2 py-1 text-[10px] font-semibold text-amber-deep">
          Critical path
        </span>
      </div>
    </VisualShell>
  );
}

function ViewsVisual() {
  const views = [
    { icon: Columns3, label: 'Board', active: true },
    { icon: ChartGantt, label: 'Timeline', active: false },
    { icon: Table2, label: 'Sheet', active: false },
    { icon: CalendarDays, label: 'Calendar', active: false },
  ];
  return (
    <VisualShell>
      <div className="grid h-full grid-cols-2 gap-2">
        {views.map((view) => (
          <div
            key={view.label}
            className={`flex items-center gap-2 rounded-lg border px-2.5 ${view.active ? 'border-primary/40 bg-accent text-accent-dark' : 'border-border bg-card text-muted-foreground'}`}
          >
            <view.icon size={15} className={view.active ? 'text-primary' : ''} />
            <span className="text-[11px] font-semibold">{view.label}</span>
          </div>
        ))}
      </div>
    </VisualShell>
  );
}

function AutomationVisual() {
  return (
    <VisualShell>
      <div className="flex h-full flex-col items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium">
          <Zap size={13} className="text-amber" />
          When a due date arrives…
        </span>
        <ArrowRight size={14} className="rotate-90 text-muted-foreground" />
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-dark dark:text-[#FE8029]">
          move it to In review
        </span>
      </div>
    </VisualShell>
  );
}

function BudgetVisual() {
  // Donut ring drawn as an SVG (stroke-dasharray), not a conic gradient, so
  // no inline styles are needed.
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const spentFraction = 0.68;
  return (
    <VisualShell>
      <div className="flex h-full items-center justify-center gap-5">
        <svg width="72" height="72" viewBox="0 0 72 72" role="presentation">
          <circle cx="36" cy="36" r={radius} fill="none" strokeWidth="8" className="stroke-border" />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            className="stroke-primary"
            strokeDasharray={`${circumference * spentFraction} ${circumference}`}
            transform="rotate(-90 36 36)"
          />
          <text x="36" y="40" textAnchor="middle" className="fill-foreground text-[12px] font-bold">
            68%
          </text>
        </svg>
        <div className="flex flex-col gap-1.5 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-primary" /> Spent
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-border" /> Remaining
          </span>
        </div>
      </div>
    </VisualShell>
  );
}

function AiVisual() {
  return (
    <VisualShell>
      <div className="flex h-full flex-col justify-center gap-2">
        <div className="ml-auto max-w-[75%] rounded-xl rounded-br-sm border border-border bg-card px-2.5 py-1.5 text-[11px]">
          What should we focus on this week?
        </div>
        <div className="mr-auto flex max-w-[80%] items-start gap-1.5 rounded-xl rounded-bl-sm border border-primary/40 bg-accent px-2.5 py-1.5 text-[11px] text-accent-dark dark:text-[#F9DCC7]">
          <Sparkles size={13} className="mt-0.5 shrink-0 text-primary" />
          <span>2 tasks on the critical path are due in 3 days.</span>
        </div>
      </div>
    </VisualShell>
  );
}

function RaidVisual() {
  const chips = [
    { label: 'Risk', cls: 'bg-amber-soft text-amber-deep' },
    { label: 'Assumption', cls: 'bg-purple-soft text-purple dark:text-purple' },
    { label: 'Issue', cls: 'bg-red-soft text-red-deep dark:text-red' },
    { label: 'Dependency', cls: 'bg-teal-soft text-teal-deep dark:text-teal' },
  ];
  return (
    <VisualShell>
      <div className="flex h-full flex-wrap content-center items-center justify-center gap-2">
        {chips.map((chip) => (
          <span key={chip.label} className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold ${chip.cls}`}>
            {chip.label}
          </span>
        ))}
      </div>
    </VisualShell>
  );
}

function ApprovalsVisual() {
  return (
    <VisualShell>
      <div className="flex h-full items-center justify-center gap-2.5">
        {['Request', 'Review', 'Approved'].map((step, index) => (
          <React.Fragment key={step}>
            {index > 0 && <ArrowRight size={13} className="shrink-0 text-muted-foreground" />}
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                index === 2 ? 'border-green/40 bg-green-soft text-green dark:text-green' : 'border-border bg-card text-muted-foreground'
              }`}
            >
              {index === 2 && <CircleCheck size={12} />}
              {step}
            </span>
          </React.Fragment>
        ))}
      </div>
    </VisualShell>
  );
}

function DocsVisual() {
  return (
    <VisualShell>
      <div className="flex h-full items-center justify-center gap-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className={`flex w-16 flex-col gap-1 rounded-lg border border-border bg-card p-2 ${index === 1 ? '-mt-2 shadow-[0_6px_16px_-6px_rgba(0,0,0,0.25)]' : 'opacity-70'}`}
          >
            <FileText size={14} className={index === 1 ? 'text-primary' : 'text-muted-foreground'} />
            <span className="h-1 w-full rounded-full bg-line-soft dark:bg-muted" />
            <span className="h-1 w-2/3 rounded-full bg-line-soft dark:bg-muted" />
          </div>
        ))}
      </div>
    </VisualShell>
  );
}

function GoalsVisual() {
  const goals = [
    { label: 'Launch website', pct: 75, tone: 'bg-primary' },
    { label: 'Onboard 10 teams', pct: 40, tone: 'bg-teal' },
  ];
  return (
    <VisualShell>
      <div className="flex h-full flex-col justify-center gap-3 px-1">
        {goals.map((goal) => (
          <div key={goal.label}>
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-muted-foreground">
              <span>{goal.label}</span>
              <span>{goal.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-card">
              <div className={`h-full rounded-full ${goal.tone} ${goal.pct === 75 ? 'w-[75%]' : 'w-[40%]'}`} />
            </div>
          </div>
        ))}
      </div>
    </VisualShell>
  );
}

function TeamVisual() {
  const avatars = ['from-[#FE8029] to-[#FF9F5A]', 'from-teal to-cyan-400', 'from-purple to-fuchsia-400', 'from-amber to-yellow-400'];
  return (
    <VisualShell>
      <div className="flex h-full flex-col items-center justify-center gap-2.5">
        <div className="flex -space-x-2">
          {avatars.map((avatar, index) => (
            <span key={index} className={`h-7 w-7 rounded-full border-2 border-card bg-linear-to-br ${avatar}`} />
          ))}
          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-muted text-[9px] font-bold text-muted-foreground">
            +8
          </span>
        </div>
        <div className="flex gap-1.5">
          {['Owner', 'Admin', 'Member'].map((role) => (
            <span key={role} className="rounded-full bg-card px-2 py-1 text-[10px] font-semibold text-muted-foreground ring-1 ring-border">
              {role}
            </span>
          ))}
        </div>
      </div>
    </VisualShell>
  );
}

const VISUALS = {
  timeline: TimelineVisual,
  views: ViewsVisual,
  automation: AutomationVisual,
  budget: BudgetVisual,
  ai: AiVisual,
  raid: RaidVisual,
  approvals: ApprovalsVisual,
  docs: DocsVisual,
  goals: GoalsVisual,
  team: TeamVisual,
} as const;

export function FeatureVisual({ visual }: { visual: keyof typeof VISUALS }) {
  const Component = VISUALS[visual];
  return <Component />;
}
