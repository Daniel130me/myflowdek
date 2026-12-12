'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { PROJECT_COLORS, STATUS_META, STATUS_ORDER, fmtDate, type Task, type Project, type FileItem, type TaskStatus, type ProjectStatusUpdate } from '@/features/flowdeck/model';
import { STATUS_FG_VAR } from '@/features/flowdeck/model/palette';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { Users, AlertTriangle, CheckCircle2, TrendingUp, Star, Archive, Save, Plus, X, UserPlus, Trash2, Pencil } from 'lucide-react';
import { Avatar, StatusPill, PriorityFlag, Card, SectionHeader, StatCard, FileThumbnailGrid, useMemberDirectory, useProjectMembers } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { formatDateTime } from '@/shared/utils/format';
import { cn } from '@/lib/utils';
import { differenceInDateOnlyDays, localDateString, toDateInputValue } from '@/shared/utils/date-only';
import { dataColorStyle } from '@/features/flowdeck/model/palette';

const STATUS_LABELS: Record<string, string> = { green: 'On Track', yellow: 'At Risk', red: 'Off Track' };

/* Class map for the project status-update palette (green/yellow/red). The
   old STATUS_COLORS hexes fed both DOM styling and nothing else — recharts
   chart colors come from STATUS_META instead — so DOM styling now uses these
   token classes (bg-green/10 reproduces the old `${hex}18` alpha wash). */
const UPDATE_STATUS_CLASSES: Record<string, { dot: string; active: string; line: string; ring: string; label: string }> = {
  green: { dot: 'bg-green', active: 'border-green bg-green/10 text-green', line: 'bg-green/15', ring: 'border-green', label: 'bg-green/10 text-green' },
  yellow: { dot: 'bg-amber', active: 'border-amber bg-amber/10 text-amber', line: 'bg-amber/15', ring: 'border-amber', label: 'bg-amber/10 text-amber' },
  red: { dot: 'bg-red', active: 'border-red bg-red/10 text-red', line: 'bg-red/15', ring: 'border-red', label: 'bg-red/10 text-red' },
};

/** Shared header action chip (Edit project / Save as template / Archive). */
const HEADER_ACTION_BTN = 'flex cursor-pointer items-center gap-[5px] rounded-lg border-0 bg-background px-2.5 py-1.5 text-xs font-semibold text-muted-foreground';

/** Modal field label + soft (gray-filled) input used across the two dialogs. */
const FIELD_LABEL = 'mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.8px] text-muted-foreground';
const SOFT_INPUT = 'block w-full min-h-11 rounded-btn border border-border bg-muted px-3 py-2.5 text-sm outline-none';

/** Bottom-sheet chrome (mobile) and centered-dialog chrome (desktop). */
const SHEET_OVERLAY = 'absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]';
const SHEET_PANEL = 'relative max-h-[90vh] overflow-y-auto rounded-t-[20px] bg-card px-5 pt-2 pb-8';
const SHEET_HANDLE = 'mx-auto mt-1 mb-4 h-1 w-9 rounded-[2px] bg-border';
const SHEET_CANCEL = 'flex-1 cursor-pointer rounded-xl border-0 bg-muted py-3.5 text-[15px] font-bold text-foreground';
const DIALOG_OVERLAY = 'fixed inset-0 z-[49] bg-[rgba(0,0,0,0.3)]';
const DIALOG_CANCEL = 'cursor-pointer rounded-btn border border-border bg-none px-[18px] py-2 text-[13px] font-semibold text-muted-foreground';

function dateInputValue(value: string): string {
  return toDateInputValue(value);
}

export function DashboardView({ project, tasks, files = [], statusUpdates = [], onUpdateProject, onToggleFavorite, onArchive, onSetMembers, onAddStatusUpdate, onDeleteStatusUpdate, onSaveAsTemplate, onOpenTask }: {
  project: Project; tasks: Task[]; files?: FileItem[];
  statusUpdates?: ProjectStatusUpdate[];
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  onToggleFavorite?: (projectId: string) => void;
  onArchive?: (projectId: string) => void;
  onSetMembers?: (projectId: string, members: string[]) => void;
  onAddStatusUpdate?: (text: string, color: 'green' | 'yellow' | 'red') => void;
  onDeleteStatusUpdate?: (id: string) => void;
  onSaveAsTemplate?: (name: string, includeTasks: boolean) => void;
  onOpenTask: (id: string) => void;
}) {
  const { isMobile } = useViewport();
  // Real project members — registered into the global MemberDirectory so
  // Avatar + the member picker resolve real users. Used for the workload
  // chart and the "Manage members" picker.
  const { members: projectMembers } = useProjectMembers(project.id);
  const { lookup: lookupMember } = useMemberDirectory();
  const total = tasks.length;
  const byStatus = STATUS_ORDER.map(s => ({ name: STATUS_META[s].label, value: tasks.filter(t => t.status === s).length, color: STATUS_FG_VAR[s as TaskStatus] }));
  const done = tasks.filter(t => t.status === 'done').length;
  const overallProgress = total ? Math.round(tasks.reduce((a, t) => a + t.progress, 0) / total) : 0;
  const todayStr = localDateString();
  const deadline = (t: Task) => toDateInputValue(t.dueDate);
  const overdue = tasks.filter(t => t.status !== 'done' && deadline(t) && deadline(t) < todayStr);
  const dueSoon = tasks.filter(t => t.status !== 'done' && deadline(t) && deadline(t) >= todayStr)
    .sort((a, b) => deadline(a).localeCompare(deadline(b)) || a.name.localeCompare(b.name)).slice(0, isMobile ? 4 : 5);
  const members = project.members || [];
  const workload = projectMembers.filter(m => members.includes(m.id)).map(m => ({ name: m.name.split(' ')[0], tasks: tasks.filter(t => t.assignee === m.id && t.status !== 'done').length })).filter(w => w.tasks > 0);
  const projectEnd = toDateInputValue(project.end);
  const daysLeft = projectEnd ? differenceInDateOnlyDays(projectEnd, todayStr) : null;
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'status'>('overview');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState(project.description || '');
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [newStatusText, setNewStatusText] = useState('');
  const [newStatusColor, setNewStatusColor] = useState<'green' | 'yellow' | 'red'>('green');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateIncludeTasks, setTemplateIncludeTasks] = useState(true);
  const [showEditProject, setShowEditProject] = useState(false);
  const [editName, setEditName] = useState(project.name);
  const [editDescription, setEditDescription] = useState(project.description || '');
  const [editColor, setEditColor] = useState(project.color);
  const [editStart, setEditStart] = useState(dateInputValue(project.start));
  const [editEnd, setEditEnd] = useState(dateInputValue(project.end));
  useEffect(() => { setMounted(true); }, []);

  function openEditProject() {
    setEditName(project.name);
    setEditDescription(project.description || '');
    setEditColor(project.color);
    setEditStart(dateInputValue(project.start));
    setEditEnd(dateInputValue(project.end));
    setShowEditProject(true);
  }

  const editDatesValid = (!editStart || !editEnd || editEnd >= editStart);
  const editValid = Boolean(editName.trim() && editDatesValid);

  const filesByTask = useMemo(() => {
    const map: Record<string, FileItem[]> = {};
    for (const f of files) { for (const id of new Set([...(f.linkedTaskIds ?? []), ...(f.linkedTaskId ? [f.linkedTaskId] : [])])) (map[id] ??= []).push(f); }
    return map;
  }, [files]);

  const sortedUpdates = useMemo(() => [...statusUpdates].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [statusUpdates]);

  return (
    <div>
      {/* Project header with actions */}
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={cn(isMobile ? 'text-lg' : 'text-[22px]', 'font-extrabold tracking-[-0.5px] text-foreground')}>{project.name} overview</h1>
            {onToggleFavorite && (
              <button aria-label={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!project.isFavorite} onClick={() => onToggleFavorite(project.id)} className="flex cursor-pointer border-0 bg-none p-0.5">
                <Star size={20} className={project.isFavorite ? 'fill-[#FBBF24] text-[#FBBF24]' : 'fill-none text-muted-foreground'} />
              </button>
            )}
          </div>
          <div className="text-[13px] text-muted-foreground">{fmtDate(project.start)} – {fmtDate(project.end)} · {daysLeft === null ? 'Timeline not set' : daysLeft < 0 ? `${Math.abs(daysLeft)} days past end date` : `${daysLeft} days remaining`}</div>
        </div>
        <div className="flex gap-1">
          {onUpdateProject && (
            <button onClick={openEditProject} title='Edit project' className={HEADER_ACTION_BTN}>
              <Pencil size={14} /> Edit project
            </button>
          )}
          {onSaveAsTemplate && (
            <button onClick={() => { setTemplateName(project.name + ' Template'); setShowSaveTemplate(true); }} title='Save as template' className={HEADER_ACTION_BTN}>
              <Save size={14} /> Save as template
            </button>
          )}
          {onArchive && (
            <button onClick={() => onArchive(project.id)} title='Archive project' className={HEADER_ACTION_BTN}>
              <Archive size={14} /> Archive
            </button>
          )}
        </div>
      </div>

      {/* #36: Project description */}
      <div className="mt-3 mb-4">
        {editingDesc ? (
          <div>
            <textarea value={descDraft} onChange={e => setDescDraft(e.target.value)} onBlur={() => { onUpdateProject?.(project.id, { description: descDraft }); setEditingDesc(false); }} autoFocus rows={3} className="w-full rounded-btn border-[1.5px] border-primary bg-card px-3.5 py-2.5 text-[13.5px] leading-snug resize-y outline-none shadow-[0_0_0_3px_rgba(254,128,41,0.1)]" />
            <div className="mt-1 text-[11px] text-muted-foreground">Click outside to save</div>
          </div>
        ) : (
          <div onClick={() => { if (!onUpdateProject) return; setDescDraft(project.description || ''); setEditingDesc(true); }} className={cn('cursor-pointer rounded-btn border border-dashed border-border px-3 py-2 text-[13.5px] leading-snug min-h-[38px] transition-colors duration-150', project.description ? 'text-foreground' : 'text-muted-foreground')}>
            {project.description || 'Click to add a project description...'}
          </div>
        )}
      </div>

      {/* #37: Members section */}
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex">
          {members.map((id, i) => {
            const m = lookupMember(id);
            return (
              <div key={id} className={cn('relative cursor-default rounded-full border-2 border-white', i > 0 && '-ml-1.5')} title={m?.name || id}>
                <Avatar id={id} size={isMobile ? 28 : 32} />
              </div>
            );
          })}
        </div>
        <span className="text-xs font-medium text-muted-foreground">{members.length} member{members.length !== 1 ? 's' : ''}</span>
        {onSetMembers && (
          <div className="relative">
            <button onClick={() => setShowMemberPicker(o => !o)} className="flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-none px-2.5 py-1 text-xs text-muted-foreground">
              <UserPlus size={13} /> Manage
            </button>
            {showMemberPicker && (
              <>
                <div onClick={() => setShowMemberPicker(false)} className="fixed inset-0 z-[49]" />
                <div className="absolute top-full left-0 z-50 mt-1 max-h-[300px] min-w-[220px] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-card-lg">
                  {projectMembers.map(m => {
                    const isMember = members.includes(m.id);
                    return (
                      <button key={m.id} onClick={() => {
                        const next = isMember ? members.filter(x => x !== m.id) : [...members, m.id];
                        onSetMembers(project.id, next);
                      }} className={cn('flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2.5 py-2 text-left text-[13px] text-foreground', isMember ? 'bg-accent' : 'bg-transparent')}>
                        <div className="rounded-full border-2 border-white"><Avatar id={m.id} size={22} /></div>
                        <span className="flex-1">{m.name}</span>
                        <span className="text-[11px] text-muted-foreground">{m.role}</span>
                        {isMember && <span className="font-bold text-primary">✓</span>}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Tab bar: Overview / Status */}
      <div className="mb-4 flex border-b-2 border-border">
        {(['overview', 'status'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={cn('-mb-0.5 cursor-pointer border-0 border-b-2 bg-none px-4 py-2 text-[13px] font-semibold capitalize', activeTab === tab ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground')}>{tab}</button>
        ))}
      </div>

      {activeTab === 'overview' ? (
        <>
          <div className={cn('grid', isMobile ? 'mb-3.5 grid-cols-2 gap-2' : 'mb-5 grid-cols-4 gap-3.5')}>
            <StatCard label='Progress' value={`${overallProgress}%`} icon={TrendingUp} color='var(--primary)' />
            <StatCard label='Done' value={`${done}/${total}`} icon={CheckCircle2} color='var(--green)' />
            <StatCard label='Overdue' value={overdue.length} icon={AlertTriangle} color={overdue.length ? 'var(--red)' : 'var(--muted-foreground)'} />
            <StatCard label='Team' value={String(members.length)} icon={Users} color='var(--teal)' />
          </div>
          {mounted && <div className={cn('grid gap-3.5', isMobile ? 'grid-cols-1' : 'grid-cols-[1.1fr_1fr]')}>
            <Card title='Status breakdown'>
              <div className={cn('flex items-center', isMobile ? 'gap-3' : 'gap-5')}>
                <div className={isMobile ? 'h-[120px] w-[120px]' : 'h-[150px] w-[150px]'}>
                  <ResponsiveContainer><PieChart><Pie data={byStatus} dataKey='value' innerRadius={isMobile ? 34 : 44} outerRadius={isMobile ? 54 : 68} paddingAngle={3}>{byStatus.map((s, i) => <Cell key={i} fill={s.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer>
                </div>
                <div className="flex flex-col gap-2">
                  {byStatus.map(s => (
                    <div key={s.name} className={cn('flex items-center gap-2', isMobile ? 'text-xs' : 'text-[13px]')}>
                      {/* s.color is chart data (it also feeds the recharts Cell fill); bridged as a CSS variable. */}
                      <span className="h-[9px] w-[9px] rounded-[3px] bg-(--data-color)" style={dataColorStyle(s.color)} />
                      {s.name} <span className="text-muted-foreground">({s.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <Card title='Active workload'>
              {workload.length > 0 ? (
                <div className={cn('w-full', isMobile ? 'h-[140px]' : 'h-[170px]')}>
                  <ResponsiveContainer><BarChart data={workload} layout='vertical' margin={{ left: 4, right: 12 }}><XAxis type='number' hide allowDecimals={false} /><YAxis type='category' dataKey='name' width={64} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip cursor={{ fill: 'var(--background)' }} /><Bar dataKey='tasks' fill='var(--primary)' radius={[0, 5, 5, 0]} barSize={14} /></BarChart></ResponsiveContainer>
                </div>
              ) : (
                <div className="py-[30px] text-center text-[13px] text-muted-foreground">No active tasks assigned</div>
              )}
            </Card>
          </div>}
          <Card title='Upcoming deadlines' className="mt-3.5">
            <div>
              {dueSoon.map(t => {
                const tFiles = filesByTask[t.id] || [];
                return (
                  <div key={t.id} role="button" tabIndex={0} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpenTask(t.id); } }} onClick={() => onOpenTask(t.id)} className="flex min-h-[52px] cursor-pointer items-center gap-3 border-b border-border px-0.5 py-3">
                    <Avatar id={t.assignee} size={isMobile ? 28 : 26} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold">{t.name}</div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className={cn('text-muted-foreground', isMobile ? 'text-[11px]' : 'text-xs')}>{`Due ${fmtDate(t.dueDate || '')}`}</span>
                        {tFiles.length > 0 && <FileThumbnailGrid files={tFiles} max={2} />}
                      </div>
                    </div>
                    <PriorityFlag priority={t.priority} />
                    <StatusPill status={t.status} />
                  </div>
                );
              })}
              {dueSoon.length === 0 && <div className="p-5 text-center text-[13px] text-muted-foreground">No upcoming tasks</div>}
            </div>
          </Card>
        </>
      ) : (
        /* #40: Status Updates tab */
        <>
          {/* New status update form */}
          {onAddStatusUpdate && (
            <Card className="mb-3.5">
              <div className="mb-2.5 flex gap-2">
                {(['green', 'yellow', 'red'] as const).map(c => (
                  <button key={c} onClick={() => setNewStatusColor(c)} className={cn('cursor-pointer rounded-full border-2 bg-transparent px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150', newStatusColor === c ? UPDATE_STATUS_CLASSES[c].active : 'border-border text-muted-foreground')}>
                    <span className={cn('mr-1 inline-block h-2 w-2 rounded-full', UPDATE_STATUS_CLASSES[c].dot)} />
                    {STATUS_LABELS[c]}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <textarea value={newStatusText} onChange={e => setNewStatusText(e.target.value)} placeholder='Share a project status update...' rows={2} className="flex-1 rounded-btn border-[1.5px] border-border bg-card px-3.5 py-2.5 text-[13.5px] resize-none outline-none" />
                <button onClick={() => { if (newStatusText.trim()) { onAddStatusUpdate(newStatusText.trim(), newStatusColor); setNewStatusText(''); } }} disabled={!newStatusText.trim()} className={cn('flex items-center gap-1.5 self-end rounded-btn border-0 px-[18px] py-2.5 text-[13px] font-semibold text-white', newStatusText.trim() ? 'cursor-pointer bg-foreground' : 'cursor-not-allowed bg-border')}>
                  <Plus size={15} /> Post
                </button>
              </div>
            </Card>
          )}
          {/* Status history timeline */}
          {sortedUpdates.length > 0 ? (
            <div className="flex flex-col">
              {sortedUpdates.map(su => {
                const author = lookupMember(su.authorId);
                return (
                  <div key={su.id} className="relative flex gap-3.5 border-b border-border py-3.5">
                    <div className={cn('absolute bottom-0 left-[15px] top-0 w-0.5', UPDATE_STATUS_CLASSES[su.color].line)} />
                    <div className="relative z-1">
                      <div className={cn('flex h-8 w-8 items-center justify-center rounded-full border-2 bg-card', UPDATE_STATUS_CLASSES[su.color].ring)}>
                        <span className={cn('h-2 w-2 rounded-full', UPDATE_STATUS_CLASSES[su.color].dot)} />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <Avatar id={su.authorId} size={22} />
                        <span className="text-[13px] font-semibold">{author?.name || 'Unknown'}</span>
                        <span className="text-[11px] text-muted-foreground">{formatDateTime(su.createdAt)}</span>
                        <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-bold', UPDATE_STATUS_CLASSES[su.color].label)}>{STATUS_LABELS[su.color]}</span>
                        {onDeleteStatusUpdate && (
                          <button onClick={() => onDeleteStatusUpdate(su.id)} className="ml-auto flex cursor-pointer border-0 bg-none p-0.5 text-muted-foreground"><Trash2 size={14} /></button>
                        )}
                      </div>
                      <div className="text-[13.5px] leading-snug text-foreground">{su.text}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-[13px] text-muted-foreground">No status updates yet. Post the first one above.</div>
          )}
        </>
      )}

      {/* #41: Save as Template modal */}
      {showSaveTemplate && onSaveAsTemplate && (
        isMobile ? (
          <div className="fixed inset-0 z-[60] flex flex-col justify-end">
            <div onClick={() => setShowSaveTemplate(false)} className={SHEET_OVERLAY} />
            <div className={SHEET_PANEL}>
              <div className={SHEET_HANDLE} />
              <h3 className="m-0 mb-4.5 text-lg">Save as Template</h3>
              <div className="mb-4">
                <div className={FIELD_LABEL}>Template name</div>
                <input autoFocus value={templateName} onChange={e => setTemplateName(e.target.value)} className={SOFT_INPUT} />
              </div>
              <label className="mb-4 flex cursor-pointer items-center gap-2 text-[13px]">
                <input type='checkbox' checked={templateIncludeTasks} onChange={e => setTemplateIncludeTasks(e.target.checked)} className="h-4 w-4 accent-primary" />
                Include task structure
              </label>
              <div className="mt-3 flex gap-2.5">
                <button onClick={() => setShowSaveTemplate(false)} className={SHEET_CANCEL}>Cancel</button>
                <button onClick={() => { if (templateName.trim()) { onSaveAsTemplate(templateName.trim(), templateIncludeTasks); setShowSaveTemplate(false); } }} disabled={!templateName.trim()} className={cn('flex-2 rounded-xl border-0 py-3.5 text-[15px] font-bold text-white', templateName.trim() ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>Save Template</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div onClick={() => setShowSaveTemplate(false)} className={DIALOG_OVERLAY} />
            <div className="fixed top-1/2 left-1/2 z-50 w-[min(420px,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 shadow-[0_20px_40px_rgba(0,0,0,0.15)]">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold">Save as Template</h3>
                <button onClick={() => setShowSaveTemplate(false)} className="cursor-pointer border-0 bg-none text-muted-foreground"><X size={18} /></button>
              </div>
              <div className="mb-3">
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Template name</label>
                <input value={templateName} onChange={e => setTemplateName(e.target.value)} className="w-full rounded-btn border-[1.5px] border-border px-3.5 py-2.5 text-sm outline-none" />
              </div>
              <label className="mb-4 flex cursor-pointer items-center gap-2 text-[13px]">
                <input type='checkbox' checked={templateIncludeTasks} onChange={e => setTemplateIncludeTasks(e.target.checked)} className="h-4 w-4 accent-primary" />
                Include task structure
              </label>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowSaveTemplate(false)} className={DIALOG_CANCEL}>Cancel</button>
                <button onClick={() => { if (templateName.trim()) { onSaveAsTemplate(templateName.trim(), templateIncludeTasks); setShowSaveTemplate(false); } }} disabled={!templateName.trim()} className={cn('rounded-btn border-0 px-[18px] py-2 text-[13px] font-semibold text-white', templateName.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border')}>Save Template</button>
              </div>
            </div>
          </>
        )
      )}

      {showEditProject && onUpdateProject && (
        isMobile ? (
          <div className="fixed inset-0 z-[60] flex flex-col justify-end">
            <div onClick={() => setShowEditProject(false)} className={SHEET_OVERLAY} />
            <div className={SHEET_PANEL}>
              <div className={SHEET_HANDLE} />
              <h3 className="m-0 mb-4.5 text-lg">Edit project</h3>
              <div className="grid gap-3.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  <div className={FIELD_LABEL}>Project name</div>
                  <input autoFocus value={editName} onChange={e => setEditName(e.target.value)} className={SOFT_INPUT} />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  <div className={FIELD_LABEL}>Description</div>
                  <textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} rows={3} placeholder='Add a short project description' className="block w-full rounded-btn border-[1.5px] border-border bg-card px-3.5 py-2.5 text-[13.5px] leading-snug resize-y outline-none" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-muted-foreground">
                    <div className={FIELD_LABEL}>Start date</div>
                    <input type='date' value={editStart} onChange={e => setEditStart(e.target.value)} className={SOFT_INPUT} />
                  </label>
                  <label className="text-xs font-semibold text-muted-foreground">
                    <div className={FIELD_LABEL}>End date</div>
                    <input type='date' value={editEnd} onChange={e => setEditEnd(e.target.value)} className={SOFT_INPUT} />
                  </label>
                </div>
                {editName.trim() && !editDatesValid && <div className="-mt-1.5 text-xs text-red">Choose an end date on or after the start date.</div>}
                <div>
                  <div className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.8px] text-muted-foreground">Project colour</div>
                  <div className="flex flex-wrap gap-2">
                    {PROJECT_COLORS.map(color => <button key={color} type='button' onClick={() => setEditColor(color)} title={`Use ${color}`} style={dataColorStyle(color)} className={cn('h-7 w-7 cursor-pointer rounded-lg border-[2.5px] bg-(--data-color)', editColor === color ? 'border-foreground' : 'border-transparent')} />)}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex gap-2.5">
                <button onClick={() => setShowEditProject(false)} className={SHEET_CANCEL}>Cancel</button>
                <button onClick={() => { if (!editValid) return; onUpdateProject(project.id, { name: editName.trim(), description: editDescription.trim(), color: editColor, start: editStart, end: editEnd }); setShowEditProject(false); }} disabled={!editValid} className={cn('flex-2 rounded-xl border-0 py-3.5 text-[15px] font-bold text-white', editValid ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>Save changes</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div onClick={() => setShowEditProject(false)} className={DIALOG_OVERLAY} />
            <div className={cn('fixed top-1/2 left-1/2 z-50 w-[min(480px,92vw)] max-h-[90vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-card shadow-[0_20px_40px_rgba(0,0,0,0.15)]', isMobile ? 'p-5' : 'p-6')}>
              <div className="mb-4.5 flex items-center justify-between">
                <h3 className="m-0 text-[17px] font-bold">Edit project</h3>
                <button onClick={() => setShowEditProject(false)} title='Close' className="cursor-pointer border-0 bg-none p-1 text-muted-foreground"><X size={18} /></button>
              </div>
              <div className="grid gap-3.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Project name
                  <input autoFocus value={editName} onChange={e => setEditName(e.target.value)} className="mt-[5px] block w-full rounded-btn border-[1.5px] border-border px-3 py-2.5 text-sm outline-none" />
                </label>
                <label className="text-xs font-semibold text-muted-foreground">
                  Description
                  <textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} rows={3} placeholder='Add a short project description' className="mt-[5px] block w-full rounded-btn border-[1.5px] border-border px-3 py-2.5 text-[13.5px] leading-snug resize-y outline-none" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Start date
                    <input type='date' value={editStart} onChange={e => setEditStart(e.target.value)} className="mt-[5px] block w-full rounded-btn border-[1.5px] border-border px-3 py-2.5 text-[13px] outline-none" />
                  </label>
                  <label className="text-xs font-semibold text-muted-foreground">
                    End date
                    <input type='date' value={editEnd} onChange={e => setEditEnd(e.target.value)} className="mt-[5px] block w-full rounded-btn border-[1.5px] border-border px-3 py-2.5 text-[13px] outline-none" />
                  </label>
                </div>
                {editName.trim() && !editDatesValid && <div className="-mt-1.5 text-xs text-red">Choose an end date on or after the start date.</div>}
                <div>
                  <div className="mb-[7px] text-xs font-semibold text-muted-foreground">Project colour</div>
                  <div className="flex flex-wrap gap-2">
                    {PROJECT_COLORS.map(color => <button key={color} type='button' onClick={() => setEditColor(color)} title={`Use ${color}`} style={dataColorStyle(color)} className={cn('h-[26px] w-[26px] cursor-pointer rounded-lg border-[2.5px] bg-(--data-color)', editColor === color ? 'border-foreground' : 'border-transparent')} />)}
                  </div>
                </div>
              </div>
              <div className="mt-[22px] flex justify-end gap-2">
                <button onClick={() => setShowEditProject(false)} className={DIALOG_CANCEL}>Cancel</button>
                <button onClick={() => { if (!editValid) return; onUpdateProject(project.id, { name: editName.trim(), description: editDescription.trim(), color: editColor, start: editStart, end: editEnd }); setShowEditProject(false); }} disabled={!editValid} className={cn('rounded-btn border-0 px-[18px] py-2 text-[13px] font-semibold text-white', editValid ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border')}>Save changes</button>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
