'use client';

import React, { useMemo, useState } from 'react';
import { Calendar, AlertTriangle, Clock, CheckCircle2, List, Columns3, ChevronLeft, ChevronRight, Pin, Search } from 'lucide-react';
import { getDueDateStatus, dueDateOffsetLabel, STATUS_META, STATUS_ORDER, PRIORITY_META, type Tag, type TaskStatus, type TaskPriority } from '@/features/flowdeck/model';
import { addDateOnlyDays, localDateString } from '@/shared/utils/date-only';
import { DUE_CHIP_CLASSES, dataColorStyle } from '@/features/flowdeck/model/palette';
import { TaskCheckbox, TagPills, SectionHeader, StatusPill, PriorityFlag } from '../ui';
import type { MyTaskItem, MyTaskPatch } from '../../hooks/useMyTasks';
import { useLocalPreferences } from '../../hooks/useLocalPreferences';
import { useFlowDeck } from '../../store/useFlowDeck';
import { taskDateGroup } from '../../model/productivity';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export interface MyTasksViewProps {
  tasks: MyTaskItem[];
  tagsByProject: Record<string, Tag[]>;
  onOpenTask: (id: string, projectId: string) => void;
  onToggleComplete: (id: string, projectId: string) => void;
  onUpdateTask: (id: string, patch: MyTaskPatch) => Promise<boolean>;
  pendingIds?: string[];
}
const priorities: TaskPriority[] = ['urgent', 'high', 'medium', 'low'];
const dateGroups = ['Overdue', 'Today', 'Upcoming', 'Later', 'No due date', 'Completed'];
type View = 'list' | 'board' | 'calendar';
type Group = 'deadline' | 'project' | 'priority' | 'status';
type Prefs = { view: View; group: Group; pinned: string[]; showCompleted: boolean };
const defaultPrefs: Prefs = { view: 'list', group: 'deadline', pinned: [], showCompleted: false };
function validPrefs(value: unknown): value is Prefs {
  if (!value || typeof value !== 'object') return false;
  const v = value as Prefs;
  return ['list','board','calendar'].includes(v.view) && ['deadline','project','priority','status'].includes(v.group) && typeof v.showCompleted === 'boolean' && Array.isArray(v.pinned) && v.pinned.every(id => typeof id === 'string');
}
const control = 'min-h-10 max-w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground disabled:bg-muted disabled:text-muted-foreground';
const heading = 'mb-2 flex items-center gap-2 text-sm font-bold';

export function MyTasksView({ tasks, tagsByProject, onOpenTask, onToggleComplete, onUpdateTask, pendingIds = [] }: MyTasksViewProps) {
  const { currentUserId } = useFlowDeck();
  const [prefs, savePrefs] = useLocalPreferences('flowdeck:my-tasks:' + currentUserId, defaultPrefs, validPrefs);
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const today = localDateString();
  const projects = useMemo(() => Array.from(new Map(tasks.map(t => [t.projectId, t.project.name]))).sort((a,b) => a[1].localeCompare(b[1])), [tasks]);
  const allTagMap = useMemo(() => {
    const map: Record<string, Tag> = {};
    for (const tags of Object.values(tagsByProject)) for (const t of tags) map[t.id] = t;
    for (const task of tasks) for (const tag of task.tagDetails ?? []) map[tag.id] = tag;
    return map;
  }, [tagsByProject, tasks]);
  const pinSet = new Set(prefs.pinned);
  const matches = tasks.filter(t => {
    const searchable = [t.name,t.description,t.project.name,...(t.tagDetails ?? []).map(tag=>tag.name)].filter(Boolean).join(' ').toLowerCase();
    return (!query.trim() || searchable.includes(query.trim().toLowerCase())) && (!projectFilter || t.projectId === projectFilter) && (!priorityFilter || t.priority === priorityFilter) && (!statusFilter || t.status === statusFilter) && (!dateFilter || taskDateGroup(t,today) === dateFilter);
  });
  const sorted = [...matches].sort((a,b) => Number(pinSet.has(b.id))-Number(pinSet.has(a.id)) || (a.status === 'done' && b.status === 'done' ? (b.completedAt || '').localeCompare(a.completedAt || '') : (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31')) || priorities.indexOf(a.priority)-priorities.indexOf(b.priority) || a.name.localeCompare(b.name));
  const editableVisible = sorted.filter(t => t.canEdit !== false && !pendingIds.includes(t.id) && (t.status !== 'done' || prefs.showCompleted || statusFilter === 'done' || dateFilter === 'Completed'));
  const selectedIds = editableVisible.filter(t => selected.includes(t.id)).map(t => t.id);
  const pending = tasks.filter(t => t.status !== 'done');
  const completedCount = tasks.length - pending.length;
  const overdueCount = pending.filter(t => taskDateGroup(t,today) === 'Overdue').length;
  const todayCount = pending.filter(t => taskDateGroup(t,today) === 'Today').length;
  const showDone = prefs.showCompleted || statusFilter === 'done' || dateFilter === 'Completed';
  const visible = sorted.filter(t => t.status !== 'done' || showDone);
  function togglePin(id: string) {
    savePrefs({ ...prefs, pinned: pinSet.has(id) ? prefs.pinned.filter(x => x !== id) : [...prefs.pinned,id] });
  }
  function toggleSelection(id: string) {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev,id]);
  }
  async function bulk(patch: MyTaskPatch) {
    if (busy || !selectedIds.length) return;
    setBusy(true);
    let successful = 0;
    try {
      for (const id of selectedIds) {
        try { if (await onUpdateTask(id,patch)) successful++; } catch { /* Report aggregate below. */ }
      }
      setSelected([]);
      if (successful === selectedIds.length) toast.success('Updated ' + successful + ' tasks');
      else toast.error('Updated ' + successful + ' of ' + selectedIds.length + ' tasks');
    } finally { setBusy(false); }
  }
  function resetFilters() {
    setQuery(''); setProjectFilter(''); setPriorityFilter(''); setStatusFilter(''); setDateFilter(''); setSelected([]);
  }
  function taskCard(t: MyTaskItem, compact = false) {
    const dueStatus = getDueDateStatus(t.dueDate,t.status);
    const saving = busy || pendingIds.includes(t.id);
    return <article key={t.id} className={cn('rounded-xl border border-border bg-card p-3', selected.includes(t.id) && 'border-primary')}>
      <div className="flex items-start gap-2">
        <input type="checkbox" aria-label={'Select ' + t.name} checked={selected.includes(t.id)} disabled={t.canEdit === false || saving} onChange={() => toggleSelection(t.id)} className="mt-1 accent-primary"/>
        <TaskCheckbox done={t.status === 'done'} disabled={t.canEdit === false || saving} onToggle={() => onToggleComplete(t.id,t.projectId)} size={20}/>
        <div className="min-w-0 flex-1">
          <button className={cn('block break-words text-left text-sm font-semibold hover:underline',t.status==='done' && 'text-muted-foreground line-through')} onClick={() => onOpenTask(t.id,t.projectId)}>{t.name}</button>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-(--data-color)/10 px-2 py-0.5 text-xs font-semibold text-(--data-color)" style={dataColorStyle(t.project.color)}>{t.project.name}</span>
            <PriorityFlag priority={t.priority}/><StatusPill status={t.status}/>
            {!!t.tags?.length && <TagPills tags={t.tags} tagMap={allTagMap}/>}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {t.dueDate && <span className={cn('rounded-full px-2 py-0.5 text-xs',DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate,t.status)}</span>}
            {!t.dueDate && <span className="text-xs text-muted-foreground">No due date</span>}
            {t.milestone && <span className="text-xs text-muted-foreground">Milestone</span>}
          </div>
        </div>
        <button type="button" aria-label={pinSet.has(t.id)?'Unpin '+t.name:'Pin '+t.name} aria-pressed={pinSet.has(t.id)} onClick={() => togglePin(t.id)} className={cn('rounded p-1',pinSet.has(t.id)?'text-primary':'text-muted-foreground')}><Pin size={16}/></button>
        {t.canEdit !== false && !compact && <button className={control} disabled={saving} onClick={() => setEditing(editing === t.id ? null : t.id)}>{editing === t.id?'Close':'Edit'}</button>}
      </div>
      {editing === t.id && !compact && <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
        <label className="flex flex-col gap-1 text-xs">Status<select className={control} value={t.status} disabled={saving} onChange={e=>void onUpdateTask(t.id,{status:e.target.value as TaskStatus})}>{STATUS_ORDER.map(s=><option key={s} value={s}>{STATUS_META[s].label}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs">Priority<select className={control} value={t.priority} disabled={saving} onChange={e=>void onUpdateTask(t.id,{priority:e.target.value as TaskPriority})}>{priorities.map(p=><option key={p} value={p}>{PRIORITY_META[p]?.label ?? p}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs">Due date<input type="date" className={control} value={t.dueDate || ''} disabled={saving} onChange={e=>void onUpdateTask(t.id,{dueDate:e.target.value || null})}/></label>
      </div>}
    </article>;
  }
  function listSection(title: string, items: MyTaskItem[]) {
    if (!items.length) return null;
    return <section key={title} className="mb-5"><h3 className={heading}>{title} <span className="font-normal text-muted-foreground">{items.length}</span></h3><div className="flex flex-col gap-2">{items.map(t=>taskCard(t))}</div></section>;
  }
  function listView() {
    const groups = prefs.group === 'deadline' ? dateGroups.filter(g=>g!=='Completed').map(g=>[g,visible.filter(t=>t.status!=='done' && taskDateGroup(t,today)===g)] as const)
      : prefs.group === 'project' ? projects.map(([id,name])=>[name,visible.filter(t=>t.status!=='done' && t.projectId===id)] as const)
      : prefs.group === 'priority' ? priorities.map(p=>[p,visible.filter(t=>t.status!=='done' && t.priority===p)] as const)
      : STATUS_ORDER.filter(s=>s!=='done').map(s=>[STATUS_META[s].label,visible.filter(t=>t.status===s)] as const);
    return <>{groups.map(([name,items],i)=><React.Fragment key={name+i}>{listSection(name,items)}</React.Fragment>)}{showDone && listSection('Completed',visible.filter(t=>t.status==='done'))}</>;
  }
  function calendarView() {
    const now = new Date();
    const first = new Date(now.getFullYear(),now.getMonth()+monthOffset,1);
    const year = first.getFullYear(), month = first.getMonth();
    const count = new Date(year,month+1,0).getDate();
    const days = Array.from({length:Math.ceil((first.getDay()+count)/7)*7},(_,i)=>new Date(year,month,1-first.getDay()+i));
    const byDate = new Map<string,MyTaskItem[]>();
    for(const t of visible) if(t.dueDate) byDate.set(t.dueDate,[...(byDate.get(t.dueDate)??[]),t]);
    return <><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3><div className="flex gap-2"><button className={control} aria-label="Previous month" onClick={()=>setMonthOffset(n=>Math.max(-120,n-1))}><ChevronLeft size={16}/></button><button className={control} onClick={()=>setMonthOffset(0)}>Today</button><button className={control} aria-label="Next month" onClick={()=>setMonthOffset(n=>Math.min(120,n+1))}><ChevronRight size={16}/></button></div></div><div className="min-w-0 max-w-full overflow-x-auto"><div className="grid min-w-[640px] grid-cols-7 gap-1">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><div key={d} className="p-1 text-center text-xs font-semibold">{d}</div>)}{days.map(d=>{const day=localDateString(d);return <div key={day} className={cn('min-h-24 rounded-lg border border-border p-1.5',d.getMonth()!==month?'bg-muted text-muted-foreground':'bg-card',day===today&&'border-primary')}><div className="mb-1 text-xs font-bold">{d.getDate()}</div>{(byDate.get(day)??[]).map(t=><button key={t.id} className="mb-1 block w-full rounded bg-muted px-1.5 py-1 text-left text-xs hover:underline" onClick={()=>onOpenTask(t.id,t.projectId)} title={t.project.name+' · '+t.name}>{pinSet.has(t.id)&&'★ '}{t.name}</button>)}</div>})}</div></div><div className="mt-4">{listSection('No due date',visible.filter(t=>!t.dueDate))}</div></>;
  }
  return <div>
    <SectionHeader title="My Tasks" subtitle={pending.length+' pending · '+completedCount+' completed'}/>
    <div className="mb-4 flex flex-wrap gap-2">
      <button className={control+' flex items-center gap-2'} aria-pressed={dateFilter==='Overdue'} onClick={()=>setDateFilter(dateFilter==='Overdue'?'':'Overdue')}><AlertTriangle size={15}/>{overdueCount} overdue</button>
      <button className={control+' flex items-center gap-2'} aria-pressed={dateFilter==='Today'} onClick={()=>setDateFilter(dateFilter==='Today'?'':'Today')}><Calendar size={15}/>{todayCount} due today</button>
      <button className={control+' flex items-center gap-2'} onClick={()=>{setStatusFilter('');setDateFilter('');savePrefs({...prefs,showCompleted:false});}}><Clock size={15}/>{pending.length} remaining</button>
      <button className={control+' flex items-center gap-2'} aria-pressed={showDone} onClick={()=>{setStatusFilter('');setDateFilter('');savePrefs({...prefs,showCompleted:!showDone});}}><CheckCircle2 size={15}/>{completedCount} completed</button>
    </div>
    <div className="mb-4 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 basis-full items-center gap-2 rounded-lg border border-border px-2"><Search size={16}/><input aria-label="Search tasks" placeholder="Search tasks…" className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <select className={control} aria-label="Filter by project" value={projectFilter} onChange={e=>setProjectFilter(e.target.value)}><option value="">All projects</option>{projects.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
        <select className={control} aria-label="Filter by priority" value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="">All priorities</option>{priorities.map(p=><option key={p} value={p}>{PRIORITY_META[p]?.label ?? p}</option>)}</select>
        <select className={control} aria-label="Filter by status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{STATUS_ORDER.map(s=><option key={s} value={s}>{STATUS_META[s].label}</option>)}</select>
        <select className={control} aria-label="Filter by deadline" value={dateFilter} onChange={e=>setDateFilter(e.target.value)}><option value="">All deadlines</option>{dateGroups.map(g=><option key={g}>{g}</option>)}</select>
        <button className={control} onClick={resetFilters}>Clear filters</button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {([['list',List],['board',Columns3],['calendar',Calendar]] as const).map(([view,Icon])=><button key={view} className={cn(control,'flex items-center gap-1 capitalize',prefs.view===view&&'border-primary text-primary')} aria-pressed={prefs.view===view} onClick={()=>savePrefs({...prefs,view})}><Icon size={15}/>{view}</button>)}
        {prefs.view==='list'&&<label className="flex items-center gap-1 text-xs">Group by<select className={control} value={prefs.group} onChange={e=>savePrefs({...prefs,group:e.target.value as Group})}><option value="deadline">Deadline</option><option value="project">Project</option><option value="priority">Priority</option><option value="status">Status</option></select></label>}
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={showDone} onChange={()=>{setStatusFilter('');setDateFilter('');savePrefs({...prefs,showCompleted:!showDone});}}/> Show completed</label>
        <span className="text-xs text-muted-foreground">{visible.length} shown</span>
      </div>
    </div>
    {prefs.view!=='calendar' && <div className="mb-4 flex flex-wrap items-center gap-2">
      <button className={control} disabled={busy||!editableVisible.length} onClick={()=>setSelected(editableVisible.map(t=>t.id))}>Select visible</button>
      {!!selectedIds.length&&<><span className="text-xs font-semibold">{selectedIds.length} selected</span><button className={control} disabled={busy} onClick={()=>void bulk({status:'done'})}>Complete</button><button className={control} disabled={busy} onClick={()=>void bulk({status:'in_progress'})}>Move to In progress</button><select className={control} aria-label="Bulk priority" value="" disabled={busy} onChange={e=>{if(e.target.value)void bulk({priority:e.target.value as TaskPriority});}}><option value="">Change priority</option>{priorities.map(p=><option key={p}>{p}</option>)}</select><button className={control} disabled={busy} onClick={()=>setSelected([])}>Clear selection</button></>}
      {busy&&<span role="status" className="text-xs text-muted-foreground">Saving tasks…</span>}
    </div>}
    {!visible.length && <p className="rounded-xl border border-border p-6 text-center text-sm text-muted-foreground">{!tasks.length?'No tasks assigned to you.':'No tasks match the current filters.'}</p>}
    {prefs.view==='list'&&listView()}
    {prefs.view==='board'&&<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{STATUS_ORDER.filter(s=>s!=='done'||showDone).map(s=><section key={s} className="min-w-0 rounded-xl bg-muted p-2"><h3 className={heading}>{STATUS_META[s].label} <span className="text-muted-foreground">{visible.filter(t=>t.status===s).length}</span></h3><div className="flex flex-col gap-2">{visible.filter(t=>t.status===s).map(t=>taskCard(t))}</div></section>)}</div>}
    {prefs.view==='calendar'&&calendarView()}
    {!showDone&&completedCount>0&&<button className={control+' mt-3'} onClick={()=>savePrefs({...prefs,showCompleted:true})}>Show completed history ({completedCount})</button>}
    {prefs.pinned.length>0&&<p className="mt-3 text-xs text-muted-foreground">Pinned tasks are prioritized within each group. Pins and view preferences are private to this account in this browser.</p>}
  </div>;
}
