'use client';

import React, { useState, useRef } from 'react';
import { Clock, Plus, Trash2, Timer } from 'lucide-react';
import { type TimeLog } from '@/features/flowdeck/model';
import { Avatar } from './Avatar';
import { useMemberDirectory } from './MemberDirectory';
import { formatDateTime } from '@/shared/utils/format';
import { cn } from '@/lib/utils';

interface TimeTrackingSectionProps {
  timeLogs: TimeLog[];
  onAdd: (minutes: number, note: string) => void;
  onDelete: (timeLogId: string) => void;
}

function fmtDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return formatDateTime(d);
}

const SECTION_CLASSES = 'mb-4';
const LABEL_CLASSES = 'mb-1.5 flex items-center gap-1.5 text-[11.5px] font-bold tracking-[0.8px] text-muted-foreground uppercase';

export function TimeTrackingSection({ timeLogs, onAdd, onDelete }: TimeTrackingSectionProps) {
  const [adding, setAdding] = useState(false);
  const [hours, setHours] = useState('');
  const [mins, setMins] = useState('');
  const [note, setNote] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { lookup: lookupMember } = useMemberDirectory();

  const totalMinutes = timeLogs.reduce((sum, tl) => sum + tl.minutes, 0);

  function handleSubmit() {
    const h = parseInt(hours) || 0;
    const m = parseInt(mins) || 0;
    const total = h * 60 + m;
    if (total <= 0) return;
    onAdd(total, note || 'Time logged');
    setHours(''); setMins(''); setNote(''); setAdding(false);
  }

  function handleCancel() {
    setAdding(false); setHours(''); setMins(''); setNote('');
  }

  return (
    <div className={SECTION_CLASSES}>
      <div className={LABEL_CLASSES}>
        <Clock size={13} className="text-muted-foreground" />
        <span>Time Tracked</span>
        {totalMinutes > 0 && (
          <span className="rounded-md bg-teal-soft px-2 py-px text-xs font-bold text-teal">{fmtDuration(totalMinutes)}</span>
        )}
      </div>

      {/* Time log entries */}
      {timeLogs.length > 0 && (
        <div className={cn('flex max-h-[180px] flex-col gap-px overflow-y-auto', adding && 'mb-2.5')}>
          {timeLogs.slice().reverse().map(tl => {
            const member = lookupMember(tl.userId);
            return (
              <div key={tl.id} className="flex items-center gap-2 border-b border-line-soft px-1 py-1.5">
                <Avatar id={tl.userId} size={22} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-foreground">{member?.name || 'Unknown'}</div>
                  {tl.note && <div className="truncate text-[11px] text-muted-foreground">{tl.note}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-xs font-bold text-teal">{fmtDuration(tl.minutes)}</span>
                  <span className="text-[10px] text-ink-faint">{fmtTime(tl.loggedAt)}</span>
                  <button onClick={(e) => { e.stopPropagation(); onDelete(tl.id); }} className="flex cursor-pointer items-center rounded border-0 bg-none p-0.5 text-ink-faint"><Trash2 size={12} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add time form */}
      {adding ? (
        <div className="flex flex-col gap-2 rounded-btn bg-muted px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <div className="flex flex-1 items-center gap-[3px]">
              <input ref={inputRef} type="number" min={0} max={24} placeholder="h" value={hours} onChange={e => setHours(e.target.value)} className="w-12 rounded-lg border-[1.5px] border-border px-2 py-[5px] text-center text-xs text-foreground outline-none" />
              <span className="text-xs text-muted-foreground">h</span>
            </div>
            <div className="flex flex-1 items-center gap-[3px]">
              <input type="number" min={0} max={59} placeholder="m" value={mins} onChange={e => setMins(e.target.value)} className="w-12 rounded-lg border-[1.5px] border-border px-2 py-[5px] text-center text-xs text-foreground outline-none" />
              <span className="text-xs text-muted-foreground">m</span>
            </div>
          </div>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="What did you work on?" onKeyDown={e => { if (e.key === 'Enter') handleSubmit(); if (e.key === 'Escape') handleCancel(); }} className="w-full rounded-lg border-[1.5px] border-border px-2.5 py-1.5 text-xs text-foreground outline-none" />
          <div className="flex justify-end gap-1.5">
            <button onClick={handleCancel} className="cursor-pointer rounded-lg border border-border bg-card px-3 py-[5px] text-xs font-semibold text-foreground">Cancel</button>
            <button onClick={handleSubmit} className="cursor-pointer rounded-lg border-0 bg-teal px-3 py-[5px] text-xs font-semibold text-white">Log Time</button>
          </div>
        </div>
      ) : (
        <button onClick={() => { setAdding(true); setTimeout(() => inputRef.current?.focus(), 50); }} className="flex w-full cursor-pointer items-center gap-1.5 rounded-btn border-[1.5px] border-dashed border-border bg-transparent px-3 py-[7px] text-xs text-muted-foreground transition-colors duration-150">
          <Timer size={13} />
          Log time
        </button>
      )}
    </div>
  );
}
