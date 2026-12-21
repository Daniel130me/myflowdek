'use client';

import Link from 'next/link';
import { Users } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { StartTeamWorkspace } from './StartTeamWorkspace';

/**
 * Shown to a freelancer who opens a team-only page (the projects portfolio):
 * explains that projects live in a team workspace and offers to start one,
 * or to go back to their freelancer home.
 */
export function FreelancerNoWorkspace() {
  return (
    <section className="mx-auto flex w-full max-w-[520px] flex-col items-start gap-3 px-4 py-10" aria-labelledby="no-workspace-title">
      <Users size={28} className="text-primary" aria-hidden="true" />
      <h1 id="no-workspace-title" className="m-0 text-2xl font-extrabold tracking-[-0.02em] text-foreground">Projects live in a team workspace</h1>
      <p className="m-0 text-sm leading-relaxed text-muted-foreground">
        Your account is set up for freelance work. Start a team workspace to plan your own projects and invite people; your profile and contracts stay as they are.
      </p>
      <div className="flex flex-wrap gap-2.5 pt-2">
        <StartTeamWorkspace
          renderTrigger={(open) => (
            <button type="button" onClick={open} className="min-h-11 cursor-pointer rounded-btn border-0 bg-primary px-4 text-sm font-bold text-primary-foreground">
              Start a team workspace
            </button>
          )}
        />
        <Link href={routes.freelancerHome()} className="flex min-h-11 items-center rounded-btn border border-border bg-card px-4 text-sm font-semibold text-foreground">
          Back to my home
        </Link>
      </div>
    </section>
  );
}
