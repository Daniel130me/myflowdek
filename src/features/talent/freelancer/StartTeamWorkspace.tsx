'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { routes } from '@/shared/navigation/routes';
import { useOptionalWorkspaceContext } from '@/providers/WorkspaceProvider';
import { readApiMessage } from '../types';

/**
 * "Start a team workspace" for a freelancer. Opens a short explanation
 * first, because it switches their home and navigation to the team view;
 * nothing they have as a freelancer is lost.
 *
 * `renderTrigger` draws the button in whatever style its place needs
 * (sidebar, home page) and receives the function that opens the dialog.
 */
export function StartTeamWorkspace({ renderTrigger }: { renderTrigger: (open: () => void) => React.ReactNode }) {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const workspaces = useOptionalWorkspaceContext();
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  async function start() {
    setStarting(true);
    try {
      const response = await fetch('/api/onboarding/team-workspace', { method: 'POST' });
      if (!response.ok) throw new Error(await readApiMessage(response));
      const { workspaceId } = await response.json();
      // The session carries the account focus that picks the navigation, and
      // the workspace list was loaded empty: refresh both, then open the new one.
      await updateSession();
      await workspaces?.refetch();
      workspaces?.setSelectedWorkspace(workspaceId);
      setOpen(false);
      router.push(routes.projects());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start your workspace.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <>
      {renderTrigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={(next) => { if (!starting) setOpen(next); }}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Start a team workspace?</DialogTitle>
            <DialogDescription>
              You get projects, tasks and team tools, and your projects become your home page.
              Your freelancer profile, invitations and contracts stay as they are under Talent Network.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={starting}
              className="min-h-10 cursor-pointer rounded-btn border border-border bg-card px-4 text-[13px] font-semibold text-foreground"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={start}
              disabled={starting}
              className="min-h-10 cursor-pointer rounded-btn border-0 bg-primary px-4 text-[13px] font-bold text-primary-foreground disabled:cursor-wait disabled:opacity-70"
            >
              {starting ? 'Starting…' : 'Start workspace'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
