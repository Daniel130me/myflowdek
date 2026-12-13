'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, TrendingUp, Users, Settings2, ChevronUp, ChevronDown } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { STATUS_ORDER, STATUS_META, fmtDate, type Project, type Task, type TaskStatus, type FileItem, type MemberInfo } from '@/features/flowdeck/model';
import { STATUS_FG_VAR } from '@/features/flowdeck/model/palette';
import { localDateString, toDateInputValue } from '@/shared/utils/date-only';
import { formatDateTime } from '@/shared/utils/format';
import { blockedTasks, deadline, isOverdue, plannedHours, projectHealth } from '../../model/productivity';
import { useLocalPreferences } from '../../hooks/useLocalPreferences';
import { useFlowDeck } from '../../store/useFlowDeck';
import { Avatar, Card, FileThumbnailGrid, PriorityFlag, StatCard, StatusPill } from '../ui';

const WIDGETS = ['health', 'status', 'deadlines', 'blocked', 'milestones', 'workload', 'activity'] as const;
type Widget = typeof WIDGETS[number];
const labels: Record<Widget, string> = { health: 'Project health', status: 'Status breakdown', deadlines: 'Upcoming deadlines', blocked: 'Blocked tasks', milestones: 'Upcoming milestones', workload: 'Workload and capacity', activity: 'Recent activity' };
type Layout = { order: Widget[]; hidden: Widget[] };
const defaults: Layout = { order: [...WIDGETS], hidden: [] };
function validLayout(value: unknown): value is Layout {
  if (!value || typeof value !== 'object') return false;
  const v = value as Layout;
  return Array.isArray(v.order) && v.order.length === WIDGETS.length && new Set(v.order).size === WIDGETS.length && WIDGETS.every(id => v.order.includes(id)) && Array.isArray(v.hidden) && v.hidden.every(id => WIDGETS.includes(id));
}
type Activity = { id: string; taskId: string; description: string; createdAt: string; task: { name: string }; author: { name: string | null } | null };
const control = 'rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-40';

function RecentActivity({ projectId, onOpenTask }: { projectId: string; onOpenTask: (id: string) => void }) {
  const [rows, setRows] = useState<Activity[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/projects/' + encodeURIComponent(projectId) + '/activity', { signal: controller.signal, cache: 'no-store' })
      .then(async res => { if (!res.ok) throw new Error('Could not load activity'); return res.json(); })
      .then(data => { if (!controller.signal.aborted) { setRows(data.activity ?? []); setError(false); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [projectId, retry]);
  if (error) return <button className={control} onClick={() => { setError(false); setRetry(n => n + 1); }}>Could not load activity. Retry</button>;
  if (!rows) return <p className="text-sm text-muted-foreground">Loading activity…</p>;
  if (!rows.length) return <p className="text-sm text-muted-foreground">No task activity recorded yet.</p>;
  return <><div className="mb-2 flex justify-end"><button className={control} onClick={() => setRetry(n => n + 1)}>Refresh activity</button></div><div className="max-h-80 overflow-y-auto">{rows.map(row => <button key={row.id} className="block w-full border-b border-border py-2 text-left text-sm hover:bg-muted" onClick={() => onOpenTask(row.taskId)}><span className="font-semibold">{row.task.name}</span><span className="block text-muted-foreground">{row.author?.name || 'System or former member'} · {row.description}</span><span className="block text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</span></button>)}</div></>;
}

export function DashboardWidgets({ project, tasks, files, members, onOpenTask }: { project: Project; tasks: Task[]; files: FileItem[]; members: MemberInfo[]; onOpenTask: (id: string) => void }) {
  const { currentUserId } = useFlowDeck();
  const [layout, saveLayout] = useLocalPreferences('flowdeck:dashboard:' + currentUserId + ':' + project.id, defaults, validLayout);
  const [customize, setCustomize] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const today = localDateString();
  const open = tasks.filter(t => t.status !== 'done');
  const done = tasks.filter(t => t.status === 'done');
  const overdue = open.filter(t => isOverdue(t, today));
  const blocked = blockedTasks(tasks);
  const upcoming = open.filter(t => deadline(t) && deadline(t) >= today).sort((a,b) => deadline(a).localeCompare(deadline(b)));
  const milestoneDate = (t: Task) => deadline(t) || toDateInputValue(t.start);
  const milestones = open.filter(t => t.milestone && milestoneDate(t) >= today && milestoneDate(t)).sort((a,b) => milestoneDate(a).localeCompare(milestoneDate(b)));
  const health = projectHealth(project, tasks, today);
  const progress = tasks.length ? Math.round(tasks.reduce((sum,t) => sum + t.progress, 0) / tasks.length) : 0;
  const statusData = STATUS_ORDER.map(status => ({ status, name: STATUS_META[status].label, value: tasks.filter(t => t.status === status).length, color: STATUS_FG_VAR[status as TaskStatus] }));
  const filtered = filter === 'all' ? tasks : filter === 'overdue' ? overdue : filter === 'blocked' ? blocked : filter === 'open' ? open : filter === 'milestones' ? milestones : filter === 'upcoming' ? upcoming : filter?.startsWith('member:') ? open.filter(t => t.assignee === filter.slice(7)) : tasks.filter(t => t.status === filter);
  const memberIds = project.members ?? members.map(m => m.id);
  function move(id: Widget, by: number) {
    const order = [...layout.order], index = order.indexOf(id), target = index + by;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    saveLayout({ ...layout, order });
  }
  function taskRows(items: Task[], empty: string, limit?: number) {
    return items.length ? <div className="max-h-96 overflow-y-auto">{items.slice(0, limit ?? items.length).map(t => <button key={t.id} type="button" onClick={() => onOpenTask(t.id)} className="flex w-full min-w-0 flex-wrap items-center gap-2 border-b border-border py-3 text-left hover:bg-muted"><Avatar id={t.assignee} size={26}/><span className="min-w-0 flex-1 basis-32"><span className="block break-words text-sm font-semibold">{t.name}</span><span className="block text-xs text-muted-foreground">{deadline(t) ? 'Due ' + fmtDate(t.dueDate || '') : t.milestone && t.start ? 'Scheduled ' + fmtDate(t.start) : 'No due date'}</span></span><PriorityFlag priority={t.priority}/><StatusPill status={t.status}/></button>)}</div> : <p className="py-3 text-sm text-muted-foreground">{empty}</p>;
  }
  function render(id: Widget) {
    switch(id) {
      case 'health': return <><div className={'text-xl font-bold ' + (health.label === 'Off track' ? 'text-red' : health.label === 'At risk' ? 'text-amber' : health.label === 'On track' || health.label === 'Completed' ? 'text-green' : 'text-muted-foreground')}>{health.label}</div><p className="mt-1 text-sm text-muted-foreground">{health.reason}</p><p className="mt-2 text-xs text-muted-foreground">Automatic assessment based on project end date, completed tasks, overdue deadlines and dependencies.</p></>;
      case 'status': return <div className="flex flex-wrap items-center gap-4"><div className="h-36 w-36"><ResponsiveContainer><PieChart><Pie data={statusData} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62}>{statusData.map(s => <Cell key={s.status} fill={s.color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="flex flex-1 flex-col gap-1">{statusData.map(s => <button key={s.status} className="rounded px-2 py-1 text-left text-sm hover:bg-muted" onClick={() => setFilter(s.status)}>{s.name} ({s.value})</button>)}</div></div>;
      case 'deadlines': return upcoming.length ? <div>{upcoming.slice(0, 8).map(t => <div key={t.id} className="border-b border-border py-2"><button className="w-full text-left text-sm font-semibold hover:underline" onClick={() => onOpenTask(t.id)}>{t.name}</button><div className="flex items-center gap-2 text-xs text-muted-foreground">Due {fmtDate(t.dueDate || '')}<FileThumbnailGrid files={files.filter(f => f.linkedTaskId === t.id || f.linkedTaskIds?.includes(t.id))} max={2}/></div></div>)}{upcoming.length > 8 && <button className={control} onClick={() => setFilter('upcoming')}>Show all {upcoming.length}</button>}</div> : <p className="text-sm text-muted-foreground">No upcoming deadlines.</p>;
      case 'blocked': return <>{taskRows(blocked, 'No blocked tasks.', 8)}{blocked.length > 8 && <button className={control} onClick={() => setFilter('blocked')}>Show all {blocked.length}</button>}</>;
      case 'milestones': return <>{taskRows(milestones, 'No upcoming scheduled milestones.', 8)}{milestones.length > 8 && <button className={control} onClick={() => setFilter('milestones')}>Show all {milestones.length}</button>}</>;
      case 'workload': return <><p className="mb-3 text-xs text-muted-foreground">Next 7 days · estimated 6h per scheduled weekday / 40h weekly capacity. Project only; not actual logged hours.</p>{memberIds.map(id => {const mine = open.filter(t => t.assignee === id);const hours = mine.reduce((sum,t) => sum + plannedHours(t,today),0);return <button key={id} className="block w-full border-b border-border py-2 text-left hover:bg-muted" onClick={() => setFilter('member:' + id)}><div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">{members.find(m => m.id === id)?.name || 'Project member'}</span><span>{mine.length} active · {hours}h / 40h</span></div><progress aria-label="Estimated weekly allocation" value={Math.min(hours,40)} max={40} className="h-2 w-full accent-primary"/><div className="text-xs text-muted-foreground">{Math.round(hours / 40 * 100)}% allocated{hours > 40 ? ' · Over capacity' : ''}{mine.some(t => !t.start) ? ' · Has unscheduled work' : ''}</div></button>})}<button onClick={() => setFilter('member:')} className="mt-2 text-xs font-semibold">{open.filter(t => !t.assignee).length} unassigned active tasks</button>{!memberIds.length && <p className="text-sm text-muted-foreground">No project members yet.</p>}</>;
      case 'activity': return <RecentActivity key={project.id} projectId={project.id} onOpenTask={onOpenTask}/>;
    }
  }
  return <>
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      <button className="text-left" onClick={() => setFilter('all')}><StatCard label="Progress" value={progress + '%'} icon={TrendingUp} color="var(--primary)"/></button>
      <button className="text-left" onClick={() => setFilter('done')}><StatCard label="Done" value={done.length + '/' + tasks.length} icon={CheckCircle2} color="var(--green)"/></button>
      <button className="text-left" onClick={() => setFilter('overdue')}><StatCard label="Overdue" value={overdue.length} icon={AlertTriangle} color="var(--red)"/></button>
      <button className="text-left" onClick={() => setFilter('open')}><StatCard label="Team / active tasks" value={memberIds.length + ' / ' + open.length} icon={Users} color="var(--teal)"/></button>
    </div>
    {filter !== null && <Card title={'Filtered tasks · ' + filtered.length} className="mb-4"><div className="mb-2 flex items-center justify-between text-sm"><span>{filter.startsWith('member:') ? members.find(m => m.id === filter.slice(7))?.name || 'Unassigned / member' : filter.replaceAll('_',' ')}</span><button className={control} onClick={() => setFilter(null)}>Close</button></div>{taskRows(filtered,'No matching tasks.')}</Card>}
    <div className="mb-3 flex justify-end"><button className={control + ' flex items-center gap-2'} aria-expanded={customize} onClick={() => setCustomize(v => !v)}><Settings2 size={15}/> Customize dashboard</button></div>
    {customize && <Card title="Dashboard widgets" className="mb-4"><p className="mb-2 text-xs text-muted-foreground">Choose and reorder widgets. Preferences are saved in this browser for your account and project.</p>{layout.order.map((id,i) => <div key={id} className="flex items-center gap-2 border-b border-border py-2"><label className="flex flex-1 items-center gap-2 text-sm"><input type="checkbox" checked={!layout.hidden.includes(id)} onChange={() => saveLayout({ ...layout, hidden: layout.hidden.includes(id) ? layout.hidden.filter(x => x !== id) : [...layout.hidden,id] })}/>{labels[id]}</label><button aria-label={'Move ' + labels[id] + ' up'} disabled={i === 0} className={control} onClick={() => move(id,-1)}><ChevronUp size={14}/></button><button aria-label={'Move ' + labels[id] + ' down'} disabled={i === layout.order.length-1} className={control} onClick={() => move(id,1)}><ChevronDown size={14}/></button></div>)}<button className={control + ' mt-3'} onClick={() => saveLayout(defaults)}>Reset layout</button></Card>}
    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">{layout.order.filter(id => !layout.hidden.includes(id)).map(id => <Card key={id} title={labels[id]}>{render(id)}</Card>)}</div>
    {layout.hidden.length === WIDGETS.length && <p className="py-5 text-center text-sm text-muted-foreground">All widgets are hidden. Customize dashboard to restore them.</p>}
  </>;
}
