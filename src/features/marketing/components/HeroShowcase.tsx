'use client';

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CalendarDays,
  ChartGantt,
  CircleCheck,
  Columns3,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Settings,
  Sparkles,
  Table2,
} from 'lucide-react';
import { HERO_FLOATING_CHIPS } from '../landing-content';
import { FloatingChip } from './Reveal';

/**
 * The animated product window in the hero.
 *
 * A hand-drawn, token-styled mock of the app — sidebar, view switcher and a
 * live board where a task visibly travels "To do → In progress → Done" on a
 * loop. The moving card uses a shared layoutId so framer-motion animates
 * the flight between columns (FLIP), which reads as the product actually
 * working rather than a screenshot. Everything is decorative: the whole
 * window is hidden from screen readers, and reduced-motion visitors see a
 * single still frame instead of the loop.
 */

const BOARD_COLUMNS = [
  { title: 'To do', dot: 'bg-status-backlog-fg', cards: ['Draft launch plan', 'Collect vendor quotes'] },
  { title: 'In progress', dot: 'bg-status-progress-fg', cards: ['Set up budget tracker'] },
  { title: 'Done', dot: 'bg-status-done-fg', cards: ['Kick-off meeting'] },
] as const;

const MOVING_TASKS = ['Design homepage', 'Write launch brief', 'Plan social rollout'] as const;

const VIEW_TABS = [
  { icon: Columns3, label: 'Board', active: true },
  { icon: ChartGantt, label: 'Timeline', active: false },
  { icon: Table2, label: 'Sheet', active: false },
  { icon: CalendarDays, label: 'Calendar', active: false },
] as const;

const SIDEBAR_ICONS = [LayoutDashboard, FolderKanban, Inbox, CalendarDays, Settings] as const;

/** 0 = To do, 1 = In progress, 2 = Done, 3 = brief pause in Done before the next task. */
const STAGES_PER_TASK = 4;
const TICK_MS = 2300;

export function HeroShowcase() {
  const reduceMotion = useReducedMotion();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => setTick((value) => value + 1), TICK_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const stage = reduceMotion ? 1 : tick % STAGES_PER_TASK;
  const taskIndex = Math.floor(tick / STAGES_PER_TASK) % MOVING_TASKS.length;
  const movingColumn = stage === 3 ? 2 : stage;
  const movingTask = MOVING_TASKS[reduceMotion ? 0 : taskIndex];
  const arrivedInDone = movingColumn === 2;

  return (
    <div className="relative mx-auto w-full max-w-3xl" aria-hidden="true">
      {/* Brand glow behind the window */}
      <div className="pointer-events-none absolute -inset-8 -z-10">
        <div className="absolute left-1/2 top-1/2 h-72 w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-3xl dark:bg-[#FE8029]/20" />
      </div>

      {/* Floating context chips */}
      {HERO_FLOATING_CHIPS.map((chip) => (
        <FloatingChip key={chip.label} delay={chip.delay} className={`absolute z-10 hidden md:block ${chip.position}`}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-[0_8px_24px_-8px_rgba(0,0,0,0.25)] backdrop-blur">
            <chip.icon size={14} className="text-primary" />
            {chip.label}
          </span>
        </FloatingChip>
      ))}

      <motion.div
        initial={reduceMotion ? undefined : { opacity: 0, y: 40, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.25, ease: [0.21, 0.47, 0.32, 0.98] }}
        className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_24px_80px_-24px_rgba(0,0,0,0.35)]"
      >
        {/* Window chrome */}
        <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
          </div>
          <span className="mx-auto inline-flex items-center gap-1.5 rounded-md bg-background px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-green" />
            Website launch
          </span>
          <span className="w-10" />
        </div>

        <div className="flex">
          {/* Mini sidebar */}
          <div className="hidden flex-col items-center gap-1.5 border-r border-border bg-sidebar px-2.5 py-3 sm:flex">
            <span className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-[8px] bg-linear-to-br from-[#FE8029] to-[#FF9F5A]">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-white" />
            </span>
            {SIDEBAR_ICONS.map((Icon, index) => (
              <span
                key={index}
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${index === 1 ? 'bg-sidebar-active-bg text-sidebar-active-dot' : 'text-sidebar-muted'}`}
              >
                <Icon size={15} />
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1 p-3 sm:p-4">
            {/* View switcher */}
            <div className="mb-3 flex items-center gap-1.5">
              {VIEW_TABS.map((tab) => (
                <span
                  key={tab.label}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold sm:text-xs ${
                    tab.active ? 'bg-accent text-accent-dark dark:text-[#FE8029]' : 'text-muted-foreground'
                  }`}
                >
                  <tab.icon size={13} />
                  {tab.label}
                </span>
              ))}
              <span className="ml-auto inline-flex items-center gap-1 rounded-lg bg-accent px-2 py-1.5 text-[11px] font-semibold text-accent-dark dark:text-[#FE8029]">
                <Sparkles size={12} />
                AI
              </span>
            </div>

            {/* Board */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {BOARD_COLUMNS.map((column, columnIndex) => (
                <div key={column.title} className="min-w-0 rounded-xl bg-muted p-2">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${column.dot}`} />
                    <span className="truncate">{column.title}</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {columnIndex === movingColumn && (
                      <motion.div
                        layoutId="moving-task-card"
                        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                        className={`rounded-lg border bg-card p-2 text-[11px] leading-snug ${
                          arrivedInDone ? 'border-green/40' : 'border-primary/30 shadow-[0_4px_16px_-4px_rgba(194,65,12,0.35)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className={arrivedInDone ? 'text-[11px] font-semibold text-status-done-fg line-through' : ''}>{movingTask}</span>
                          {arrivedInDone && <CircleCheck size={13} className="shrink-0 text-green" />}
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full ${arrivedInDone ? 'w-full bg-green' : 'w-3/5 bg-primary'}`} />
                        </div>
                      </motion.div>
                    )}
                    {column.cards.map((card, cardIndex) => {
                      // Done-column cards get a soft green check; the others a plain bar.
                      const isDoneColumn = column.title === 'Done';
                      return (
                        <div key={card} className="rounded-lg border border-border bg-card p-2 text-[11px] leading-snug">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className={isDoneColumn ? 'text-status-done-fg line-through' : ''}>{card}</span>
                            {isDoneColumn && <CircleCheck size={13} className="shrink-0 text-green opacity-70" />}
                          </div>
                          <div className="mt-2 flex items-center gap-1.5">
                            <span
                              className={`h-1.5 flex-1 rounded-full ${cardIndex % 2 === 0 ? 'w-3/5' : 'w-2/5'} ${
                                isDoneColumn ? 'bg-green/40' : 'bg-line-soft dark:bg-muted'
                              }`}
                            />
                            <span className="h-4 w-4 shrink-0 rounded-full bg-linear-to-br from-[#FE8029] to-[#FF9F5A] opacity-80" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
