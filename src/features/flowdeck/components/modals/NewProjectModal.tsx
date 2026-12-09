'use client';

import React, { useEffect, useState } from 'react';
import { X, LayoutTemplate, Sparkles, Loader2, Trash2 } from 'lucide-react';
import { PROJECT_COLORS, PROJECT_TEMPLATES } from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { loadCustomTemplates, saveCustomTemplates } from '@/data/local-storage/storageAdapter';
import { useViewport } from '../../hooks/useViewport';
import { Field } from '../ui/Field';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { addDateOnlyDays, localDateString } from '@/shared/utils/date-only';

type SavedProjectTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  taskCount: number;
  tags: { name: string; color: string }[];
};

export function NewProjectModal({
  onClose,
  onCreate,
  onCreateFromTemplate,
  onCreated,
  submitting = false,
}: {
  onClose: () => void;
  onCreate: (p: { name: string; color: string; start: string; end: string }) => void | boolean | Promise<void | boolean>;
  onCreateFromTemplate?: (templateId: string, name: string, color: string, start: string, end: string) => void | boolean | Promise<void | boolean>;
  onCreated?: () => void;
  submitting?: boolean;
}) {
  const [mode, setMode] = useState<'blank' | 'template'>('template');
  const [name, setName] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [start, setStart] = useState(() => localDateString());
  const [end, setEnd] = useState(() => addDateOnlyDays(localDateString(), 30));
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [customTemplates, setCustomTemplates] = useState<SavedProjectTemplate[]>([]);
  const [templateToDelete, setTemplateToDelete] = useState<SavedProjectTemplate | null>(null);

  useEffect(() => {
    setCustomTemplates(loadCustomTemplates() as SavedProjectTemplate[]);
  }, []);

  const availableTemplates = [...PROJECT_TEMPLATES, ...customTemplates];

  const dateRangeValid = !start || !end || end >= start;
  const valid = Boolean(name.trim()) && dateRangeValid;
  const tplValid = valid && Boolean(start && end && selectedTemplate);

  async function submitBlank() {
    if (!valid || submitting) return;
    if (await onCreate({ name: name.trim(), color, start, end })) onCreated?.();
  }

  async function submitTemplate() {
    if (!tplValid || !onCreateFromTemplate || !selectedTemplate || submitting) return;
    const selectedCustomTemplate = customTemplates.find(template => template.id === selectedTemplate);
    const created = selectedCustomTemplate
      ? await onCreate({ name: name.trim(), color: selectedCustomTemplate.color ?? color, start, end })
      : await onCreateFromTemplate(selectedTemplate, name.trim(), color, start, end);
    if (created) onCreated?.();
  }

  function deleteCustomTemplate(templateId: string, templateName: string) {
    const remaining = customTemplates.filter(template => template.id !== templateId);
    saveCustomTemplates(remaining);
    setCustomTemplates(remaining);
    if (selectedTemplate === templateId) setSelectedTemplate(null);
    setTemplateToDelete(null);
  }

  const { isMobile } = useViewport();

  const tabClasses = (active: boolean) => cn(
    'flex cursor-pointer items-center gap-2 rounded-btn border-[1.5px] font-semibold transition-colors duration-150',
    isMobile ? 'px-4 py-2.5 text-[13.5px]' : 'px-3.5 py-2 text-[13px]',
    active ? 'border-primary bg-accent text-primary' : 'border-border bg-card text-muted-foreground',
  );

  const templateCardClasses = (selected: boolean) => cn(
    'cursor-pointer rounded-xl border-[1.5px] transition-colors duration-150',
    isMobile ? 'px-4 py-3.5' : 'p-4',
    selected ? 'border-primary bg-accent' : 'border-border bg-card',
  );

  const deleteDialog = templateToDelete && (
    <div role="dialog" aria-modal="true" aria-labelledby="delete-template-title" className="fixed inset-0 z-[60] flex items-center justify-center p-5">
      <div onClick={() => setTemplateToDelete(null)} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
      <div className="relative w-[min(400px,100%)] rounded-2xl bg-card p-6 shadow-[0_20px_40px_rgba(0,0,0,0.15)]">
        <button type="button" onClick={() => setTemplateToDelete(null)} title="Close" aria-label="Close" className="absolute top-4 right-4 cursor-pointer border-0 bg-transparent p-1 text-muted-foreground"><X size={18} /></button>
        <h3 id="delete-template-title" className="m-0 mr-8 mb-2 text-[17px] font-bold text-foreground">Delete saved template?</h3>
        <p className="m-0 mb-[22px] text-[13.5px] leading-snug text-muted-foreground">“{templateToDelete.name}” will be permanently removed from your saved templates.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setTemplateToDelete(null)} className="cursor-pointer rounded-btn border border-border bg-card px-4 py-[9px] text-[13px] font-semibold text-muted-foreground">Cancel</button>
          <button type="button" onClick={() => deleteCustomTemplate(templateToDelete.id, templateToDelete.name)} className="cursor-pointer rounded-btn border-0 bg-red px-4 py-[9px] text-[13px] font-bold text-white">Delete template</button>
        </div>
      </div>
    </div>
  );

  const formContent = (
    <>
      <Field label="Project name">
        <input autoFocus maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Q4 Marketing Campaign" className={selectClasses} />
      </Field>
      <Field label="Colour">
        <div className={cn('flex flex-wrap', isMobile ? 'gap-2.5' : 'gap-2')}>
          {PROJECT_COLORS.map(c => (
            <button key={c} aria-label={`Project color ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={cn(
              'cursor-pointer border-[2.5px] bg-(--data-color) transition-colors duration-150',
              isMobile ? 'h-8 w-8 rounded-xl' : 'h-6 w-6 rounded-btn',
              color === c ? 'border-foreground' : 'border-transparent',
            )} style={dataColorStyle(c)} />
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date"><input type="date" value={start} onChange={e => setStart(e.target.value)} className={selectClasses} /></Field>
        <Field label="End date"><input type="date" value={end} onChange={e => setEnd(e.target.value)} className={selectClasses} /></Field>
      </div>
      {name.trim() && !dateRangeValid && (
        <div className="-mt-1.5 mb-3 text-xs text-red">End date cannot be before the start date.</div>
      )}
    </>
  );

  const templateContent = (
    <>
      <Field label="Project name">
        <input maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Q4 Marketing Campaign" className={selectClasses} />
      </Field>
      <Field label="Start date">
        <input type="date" value={start} onChange={e => setStart(e.target.value)} className={selectClasses} />
      </Field>
      <Field label="End date">
        <input type="date" value={end} onChange={e => setEnd(e.target.value)} className={selectClasses} />
      </Field>
      <Field label="Choose a template">
        <div className={cn('flex flex-col overflow-y-auto', isMobile ? 'max-h-[280px] gap-2.5' : 'max-h-[260px] gap-2')}>
          {availableTemplates.map(tpl => (
            <div key={tpl.id} role="button" tabIndex={0} aria-pressed={selectedTemplate === tpl.id} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelectedTemplate(tpl.id); } }} onClick={() => setSelectedTemplate(tpl.id)} className={templateCardClasses(selectedTemplate === tpl.id)}>
              <div className="flex items-center gap-3">
                <span className={cn('leading-none', isMobile ? 'text-2xl' : 'text-[22px]')}>{tpl.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className={cn('font-bold text-foreground', isMobile ? 'text-sm' : 'text-[13.5px]')}>{tpl.name}</div>
                  <div className={cn('mt-0.5 leading-snug text-muted-foreground', isMobile ? 'text-xs' : 'text-[11.5px]')}>{tpl.description}</div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="rounded-md bg-teal-soft px-2 py-0.5 text-[11px] font-semibold text-teal">{tpl.taskCount} tasks</span>
                    <div className="flex gap-[3px]">
                      {tpl.tags.slice(0, 3).map(tag => (
                        // Data-driven colors from the saved template's stored tag color.
                        <span key={tag.name} style={{ color: tag.color, background: `${tag.color}14` /* dynamic: template tag color */ }} className="rounded px-1.5 py-px text-[10px] font-semibold">{tag.name}</span>
                      ))}
                    </div>
                  </div>
                </div>
                {customTemplates.some(template => template.id === tpl.id) && (
                  <button
                    type="button"
                    title="Delete saved template"
                    aria-label={`Delete saved template ${tpl.name}`}
                    onClick={event => {
                      event.stopPropagation();
                      setTemplateToDelete(tpl);
                    }}
                    className="flex cursor-pointer border-0 bg-transparent p-1 text-muted-foreground"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <div className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2', selectedTemplate === tpl.id ? 'border-primary bg-primary' : 'border-border bg-transparent')}>
                  {selectedTemplate === tpl.id && <span className="text-[10px] leading-none text-white">&#10003;</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Field>
      {name.trim() && !dateRangeValid && (
        <div className="-mt-1.5 mb-3 text-xs text-red">End date cannot be before the start date.</div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <>
      <div className="fixed inset-0 z-50 flex flex-col justify-end">
        <div onClick={() => { if (!submitting) onClose(); }} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
        <div className="relative max-h-[92vh] overflow-y-auto rounded-t-[20px] bg-card px-5 pt-2 pb-[90px]">
          <div className="mx-auto mt-1 mb-4 h-1 w-9 rounded-[2px] bg-border" />
          <div className="mb-4 flex items-center justify-between">
            <h3 className="m-0 text-lg">New project</h3>
            <button aria-label="Close new project" disabled={submitting} onClick={() => { if (!submitting) onClose(); }} className="cursor-pointer border-0 bg-transparent p-1"><X size={20} /></button>
          </div>
          <div className="mb-[18px] flex gap-2">
            <button onClick={() => setMode('blank')} className={tabClasses(mode === 'blank')}><LayoutTemplate size={16} /> Blank</button>
            <button onClick={() => setMode('template')} className={tabClasses(mode === 'template')}><Sparkles size={16} /> Template</button>
          </div>
          {mode === 'blank' ? (
            <>
              {formContent}
              <button onClick={submitBlank} disabled={!valid || submitting} aria-busy={submitting} className={cn('mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border-0 py-3.5 text-[15px] font-bold text-white', valid && !submitting ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {submitting ? 'Creating project...' : 'Create project'}
              </button>
            </>
          ) : (
            <>
              {templateContent}
              <button onClick={submitTemplate} disabled={!tplValid || submitting} aria-busy={submitting} className={cn('mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border-0 py-3.5 text-[15px] font-bold text-white', tplValid && !submitting ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>
                {submitting && <Loader2 size={16} className="animate-spin" />}
                {submitting ? 'Creating project...' : 'Create from template'}
              </button>
            </>
          )}
        </div>
      </div>
      {deleteDialog}
      </>
    );
  }

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div onClick={() => { if (!submitting) onClose(); }} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
      <div className="relative max-h-[90vh] w-[min(480px,92vw)] overflow-y-auto rounded-2xl bg-card p-6 shadow-card-lg">
        <div className="mb-4 flex justify-between">
          <h3 className="m-0 text-[17px]">New project</h3>
          <button aria-label="Close new project" disabled={submitting} onClick={() => { if (!submitting) onClose(); }} className="cursor-pointer border-0 bg-transparent p-1"><X size={18} /></button>
        </div>
        <div className="mb-[18px] flex gap-2">
          <button onClick={() => setMode('blank')} className={tabClasses(mode === 'blank')}><LayoutTemplate size={15} /> Blank</button>
          <button onClick={() => setMode('template')} className={tabClasses(mode === 'template')}><Sparkles size={15} /> Template</button>
        </div>
        {mode === 'blank' ? (
          <>
            {formContent}
            <button onClick={submitBlank} disabled={!valid || submitting} aria-busy={submitting} className={cn('mt-1.5 flex w-full items-center justify-center gap-2 rounded-btn border-0 py-2.5 text-[13.5px] font-bold text-white', valid && !submitting ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}><>{submitting && <Loader2 size={15} className="animate-spin" />}{submitting ? 'Creating project...' : 'Create project'}</></button>
          </>
        ) : (
          <>
            {templateContent}
            <button onClick={submitTemplate} disabled={!tplValid || submitting} aria-busy={submitting} className={cn('mt-1.5 flex w-full items-center justify-center gap-2 rounded-btn border-0 py-2.5 text-[13.5px] font-bold text-white', tplValid && !submitting ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}><>{submitting && <Loader2 size={15} className="animate-spin" />}{submitting ? 'Creating project...' : 'Create from template'}</></button>
          </>
        )}
      </div>
    </div>
    {deleteDialog}
    </>
  );
}
