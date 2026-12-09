'use client';

import React, { useEffect, useState } from 'react';
import { type Project } from '@/features/flowdeck/model';
import { Plus, Star, Archive, Users, Grid3X3, List, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { Avatar, SectionHeader } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';
import { differenceInDateOnlyDays, localDateString, toDateInputValue, formatDateOnlyWithYear } from '@/shared/utils/date-only';
import { dataColorStyle } from '@/features/flowdeck/model/palette';

type SortDir = 'asc' | 'desc';

/**
 * Empty state for the portfolio, split by cause (audit Table 5.1):
 *   - zero projects in the workspace -> onboarding CTA ("create your first
 *     project"), never a search-miss sentence;
 *   - projects exist but the active search/filter matches none -> search
 *     miss copy;
 *   - everything archived -> neutral archive hint.
 */
function EmptyProjectsMessage({ hasSearch, workspaceHasNoProjects, onNew, canCreate }: { hasSearch: boolean; workspaceHasNoProjects: boolean; onNew: () => void; canCreate: boolean }) {
  if (workspaceHasNoProjects && !hasSearch) {
    return (
      <div className="px-4 py-9 text-center text-muted-foreground">
        <div className="mb-1 text-[15px] font-bold text-foreground">No projects yet</div>
        <div className="mb-4 text-[13px]">{canCreate ? 'Create your first project to start planning work.' : 'Ask a workspace member with permission to create a project.'}</div>
        {canCreate && <button
          onClick={onNew}
          className="cursor-pointer rounded-btn border border-border bg-accent px-[18px] py-2 text-[13px] font-bold text-accent-dark"
        >
          + Create your first project
        </button>}
      </div>
    );
  }
  if (hasSearch) {
    return (
      <div className="mt-3 text-center text-[13px] text-muted-foreground">
        No projects match your search or filters.
      </div>
    );
  }
  return (
    <div className="mt-3 text-center text-[13px] text-muted-foreground">
      No active projects. Archived projects can be restored from the archive view.
    </div>
  );
}

export function PortfolioView({ projects, searchQuery, onOpen, onDelete, onNew, onToggleFavorite, onArchive, onRestore, onEdit, canCreate = true, pendingIds = [] }: {
  projects: Record<string, Project>; searchQuery: string;
  onOpen: (id: string) => void; onDelete: (id: string) => void; onNew: () => void;
  onToggleFavorite?: (id: string) => void;
  onArchive?: (id: string) => void;
  onRestore?: (id: string) => void;
  onEdit?: (id: string) => void;
  canCreate?: boolean;
  pendingIds?: string[];
}) {
  const { isMobile } = useViewport();
  const [showArchived, setShowArchived] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [filter, setFilter] = useState('all');
  const [today, setToday] = useState(() => localDateString());
  useEffect(() => {
    const update = () => setToday(localDateString());
    const timer = window.setInterval(update, 30_000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);
  const query = (searchQuery || '').trim().toLowerCase();
  const canManage = (p: Project) => p.role === 'OWNER' || p.role === 'ADMIN';
  const isPending = (p: Project) => pendingIds.includes(p.id);
  const complete = (p: Project) => Boolean(p.portfolio && p.portfolio.taskCount > 0 && p.portfolio.completedTaskCount === p.portfolio.taskCount);
  const overdue = (p: Project) => !complete(p) && differenceInDateOnlyDays(p.end, today) < 0;
  const health = (p: Project) => complete(p) ? 'Completed' : overdue(p) ? 'Overdue' : (p.portfolio?.overdueTaskCount ?? 0) > 0 ? 'At risk' : !toDateInputValue(p.end) ? 'Not scheduled' : 'On track';
  const matches = (p: Project) => p.name.toLowerCase().includes(query) || (p.description || '').toLowerCase().includes(query);
  const allActive = Object.values(projects).filter(p => !p.isArchived);
  const matchesFilter = (p: Project) => filter === 'all' || (filter === 'active' && !complete(p)) || (filter === 'completed' && complete(p)) || (filter === 'overdue' && overdue(p)) || (filter === 'risk' && health(p) === 'At risk') || (filter === 'favorites' && p.isFavorite);

  const activeProjects = allActive.filter(p => matches(p) && matchesFilter(p));
  // Differentiate the two "nothing here" cases (audit Table 5.1): a workspace
  // with zero projects is an onboarding moment ("create your first project"),
  // not a search miss — and a search miss must not claim zero projects exist.
  const hasSearch = Boolean((searchQuery || '').trim());
  const workspaceHasNoProjects = Object.keys(projects).length === 0;
  const archivedProjects = Object.values(projects).filter(p => p.isArchived && matches(p));

  function statsFor(id: string) {
    const stats = projects[id]?.portfolio;
    return {
      total: stats?.taskCount ?? 0,
      done: stats?.completedTaskCount ?? 0,
      progress: stats?.averageProgress ?? 0,
      overdue: stats?.overdueTaskCount ?? 0,
    };
  }

  /* ---- sort ---- */
  function handleSort(key: string) {
    if (sortKey === key) {
      if (sortDir === 'asc') setSortDir('desc');
      else { setSortKey(null); setSortDir('asc'); }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  function sortProjects(list: Project[]) {
    if (!sortKey) return list;
    const arr = [...list];
    arr.sort((a, b) => {
      let va: number | string, vb: number | string;
      if (sortKey === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); }
      else if (sortKey === 'progress') { va = statsFor(a.id).progress; vb = statsFor(b.id).progress; }
      else if (sortKey === 'members') { va = (a.members || []).length; vb = (b.members || []).length; }
      else if (sortKey === 'updated') { va = a.updatedAt || ''; vb = b.updatedAt || ''; }
      else if (sortKey === 'due') {
        const da = toDateInputValue(a.end), db = toDateInputValue(b.end);
        if (!da || !db) return da ? -1 : db ? 1 : 0;
        va = da; vb = db;
      }
      else if (sortKey === 'tasks') { va = statsFor(a.id).total; vb = statsFor(b.id).total; }
      else if (sortKey === 'overdue') { va = statsFor(a.id).overdue; vb = statsFor(b.id).overdue; }
      else return 0;
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return arr;
  }

  const sortedActive = sortProjects(activeProjects);
  const portfolioAvg = activeProjects.length === 0 ? 0 : Math.round(activeProjects.reduce((sum, p) => sum + statsFor(p.id).progress, 0) / activeProjects.length);

  /* ---- shared class strings (were shared inline-style objects) ---- */
  const thClasses = 'cursor-pointer select-none whitespace-nowrap border-b border-border bg-gray-wash px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-[0.5px] text-muted-foreground';
  /* Sticky first column: solid bg + inset shadow replace the cell border,
     which border-collapse does not paint on sticky cells (audit Table 6.1). */
  const stickyFirstHeaderClasses = 'sticky left-0 z-[3] text-left shadow-[inset_-1px_0_0_var(--border)]';
  /* Sticky header row: long project lists scroll inside a bounded panel, so
     column labels stay visible (documents.module.css pattern, audit Table 6.1). */
  const stickyTheadClasses = 'sticky top-0 z-[2]';
  const tdClasses = 'border-b border-line-soft px-3.5 py-2.5 align-middle text-[13px] text-foreground';

  /* ---- toggle button ---- */
  const togBtnClasses = (active: boolean) => cn(
    'flex cursor-pointer items-center rounded-lg border px-2 py-1.5 transition-colors duration-150',
    active ? 'border-primary bg-accent text-primary' : 'border-border bg-card text-muted-foreground',
  );

  /* ---- sort icon helper ---- */
  function renderSortIcon(col: string) {
    if (sortKey !== col) return <ArrowUpDown size={12} className="ml-1 opacity-40" />;
    return sortDir === 'asc'
      ? <ArrowUp size={12} className="ml-1 text-primary" />
      : <ArrowDown size={12} className="ml-1 text-primary" />;
  }

  function projectActions(p: Project, archived: boolean) {
    if (!canManage(p)) return null;
    return <details className="relative" onClick={e => e.stopPropagation()}>
      <summary aria-label={`Actions for ${p.name}`} className="cursor-pointer list-none rounded px-2 py-1 text-lg leading-none">⋯</summary>
      <div className="absolute right-0 z-10 mt-1 min-w-[140px] rounded-lg border border-border bg-card p-1 shadow-lg">
        {onEdit && !archived && <button disabled={isPending(p)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); onEdit(p.id); }}>Edit details</button>}
        {!archived && onArchive && <button disabled={isPending(p)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); onArchive(p.id); }}>Archive</button>}
        {archived && onRestore && <button disabled={isPending(p)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); onRestore(p.id); }}>Restore</button>}
        <button disabled={isPending(p)} className="block w-full rounded px-2 py-1.5 text-left text-xs text-red hover:bg-muted" onClick={e => { e.currentTarget.closest('details')?.removeAttribute('open'); onDelete(p.id); }}>Delete permanently</button>
      </div>
    </details>;
  }

  /* ---- table row ---- */
  function renderTableRow(p: Project, archived: boolean) {
    const s = statsFor(p.id);
    const members = p.members || [];
    const maxAvatars = isMobile ? 2 : 3;
    return (
      <tr
        key={p.id}
        className={cn('group cursor-pointer transition-colors duration-100 hover:bg-line-soft', archived ? 'opacity-60' : 'opacity-100')}
        onClick={() => onOpen(p.id)}
      >
        {/* group-hover keeps the pinned first cell in sync with the row hover
            tint (replaces the former JS mouseenter/leave + generated <style>). */}
        <td className={cn(tdClasses, 'sticky left-0 z-[1] min-w-[180px] bg-card shadow-[inset_-1px_0_0_var(--border)] group-hover:bg-line-soft')}>
          <div className="flex items-center gap-2">
            {/* p.color is user data; bridged as a CSS variable. */}
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} />
            <div className="flex min-w-0 items-center gap-1.5">
              <button type="button" onClick={e => { e.stopPropagation(); onOpen(p.id); }} className={cn('truncate text-left font-semibold hover:underline focus-visible:outline', archived && 'line-through')}>{p.name}</button>
              {onToggleFavorite && !archived && (
                <button disabled={isPending(p)} aria-label={p.isFavorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!p.isFavorite} onClick={e => { e.stopPropagation(); onToggleFavorite(p.id); }} className={cn('flex shrink-0 cursor-pointer border-0 bg-none p-0', p.isFavorite ? 'text-[#FBBF24]' : 'text-border')}>
                  <Star size={13} fill={p.isFavorite ? '#FBBF24' : 'none'} />
                </button>
              )}
            </div>
          </div>
        </td>
        <td className={cn(tdClasses, 'min-w-[130px]')}>
          {!archived && <div className="mb-1 text-xs text-muted-foreground">{health(p)}</div>}
          <div className="flex items-center gap-2">
            <div className="h-1.5 min-w-[60px] flex-1 rounded-[3px] bg-border">
              <div style={{ width: `${s.progress}%`, ...dataColorStyle(p.color) } /* dynamic value from data */} className="h-full rounded-[3px] bg-(--data-color) transition-[width] duration-200" />
            </div>
            <span className="whitespace-nowrap text-[11px] font-semibold text-muted-foreground">{s.progress}%</span>
          </div>
        </td>
        <td className={cn(tdClasses, 'min-w-[90px]')}>
          {members.length > 0 ? (
            <div className="flex items-center">
              <div className="flex">
                {members.slice(0, maxAvatars).map((id, i) => (
                  <div key={id} className={cn('rounded-full border-2 border-white', i > 0 && '-ml-1.5')}>
                    <Avatar id={id} size={22} />
                  </div>
                ))}
              </div>
              {members.length > maxAvatars && (
                <span className="ml-1 text-[11px] font-semibold text-muted-foreground">+{members.length - maxAvatars}</span>
              )}
              <span className="ml-1.5 text-[11px] text-muted-foreground">{members.length}</span>
            </div>
          ) : (
            <span className="text-[11px] text-ink-faint">—</span>
          )}
        </td>
        <td className={cn(tdClasses, 'min-w-[90px] whitespace-nowrap')}>
          <span className={overdue(p) ? 'text-red' : 'text-muted-foreground'}>{(formatDateOnlyWithYear(p.end) || 'No deadline')}</span>
        </td>
        <td className={cn(tdClasses, 'min-w-[70px] text-center')}>
          <span className="font-semibold">{s.done}</span><span className="text-ink-faint">/</span><span className="text-muted-foreground">{s.total}</span>
        </td>
        <td className={cn(tdClasses, 'min-w-[60px] text-center')}>
          {s.overdue > 0 ? (
            <span className="rounded-md bg-red-soft px-[7px] py-px text-[11px] font-bold text-red">{s.overdue}</span>
          ) : (
            <span className="text-ink-faint">0</span>
          )}
        </td>
        {(
          <td className={cn(tdClasses, isMobile ? 'min-w-[60px]' : 'min-w-[90px]')}>
            <div className="flex items-center gap-0.5">
              {projectActions(p, archived)}
            </div>
          </td>
        )}
      </tr>
    );
  }

  /* ---- table block ---- */
  function renderTable(list: Project[], archived: boolean, showRollup: boolean) {
    if (list.length === 0) return null;
    return (
      <div className="max-h-[min(600px,70dvh)] overflow-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[680px] border-collapse">
          <thead>
            <tr>
              {/* Sticky first column keeps the project name pinned while the
                  680px table is panned on a phone (audit Table 6.1). */}
              <th className={cn(thClasses, stickyFirstHeaderClasses, stickyTheadClasses)} aria-sort={sortKey === 'name' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('name')}>Project {renderSortIcon('name')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'text-left')} aria-sort={sortKey === 'progress' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('progress')}>Progress {renderSortIcon('progress')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'text-left')} aria-sort={sortKey === 'members' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('members')}>Members {renderSortIcon('members')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'text-left')} aria-sort={sortKey === 'due' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('due')}>Due Date {renderSortIcon('due')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'text-center')} aria-sort={sortKey === 'tasks' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('tasks')}>Tasks {renderSortIcon('tasks')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'text-center')} aria-sort={sortKey === 'overdue' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center" onClick={() => handleSort('overdue')}>Overdue {renderSortIcon('overdue')}</button></th>
              <th className={cn(thClasses, stickyTheadClasses, 'cursor-default', isMobile ? 'w-[60px]' : 'w-[90px]')}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map(p => renderTableRow(p, archived))}
          </tbody>
          {showRollup && list.length > 1 && (
            <tfoot>
              <tr>
                <td colSpan={7} className="border-t-2 border-border px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Portfolio Average</span>
                    <div className="h-1.5 max-w-[200px] flex-1 rounded-[3px] bg-border">
                      <div style={{ width: `${portfolioAvg}%` } /* dynamic value from data */} className="h-full rounded-[3px] bg-primary transition-[width] duration-200" />
                    </div>
                    <span className="text-xs font-bold text-foreground">{portfolioAvg}%</span>
                  </div>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  }

  /* ---- card (preserved exactly) ---- */
  function renderCard(p: Project, archived: boolean) {
    const s = statsFor(p.id);
    const endDate = toDateInputValue(p.end);
    const daysLeft = endDate ? differenceInDateOnlyDays(endDate, today) : Number.NaN;
    const members = p.members || [];
    return (
      <div
        key={p.id}
        onClick={() => onOpen(p.id)}
        className={cn(
          'relative cursor-pointer rounded-2xl border border-border bg-card transition-[box-shadow] duration-150',
          isMobile ? 'p-4' : 'p-[18px]',
          archived ? 'opacity-65' : 'opacity-100',
        )}
        title={p.description || undefined}
      >
        <div className="absolute right-3.5 top-3.5 flex items-center gap-1">
          {onToggleFavorite && !archived && (
            <button disabled={isPending(p)} aria-label={p.isFavorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!p.isFavorite} onClick={e => { e.stopPropagation(); onToggleFavorite(p.id); }} title={p.isFavorite ? 'Remove from favorites' : 'Add to favorites'} className={cn('flex cursor-pointer items-center border-0 bg-none p-1', p.isFavorite ? 'text-[#FBBF24]' : 'text-muted-foreground')}>
              <Star size={16} fill={p.isFavorite ? '#FBBF24' : 'none'} />
            </button>
          )}
          {projectActions(p, archived)}
        </div>

        <div className="mb-1.5 flex items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} />
          <button type="button" onClick={e => { e.stopPropagation(); onOpen(p.id); }} className={cn('min-w-0 break-all pr-20 text-left text-[15.5px] font-bold leading-tight tracking-[-0.3px] hover:underline', archived && 'line-through')}>{p.name}</button>
        </div>

        {p.description && (
          <div className="mb-2.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
            {p.description}
          </div>
        )}

        {!archived && <div className="mb-2 text-xs font-medium">{health(p)}</div>}
        <div className="mb-3.5 text-xs text-muted-foreground">
          {(formatDateOnlyWithYear(p.start) || 'Start not set')} – {(formatDateOnlyWithYear(p.end) || 'No deadline')} · {complete(p) ? 'Completed' : !Number.isFinite(daysLeft) ? 'Not scheduled' : daysLeft === 0 ? 'Due today' : daysLeft > 0 ? `${daysLeft}d left` : 'Past due date'}
        </div>

        <div className="mb-[5px] flex justify-between text-[11.5px] text-muted-foreground">
          <span title="Average task progress, not the percentage of completed tasks">Average task progress</span><span>{s.progress}%</span>
        </div>
        <div className="mb-3.5 h-1.5 rounded-[3px] bg-border">
          <div style={{ width: `${s.progress}%`, ...dataColorStyle(p.color) } /* dynamic value from data */} className="h-full rounded-[3px] bg-(--data-color)" />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center">
            {members.length > 0 ? (
              <>
                <div className="flex">
                  {members.slice(0, isMobile ? 3 : 4).map((id, i) => (
                    <div key={id} className={cn('rounded-full border-2 border-white', i > 0 && '-ml-2')}>
                      <Avatar id={id} size={24} />
                    </div>
                  ))}
                  {members.length > (isMobile ? 3 : 4) && (
                    <span className="ml-1 text-[11px] font-semibold text-muted-foreground">+{members.length - (isMobile ? 3 : 4)}</span>
                  )}
                </div>
                <span className="ml-1.5 text-[11px] text-muted-foreground">{members.length} {members.length === 1 ? 'member' : 'members'}</span>
              </>
            ) : (
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground"><Users size={13} /> No members</span>
            )}
          </div>
          <div className="flex gap-2.5 text-xs">
            <span className="text-muted-foreground">{s.done}/{s.total} tasks done</span>
            {s.overdue > 0 && <span className="font-bold text-red">{s.overdue} overdue</span>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <SectionHeader
        title="All Projects"
        subtitle={`${allActive.length} non-archived project${allActive.length === 1 ? '' : 's'} · ${activeProjects.length} shown`}
        right={
          <div className="flex items-center gap-1.5">
            <button className={togBtnClasses(viewMode === 'card')} onClick={() => setViewMode('card')} title="Card view" aria-pressed={viewMode === 'card'}>
              <Grid3X3 size={16} />
            </button>
            <button className={togBtnClasses(viewMode === 'table')} onClick={() => setViewMode('table')} title="Table view" aria-pressed={viewMode === 'table'}>
              <List size={16} />
            </button>
          </div>
        }
      />

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([['Active', allActive.filter(p => !complete(p)).length], ['Completed', allActive.filter(complete).length], ['Overdue', allActive.filter(overdue).length], ['At risk', allActive.filter(p => health(p) === 'At risk').length]] as const).map(([label, count]) => <div key={label} className="rounded-lg border border-border bg-card p-3"><div className="text-xs text-muted-foreground">{label}</div><strong className="text-lg">{count}</strong></div>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="text-xs">Filter <select className="ml-1 rounded border border-border bg-card p-1.5" value={filter} onChange={e => { setFilter(e.target.value); if (e.target.value === 'archived') setShowArchived(true); }}><option value="all">All</option><option value="active">Active</option><option value="completed">Completed</option><option value="overdue">Overdue</option><option value="risk">At risk</option><option value="favorites">Favorites</option><option value="archived">Archived</option></select></label>
        <label className="text-xs">Sort <select className="ml-1 rounded border border-border bg-card p-1.5" value={sortKey || ''} onChange={e => { setSortKey(e.target.value || null); setSortDir(e.target.value === 'updated' ? 'desc' : 'asc'); }}><option value="">Default</option><option value="updated">Recently updated</option><option value="name">Name</option><option value="due">Deadline</option><option value="progress">Progress</option><option value="members">Members</option><option value="tasks">Tasks</option><option value="overdue">Overdue tasks</option></select></label>
        {sortKey && <button className="rounded border border-border p-1.5 text-xs" onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}>{sortDir === 'asc' ? 'Ascending' : 'Descending'}</button>}
        {canCreate && <button onClick={onNew} className="ml-auto rounded border border-border bg-card px-3 py-2 text-xs font-semibold">+ New project</button>}
      </div>
      {filter !== 'archived' && (viewMode === 'card' ? (
        <>
          <div className={cn('grid', isMobile ? 'grid-cols-1 gap-2.5' : 'grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5')}>
            {sortedActive.map(p => renderCard(p, false))}
            {canCreate && <button onClick={onNew} className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-border bg-transparent text-[13.5px] font-semibold text-muted-foreground',
              isMobile ? 'min-h-[120px]' : 'min-h-[150px]',
            )}>
              <Plus size={20} />
              New project
            </button>}
          </div>
          {activeProjects.length === 0 && !showArchived && <EmptyProjectsMessage hasSearch={hasSearch || filter !== 'all'} workspaceHasNoProjects={workspaceHasNoProjects} onNew={onNew} canCreate={canCreate} />}
        </>
      ) : (
        <>
          {renderTable(sortedActive, false, true)}
          {canCreate && <button onClick={onNew} className="mt-3 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-border bg-transparent text-[13.5px] font-semibold text-muted-foreground">
            <Plus size={18} />
            New project
          </button>}
          {activeProjects.length === 0 && !showArchived && <EmptyProjectsMessage hasSearch={hasSearch || filter !== 'all'} workspaceHasNoProjects={workspaceHasNoProjects} onNew={onNew} canCreate={canCreate} />}
        </>
      ))}

      {filter === 'archived' && archivedProjects.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">No archived projects match your search.</div>}
      {/* Archived section */}
      {(filter === 'all' || filter === 'archived') && archivedProjects.length > 0 && (
        <>
          <button type="button" aria-expanded={showArchived || filter === 'archived'} className="mb-3.5 mt-6 flex cursor-pointer items-center gap-2" onClick={() => { if (filter === 'archived') setFilter('all'); setShowArchived(o => !o); }}>
            <Archive size={16} className="text-muted-foreground" />
            <span className="text-sm font-bold text-foreground">Archived ({archivedProjects.length})</span>
            <span className="text-xs text-muted-foreground">{showArchived ? '▲' : '▼'}</span>
          </button>
          {(showArchived || filter === 'archived') && (viewMode === 'card' ? (
            <div className={cn('grid gap-3.5', isMobile ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fill,minmax(280px,1fr))]')}>
              {sortProjects(archivedProjects).map(p => renderCard(p, true))}
            </div>
          ) : (
            renderTable(sortProjects(archivedProjects), true, false)
          ))}
        </>
      )}
    </div>
  );
}
