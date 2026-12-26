'use client';

import React, { useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup,
  CommandItem, CommandSeparator, CommandShortcut,
} from '@/components/ui/command';
import { Plus, Briefcase, Search } from 'lucide-react';
import { type Task, type Project } from '@/features/core/model';
import { NAV, isNavItemActive } from '@/features/core/components/layout/navItems';
import { getProjectIdFromPathname } from '@/shared/navigation/routes';
import { dataColorStyle } from '@/features/core/model/palette';
import { requestGlobalSearch } from '@/shared/navigation/global-search-event';

/** How many task matches the palette lists at once — enough to scan, short enough to stay fast. */
const MAX_TASK_RESULTS = 8;

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Receives a canonical href from `routes` — no view-id mapping here. */
  onNavigate: (href: string) => void;
  /* projects */
  projects: Record<string, Project>;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  /* tasks */
  tasksByProject: Record<string, Task[]>;
  onOpenTask: (projectId: string, taskId: string) => void;
  onNewTask: (projectId?: string) => void;
}

/**
 * ⌘K palette. View entries are the typed nav model (`NAV`) with real hrefs;
 * the "current" marker derives from the pathname, replacing the stringly
 * `activeView` prop.
 */
export function CommandPalette({
  open, onOpenChange, onNavigate,
  projects, onOpenProject, onNewProject,
  tasksByProject, onOpenTask, onNewTask,
}: CommandPaletteProps) {
  const pathname = usePathname();
  const projectId = getProjectIdFromPathname(pathname);

  // The palette's own query. cmdk filters only the items that are rendered,
  // so slicing to the first few tasks BEFORE filtering made every task past
  // the eighth unfindable. We match against all tasks first, then cap.
  const [query, setQuery] = useState('');

  const taskMatches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches: (Task & { _projectId: string })[] = [];
    for (const [pid, tasks] of Object.entries(tasksByProject)) {
      for (const t of tasks) {
        if (needle && !t.name.toLowerCase().includes(needle)) continue;
        matches.push({ ...t, _projectId: pid });
        if (matches.length >= MAX_TASK_RESULTS) return matches;
      }
    }
    return matches;
  }, [tasksByProject, query]);

  /** Close the palette first, then hand over to the deeper server search. */
  const openDeepSearch = () => {
    onOpenChange(false);
    requestGlobalSearch();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a command or search..." value={query} onValueChange={setQuery} />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No results found.</CommandEmpty>

        {/* ---- Actions ---- */}
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => onNewTask()}>
            <Plus className="h-4 w-4" />
            <span>New Task</span>
            <CommandShortcut>c</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => onNewProject()}>
            <Briefcase className="h-4 w-4" />
            <span>New Project</span>
          </CommandItem>
          {/* Always offered (even when nothing else matches) so a search for a
              comment, person or file is never a dead end. */}
          <CommandItem value={`search everything ${query}`} onSelect={openDeepSearch}>
            <Search className="h-4 w-4" />
            <span>Search comments, people and files</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* ---- Views ---- */}
        <CommandGroup heading="Views">
          {NAV.map(v => {
            const Icon = v.icon;
            const isActive = isNavItemActive(v, pathname, projectId);
            return (
              <CommandItem key={v.id} onSelect={() => onNavigate(v.href(projectId))}>
                <Icon className="h-4 w-4" />
                <span>{v.label}</span>
                {isActive && <span className="ml-auto text-[11px] text-muted-foreground">current</span>}
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        {/* ---- Projects ---- */}
        <CommandGroup heading="Projects">
          {Object.values(projects).map(p => (
            <CommandItem key={p.id} onSelect={() => onOpenProject(p.id)}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} />
              <span>{p.name}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {/* ---- Tasks ---- */}
        {taskMatches.length > 0 && (
          <CommandGroup heading="Tasks">
            {taskMatches.map(t => {
              const proj = projects[t._projectId];
              return (
                <CommandItem key={t.id} value={`${t.name} ${t.id}`} onSelect={() => onOpenTask(t._projectId, t.id)}>
                  <span className="flex-1 truncate">{t.name}</span>
                  {proj && (
                    <span className="shrink-0 text-[11px] text-ink-faint">
                      {proj.name}
                    </span>
                  )}
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
