'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  FileText,
  X,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  GripVertical,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Inbox,
  Send,
  Calendar,
  LayoutList,
} from 'lucide-react';
import {
  fmtDate,
  type Form,
  type FormField,
  type FormSubmission,
  type Project,
  TODAY,
} from '@/features/flowdeck/model';
import { SectionHeader } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { localDateString } from '@/shared/utils/date-only';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface FormsViewProps {
  forms: Form[];
  submissions: FormSubmission[];
  projects: Record<string, Project>;
  currentProjectId: string | null;
  onAddForm: (form: Form) => void;
  onUpdateForm: (id: string, patch: Partial<Form>) => void;
  onDeleteForm: (id: string) => void;
}

type FieldType = FormField['type'];

const FIELD_TYPE_OPTIONS: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Text Area' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Select' },
  { value: 'email', label: 'Email' },
];

/* -------------------------------------------------------------------------- */
/*  Shared class strings (were shared inline-style objects)                    */
/* -------------------------------------------------------------------------- */

const INPUT_CLASSES = 'w-full min-h-11 rounded-btn border border-border bg-background px-3 py-2.5 text-sm outline-none';

const SELECT_INPUT_CLASSES =
  INPUT_CLASSES +
  ' cursor-pointer appearance-none bg-muted bg-none pr-9 ' +
  'bg-[url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2716%27%20height=%2716%27%20fill=%27%236B7280%27%20viewBox=%270%200%2016%2016%27%3E%3Cpath%20d=%27M4.646%205.646a.5.5%200%200%201%20.708%200L8%208.293l2.646-2.647a.5.5%200%200%201%20.708.708l-3%203a.5.5%200%200%201-.708%200l-3-3a.5.5%200%200%201%200-.708z%27/%3E%3C/svg%3E")] ' +
  'bg-no-repeat [background-position:right_12px_center]';

const PRIMARY_BTN_CLASSES = 'inline-flex cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-[18px] py-2.5 text-sm font-semibold text-white';
const SECONDARY_BTN_CLASSES = 'inline-flex cursor-pointer items-center gap-1.5 rounded-btn border border-border bg-card px-[18px] py-2.5 text-sm font-medium text-foreground';
const CARD_BASE = 'rounded-2xl border border-border bg-card p-[18px]';
const FORM_LABEL = 'mb-[5px] block text-xs font-semibold text-muted-foreground';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

let _uid = 0;
function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${++_uid}`;
}

function submissionCountForForm(formId: string, submissions: FormSubmission[]): number {
  return submissions.filter((s) => s.formId === formId).length;
}

function getFormById(formId: string, forms: Form[]): Form | undefined {
  return forms.find((f) => f.id === formId);
}

/* -------------------------------------------------------------------------- */
/*  Empty state                                                               */
/* -------------------------------------------------------------------------- */

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const { isMobile } = useViewport();
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', isMobile ? 'px-5 py-12' : 'px-6 py-[72px]')}>
      <div className={cn('mb-4 flex items-center justify-center rounded-full bg-accent text-primary', isMobile ? 'h-14 w-14' : 'h-16 w-16')}>
        {icon}
      </div>
      <div className={cn('mb-1.5 font-semibold text-foreground', isMobile ? 'text-[15px]' : 'text-base')}>
        {title}
      </div>
      <div className={cn('max-w-[360px] text-[13px] leading-snug text-muted-foreground', action ? 'mb-5' : 'mb-0')}>
        {description}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Tabs                                                                      */
/* -------------------------------------------------------------------------- */

function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  active: string;
  onChange: (id: string) => void;
}) {
  const { isMobile } = useViewport();
  return (
    <div className="mb-5 flex border-b border-border">
      {tabs.map((t) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={cn(
              'cursor-pointer whitespace-nowrap border-0 border-b-2 bg-none transition-colors duration-150',
              isActive ? 'border-primary font-semibold text-foreground' : 'border-transparent font-normal text-muted-foreground',
              isMobile ? 'px-3.5 py-2 text-[13px]' : 'px-5 py-2.5 text-sm',
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span
                className={cn(
                  'ml-1.5 rounded-btn px-[7px] py-px text-[11px] font-semibold',
                  isActive ? 'bg-accent text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Form Card                                                                 */
/* -------------------------------------------------------------------------- */

function FormCard({
  form,
  projectName,
  submissionCount,
  onToggle,
  onEdit,
  onDelete,
  onCopyLink,
  onPreview,
}: {
  form: Form;
  projectName: string;
  submissionCount: number;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCopyLink: () => void;
  onPreview: () => void;
}) {
  const { isMobile } = useViewport();

  return (
    <div className={cn(CARD_BASE, 'mb-2.5')}>
      <div className={cn('flex justify-between gap-3', isMobile ? 'flex-col items-start' : 'items-center')}>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold text-foreground">
              {form.name}
            </span>
            <span
              className={cn(
                'rounded-lg px-2 py-0.5 text-[11px] font-semibold',
                form.isActive ? 'bg-green-soft text-green' : 'bg-muted text-muted-foreground',
              )}
            >
              {form.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <LayoutList size={13} />
              {projectName}
            </span>
            <span className="inline-flex items-center gap-1">
              <FileText size={13} />
              {form.fields.length} field{form.fields.length !== 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <Send size={13} />
              {submissionCount} submission{submissionCount !== 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar size={13} />
              {fmtDate(form.createdAt)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ActionButton
            icon={form.isActive ? <EyeOff size={15} /> : <Eye size={15} />}
            title={form.isActive ? 'Deactivate' : 'Activate'}
            onClick={onToggle}
          />
          <ActionButton
            icon={<Eye size={15} />}
            title="Preview"
            onClick={onPreview}
            tint="var(--teal)"
          />
          <ActionButton
            icon={<Copy size={15} />}
            title="Copy link"
            onClick={onCopyLink}
          />
          <ActionButton
            icon={<Pencil size={15} />}
            title="Edit"
            onClick={onEdit}
          />
          <ActionButton
            icon={<Trash2 size={15} />}
            title="Delete"
            onClick={onDelete}
            tint="var(--red)"
          />
        </div>
      </div>
    </div>
  );
}

function ActionButton({
  icon,
  title,
  onClick,
  tint,
}: {
  icon: React.ReactNode;
  title: string;
  onClick: () => void;
  tint?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={tint ? dataColorStyle(tint) : undefined}
      className={cn(
        'flex cursor-pointer items-center justify-center rounded-lg border-0 bg-none p-1.5 transition-colors duration-150 hover:bg-muted',
        tint ? 'text-(--data-color)' : 'text-muted-foreground',
      )}
    >
      {icon}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Form Builder (inline)                                                     */
/* -------------------------------------------------------------------------- */

interface FieldDraft {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options: string[];
}

function FormBuilder({
  initial,
  projects,
  currentProjectId,
  onSave,
  onCancel,
}: {
  initial?: Form;
  projects: Record<string, Project>;
  currentProjectId: string | null;
  onSave: (form: Form) => void;
  onCancel: () => void;
}) {
  const { isMobile } = useViewport();
  const [name, setName] = useState(initial?.name ?? '');
  const [projectId, setProjectId] = useState(
    initial?.projectId ?? (currentProjectId || '')
  );
  const [description, setDescription] = useState(initial?.description ?? '');
  const [fields, setFields] = useState<FieldDraft[]>(
    initial
      ? initial.fields.map((f) => ({
          id: f.id,
          label: f.label,
          type: f.type,
          required: f.required,
          options: f.options ?? [],
        }))
      : []
  );

  const addField = useCallback(() => {
    setFields((prev) => [
      ...prev,
      {
        id: uid('ff'),
        label: '',
        type: 'text' as FieldType,
        required: false,
        options: [],
      },
    ]);
  }, []);

  const updateField = useCallback((idx: number, patch: Partial<FieldDraft>) => {
    setFields((prev) =>
      prev.map((f, i) => {
        if (i !== idx) return f;
        const updated = { ...f, ...patch };
        if (patch.type === 'select' && !updated.options.length) {
          updated.options = ['Option 1'];
        }
        return updated;
      })
    );
  }, []);

  const removeField = useCallback((idx: number) => {
    setFields((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const addOption = useCallback((fieldIdx: number) => {
    setFields((prev) =>
      prev.map((f, i) => {
        if (i !== fieldIdx) return f;
        return {
          ...f,
          options: [...f.options, `Option ${f.options.length + 1}`],
        };
      })
    );
  }, []);

  const updateOption = useCallback(
    (fieldIdx: number, optIdx: number, value: string) => {
      setFields((prev) =>
        prev.map((f, i) => {
          if (i !== fieldIdx) return f;
          const newOpts = [...f.options];
          newOpts[optIdx] = value;
          return { ...f, options: newOpts };
        })
      );
    },
    []
  );

  const removeOption = useCallback((fieldIdx: number, optIdx: number) => {
    setFields((prev) =>
      prev.map((f, i) => {
        if (i !== fieldIdx) return f;
        return { ...f, options: f.options.filter((_, oi) => oi !== optIdx) };
      })
    );
  }, []);

  const handleSave = useCallback(() => {
    if (!name.trim()) {
      toast.error('Form name is required');
      return;
    }
    if (!projectId) {
      toast.error('Please select a project');
      return;
    }
    const validFields = fields.filter((f) => f.label.trim());
    if (validFields.length === 0 && !initial) {
      toast.error('Add at least one field');
      return;
    }
    const formFields: FormField[] = validFields.map((f) => ({
      id: f.id,
      label: f.label,
      type: f.type,
      required: f.required,
      ...(f.type === 'select' ? { options: f.options.filter((o) => o.trim()) } : {}),
    }));

    const form: Form = {
      id: initial?.id ?? uid('form'),
      projectId,
      name: name.trim(),
      description: description.trim() || undefined,
      fields: formFields,
      createdAt: initial?.createdAt ?? localDateString(TODAY),
      isActive: initial?.isActive ?? true,
    };
    onSave(form);
  }, [name, projectId, description, fields, initial, onSave]);

  return (
    <div className={cn(CARD_BASE, 'mb-5 border-2 border-primary bg-accent')}>
      <div className={cn('mb-4 font-semibold text-foreground', isMobile ? 'text-sm' : 'text-[15px]')}>
        {initial ? 'Edit Form' : 'Create New Form'}
      </div>

      {/* Form name */}
      <div className="mb-3.5">
        <label className={FORM_LABEL}>
          Form Name <span className="text-red">*</span>
        </label>
        <input
          className={INPUT_CLASSES}
          placeholder="e.g. Feature Request Form"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {/* Project selector */}
      <div className="mb-3.5">
        <label className={FORM_LABEL}>
          Project <span className="text-red">*</span>
        </label>
        <select
          className={SELECT_INPUT_CLASSES}
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
        >
          <option value="">Select project…</option>
          {Object.values(projects).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Description */}
      <div className="mb-[18px]">
        <label className={FORM_LABEL}>
          Description (optional)
        </label>
        <textarea
          className={cn(INPUT_CLASSES, 'min-h-[72px] resize-y')}
          placeholder="Describe the purpose of this form…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      {/* Fields */}
      <div className="mb-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-foreground">
            Fields ({fields.length})
          </span>
          <button
            onClick={addField}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-border bg-none px-3 py-[5px] text-xs font-medium text-primary"
          >
            <Plus size={14} />
            Add Field
          </button>
        </div>

        {fields.length === 0 && (
          <div className="rounded-btn border border-dashed border-border bg-card px-3 py-6 text-center text-[13px] text-muted-foreground">
            No fields yet. Click &quot;Add Field&quot; to get started.
          </div>
        )}

        {fields.map((field, idx) => (
          <div
            key={field.id}
            className={cn('mb-2.5 rounded-xl border border-border bg-card', isMobile ? 'p-3' : 'p-3.5')}
          >
            <div className="flex items-start gap-2">
              {/* Drag handle (visual only) */}
              <div className="shrink-0 cursor-default pt-3 text-ink-faint">
                <GripVertical size={16} />
              </div>

              <div className="min-w-0 flex-1">
                <div className={cn('mb-2 flex gap-2', isMobile ? 'flex-col' : 'flex-row')}>
                  <div className="flex-1">
                    <input
                      className={INPUT_CLASSES}
                      placeholder="Field label"
                      value={field.label}
                      onChange={(e) =>
                        updateField(idx, { label: e.target.value })
                      }
                    />
                  </div>
                  <div className={cn('shrink-0', isMobile ? 'w-full' : 'w-40')}>
                    <select
                      className={SELECT_INPUT_CLASSES}
                      value={field.type}
                      onChange={(e) =>
                        updateField(idx, {
                          type: e.target.value as FieldType,
                        })
                      }
                    >
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Required checkbox */}
                <label
                  className={cn(
                    'inline-flex cursor-pointer select-none items-center gap-1.5 text-xs text-muted-foreground',
                    field.type === 'select' ? 'mb-2.5' : 'mb-0',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) =>
                      updateField(idx, { required: e.target.checked })
                    }
                    className="h-4 w-4 cursor-pointer accent-primary"
                  />
                  Required
                </label>

                {/* Select options */}
                {field.type === 'select' && (
                  <div className="mt-2">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">
                      Options
                    </div>
                    {field.options.map((opt, oi) => (
                      <div
                        key={oi}
                        className="mb-1.5 flex items-center gap-1.5"
                      >
                        <input
                          className={cn(INPUT_CLASSES, 'flex-1')}
                          value={opt}
                          placeholder={`Option ${oi + 1}`}
                          onChange={(e) =>
                            updateOption(idx, oi, e.target.value)
                          }
                        />
                        <button
                          onClick={() => removeOption(idx, oi)}
                          className="flex shrink-0 cursor-pointer rounded-md border-0 bg-none p-1 text-ink-faint"
                          title="Remove option"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => addOption(idx)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-border bg-none px-2.5 py-1 text-xs text-primary"
                    >
                      <Plus size={13} />
                      Add option
                    </button>
                  </div>
                )}
              </div>

              {/* Remove field */}
              <button
                onClick={() => removeField(idx)}
                className={cn('flex shrink-0 cursor-pointer rounded-lg border-0 bg-none p-1.5 text-ink-faint', isMobile ? 'mt-0' : 'mt-1')}
                title="Remove field"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Save / Cancel */}
      <div className="flex justify-end gap-2.5 border-t border-border pt-2">
        <button onClick={onCancel} className={SECONDARY_BTN_CLASSES}>
          Cancel
        </button>
        <button onClick={handleSave} className={PRIMARY_BTN_CLASSES}>
          <CheckCircle2 size={16} />
          {initial ? 'Update Form' : 'Create Form'}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Form Preview (read-only)                                                  */
/* -------------------------------------------------------------------------- */

function FormPreview({
  form,
  onClose,
}: {
  form: Form;
  onClose: () => void;
}) {
  const { isMobile } = useViewport();
  return (
    <div className={cn(CARD_BASE, 'mb-5 border-2 border-teal bg-card')}>
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Eye size={16} className="text-teal" />
          <span className="text-[15px] font-semibold text-foreground">
            Preview: {form.name}
          </span>
        </div>
        <button
          onClick={onClose}
          className="flex cursor-pointer rounded-md border-0 bg-none p-1 text-muted-foreground"
        >
          <X size={18} />
        </button>
      </div>

      {form.description && (
        <div className="mb-4 text-[13px] leading-snug text-muted-foreground">
          {form.description}
        </div>
      )}

      <div className={cn('rounded-btn bg-muted', isMobile ? 'p-3.5' : 'p-5')}>
        {form.fields.length === 0 ? (
          <div className="py-4 text-center text-[13px] text-muted-foreground">
            This form has no fields.
          </div>
        ) : (
          form.fields.map((field) => (
            <div
              key={field.id}
              className="mb-4"
            >
              <label className="mb-[5px] block text-[13px] font-semibold text-foreground">
                {field.label}
                {field.required && (
                  <span className="text-red"> *</span>
                )}
              </label>

              {field.type === 'textarea' ? (
                <div className={cn(INPUT_CLASSES, 'min-h-[72px] bg-card text-ink-faint')}>
                  Text area input
                </div>
              ) : field.type === 'select' ? (
                <div className={cn(SELECT_INPUT_CLASSES, 'bg-card text-ink-faint flex items-center')}>
                  Select an option…
                </div>
              ) : field.type === 'date' ? (
                <div className={cn(INPUT_CLASSES, 'bg-card text-ink-faint')}>
                  Date picker
                </div>
              ) : field.type === 'number' ? (
                <div className={cn(INPUT_CLASSES, 'bg-card text-ink-faint')}>
                  Number input
                </div>
              ) : field.type === 'email' ? (
                <div className={cn(INPUT_CLASSES, 'bg-card text-ink-faint')}>
                  Email input
                </div>
              ) : (
                <div className={cn(INPUT_CLASSES, 'bg-card text-ink-faint')}>
                  Text input
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Submissions Table / Cards                                                 */
/* -------------------------------------------------------------------------- */

function SubmissionsList({
  submissions,
  forms,
  projects,
}: {
  submissions: FormSubmission[];
  forms: Form[];
  projects: Record<string, Project>;
}) {
  const { isMobile } = useViewport();

  if (submissions.length === 0) {
    return (
      <EmptyState
        icon={<Inbox size={28} />}
        title="No submissions yet"
        description="When people fill out your forms, their submissions will appear here."
      />
    );
  }

  const sorted = [...submissions].sort(
    (a, b) =>
      new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  );

  if (isMobile) {
    return (
      <div>
        {sorted.map((sub) => {
          const form = getFormById(sub.formId, forms);
          const proj = sub.projectId
            ? projects[sub.projectId]
            : undefined;
          const dataEntries = Object.entries(sub.data);
          const firstTwo = dataEntries.slice(0, 2);

          return (
            <div
              key={sub.id}
              className={cn(CARD_BASE, 'mb-2')}
            >
              <div className="mb-1.5 text-sm font-semibold text-foreground">
                {form?.name ?? 'Unknown Form'}
              </div>
              <div className="mb-2 flex items-center gap-2.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-[3px]">
                  <Calendar size={12} />
                  {fmtDate(sub.submittedAt)}
                </span>
                {proj && (
                  <span className="inline-flex items-center gap-[3px]">
                    <LayoutList size={12} />
                    {proj.name}
                  </span>
                )}
              </div>
              {firstTwo.length > 0 && (
                <div className="text-xs leading-relaxed text-muted-foreground">
                  {firstTwo.map(([key, val]) => (
                    <div key={key}>
                      <span className="font-semibold text-foreground">
                        {key}:
                      </span>{' '}
                      {val}
                    </div>
                  ))}
                  {dataEntries.length > 2 && (
                    <div className="mt-0.5 text-ink-faint">
                      +{dataEntries.length - 2} more field
                      {dataEntries.length - 2 > 1 ? 's' : ''}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  /* Desktop: table */
  const thClasses = 'whitespace-nowrap border-b border-border px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground';
  const tdClasses = 'border-b border-line-soft p-3 align-top text-[13px] text-foreground';

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr>
              <th className={thClasses}>Form</th>
              <th className={thClasses}>Submitted</th>
              <th className={thClasses}>Project</th>
              <th className={thClasses}>Data Summary</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((sub) => {
              const form = getFormById(sub.formId, forms);
              const proj = sub.projectId
                ? projects[sub.projectId]
                : undefined;
              const dataEntries = Object.entries(sub.data);
              const firstTwo = dataEntries.slice(0, 2);

              return (
                <tr key={sub.id}>
                  <td className={tdClasses}>
                    <span className="font-semibold">
                      {form?.name ?? 'Unknown Form'}
                    </span>
                  </td>
                  <td className={cn(tdClasses, 'whitespace-nowrap')}>
                    {fmtDate(sub.submittedAt)}
                  </td>
                  <td className={tdClasses}>
                    {proj ? (
                      <span className="inline-flex items-center gap-[5px]">
                        {/* proj.color is user data; bridged as a CSS variable. */}
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-(--data-color)"
                          style={dataColorStyle(proj.color)}
                        />
                        {proj.name}
                      </span>
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </td>
                  <td className={tdClasses}>
                    {firstTwo.length > 0 ? (
                      <div className="leading-relaxed">
                        {firstTwo.map(([key, val]) => (
                          <div key={key}>
                            <span className="font-semibold">{key}:</span>{' '}
                            <span className="text-muted-foreground">{val}</span>
                          </div>
                        ))}
                        {dataEntries.length > 2 && (
                          <div className="mt-0.5 text-[11px] text-ink-faint">
                            +{dataEntries.length - 2} more
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main FormsView                                                            */
/* -------------------------------------------------------------------------- */

export function FormsView({
  forms,
  submissions,
  projects,
  currentProjectId,
  onAddForm,
  onUpdateForm,
  onDeleteForm,
}: FormsViewProps) {
  const { isMobile } = useViewport();

  const [activeTab, setActiveTab] = useState<'forms' | 'submissions'>('forms');
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingForm, setEditingForm] = useState<Form | undefined>(undefined);
  const [previewForm, setPreviewForm] = useState<Form | undefined>(undefined);

  const filteredForms = useMemo(() => {
    let list = forms;
    if (currentProjectId) {
      list = list.filter((f) => f.projectId === currentProjectId);
    }
    return list;
  }, [forms, currentProjectId]);

  const filteredSubmissions = useMemo(() => {
    let list = submissions;
    if (currentProjectId) {
      list = list.filter((s) => s.projectId === currentProjectId);
    }
    return list;
  }, [submissions, currentProjectId]);

  const handleCreate = useCallback(() => {
    setEditingForm(undefined);
    setShowBuilder(true);
  }, []);

  const handleEdit = useCallback((form: Form) => {
    setEditingForm(form);
    setShowBuilder(true);
  }, []);

  const handleSave = useCallback(
    (form: Form) => {
      if (editingForm) {
        onUpdateForm(form.id, form);
        toast.success('Form updated');
      } else {
        onAddForm(form);
        toast.success('Form created');
      }
      setShowBuilder(false);
      setEditingForm(undefined);
    },
    [editingForm, onAddForm, onUpdateForm]
  );

  const handleCancel = useCallback(() => {
    setShowBuilder(false);
    setEditingForm(undefined);
  }, []);

  const handleDelete = useCallback(
    (id: string) => {
      onDeleteForm(id);
      toast.success('Form deleted');
    },
    [onDeleteForm]
  );

  const handleToggle = useCallback(
    (form: Form) => {
      onUpdateForm(form.id, { isActive: !form.isActive });
      toast.success(
        form.isActive ? 'Form deactivated' : 'Form activated'
      );
    },
    [onUpdateForm]
  );

  const handleCopyLink = useCallback((form: Form) => {
    const url = `${window.location.origin}/form/${form.id}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success('Link copied to clipboard');
    });
  }, []);

  return (
    <div>
      <SectionHeader
        title={isMobile ? 'Forms' : 'Forms & Request Intake'}
        subtitle={
          currentProjectId
            ? `Showing forms for ${projects[currentProjectId]?.name ?? ''}`
            : 'Create forms to collect structured requests from external people'
        }
        right={
          activeTab === 'forms' && !showBuilder ? (
            <button onClick={handleCreate} className={PRIMARY_BTN_CLASSES}>
              <Plus size={16} />
              {isMobile ? 'Create' : 'Create Form'}
            </button>
          ) : undefined
        }
      />

      <TabBar
        tabs={[
          { id: 'forms', label: 'My Forms', count: filteredForms.length },
          {
            id: 'submissions',
            label: 'Submissions',
            count: filteredSubmissions.length,
          },
        ]}
        active={activeTab}
        onChange={(id) => setActiveTab(id as 'forms' | 'submissions')}
      />

      {/* Forms tab */}
      {activeTab === 'forms' && (
        <div>
          {previewForm && (
            <FormPreview
              form={previewForm}
              onClose={() => setPreviewForm(undefined)}
            />
          )}

          {showBuilder && (
            <FormBuilder
              initial={editingForm}
              projects={projects}
              currentProjectId={currentProjectId}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          )}

          {!showBuilder && filteredForms.length === 0 && (
            <EmptyState
              icon={<ClipboardList size={28} />}
              title="No forms yet"
              description="Create a form to start collecting structured requests. Submissions will automatically become tasks in your project."
              action={
                <button onClick={handleCreate} className={PRIMARY_BTN_CLASSES}>
                  <Plus size={16} />
                  Create Your First Form
                </button>
              }
            />
          )}

          {!showBuilder &&
            filteredForms.map((form) => (
              <FormCard
                key={form.id}
                form={form}
                projectName={
                  projects[form.projectId]?.name ?? 'Unknown Project'
                }
                submissionCount={submissionCountForForm(
                  form.id,
                  submissions
                )}
                onToggle={() => handleToggle(form)}
                onEdit={() => handleEdit(form)}
                onDelete={() => handleDelete(form.id)}
                onCopyLink={() => handleCopyLink(form)}
                onPreview={() => setPreviewForm(form)}
              />
            ))}
        </div>
      )}

      {/* Submissions tab */}
      {activeTab === 'submissions' && (
        <SubmissionsList
          submissions={filteredSubmissions}
          forms={forms}
          projects={projects}
        />
      )}
    </div>
  );
}
export default FormsView;
