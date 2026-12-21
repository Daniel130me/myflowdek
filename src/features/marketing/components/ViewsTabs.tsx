'use client';

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CalendarDays, ChartGantt, CircleCheck, Columns3, Table2 } from 'lucide-react';

/**
 * "One project, four views" — an interactive showcase that cycles (and can
 * be clicked) between hand-drawn Board / Timeline / Sheet / Calendar
 * previews, so visitors feel the product before signing up.
 *
 * Auto-advances every few seconds for the wow factor, pauses permanently
 * once the visitor takes control, and stays static under reduced motion.
 */

const TABS = [
  { key: 'board', icon: Columns3, label: 'Board', caption: 'Drag work across columns and see who owns what at a glance.' },
  { key: 'timeline', icon: ChartGantt, label: 'Timeline', caption: 'Link dependencies and let the critical path surface slips early.' },
  { key: 'sheet', icon: Table2, label: 'Sheet', caption: 'Edit fast in a spreadsheet view with statuses, owners and dates.' },
  { key: 'calendar', icon: CalendarDays, label: 'Calendar', caption: 'Spot crunch points before they happen by seeing the month at once.' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

function BoardPreview() {
  const columns = [
    { title: 'To do', dot: 'bg-status-backlog-fg', cards: ['Draft launch plan', 'Collect vendor quotes'] },
    { title: 'In progress', dot: 'bg-status-progress-fg', cards: ['Design homepage'] },
    { title: 'Done', dot: 'bg-status-done-fg', cards: ['Kick-off meeting'] },
  ];
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {columns.map((column) => (
        <div key={column.title} className="rounded-xl bg-muted p-2.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <span className={`h-2 w-2 rounded-full ${column.dot}`} />
            {column.title}
          </div>
          <div className="flex flex-col gap-2">
            {column.cards.map((card) => (
              <div key={card} className="rounded-lg border border-border bg-card p-2.5 text-xs leading-snug">
                {card}
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="h-1.5 w-3/5 rounded-full bg-line-soft dark:bg-muted" />
                  <span className="h-4 w-4 rounded-full bg-linear-to-br from-[#FE8029] to-[#FF9F5A] opacity-80" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TimelinePreview() {
  const rows = [
    { label: 'Design', pos: 'left-[3%] w-[30%]', tone: 'bg-primary' },
    { label: 'Build', pos: 'left-[28%] w-[36%]', tone: 'bg-teal' },
    { label: 'Review', pos: 'left-[60%] w-[22%]', tone: 'bg-purple' },
    { label: 'Launch', pos: 'left-[85%] w-[12%]', tone: 'bg-green' },
  ];
  return (
    <div className="flex flex-col gap-2.5 pt-2">
      {rows.map((row) => (
        <div key={row.label} className="relative h-6 rounded-md bg-muted">
          <div className={`absolute inset-y-0 flex items-center rounded-md px-2.5 text-xs font-semibold text-white ${row.tone} ${row.pos}`}>{row.label}</div>
        </div>
      ))}
      <div className="mt-1 flex items-center gap-2 text-[11px] font-medium text-amber-deep dark:text-amber">
        <span className="h-px w-6 bg-amber" />
        Design → Build → Review — the critical path runs through all three
      </div>
    </div>
  );
}

function SheetPreview() {
  const rows = [
    { task: 'Draft launch plan', owner: 'Ada', status: 'In progress', tone: 'bg-status-progress-bg text-status-progress-fg' },
    { task: 'Design homepage', owner: 'Kunle', status: 'In progress', tone: 'bg-status-progress-bg text-status-progress-fg' },
    { task: 'Collect vendor quotes', owner: 'Mira', status: 'To do', tone: 'bg-status-backlog-bg text-status-backlog-fg' },
    { task: 'Kick-off meeting', owner: 'Ada', status: 'Done', tone: 'bg-status-done-bg text-status-done-fg' },
  ];
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className="grid grid-cols-[1.6fr_0.7fr_0.9fr] gap-2 border-b border-border bg-muted px-3 py-2 text-[11px] font-semibold text-muted-foreground">
        <span>Task</span>
        <span>Owner</span>
        <span>Status</span>
      </div>
      {rows.map((row) => (
        <div key={row.task} className="grid grid-cols-[1.6fr_0.7fr_0.9fr] items-center gap-2 border-b border-border bg-card px-3 py-2 text-xs last:border-b-0">
          <span className="truncate font-medium">{row.task}</span>
          <span className="text-muted-foreground">{row.owner}</span>
          <span>
            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.tone}`}>{row.status}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function CalendarPreview() {
  const weeks = [
    ['', '', '', '1', '2', '3', '4'],
    ['5', '6', '7', '8', '9', '10', '11'],
    ['12', '13', '14', '15', '16', '17', '18'],
    ['19', '20', '21', '22', '23', '24', '25'],
    ['26', '27', '28', '29', '30', '', ''],
  ];
  const events = new Set(['7', '15', '16', '23']);
  const critical = new Set(['16']);
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="mb-1.5 grid grid-cols-7 text-center text-[10px] font-semibold text-ink-faint">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      {weeks.map((week, weekIndex) => (
        <div key={weekIndex} className="grid grid-cols-7">
          {week.map((day, dayIndex) => (
            <div key={`${weekIndex}-${dayIndex}`} className="flex h-9 items-center justify-center text-[11px] text-muted-foreground">
              {day && (
                <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-full">
                  {day}
                  {events.has(day) && (
                    <span className={`absolute -bottom-0.5 h-1.5 w-1.5 rounded-full ${critical.has(day) ? 'bg-red' : 'bg-primary'}`} />
                  )}
                </span>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const PREVIEWS: Record<TabKey, React.ReactNode> = {
  board: <BoardPreview />,
  timeline: <TimelinePreview />,
  sheet: <SheetPreview />,
  calendar: <CalendarPreview />,
};

const AUTO_ADVANCE_MS = 5000;

export function ViewsTabs() {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<TabKey>('board');
  const [userControlled, setUserControlled] = useState(false);

  useEffect(() => {
    if (reduceMotion || userControlled) return;
    const id = window.setInterval(() => {
      setActive((current) => {
        const index = TABS.findIndex((tab) => tab.key === current);
        return TABS[(index + 1) % TABS.length].key;
      });
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion, userControlled]);

  const activeTab = TABS.find((tab) => tab.key === active)!;

  return (
    <div>
      <div role="tablist" aria-label="Project views" className="flex flex-wrap items-center justify-center gap-2">
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActive(tab.key);
                setUserControlled(true);
              }}
              className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                isActive ? 'text-primary-foreground' : 'border border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="views-tab-pill"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-primary"
                />
              )}
              <tab.icon size={16} className="relative" />
              <span className="relative">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <motion.div
        key={active}
        initial={reduceMotion ? undefined : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="mt-6 rounded-2xl border border-border bg-background p-4 sm:p-6"
      >
        {PREVIEWS[active]}
        <p className="mt-4 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <CircleCheck size={15} className="text-green" />
          {activeTab.caption}
        </p>
      </motion.div>
    </div>
  );
}
