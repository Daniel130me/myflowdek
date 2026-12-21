'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Search, Diamond, GripVertical, ChevronUp, ChevronDown, ExternalLink, LayoutList, Table2 } from 'lucide-react';
import { STATUS_META, PRIORITY_META, SHEET_COLUMNS, getDueDateStatus, dueDateOffsetLabel, type Task, type TaskStatus, type TaskPriority } from '@/features/core/model';
import { DUE_CHIP_CLASSES, dataColorStyle } from '@/features/core/model/palette';
import { SectionHeader, TaskCheckbox, useProjectMembers, useMemberDirectory } from '../ui';
import { GridToolbar, type GridActions } from '../toolbar';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';
import { toDateInputValue } from '@/shared/utils/date-only';
import { SheetPrintView } from './SheetPrintView';

interface SheetViewProps {
  projectId: string;
  tasks: Task[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onOpenTask?: (id: string) => void;
  onAdd: (task: Task) => void;
  onRemove: (id: string) => void;
  grid: GridActions;
  onReorder: (taskId: string, anchor?: { beforeTaskId?: string | null; afterTaskId?: string | null } | null) => void;
  onQuickAdd: (name: string) => void;
  onToggleComplete: (id: string) => void;
  /** Shown as the title of the printed sheet. */
  projectName?: string;
}

/** Status color classes for sheet cells (background wash + select text), from the status token pairs. */
const STATUS_CELL_BG: Record<string, string> = {
  backlog: 'bg-status-backlog-bg',
  in_progress: 'bg-status-progress-bg',
  review: 'bg-status-review-bg',
  done: 'bg-status-done-bg',
};
const STATUS_CELL_FG: Record<string, string> = {
  backlog: 'text-status-backlog-fg',
  in_progress: 'text-status-progress-fg',
  review: 'text-status-review-fg',
  done: 'text-status-done-fg',
};

export function SheetView({ projectId, tasks, onUpdate, onAdd, onRemove, grid, onReorder, onQuickAdd, onToggleComplete, onOpenTask, projectName = 'Project' }: SheetViewProps) {
  const { isMobile } = useViewport();
  // Real project members for the assignee <select>. Registered into the
  // global MemberDirectory so Avatar + lookups resolve real users.
  const { members, loading: membersLoading } = useProjectMembers(projectId);
  const { lookup: lookupMember } = useMemberDirectory();
  /** Label for an assignee not in the loaded member list: a known name, a
   *  loading hint while the list is still fetching, or a removed member. */
  const offListAssigneeLabel = (userId: string) =>
    lookupMember(userId)?.name ?? (membersLoading ? 'Loading…' : 'Former or unknown member');
  const allColumns = [...SHEET_COLUMNS, ...grid.customCols.map(c => ({ ...c, width: 140 } as const))];
  const [widths, setWidths] = useState<Record<string, number>>(() => Object.fromEntries(allColumns.map(c => [c.key, c.width])));
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [mobileView, setMobileView] = useState<'cards' | 'table'>('cards');

  // Drag-to-reorder state (useState to avoid refs-during-render lint error)
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Quick add state
  const [quickAddValue, setQuickAddValue] = useState('');
  const quickAddRef = useRef<HTMLInputElement>(null);

  const CELL_CLASSES = 'border border-border p-0';
  const MOVE_BTN_CLASSES = 'inline-flex h-[13px] w-4 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-muted-foreground touch-manipulation';
  // Audit H-30: 12.5px inputs trigger iOS focus zoom; >= 14px keeps the
  // software keyboard from blowing the layout up.
  const inputCellClasses = cn(
    'w-full min-h-[36px] border-0 bg-transparent text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary box-border [font-family:inherit]',
    isMobile ? 'p-2 text-base' : 'px-2.5 py-2 text-[12.5px]',
  );

  // Keep all schedule fields accessible via horizontal scrolling on phones.

  // Sticky left offsets for the frozen control columns + Task column, so row
  // identity survives horizontal scrolling. Cumulative widths of the fixed
  // columns: sel(34) + done(34) + grip(32) + num(36) = 136.
  const STICKY_LEFT_CLASS = { done: 'left-[34px]', grip: 'left-[68px]', num: 'left-[100px]', name: 'left-[136px]' } as const;
  const stickyCellClasses = (selected: boolean): string => (selected ? 'bg-accent' : 'bg-card');

  const visibleCols = allColumns.filter(c => !hidden.has(c.key));
  const filtered = query.trim() ? tasks.filter(t => t.name.toLowerCase().includes(query.trim().toLowerCase()) || (members.find(m => m.id === t.assignee)?.name || '').toLowerCase().includes(query.trim().toLowerCase())) : tasks;
  const isSearching = query.trim().length > 0;

  const dragState = useRef<{ key: string; startX: number; startWidth: number } | null>(null);

  function widthOf(key: string) { return widths[key] || 140; }
  function startResize(key: string, e: React.MouseEvent) {
    dragState.current = { key, startX: e.clientX, startWidth: widthOf(key) };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }
  // Touch path for the same handle: tablets take the desktop sheet, where
  // the mouse-only handle made columns unresizable (audit Table 6.1).
  function startResizeTouch(key: string, e: React.TouchEvent) {
    const t0 = e.touches[0];
    dragState.current = { key, startX: t0.clientX, startWidth: widthOf(key) };
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onUp);
  }
  function onTouchMove(e: TouchEvent) {
    if (!dragState.current) return;
    e.preventDefault(); // resize, don't scroll — touch-action:none on the handle
    const { key, startX, startWidth } = dragState.current;
    setWidths(prev => ({ ...prev, [key]: Math.max(70, startWidth + (e.touches[0].clientX - startX)) }));
  }
  function onMove(e: MouseEvent) {
    if (!dragState.current) return;
    const { key, startX, startWidth } = dragState.current;
    setWidths(prev => ({ ...prev, [key]: Math.max(70, startWidth + (e.clientX - startX)) }));
  }
  function onUp() {
    dragState.current = null;
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('touchend', onUp);
  }
  const resizeWithKeyboard = useCallback((key: string, e: React.KeyboardEvent) => {
    const delta = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0;
    if (!delta) return;
    e.preventDefault();
    setWidths(prev => ({ ...prev, [key]: Math.max(70, (prev[key] || 140) + delta) }));
  }, []);
  function toggleSelect(id: string) { grid.setSelectedIds(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; }); }
  const allVisibleSelected = filtered.length > 0 && filtered.every(t => grid.selectedIds.has(t.id));
  const visibleIds = new Set(filtered.map(t => t.id));
  const visibleKey = JSON.stringify([...visibleIds]);
  useEffect(() => { const ids = new Set<string>(JSON.parse(visibleKey)); grid.setSelectedIds(prev => [...prev].every(id => ids.has(id)) ? prev : new Set([...prev].filter(id => ids.has(id)))); }, [visibleKey, grid.setSelectedIds]);
  function toggleAll() { grid.setSelectedIds(allVisibleSelected ? new Set() : new Set(filtered.map(t => t.id))); }

  // ── Drag-to-reorder handlers ──
  const handleDragStart = useCallback((e: React.DragEvent, idx: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
    setDragIdx(idx);
    setDragOverIdx(null);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIdx(idx);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      setDragOverIdx(null);
      return;
    }
    const taskId = filtered[dragIdx]?.id;
    if (!taskId || !filtered[targetIdx]) { setDragIdx(null); setDragOverIdx(null); return; }
    // Anchor on the neighbour occupying the drop position (audit H-07):
    // `filtered` may be a search-filtered subset, so its index is meaningless
    // to the store's global order — the target task's id travels instead.
    const target = filtered[targetIdx];
    onReorder(taskId, dragIdx < targetIdx ? { afterTaskId: target.id } : { beforeTaskId: target.id });
    setDragIdx(null);
    setDragOverIdx(null);
  }, [dragIdx, filtered, onReorder]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setDragOverIdx(null);
  }, []);

  /* Keyboard + touch reorder: anchor on the neighbour in the move direction
     (same contract as the drag path — ids travel, not filtered indices). */
  const moveRow = useCallback((idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= filtered.length) return;
    const taskId = filtered[idx].id;
    const neighbour = filtered[targetIdx];
    onReorder(taskId, dir === -1 ? { beforeTaskId: neighbour.id } : { afterTaskId: neighbour.id });
  }, [filtered, onReorder]);

  // ── Quick add handler ──
  const handleQuickAddKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const val = quickAddValue.trim();
      if (val) {
        onQuickAdd(val);
        setQuickAddValue('');
        requestAnimationFrame(() => {
          quickAddRef.current?.focus();
        });
      }
    }
  }, [quickAddValue, onQuickAdd]);

  function renderCell(t: Task, col: typeof allColumns[0]) {
    if (col.key.startsWith('custom_')) {
      const val = (t.customFields || {})[col.key] || '';
      const set = (v: string) => onUpdate(t.id, { customFields: { ...(t.customFields || {}), [col.key]: v } });
      if (col.type === 'number') return <input type="number" className={inputCellClasses} value={val} onChange={e => set(e.target.value)} />;
      if (col.type === 'date') return <input type="date" className={inputCellClasses} value={val} onChange={e => set(e.target.value)} />;
      return <input className={inputCellClasses} value={val} onChange={e => set(e.target.value)} />;
    }
    switch (col.type) {
      case 'text':
        return <div className="flex items-center gap-1.5" style={{ paddingLeft: (t.level || 0) * 16 /* dynamic: indent depth */ }}>
          {t.color && <span className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-(--data-color)" style={dataColorStyle(t.color)} />}
          {t.milestone && <Diamond size={11} className="shrink-0 fill-primary text-primary" />}
          <input className={cn(inputCellClasses, t.bold ? 'font-extrabold' : 'font-normal')} key={t.id + t.name} defaultValue={t.name} maxLength={200} onBlur={e => { const value=e.target.value.trim(); if(value && value!==t.name) onUpdate(t.id,{name:value}); else e.target.value=t.name; }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}} />
        </div>;
      case 'description':
        return <input className={cn(inputCellClasses, t.description ? 'text-foreground' : 'text-ink-faint')} value={t.description || ''} placeholder="Add description…" onChange={e => onUpdate(t.id, { description: e.target.value })} />;
      case 'select-assignee':
        return <select className={inputCellClasses} value={t.assignee} onChange={e => onUpdate(t.id, { assignee: e.target.value })}><option value="">Unassigned</option>{t.assignee && !members.some(m=>m.id===t.assignee) && <option value={t.assignee}>{offListAssigneeLabel(t.assignee)}</option>}{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>;
      case 'date':
        if (col.key === 'dueDate') {
          const dueStatus = getDueDateStatus(t.dueDate, t.status);
          return (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <input type="date" min={toDateInputValue(t.start) || undefined} className={inputCellClasses} value={toDateInputValue(t.dueDate)} onChange={e => { if (e.target.validity.valid) onUpdate(t.id, { dueDate: e.target.value }); }} />
              {t.dueDate && dueStatus !== 'none' && dueStatus !== 'normal' && (
                <span className={cn('shrink-0 whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-bold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate, t.status)}</span>
              )}
            </div>
          );
        }
        return <input type="date" max={toDateInputValue(t.dueDate) || undefined} className={inputCellClasses} value={toDateInputValue(t.start)} onChange={e => { if (e.target.validity.valid) onUpdate(t.id, { start: e.target.value }); }} />;
      case 'duration':
        return grid.durationUnit === 'hours' ? <input type="number" min={1} className={inputCellClasses} value={t.duration * 8} onChange={e => onUpdate(t.id, { duration: Math.max(1, Math.round((Number(e.target.value) || 8) / 8)) })} /> : <input type="number" min={1} className={inputCellClasses} value={t.duration} onChange={e => onUpdate(t.id, { duration: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />;
      case 'progress':
        return <input type="number" min={0} max={100} step={5} className={inputCellClasses} value={t.progress} onChange={e => { const val = Math.max(0, Math.min(100, Number(e.target.value) || 0)); onUpdate(t.id, { progress: val, status: val === 100 ? 'done' : t.status === 'done' ? 'in_progress' : t.status }); }} />;
      case 'select-priority':
        return <select className={inputCellClasses} value={t.priority} onChange={e => onUpdate(t.id, { priority: e.target.value as TaskPriority })}>{Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>;
      case 'select-status':
        return <select className={cn(inputCellClasses, 'font-semibold', STATUS_CELL_FG[t.status] ?? 'text-foreground')} value={t.status} onChange={e => onUpdate(t.id, { status: e.target.value as TaskStatus, progress: e.target.value === 'done' ? 100 : t.status === 'done' ? 0 : t.progress })}>{['backlog', 'in_progress', 'review', 'done'].map(s => <option key={s} value={s}>{STATUS_META[s]?.label || s}</option>)}</select>;
      default: return null;
    }
  }

  // Total columns: checkbox(34) + done(34) + grip(32) + #(36) + visibleCols
  const totalCols = visibleCols.length + 4;

  return (
    <div className="min-w-0 max-w-full">
      <style>{`
        .fd-grip-handle { opacity: 1; transition: opacity 0.2s; cursor: grab; }
        .fd-row:hover .fd-grip-handle { opacity: 1; }
        .fd-row:hover .fd-grip-handle:active { cursor: grabbing; }
        /* Move buttons: visible-but-subtle so touch can tap them without a
           hover state; full strength on hover/keyboard focus. */
        .fd-move-btns button { opacity: 1; transition: opacity 0.2s; }
        .fd-row:hover .fd-move-btns button { opacity: 1; }
        .fd-move-btns button:focus-visible { opacity: 1; }
        .fd-move-btns button:disabled { opacity: 0.65 !important; cursor: default; }
      `}</style>
      <GridToolbar projectId={projectId} tasks={tasks} grid={grid} members={members} />
      {/* Plain-text copy used only when printing (see SheetPrintView). */}
      <SheetPrintView
        projectName={projectName}
        tasks={filtered}
        columns={visibleCols}
        memberName={(id) => members.find((m) => m.id === id)?.name ?? offListAssigneeLabel(id)}
        durationUnit={grid.durationUnit === 'hours' ? 'hours' : 'days'}
      />
      <SectionHeader title="Sheet" subtitle={isMobile ? "Edit every field in cards or switch to the spreadsheet." : "Every cell is editable — drag column edges to resize, just like a spreadsheet"} />
      {isMobile && <div className="mb-3 flex flex-wrap items-center gap-2"><button type="button" aria-pressed={mobileView==='cards'} onClick={()=>setMobileView('cards')} className={cn('flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold',mobileView==='cards'?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-foreground')}><LayoutList size={17}/> Cards</button><button type="button" aria-pressed={mobileView==='table'} onClick={()=>setMobileView('table')} className={cn('flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold',mobileView==='table'?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-foreground')}><Table2 size={17}/> Spreadsheet</button></div>}
      <div className="mb-2 flex justify-end">
        <div className={cn('flex items-center gap-2 rounded-btn border border-border bg-background px-2.5 py-1.5', isMobile ? 'w-full' : 'w-[220px]')}>
          <Search size={13} className="text-muted-foreground" />
          <input aria-label="Find in sheet" placeholder="Find in sheet…" value={query} onChange={e => setQuery(e.target.value)} className={cn('min-h-[36px] w-full border-0 bg-transparent outline-none', isMobile ? 'text-sm' : 'text-[12.5px]')} />
        </div>
      </div>
      {isMobile && mobileView === 'cards' ? <div className="flex min-w-0 flex-col gap-3">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold"><input type="checkbox" className="size-5 accent-primary" checked={allVisibleSelected} onChange={toggleAll}/> Select all {filtered.length} visible tasks</label>
        {filtered.map((t,idx)=><article key={t.id} className={cn('min-w-0 rounded-xl border bg-card p-3 text-card-foreground',grid.selectedIds.has(t.id)?'border-primary ring-1 ring-primary':'border-border')}>
          <div className="mb-3 flex items-center gap-2">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" aria-label={'Select '+t.name} checked={grid.selectedIds.has(t.id)} onChange={()=>toggleSelect(t.id)}/>
            <TaskCheckbox done={t.status==='done'} size={24} onToggle={()=>onToggleComplete(t.id)}/>
            <span className="min-w-0 flex-1 break-words text-sm font-bold">Task {idx+1}</span>
            <button type="button" aria-label={'Move '+t.name+' up'} disabled={idx===0} onClick={()=>moveRow(idx,-1)} className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground disabled:text-muted-foreground"><ChevronUp size={18}/></button>
            <button type="button" aria-label={'Move '+t.name+' down'} disabled={idx===filtered.length-1} onClick={()=>moveRow(idx,1)} className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground disabled:text-muted-foreground"><ChevronDown size={18}/></button>
          </div>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            {visibleCols.map(c=><label key={c.key} className={cn('block min-w-0',c.key==='name'||c.type==='date'||c.type==='text'?'col-span-full':'')}>
              <span className="mb-1 block text-xs font-semibold text-muted-foreground">{c.key==='duration'?'Duration ('+(grid.durationUnit==='hours'?'h':'d')+')':c.label}</span>
              <div className="min-w-0 rounded-lg border border-border bg-background [&_input]:min-w-0 [&_select]:min-w-0 [&_input]:min-h-11 [&_select]:min-h-11">{renderCell(t,c)}</div>
            </label>)}
          </div>
          {onOpenTask && <button type="button" onClick={()=>onOpenTask(t.id)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-muted px-3 text-sm font-semibold text-foreground"><ExternalLink size={16}/> Open task details</button>}
        </article>)}
        {!filtered.length && <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">No rows match your search.</p>}
        {!isSearching && <form onSubmit={e=>{e.preventDefault();if(quickAddValue.trim()){onQuickAdd(quickAddValue.trim());setQuickAddValue('');}}} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3"><input aria-label="New task name" ref={quickAddRef} className="min-h-11 min-w-0 flex-1 basis-40 rounded-lg border border-border bg-background px-3 text-base" placeholder="New task name" value={quickAddValue} onChange={e=>setQuickAddValue(e.target.value)}/><button type="submit" disabled={!quickAddValue.trim()} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground">Add task</button></form>}
      </div> : <><p className={cn('mb-2 text-xs text-muted-foreground',!isMobile&&'hidden')}>Swipe left or right to see all columns. Tap Cards for a phone-friendly editor.</p>
      <div className="min-w-0 max-w-full max-h-[70dvh] overflow-auto rounded-xl border border-border bg-card">
        {/* border-collapse: separate — collapsed borders belong to the table
            and stop following sticky cells once they start scrolling. */}
        <table className="w-max min-w-full border-separate border-spacing-0">
          <thead>
            <tr className="bg-gray-wash">{[
              <th key="sel-all" className={cn(CELL_CLASSES, 'w-[34px] sticky md:left-0 top-0 z-[3] bg-gray-wash text-center')}><input type="checkbox" className={cn(isMobile && 'h-[18px] w-[18px]')} aria-label="Select all visible tasks" checked={allVisibleSelected} onChange={toggleAll} /></th>,
              <th key="done-hdr" className={cn(CELL_CLASSES, 'w-[34px] sticky md:left-[34px] top-0 z-[3] bg-gray-wash text-center')}><span className="text-[11px] font-bold text-muted-foreground">DONE</span></th>,
              <th key="grip-hdr" className={cn(CELL_CLASSES, 'w-8 sticky md:left-[68px] top-0 z-[3] bg-gray-wash')} />,
              <th key="num-hdr" className={cn(CELL_CLASSES, 'w-9 sticky md:left-[100px] top-0 z-[3] bg-gray-wash text-center text-[11px] font-bold text-muted-foreground')}>#</th>,
              ...visibleCols.map(c => (
                <th key={c.key} className={cn(CELL_CLASSES, 'sticky top-0 bg-gray-wash px-2.5 py-[9px] text-left text-[11px] font-bold text-muted-foreground', c.key === 'name' ? 'md:left-[136px] z-[3]' : 'z-[2]')} style={{ width: widthOf(c.key) }} // dynamic width from resize state
                >
                  {c.key === 'duration' ? `Duration (${grid.durationUnit === 'hours' ? 'h' : 'd'})` : c.label}
                  {!isMobile && (
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize ${c.key === 'duration' ? 'duration' : c.label} column. Arrow keys adjust width.`}
                      tabIndex={0}
                      onMouseDown={e => startResize(c.key, e)}
                      onTouchStart={e => startResizeTouch(c.key, e)}
                      onKeyDown={e => resizeWithKeyboard(c.key, e)}
                      className="absolute top-0 -right-0.5 h-full w-[5px] cursor-col-resize touch-none outline-offset-[-2px]"
                    />
                  )}
                </th>
              )),
            ]}</tr>
          </thead>
          <tbody>
            {filtered.map((t, idx) => {
              const rowCells: React.ReactNode[] = [];
              if (dragOverIdx === idx && dragIdx !== null && dragIdx !== idx) {
                rowCells.push(<td key="drop-ind" colSpan={totalCols} className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-0.5 border-0 bg-primary p-0" />);
              }
              rowCells.push(
                <td key="sel" className={cn(CELL_CLASSES, 'md:sticky md:left-0 z-[1] text-center', stickyCellClasses(grid.selectedIds.has(t.id)))}><input type="checkbox" className={cn(isMobile && 'h-[18px] w-[18px]')} aria-label={`Select ${t.name}`} checked={grid.selectedIds.has(t.id)} onChange={() => toggleSelect(t.id)} /></td>,
                <td key="done" className={cn(CELL_CLASSES, 'w-[34px] md:sticky md:left-[34px] z-[1] text-center', stickyCellClasses(grid.selectedIds.has(t.id)))}><TaskCheckbox done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={isMobile ? 20 : 16} /></td>,
                <td key="grip" className={cn(CELL_CLASSES, 'w-8 md:sticky md:left-[68px] z-[1] text-center', stickyCellClasses(grid.selectedIds.has(t.id)))}>
                  <span className="inline-flex flex-col items-center">
                    <span className="fd-grip-handle inline-flex items-center"><GripVertical size={14} className="text-muted-foreground" /></span>
                    {/* Tap/keyboard reorder — HTML5 drag never fires on touch. */}
                    <span className="fd-move-btns inline-flex flex-col">
                      <button type="button" aria-label={`Move ${t.name} up`} disabled={idx === 0} onClick={() => moveRow(idx, -1)} className={MOVE_BTN_CLASSES}><ChevronUp size={11} /></button>
                      <button type="button" aria-label={`Move ${t.name} down`} disabled={idx === filtered.length - 1} onClick={() => moveRow(idx, 1)} className={MOVE_BTN_CLASSES}><ChevronDown size={11} /></button>
                    </span>
                  </span>
                </td>,
                <td key="num" className={cn(CELL_CLASSES, 'md:sticky md:left-[100px] z-[1] text-center text-[11.5px] text-muted-foreground', stickyCellClasses(grid.selectedIds.has(t.id)))}>{idx + 1}</td>,
              );
              for (const c of visibleCols) {
                rowCells.push(<td key={c.key} className={cn(CELL_CLASSES, c.key === 'status' ? (STATUS_CELL_BG[t.status] ?? 'bg-transparent') : 'bg-transparent', c.key === 'name' && cn('md:sticky md:left-[136px] z-[1]', stickyCellClasses(grid.selectedIds.has(t.id))))} style={{ width: widthOf(c.key) }} // dynamic width from resize state
                >{renderCell(t, c)}</td>);
              }
              return (
                <tr
                  key={t.id}
                  draggable
                  onDragStart={e => handleDragStart(e, idx)}
                  onDragOver={e => handleDragOver(e, idx)}
                  onDrop={e => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={cn(
                    'fd-row relative',
                    grid.selectedIds.has(t.id) ? 'bg-accent' : 'bg-transparent',
                    dragIdx === idx && 'opacity-40',
                  )}
                >{rowCells}</tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={totalCols} className="p-6 text-center text-[13px] text-muted-foreground">No rows match your search.</td>
              </tr>
            )}
            {/* Quick Add Row — hidden when search is active */}
            {!isSearching && (
              <tr className="bg-transparent">{[
                <td key="qa-sel" className={cn(CELL_CLASSES, 'md:sticky md:left-0 z-[1] bg-card text-center')} />,
                <td key="qa-done" className={cn(CELL_CLASSES, 'w-[34px] md:sticky md:left-[34px] z-[1] bg-card text-center')} />,
                <td key="qa-grip" className={cn(CELL_CLASSES, 'w-8 md:sticky md:left-[68px] z-[1] bg-card text-center')}><span className="inline-flex items-center opacity-20"><GripVertical size={14} className="text-muted-foreground" /></span></td>,
                <td key="qa-num" className={cn(CELL_CLASSES, 'md:sticky md:left-[100px] z-[1] bg-card text-center text-[11.5px] font-semibold text-muted-foreground')}>+</td>,
                ...visibleCols.map(c => (
                  <td key={c.key} className={cn(CELL_CLASSES, 'bg-card', c.key === 'name' && 'md:sticky md:left-[136px] z-[1]')} style={{ width: widthOf(c.key) }} // dynamic width from resize state
                  >
                    {c.key === 'name' ? (
                      <input
                        ref={quickAddRef}
                        className={inputCellClasses}
                        placeholder="Type task name and press Enter..."
                        value={quickAddValue}
                        onChange={e => setQuickAddValue(e.target.value)}
                        onKeyDown={handleQuickAddKeyDown}
                      />
                    ) : null}
                  </td>
                )),
              ]}</tr>
            )}
          </tbody>
        </table>
      </div></>}
    </div>
  );
}
