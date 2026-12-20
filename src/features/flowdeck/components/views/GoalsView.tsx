'use client';

import { useState, useRef, useEffect } from 'react';
import { Goal, KeyResult, TODAY } from '@/features/flowdeck/model';
import { SectionHeader, selectClasses } from '../ui';
import { Target, Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { useViewport } from '../../hooks/useViewport';
import { addDateOnlyMonths, formatDateOnlyWithYear, localDateString } from '@/shared/utils/date-only';
import { cn } from '@/lib/utils';

/**
 * Goal status enum → constant Tailwind classes (closed enum; same idiom as
 * STATUS_PILL_CLASSES in model/palette.ts). `pill` styles the status badge,
 * `text` colors the inline status <select>, `fill` colors progress bars.
 */
const STATUS_CLASSES: Record<string, { label: string; pill: string; text: string; fill: string }> = {
  on_track:    { label: 'On Track',    pill: 'bg-green-soft text-green',       text: 'text-green',            fill: 'bg-green' },
  at_risk:     { label: 'At Risk',     pill: 'bg-amber-soft text-amber',       text: 'text-amber',            fill: 'bg-amber' },
  off_track:   { label: 'Off Track',   pill: 'bg-red-soft text-red',           text: 'text-red',              fill: 'bg-red' },
  not_started: { label: 'Not Started', pill: 'bg-muted text-muted-foreground', text: 'text-muted-foreground', fill: 'bg-muted-foreground' },
};

/** Shared button classes (were the btnPrimary/btnSecondary inline-style objects). */
const BTN_PRIMARY = 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-[18px] py-2.5 text-sm font-semibold text-white hover:bg-accent-dark';
const BTN_SECONDARY = 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-btn border border-border bg-card px-[18px] py-2.5 text-sm font-semibold text-foreground';
/** Compact variant used inside the Add-Key-Result row. */
const BTN_COMPACT = 'min-h-[38px] px-3.5 py-2 text-[13px]';

function goalProgress(goalId: string, keyResults: KeyResult[]): number {
  const krs = keyResults.filter(kr => kr.goalId === goalId);
  if (krs.length === 0) return 0;
  return Math.round(krs.reduce((sum, kr) => {
    if (kr.targetValue === 0) return kr.currentValue === 0 ? 100 : 0;
    return sum + Math.min(100, Math.round((kr.currentValue / kr.targetValue) * 100));
  }, 0) / krs.length);
}

function ProgressBar({ pct, fillClass = 'bg-primary', height = 8 }: { pct: number; fillClass?: string; height?: number }) {
  return (
    <div
      style={{ height }} /* dynamic value from props */
      className="w-full overflow-hidden rounded-full bg-line-soft"
    >
      <div
        style={{ width: `${Math.min(100, pct)}%` }} /* dynamic value from data */
        className={cn('h-full rounded-full transition-[width] duration-250', fillClass)}
      />
    </div>
  );
}

export function GoalsView({ goals, keyResults, onAddGoal, onUpdateGoal, onDeleteGoal, onAddKeyResult, onUpdateKeyResult, onDeleteKeyResult }: {
  goals: Goal[];
  keyResults: KeyResult[];
  onAddGoal: (goal: Goal) => void;
  onUpdateGoal: (id: string, patch: Partial<Goal>) => void;
  onDeleteGoal: (id: string) => void;
  onAddKeyResult: (kr: KeyResult) => void;
  onUpdateKeyResult: (id: string, patch: Partial<KeyResult>) => void;
  onDeleteKeyResult: (id: string) => void;
}) {
  const { isMobile } = useViewport();
  const [showForm, setShowForm] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingKrId, setEditingKrId] = useState<string | null>(null);
  const [editingKrVal, setEditingKrVal] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);

  // Add KR form state per goal
  const [addingKr, setAddingKr] = useState<string | null>(null);
  const [newKrTitle, setNewKrTitle] = useState('');
  const [newKrTarget, setNewKrTarget] = useState('');
  const [newKrUnit, setNewKrUnit] = useState('');

  // New goal form
  const [newTitle, setNewTitle] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newStatus, setNewStatus] = useState<Goal['status']>('not_started');

  useEffect(() => {
    if (editingKrId && editInputRef.current) editInputRef.current.focus();
  }, [editingKrId]);

  function handleCreateGoal() {
    if (!newTitle.trim()) return;
    onAddGoal({
      id: `goal-${Date.now()}`,
      title: newTitle.trim(),
      status: newStatus,
      startDate: newStart || localDateString(TODAY),
      endDate: newEnd || addDateOnlyMonths(localDateString(TODAY), 3),
    });
    setNewTitle(''); setNewStart(''); setNewEnd(''); setNewStatus('not_started');
    setShowForm(false);
  }

  function handleAddKr(goalId: string) {
    if (!newKrTitle.trim() || !newKrTarget) return;
    onAddKeyResult({
      id: `kr-${Date.now()}`,
      goalId,
      title: newKrTitle.trim(),
      targetValue: Number(newKrTarget) || 0,
      currentValue: 0,
      unit: newKrUnit.trim() || 'units',
    });
    setNewKrTitle(''); setNewKrTarget(''); setNewKrUnit('');
    setAddingKr(null);
  }

  function startEditKr(kr: KeyResult) {
    setEditingKrId(kr.id);
    setEditingKrVal(String(kr.currentValue));
  }

  function commitEditKr(krId: string) {
    const v = Number(editingKrVal);
    if (!isNaN(v)) onUpdateKeyResult(krId, { currentValue: v });
    setEditingKrId(null);
  }

  function toggleCollapse(goalId: string) {
    setCollapsed(prev => ({ ...prev, [goalId]: !prev[goalId] }));
  }

  function fmtDate(d: string) {
    return formatDateOnlyWithYear(d);
  }

  return (
    <div>
      <SectionHeader
        title="Goals & OKRs"
        subtitle={`${goals.length} goal${goals.length !== 1 ? 's' : ''}`}
        right={
          <button onClick={() => setShowForm(f => !f)} className={BTN_PRIMARY}>
            <Plus size={16} /> Add Goal
          </button>
        }
      />

      {/* New Goal Form */}
      {showForm && (
        <div className="mb-4 rounded-2xl border border-border bg-card p-[18px]">
          <div className="mb-3.5 text-[15px] font-bold">New Goal</div>
          <div className={cn('grid gap-3', isMobile ? 'grid-cols-1' : 'grid-cols-3')}>
            <input className={cn(selectClasses, !isMobile && 'col-span-full')} placeholder="Goal title" value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleCreateGoal()} />
            <input type="date" className={selectClasses} value={newStart} onChange={e => setNewStart(e.target.value)} />
            <input type="date" className={selectClasses} value={newEnd} onChange={e => setNewEnd(e.target.value)} />
            <select className={selectClasses} value={newStatus} onChange={e => setNewStatus(e.target.value as Goal['status'])}>
              {Object.entries(STATUS_CLASSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="mt-3.5 flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className={BTN_SECONDARY}>Cancel</button>
            <button onClick={handleCreateGoal} className={BTN_PRIMARY}>Create</button>
          </div>
        </div>
      )}

      {/* Goal Cards */}
      <div className="flex flex-col gap-4">
        {goals.map(goal => {
          const krs = keyResults.filter(kr => kr.goalId === goal.id);
          const pct = goalProgress(goal.id, keyResults);
          const st = STATUS_CLASSES[goal.status] || STATUS_CLASSES.not_started;
          const isCollapsed = collapsed[goal.id];

          return (
            <div key={goal.id} className={cn('rounded-2xl border border-border bg-card', isMobile ? 'p-4' : 'p-[18px]')}>
              {/* Top row: title + delete */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Target size={18} className="mt-0.5 shrink-0 text-primary" />
                  <span className="text-base font-bold leading-tight tracking-[-0.3px]">{goal.title}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <select
                    value={goal.status}
                    onChange={e => onUpdateGoal(goal.id, { status: e.target.value as Goal['status'] })}
                    className={cn('cursor-pointer border-0 bg-transparent text-[13px] font-semibold outline-none', st.text)}
                  >
                    {Object.entries(STATUS_CLASSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  <button onClick={() => onDeleteGoal(goal.id)} title="Delete goal" className="flex cursor-pointer items-center border-0 bg-transparent p-1 text-muted-foreground">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Status badge + date range */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <span className={cn('inline-flex items-center rounded-[20px] px-2.5 py-[3px] text-xs font-semibold', st.pill)}>{st.label}</span>
                <span className="text-xs text-muted-foreground">{fmtDate(goal.startDate)} – {fmtDate(goal.endDate)}</span>
              </div>

              {/* Goal-level progress */}
              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Overall Progress</span>
                  <span className="text-[13px] font-bold text-foreground">{pct}%</span>
                </div>
                <ProgressBar pct={pct} fillClass={st.fill} height={10} />
              </div>

              {/* Key Results header (collapsible) */}
              <button
                onClick={() => toggleCollapse(goal.id)}
                className={cn('mt-4 flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[13px] font-semibold text-foreground', isCollapsed ? 'mb-0' : 'mb-2.5')}
              >
                {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                Key Results ({krs.length})
              </button>

              {!isCollapsed && (
                <div>
                  {krs.map(kr => {
                    const krPct = kr.targetValue === 0 ? (kr.currentValue === 0 ? 100 : 0) : Math.min(100, Math.round((kr.currentValue / kr.targetValue) * 100));
                    const isEditing = editingKrId === kr.id;
                    return (
                      <div key={kr.id} className="flex items-center gap-3 border-t border-line-soft py-2.5">
                        {/* KR title + progress */}
                        <div className="min-w-0 flex-1">
                          <div className="mb-1.5 text-sm font-semibold leading-tight">{kr.title}</div>
                          <div className="flex items-center gap-2.5">
                            <div className={cn('flex-1', isMobile ? 'max-w-[120px]' : 'max-w-[180px]')}>
                              <ProgressBar pct={krPct} fillClass={st.fill} height={6} />
                            </div>
                            <span className="whitespace-nowrap text-xs text-muted-foreground">
                              {isEditing ? (
                                <input
                                  ref={editInputRef}
                                  type="number"
                                  value={editingKrVal}
                                  onChange={e => setEditingKrVal(e.target.value)}
                                  onBlur={() => commitEditKr(kr.id)}
                                  onKeyDown={e => { if (e.key === 'Enter') commitEditKr(kr.id); if (e.key === 'Escape') setEditingKrId(null); }}
                                  className="w-14 rounded-md border border-primary px-1.5 py-0.5 text-right text-xs outline-none"
                                />
                              ) : (
                                <span
                                  onClick={() => startEditKr(kr)}
                                  className="cursor-pointer border-b border-dashed border-ink-faint pb-px"
                                >
                                  {kr.currentValue}
                                </span>
                              )}
                              {' / '}{kr.targetValue} {kr.unit}
                            </span>
                          </div>
                        </div>
                        <button onClick={() => onDeleteKeyResult(kr.id)} title="Delete key result" className="flex shrink-0 cursor-pointer items-center border-0 bg-transparent p-1 text-muted-foreground">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}

                  {/* Add Key Result row */}
                  {addingKr === goal.id ? (
                    <div className="flex flex-wrap items-center gap-2 pt-2.5">
                      <input
                        className={cn(selectClasses, 'min-h-[38px] px-3 py-2 text-[13px]', isMobile ? 'flex-[1_1_100%]' : 'flex-[2_1_0]')}
                        placeholder="Key result title"
                        value={newKrTitle}
                        onChange={e => setNewKrTitle(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAddKr(goal.id)}
                      />
                      <input
                        type="number"
                        className={cn(selectClasses, 'min-h-[38px] px-3 py-2 text-[13px]', isMobile ? 'w-full' : 'w-20')}
                        placeholder="Target"
                        value={newKrTarget}
                        onChange={e => setNewKrTarget(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAddKr(goal.id)}
                      />
                      <input
                        className={cn(selectClasses, 'min-h-[38px] px-3 py-2 text-[13px]', isMobile ? 'w-full' : 'w-20')}
                        placeholder="Unit"
                        value={newKrUnit}
                        onChange={e => setNewKrUnit(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAddKr(goal.id)}
                      />
                      <button onClick={() => handleAddKr(goal.id)} className={cn(BTN_PRIMARY, BTN_COMPACT)}>Add</button>
                      <button onClick={() => setAddingKr(null)} className={cn(BTN_SECONDARY, BTN_COMPACT)}>Cancel</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAddingKr(goal.id)}
                      className="mt-0.5 flex cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0 py-2.5 text-[13px] font-semibold text-primary"
                    >
                      <Plus size={14} /> Add Key Result
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {goals.length === 0 && !showForm && (
          <div className="px-5 py-[60px] text-center text-muted-foreground">
            <Target size={40} className="mx-auto mb-3 block text-ink-faint" />
            <div className="mb-1 text-[15px] font-semibold">No goals yet</div>
            <div className="text-[13px]">Add your first goal to start tracking OKRs.</div>
            {/* UX: start right from the empty state instead of hunting for the header button. */}
            <button type="button" onClick={() => setShowForm(true)} className={cn(BTN_PRIMARY, 'mx-auto mt-4')}>
              <Plus size={16} /> Create your first goal
            </button>
          </div>
        )}
      </div>
    </div>
  );
}


