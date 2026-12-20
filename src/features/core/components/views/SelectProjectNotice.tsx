'use client';

import React from 'react';
import { FolderOpen } from 'lucide-react';
import { useOptionalWorkspaceContext } from '@/providers/WorkspaceProvider';

/**
 * Empty state for workspace-level pages (automations, forms, approvals,
 * budgets, timesheets) opened with no project selected — audit H-11.
 *
 * These pages used to silently render whichever project was last opened, and
 * every create handler early-returned with no feedback when none was. Now the
 * page says plainly what is needed and offers the project switcher.
 */
export function SelectProjectNotice({ feature }: { feature: string }) {
  const workspace = useOptionalWorkspaceContext();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent">
        <FolderOpen size={26} className="text-primary" />
      </div>
      <h2 className="m-0 text-lg font-bold text-foreground">Select a project</h2>
      <p className="m-0 max-w-[380px] text-center text-sm text-muted-foreground">
        {feature} live inside a project. Open one from <strong>All Projects</strong>{' '}
        {workspace?.selectedWorkspace ? `in ${workspace.selectedWorkspace.name}` : ''} and its {feature.toLowerCase()} will appear here.
      </p>
    </div>
  );
}
