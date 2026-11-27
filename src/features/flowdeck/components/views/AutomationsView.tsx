'use client';

import React, { useState, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Zap,
  X,
  ArrowRight,
  ChevronDown,
  Power,
  PowerOff,
  Sparkles,
  CalendarClock,
  UserCheck,
  Flag,
  CircleDot,
  MessageSquare,
  Calendar,
  Tag as TagIcon,
} from 'lucide-react';
import {
  STATUS_META,
  PRIORITY_META,
  type Project,
  type Tag,
  type AutomationRule,
  type AutomationTrigger,
  type AutomationAction,
} from '@/features/flowdeck/model';
import { SectionHeader, useMemberDirectory, useProjectMembers } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface AutomationsViewProps {
  automations: AutomationRule[];
  projects: Record<string, Project>;
  tagsByProject: Record<string, Tag[]>;
  currentProjectId: string | null;
  onAdd: (rule: AutomationRule) => void;
  onUpdate: (id: string, patch: Partial<AutomationRule>) => void;
  onDelete: (id: string) => void;
}

/* -------------------------------------------------------------------------- */
/*  Constants                                                                 */
/* -------------------------------------------------------------------------- */

const TRIGGER_OPTIONS: { value: AutomationTrigger['type']; label: string; icon: React.ReactNode; needsValue: boolean }[] = [
  { value: 'status_change', label: 'When status changes to…', icon: <CircleDot size={15} />, needsValue: true },
  { value: 'priority_change', label: 'When priority changes to…', icon: <Flag size={15} />, needsValue: true },
  { value: 'assignee_change', label: 'When assignee changes', icon: <UserCheck size={15} />, needsValue: false },
  { value: 'task_completed', label: 'When task is completed', icon: <Sparkles size={15} />, needsValue: false },
  { value: 'due_date_approaching', label: 'When due date is approaching…', icon: <CalendarClock size={15} />, needsValue: false },
];

const ACTION_OPTIONS: { value: AutomationAction['type']; label: string; icon: React.ReactNode; valueType: 'status' | 'priority' | 'assignee' | 'tag' | 'text' | 'date' }[] = [
  { value: 'set_status', label: 'Set status to…', icon: <CircleDot size={15} />, valueType: 'status' },
  { value: 'set_priority', label: 'Set priority to…', icon: <Flag size={15} />, valueType: 'priority' },
  { value: 'set_assignee', label: 'Set assignee to…', icon: <UserCheck size={15} />, valueType: 'assignee' },
  { value: 'add_tag', label: 'Add tag…', icon: <TagIcon size={15} />, valueType: 'tag' },
  { value: 'remove_tag', label: 'Remove tag…', icon: <TagIcon size={15} />, valueType: 'tag' },
  { value: 'add_comment', label: 'Add comment…', icon: <MessageSquare size={15} />, valueType: 'text' },
  { value: 'set_due_date', label: 'Set due date to…', icon: <Calendar size={15} />, valueType: 'date' },
];

/* -------------------------------------------------------------------------- */
/*  Shared class strings (were shared inline-style objects)                   */
/* -------------------------------------------------------------------------- */

const INPUT_CLASSES =
  'w-full min-h-11 box-border rounded-btn border border-border bg-background px-3 py-2.5 text-sm outline-none';

/** Text-field classes + custom gray chevron replacing the native select arrow. */
const SELECT_CLASSES =
  cn(INPUT_CLASSES, 'cursor-pointer appearance-none bg-muted pr-9') +
  ' bg-[url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2716%27%20height=%2716%27%20fill=%27%236B7280%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M4.646%205.646a.5.5%200%200%201%20.708%200L8%208.293l2.646-2.647a.5.5%200%200%201%20.708.708l-3%203a.5.5%200%200%201-.708%200l-3-3a.5.5%200%200%201%200-.708z%27/%3E%3C/svg%3E")] bg-no-repeat [background-position:right_12px_center]';

const PRIMARY_BTN_CLASSES =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-[18px] py-2.5 text-sm font-semibold text-white';

const SECONDARY_BTN_CLASSES =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-btn border border-border bg-card px-[18px] py-2.5 text-sm font-semibold text-foreground';

/** Ghost icon button (edit / delete / close) shared by card + form. */
const GHOST_ICON_BTN =
  'flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-1.5 text-muted-foreground';

const LABEL_CLASSES = 'mb-1.5 block text-xs font-bold tracking-[0.5px] text-muted-foreground';

/* -------------------------------------------------------------------------- */
/*  Helper functions                                                          */
/* -------------------------------------------------------------------------- */

function getTriggerLabel(trigger: AutomationTrigger): string {
  switch (trigger.type) {
    case 'status_change':
      return `Status changes to ${STATUS_META[trigger.value || '']?.label || trigger.value || '…'}`;
    case 'priority_change':
      return `Priority changes to ${PRIORITY_META[trigger.value || '']?.label || trigger.value || '…'}`;
    case 'assignee_change':
      return 'Assignee changes';
    case 'task_completed':
      return 'Task is completed';
    case 'due_date_approaching':
      return `Due date is ${trigger.daysBefore || 1} day${(trigger.daysBefore || 1) !== 1 ? 's' : ''} away`;
    default:
      return trigger.type;
  }
}

function getActionLabel(action: AutomationAction, resolveMember?: (id: string) => { name: string } | undefined): string {
  switch (action.type) {
    case 'set_status':
      return `Set status → ${STATUS_META[action.value || '']?.label || action.value || '…'}`;
    case 'set_priority':
      return `Set priority → ${PRIORITY_META[action.value || '']?.label || action.value || '…'}`;
    case 'set_assignee': {
      const member = resolveMember?.(action.value || '');
      return `Set assignee → ${member?.name || action.value || '…'}`;
    }
    case 'add_tag':
      return `Add tag "${action.value || '…'}"`;
    case 'remove_tag':
      return `Remove tag "${action.value || '…'}"`;
    case 'add_comment':
      return `Add comment: "${(action.value || '…').length > 40 ? (action.value || '').slice(0, 40) + '…' : action.value || '…'}"`;
    case 'set_due_date':
      return `Set due date → ${action.value || '…'}`;
    default:
      return action.type;
  }
}

/* -------------------------------------------------------------------------- */
/*  Empty state                                                               */
/* -------------------------------------------------------------------------- */

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { isMobile } = useViewport();
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 text-center',
        isMobile ? 'py-12' : 'py-[72px]',
      )}
    >
      <div
        className={cn(
          'mb-5 flex items-center justify-center rounded-full bg-accent',
          isMobile ? 'h-14 w-14' : 'h-[72px] w-[72px]',
        )}
      >
        <Zap size={isMobile ? 26 : 32} className="text-primary" strokeWidth={1.8} />
      </div>
      <h3
        className={cn(
          'm-0 mb-2 font-bold text-foreground',
          isMobile ? 'text-[17px]' : 'text-[19px]',
        )}
      >
        No automations yet
      </h3>
      <p
        className={cn(
          'm-0 mb-6 max-w-[380px] leading-snug text-muted-foreground',
          isMobile ? 'text-[13px]' : 'text-sm',
        )}
      >
        Automate repetitive work with &quot;When X happens → Do Y&quot; rules.
        Save time and keep your projects on track.
      </p>
      <button onClick={onCreate} className={PRIMARY_BTN_CLASSES}>
        <Plus size={16} /> Create automation
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Automation card                                                           */
/* -------------------------------------------------------------------------- */

function AutomationCard({
  rule,
  onToggle,
  onEdit,
  onDelete,
  resolveMember,
}: {
  rule: AutomationRule;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  resolveMember?: (id: string) => { name: string } | undefined;
}) {
  const { isMobile } = useViewport();

  return (
    <div
      className={cn(
        'rounded-xl border bg-card transition-opacity duration-150',
        isMobile ? 'px-4 py-3.5' : 'px-5 py-4',
        rule.enabled ? 'border-border opacity-100' : 'border-line-soft opacity-60',
      )}
    >
      {/* Top row: name + toggle + actions */}
      <div
        className="mb-3 flex items-center justify-between gap-3"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            onClick={onToggle}
            title={rule.enabled ? 'Disable' : 'Enable'}
            className={cn(
              'relative h-[22px] w-10 min-w-10 shrink-0 cursor-pointer rounded-full border-0 p-0 transition-colors duration-200',
              rule.enabled ? 'bg-primary' : 'bg-border',
            )}
          >
            <span
              className={cn(
                'absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition-[left] duration-200',
                rule.enabled ? 'left-[21px]' : 'left-[3px]',
              )}
            />
          </button>
          <span
            className={cn(
              'truncate font-semibold text-foreground',
              isMobile ? 'text-sm' : 'text-[15px]',
            )}
          >
            {rule.name}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onEdit}
            title="Edit"
            className={GHOST_ICON_BTN}
          >
            <ChevronDown size={16} className="-rotate-90" />
          </button>
          <button
            onClick={onDelete}
            title="Delete"
            className={GHOST_ICON_BTN}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Trigger → Actions */}
      <div
        className="flex flex-wrap items-start gap-2.5"
      >
        {/* Trigger pill */}
        <div
          className={cn(
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-dark',
            isMobile ? 'text-xs' : 'text-[13px]',
          )}
        >
          <Zap size={13} />
          {getTriggerLabel(rule.trigger)}
        </div>

        {/* Arrow */}
        <ArrowRight
          size={16}
          className="mt-1 shrink-0 text-ink-faint"
        />

        {/* Action pills */}
        <div className="flex flex-col gap-1">
          {rule.actions.map((action, i) => (
            <div
              key={i}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium',
                isMobile ? 'text-xs' : 'text-[13px]',
                rule.enabled ? 'bg-green-soft text-green' : 'bg-muted text-muted-foreground',
              )}
            >
              {getActionLabel(action, resolveMember)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Create / Edit automation form                                             */
/* -------------------------------------------------------------------------- */

interface DraftAction {
  type: AutomationAction['type'];
  value: string;
}

function AutomationForm({
  initial,
  allTags,
  members,
  onSave,
  onCancel,
}: {
  initial?: AutomationRule;
  allTags: Tag[];
  members: { id: string; name: string }[];
  onSave: (rule: AutomationRule) => void;
  onCancel: () => void;
}) {
  const { isMobile } = useViewport();
  const isEditing = !!initial;

  const [name, setName] = useState(initial?.name || '');
  const [triggerType, setTriggerType] = useState<AutomationTrigger['type']>(
    initial?.trigger.type || 'status_change',
  );
  const [triggerValue, setTriggerValue] = useState(initial?.trigger.value || '');
  const [daysBefore, setDaysBefore] = useState(initial?.trigger.daysBefore || 3);
  const [actions, setActions] = useState<DraftAction[]>(
    initial
      ? initial.actions.map((a) => ({ type: a.type, value: a.value || '' }))
      : [{ type: 'set_status', value: 'inprogress' }],
  );

  const currentTriggerOpt = TRIGGER_OPTIONS.find((t) => t.value === triggerType);
  const needsValue = currentTriggerOpt?.needsValue ?? false;

  const addAction = useCallback(() => {
    setActions((prev) => [...prev, { type: 'set_status', value: '' }]);
  }, []);

  const removeAction = useCallback((index: number) => {
    setActions((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateAction = useCallback((index: number, patch: Partial<DraftAction>) => {
    setActions((prev) =>
      prev.map((a, i) => (i === index ? { ...a, ...patch, value: patch.type ? '' : a.value } : a)),
    );
  }, []);

  const canSave = name.trim().length > 0 && actions.length > 0 && actions.every((a) => a.value.length > 0);

  const handleSave = () => {
    if (!canSave) return;

    const trigger: AutomationTrigger = { type: triggerType };
    if (needsValue) trigger.value = triggerValue;
    if (triggerType === 'due_date_approaching') trigger.daysBefore = daysBefore;

    const rule: AutomationRule = {
      id: initial?.id || 'auto_' + Math.random().toString(36).slice(2, 10),
      name: name.trim(),
      enabled: initial?.enabled ?? true,
      trigger,
      actions: actions.map((a) => {
        const action: AutomationAction = { type: a.type };
        if (a.value) action.value = a.value;
        return action;
      }),
      createdAt: initial?.createdAt || new Date().toISOString(),
    };

    onSave(rule);
  };

  return (
    <div className={cn('mb-4 rounded-2xl border border-border bg-card', isMobile ? 'p-4' : 'p-6')}>
      {/* Header */}
      <div
        className="mb-5 flex items-center justify-between"
      >
        <h3
          className={cn(
            'm-0 flex items-center gap-2 font-bold text-foreground',
            isMobile ? 'text-base' : 'text-lg',
          )}
        >
          <Zap size={18} className="text-primary" />
          {isEditing ? 'Edit automation' : 'New automation'}
        </h3>
        <button
          onClick={onCancel}
          className={GHOST_ICON_BTN}
        >
          <X size={18} />
        </button>
      </div>

      {/* Rule name */}
      <div className="mb-4">
        <label className={LABEL_CLASSES}>RULE NAME</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Move to Review when In Progress for 3 days"
          className={INPUT_CLASSES}
        />
      </div>

      {/* Trigger section */}
      <div
        className={cn(
          'mb-4 rounded-xl border border-line-soft bg-background',
          isMobile ? 'p-3.5' : 'p-4.5',
        )}
      >
        <div
          className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-foreground"
        >
          <Zap size={14} className="text-primary" />
          TRIGGER
        </div>

        <div
          className={cn('grid gap-2.5', isMobile ? 'grid-cols-1' : 'grid-cols-2')}
        >
          <div>
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as AutomationTrigger['type'])}
              className={SELECT_CLASSES}
            >
              {TRIGGER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {triggerType === 'status_change' && (
            <div>
              <select
                value={triggerValue}
                onChange={(e) => setTriggerValue(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="">Select status…</option>
                {Object.entries(STATUS_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {triggerType === 'priority_change' && (
            <div>
              <select
                value={triggerValue}
                onChange={(e) => setTriggerValue(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="">Select priority…</option>
                {Object.entries(PRIORITY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {triggerType === 'due_date_approaching' && (
            <div>
              <input
                type="number"
                min={1}
                max={30}
                value={daysBefore}
                onChange={(e) => setDaysBefore(Math.max(1, Math.min(30, Number(e.target.value))))}
                placeholder="Days before"
                className={INPUT_CLASSES}
              />
            </div>
          )}
        </div>
      </div>

      {/* Actions section */}
      <div
        className={cn(
          'mb-4 rounded-xl border border-line-soft bg-background',
          isMobile ? 'p-3.5' : 'p-4.5',
        )}
      >
        <div
          className="mb-3 flex items-center gap-1.5 text-[13px] font-bold text-foreground"
        >
          <ArrowRight size={14} className="text-green" />
          ACTIONS
        </div>

        <div className="flex flex-col gap-2.5">
          {actions.map((action, index) => {
            const actionOpt = ACTION_OPTIONS.find((o) => o.value === action.type);
            return (
              <div
                key={index}
                className="flex items-center gap-2"
              >
                {/* Action type select */}
                <div className="min-w-0 flex-1">
                  <select
                    value={action.type}
                    onChange={(e) =>
                      updateAction(index, { type: e.target.value as AutomationAction['type'] })
                    }
                    className={SELECT_CLASSES}
                  >
                    {ACTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Value input based on type */}
                {actionOpt?.valueType === 'status' && (
                  <div className="min-w-0 flex-1">
                    <select
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select…</option>
                      {Object.entries(STATUS_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {actionOpt?.valueType === 'priority' && (
                  <div className="min-w-0 flex-1">
                    <select
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select…</option>
                      {Object.entries(PRIORITY_META).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {actionOpt?.valueType === 'assignee' && (
                  <div className="min-w-0 flex-1">
                    <select
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select…</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {actionOpt?.valueType === 'tag' && (
                  <div className="min-w-0 flex-1">
                    <select
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      className={SELECT_CLASSES}
                    >
                      <option value="">Select tag…</option>
                      {allTags.map((tag) => (
                        <option key={tag.id} value={tag.name}>
                          {tag.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {actionOpt?.valueType === 'text' && (
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      placeholder="Comment text…"
                      className={INPUT_CLASSES}
                    />
                  </div>
                )}

                {actionOpt?.valueType === 'date' && (
                  <div className="min-w-0 flex-1">
                    <input
                      type="date"
                      value={action.value}
                      onChange={(e) => updateAction(index, { value: e.target.value })}
                      className={INPUT_CLASSES}
                    />
                  </div>
                )}

                {/* Remove action button */}
                <button
                  onClick={() => removeAction(index)}
                  title="Remove action"
                  className={cn(GHOST_ICON_BTN, 'min-h-11 min-w-11 shrink-0')}
                >
                  <X size={16} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Add action button */}
        <button
          onClick={addAction}
          className={cn(SECONDARY_BTN_CLASSES, 'mt-3 w-full justify-center py-[9px] text-[13px]')}
        >
          <Plus size={15} /> Add action
        </button>
      </div>

      {/* Footer buttons */}
      <div
        className="flex items-center justify-end gap-2.5"
      >
        <button onClick={onCancel} className={SECONDARY_BTN_CLASSES}>
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={!canSave}
          className={cn(PRIMARY_BTN_CLASSES, canSave ? 'cursor-pointer opacity-100' : 'cursor-not-allowed opacity-50')}
        >
          {isEditing ? 'Save changes' : 'Create automation'}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main view                                                                 */
/* -------------------------------------------------------------------------- */

export function AutomationsView({
  automations,
  projects,
  tagsByProject,
  currentProjectId,
  onAdd,
  onUpdate,
  onDelete,
}: AutomationsViewProps) {
  const { isMobile } = useViewport();
  // Real project members — populates the assignee picker in the rule form
  // and the assignee label resolver used by AutomationCard. Falls back to
  // an empty list when no project is selected.
  const { members } = useProjectMembers(currentProjectId ?? null);
  const { lookup: lookupMember } = useMemberDirectory();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Collect all tags across projects for the tag picker
  const allTags = Object.values(tagsByProject).flat();

  const editingRule = editingId ? automations.find((r) => r.id === editingId) : undefined;

  const handleAdd = (rule: AutomationRule) => {
    onAdd(rule);
    setShowForm(false);
    toast.success('Automation created', { description: `"${rule.name}" is now active.` });
  };

  const handleUpdate = (rule: AutomationRule) => {
    onUpdate(rule.id, rule);
    setEditingId(null);
    toast.success('Automation updated', { description: `"${rule.name}" has been saved.` });
  };

  const handleToggle = (id: string) => {
    const rule = automations.find((r) => r.id === id);
    if (!rule) return;
    onUpdate(id, { enabled: !rule.enabled });
    toast.success(!rule.enabled ? 'Automation enabled' : 'Automation disabled', {
      description: `"${rule.name}" is now ${!rule.enabled ? 'active' : 'paused'}.`,
    });
  };

  const handleDelete = (id: string) => {
    const rule = automations.find((r) => r.id === id);
    if (!rule) return;
    onDelete(id);
    toast.success('Automation deleted', { description: `"${rule.name}" has been removed.` });
    if (editingId === id) setEditingId(null);
  };

  const handleStartCreate = () => {
    setEditingId(null);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const handleStartEdit = (id: string) => {
    setShowForm(false);
    setEditingId(id);
  };

  const isFormVisible = showForm || !!editingId;

  return (
    <div>
      <SectionHeader
        title="Automations"
        subtitle={`${automations.length} rule${automations.length !== 1 ? 's' : ''}`}
        right={
          !isFormVisible ? (
            <button
              onClick={handleStartCreate}
              className={cn(
                'flex items-center gap-1.5 rounded-btn border-0 bg-primary font-semibold text-white cursor-pointer',
                isMobile ? 'px-3.5 py-[9px]' : 'px-3.5 py-2',
                'text-[13px]',
              )}
            >
              <Plus size={15} /> New rule
            </button>
          ) : undefined
        }
      />

      {/* Create/Edit form */}
      {isFormVisible && (
        <AutomationForm
          initial={editingRule}
          allTags={allTags}
          members={members}
          onSave={editingRule ? handleUpdate : handleAdd}
          onCancel={handleCancel}
        />
      )}

      {/* Automation cards list */}
      {automations.length === 0 && !isFormVisible ? (
        <EmptyState onCreate={handleStartCreate} />
      ) : (
        <div
          className="flex flex-col gap-2.5"
        >
          {automations.map((rule) =>
            editingId === rule.id ? null : (
              <AutomationCard
                key={rule.id}
                rule={rule}
                resolveMember={lookupMember}
                onToggle={() => handleToggle(rule.id)}
                onEdit={() => handleStartEdit(rule.id)}
                onDelete={() => handleDelete(rule.id)}
              />
            ),
          )}
          {automations.length === 0 && isFormVisible && (
            <div
              className="px-0 py-6 text-center text-[13px] text-muted-foreground"
            >
              Your first automation will appear here after you create it.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
