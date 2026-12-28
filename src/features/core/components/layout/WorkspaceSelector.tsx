'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { ChevronDown, Building2, Check, Settings } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';
import type { WorkspaceSummary } from '../../hooks/useWorkspaces';

interface WorkspaceSelectorProps {
  workspaces: WorkspaceSummary[];
  selectedWorkspace: WorkspaceSummary | null;
  onSelect: (id: string) => void;
}

/**
 * A dropdown workspace switcher. Shows the current workspace name and role,
 * and lets the user switch between workspaces they belong to.
 *
 * Used in the sidebar to establish the tenant context before showing projects.
 * Styling uses the sidebar-chrome tokens (bg-sidebar-hover etc.) since the
 * selector always sits on the dark rail.
 */
export function WorkspaceSelector({
  workspaces,
  selectedWorkspace,
  onSelect,
}: WorkspaceSelectorProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const displayWorkspaces = workspaces.length > 0 ? workspaces : (selectedWorkspace ? [selectedWorkspace] : []);
  const currentWorkspace = selectedWorkspace ?? (displayWorkspaces.length > 0 ? displayWorkspaces[0] : null);

  return (
    <div ref={ref} className="relative px-3 py-2">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center gap-2 rounded-btn border border-sidebar-divider bg-sidebar-hover px-2.5 py-2 text-left text-[13px] font-semibold text-sidebar-foreground"
      >
        <Building2 size={15} className="shrink-0 opacity-70" />
        <span className="flex-1 truncate">
          {currentWorkspace?.name ?? 'Workspace'}
        </span>
        {currentWorkspace && (
          <span className="shrink-0 text-[10px] font-medium tracking-[0.5px] opacity-50 uppercase">
            {currentWorkspace.role}
          </span>
        )}
        <ChevronDown size={14} className="shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="absolute top-full right-3 left-3 z-[100] mt-1 origin-top animate-motion-pop-in max-h-[280px] overflow-y-auto overflow-x-hidden rounded-btn border border-sidebar-divider bg-sidebar shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
          {displayWorkspaces.map((ws) => (
            <button
              key={ws.id}
              onClick={() => {
                onSelect(ws.id);
                setOpen(false);
              }}
              className={cn(
                'flex w-full cursor-pointer items-center gap-2 border-b border-white/4 px-3 py-2.5 text-left text-[13px] text-sidebar-foreground',
                ws.id === currentWorkspace?.id ? 'bg-sidebar-active-bg' : 'bg-transparent hover:bg-sidebar-hover',
              )}
            >
              <Building2 size={14} className="shrink-0 opacity-60" />
              <span className="flex-1 truncate">
                {ws.name}
              </span>
              <span className="text-[10px] uppercase opacity-40">
                {ws.role}
              </span>
              {ws.id === currentWorkspace?.id && (
                <Check size={14} className="shrink-0 text-accent-bright" />
              )}
            </button>
          ))}
          {displayWorkspaces.length > 0 && (
            <div className="my-1 h-px bg-sidebar-divider" />
          )}
          <Link
            href={routes.settings()}
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-accent-bright"
          >
            <Settings size={14} className="shrink-0" />
            Workspace Settings &amp; Storage
          </Link>
        </div>
      )}
    </div>
  );
}
