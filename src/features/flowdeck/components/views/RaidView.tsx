'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { RAID_META, RAID_ORDER, IMPACT_META, TODAY, type RaidItem } from '@/features/flowdeck/model';
import { RAID_PILL_CLASSES, IMPACT_TEXT_CLASSES } from '@/features/flowdeck/model/palette';
import { Avatar, SectionHeader, useMemberDirectory, useProjectMembers } from '../ui';
import { selectClasses } from '../ui/styles';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';
import { localDateString } from '@/shared/utils/date-only';

export function RaidView({ items, onAdd, onUpdate, onRemove, projectId }: { items: RaidItem[]; onAdd: (item: RaidItem) => void; onUpdate: (id: string, patch: Partial<RaidItem>) => void; onRemove: (id: string) => void; projectId?: string | null }) {
  const { isMobile } = useViewport();
  // Real project members — used to populate the owner dropdown. Falls back
  // to an empty list when no project is selected.
  const { members } = useProjectMembers(projectId ?? null);
  const { lookup: lookupMember } = useMemberDirectory();
  const [filter, setFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState({ type: 'risk', description: '', owner: members[0]?.id ?? '', impact: 'medium' });
  const shown = filter === 'all' ? items : items.filter(i => i.type === filter);

  function submit() {
    if (!draft.description.trim()) return;
    onAdd({ id: 'r' + Math.random().toString(36).slice(2, 8), type: draft.type, description: draft.description.trim(), owner: draft.owner, impact: draft.impact, status: 'open', dateRaised: localDateString(TODAY) });
    setDraft({ type: 'risk', description: '', owner: members[0]?.id ?? '', impact: 'medium' });
    setShowForm(false);
  }

  /* Mobile: card layout */
  if (isMobile) {
    return (
      <div>
        <SectionHeader title="RAID Log" subtitle={`${items.length} items`} right={
          <button onClick={() => setShowForm(s => !s)} className="flex items-center gap-1.5 rounded-btn border-0 bg-primary px-3.5 py-[9px] text-[13px] font-semibold text-white cursor-pointer"><Plus size={15} /> Add</button>
        } />
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
          {['all', ...RAID_ORDER].map(f => (
            <button key={f} onClick={() => setFilter(f)} className={cn('min-h-9 cursor-pointer whitespace-nowrap rounded-full border border-border px-3.5 py-[7px] text-xs font-semibold capitalize', filter === f ? 'border-foreground bg-foreground text-white' : 'bg-muted text-foreground')}>{f === 'all' ? 'All' : RAID_META[f].label + 's'}</button>
          ))}
        </div>
        {showForm && (
          <div className="mb-3 rounded-xl border border-border bg-card p-4">
            <div className="mb-2.5 grid grid-cols-2 gap-2.5">
              <select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value })} className={selectClasses}>{RAID_ORDER.map(t => <option key={t} value={t}>{RAID_META[t].label}</option>)}</select>
              <select value={draft.owner} onChange={e => setDraft({ ...draft, owner: e.target.value })} className={selectClasses}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            </div>
            <select value={draft.impact} onChange={e => setDraft({ ...draft, impact: e.target.value })} className={cn(selectClasses, 'mb-2.5')}>
              {Object.entries(IMPACT_META).map(([k, v]) => <option key={k} value={k}>{v.label} impact</option>)}
            </select>
            <textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="Describe the risk, assumption, issue, or dependency…" rows={2} className={cn(selectClasses, 'mb-2.5 resize-y')} />
            <button onClick={submit} disabled={!draft.description.trim()} className={cn('w-full min-h-12 rounded-btn border-0 py-[11px] text-sm font-bold text-white', draft.description.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border')}>Add to log</button>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {shown.map(item => {
            const meta = RAID_META[item.type];
            return (
              <div key={item.id} className="rounded-xl border border-border bg-card px-4 py-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={cn('rounded-full px-2.5 py-1 text-[11.5px] font-bold', RAID_PILL_CLASSES[item.type])}>{meta.label}</span>
                    <span className={cn('text-xs font-bold', IMPACT_TEXT_CLASSES[item.impact] ?? 'text-foreground')}>{IMPACT_META[item.impact]?.label || item.impact}</span>
                  </div>
                  <button onClick={() => onRemove(item.id)} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><Trash2 size={16} /></button>
                </div>
                <div className="mb-2.5 text-sm leading-snug">{item.description}</div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Avatar id={item.owner} size={22} />
                    <span className="text-[12.5px] text-muted-foreground">{lookupMember(item.owner)?.name.split(' ')[0]}</span>
                  </div>
                  <select value={item.status} onChange={e => onUpdate(item.id, { status: e.target.value })} className="min-h-9 cursor-pointer rounded-btn border border-border px-2.5 py-1.5 text-xs font-semibold"><option value="open">Open</option><option value="mitigated">Mitigated</option><option value="closed">Closed</option></select>
                </div>
              </div>
            );
          })}
          {shown.length === 0 && <div className="p-6 text-center text-[13px] text-muted-foreground">Nothing logged in this category yet.</div>}
        </div>
      </div>
    );
  }

  /* Desktop: table layout */
  return (
    <div>
      <SectionHeader title="RAID Log" subtitle="Risks, Assumptions, Issues & Dependencies" right={
        <button onClick={() => setShowForm(s => !s)} className="flex items-center gap-1.5 rounded-btn border-0 bg-primary px-3.5 py-2 text-[13px] font-semibold text-white cursor-pointer"><Plus size={15} /> Log item</button>
      } />
      <div className="mb-3.5 flex flex-wrap gap-1.5">
        {['all', ...RAID_ORDER].map(f => (
          <button key={f} onClick={() => setFilter(f)} className={cn('cursor-pointer whitespace-nowrap rounded-full border border-border px-3 py-1.5 text-xs font-semibold capitalize', filter === f ? 'border-foreground bg-foreground text-white' : 'bg-muted text-foreground')}>{f === 'all' ? 'All' : RAID_META[f].label + 's'}</button>
        ))}
      </div>
      {showForm && (
        <div className="mb-3.5 rounded-xl border border-border bg-card p-4">
          <div className="mb-2.5 grid grid-cols-3 gap-2.5">
            <select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value })} className={selectClasses}>{RAID_ORDER.map(t => <option key={t} value={t}>{RAID_META[t].label}</option>)}</select>
            <select value={draft.owner} onChange={e => setDraft({ ...draft, owner: e.target.value })} className={selectClasses}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <select value={draft.impact} onChange={e => setDraft({ ...draft, impact: e.target.value })} className={selectClasses}>{Object.entries(IMPACT_META).map(([k, v]) => <option key={k} value={k}>{v.label} impact</option>)}</select>
          </div>
          <textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="Describe the risk, assumption, issue, or dependency…" rows={2} className={cn(selectClasses, 'mb-2.5 resize-y')} />
          <button onClick={submit} disabled={!draft.description.trim()} className={cn('rounded-btn border-0 px-4 py-2 text-[13px] font-bold text-white', draft.description.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border')}>Add to log</button>
        </div>
      )}
      {/* Bounded panel: the log scrolls inside while its header row stays
          pinned (documents.module.css pattern, audit Table 6.1). */}
      <div className="max-h-[min(600px,70dvh)] overflow-auto rounded-xl border border-border bg-card">
        <div className="min-w-[700px]">
          {/* Sticky TYPE column keeps the row's category pinned while the
              700px grid is panned (audit Table 6.1). */}
          <div className="sticky top-0 z-[2] grid grid-cols-[110px_2.2fr_1fr_100px_1fr_36px] border-b border-border bg-card px-4 py-2.5 text-[11.5px] font-bold tracking-[0.8px] text-muted-foreground"><div className="sticky left-0 z-[1] bg-card pr-2 shadow-[inset_-1px_0_0_var(--border)]">TYPE</div><div>DESCRIPTION</div><div>OWNER</div><div>IMPACT</div><div>STATUS</div><div /></div>
          {shown.map(item => {
            const meta = RAID_META[item.type];
            return (
              <div key={item.id} className="grid grid-cols-[110px_2.2fr_1fr_100px_1fr_36px] items-center border-b border-border px-4 py-[11px] text-[13px]">
                <div className="sticky left-0 z-[1] bg-card pr-2 shadow-[inset_-1px_0_0_var(--border)]"><span className={cn('w-fit rounded-full px-2 py-1 text-[11.5px] font-bold', RAID_PILL_CLASSES[item.type])}>{meta.label}</span></div>
                <div className="pr-2.5">{item.description}</div>
                <div className="flex items-center gap-1.5"><Avatar id={item.owner} size={20} /> <span className="text-[12.5px]">{lookupMember(item.owner)?.name.split(' ')[0]}</span></div>
                <span className={cn('text-xs font-bold', IMPACT_TEXT_CLASSES[item.impact] ?? 'text-foreground')}>{IMPACT_META[item.impact]?.label || item.impact}</span>
                <select value={item.status} onChange={e => onUpdate(item.id, { status: e.target.value })} className="w-fit cursor-pointer rounded-btn border border-border px-2 py-[5px] text-xs font-semibold"><option value="open">Open</option><option value="mitigated">Mitigated</option><option value="closed">Closed</option></select>
                <button onClick={() => onRemove(item.id)} className="cursor-pointer border-0 bg-transparent p-0 text-muted-foreground"><Trash2 size={15} /></button>
              </div>
            );
          })}
          {shown.length === 0 && <div className="p-6 text-center text-[13px] text-muted-foreground">Nothing logged in this category yet.</div>}
        </div>
      </div>
    </div>
  );
}
