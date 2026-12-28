'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, Plus, Check } from 'lucide-react';
import { type MemberInfo } from '@/features/core/model';
import { Avatar } from './Avatar';
import { Field } from './Field';
import { cn } from '@/lib/utils';

interface FollowersSectionProps {
  followerIds: string[];
  onToggle: (userId: string) => void;
  currentUserId: string;
  /** Real project members (sourced from `useProjectMembers`). When
   *  omitted the picker is empty — we never fall back to the mock TEAM. */
  members?: MemberInfo[];
}

export function FollowersSection({ followerIds, onToggle, currentUserId, members = [] }: FollowersSectionProps) {
  const [showPicker, setShowPicker] = useState(false);
  const isFollowing = followerIds.includes(currentUserId);

  const available = members.filter(m => !followerIds.includes(m.id));
  const followers = members.filter(m => followerIds.includes(m.id));

  return (
    <Field label={
      <div className="flex items-center gap-1.5">
        <Eye size={13} className="text-muted-foreground" />
        <span>Followers ({followers.length})</span>
      </div>
    }>
      {/* Current followers */}
      <div className="flex flex-wrap items-center gap-1.5">
        {followers.length > 0 ? followers.map(m => (
          <div key={m.id} title={`${m.name} (click to remove)`} onClick={() => onToggle(m.id)} className="flex cursor-pointer items-center gap-[5px] rounded-lg bg-muted py-[3px] pr-1.5 pl-[3px]">
            <Avatar id={m.id} size={22} />
            <span className="text-[11.5px] font-medium text-foreground">{m.name.split(' ')[0]}</span>
            <EyeOff size={10} className="ml-px text-ink-faint" />
          </div>
        )) : (
          <span className="text-xs text-ink-faint">No followers yet</span>
        )}
      </div>

      {/* Add follower button */}
      {available.length > 0 && (
        <div className="relative mt-2">
          <button onClick={() => setShowPicker(o => !o)} className="flex cursor-pointer items-center gap-[5px] rounded-lg border-[1.5px] border-border bg-card px-2.5 py-[5px] text-xs text-muted-foreground transition-colors duration-150">
            <Plus size={13} />
            Add follower
          </button>
          {showPicker && (
            <>
              <div onClick={() => setShowPicker(false)} className="fixed inset-0 z-[49]" />
              <div className="absolute top-full left-0 z-50 mt-1 origin-top-left animate-motion-pop-in max-h-[200px] min-w-[200px] overflow-y-auto rounded-btn border border-border bg-card p-1 shadow-[0_10px_15px_-3px_rgba(0,0,0,0.08)]">
                {/* Follow/Unfollow self first */}
                <button onClick={() => { onToggle(currentUserId); setShowPicker(false); }} className={cn('flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2.5 py-[7px] text-left', isFollowing ? 'bg-accent' : 'bg-transparent')}>
                  <div className={cn('flex size-4 shrink-0 items-center justify-center rounded border-2', isFollowing ? 'border-primary bg-primary' : 'border-border bg-transparent')}>
                    {isFollowing && <Check size={10} className="text-white" />}
                  </div>
                  <Avatar id={currentUserId} size={22} />
                  <div>
                    <div className="text-xs font-medium text-foreground">Follow this task</div>
                    <div className="text-[10.5px] text-muted-foreground">Get notified of changes</div>
                  </div>
                </button>
                <div className="mx-1.5 my-1 h-px bg-line-soft" />
                {available.map(m => (
                  <button key={m.id} onClick={() => { onToggle(m.id); setShowPicker(false); }} className="flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 py-1.5 text-left">
                    <Avatar id={m.id} size={22} />
                    <div>
                      <div className="text-xs text-foreground">{m.name}</div>
                      <div className="text-[10.5px] text-muted-foreground">{m.role}</div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </Field>
  );
}
