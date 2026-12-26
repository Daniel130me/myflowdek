'use client';

import React from 'react';
import type { ComponentProps } from 'react';
import { NewTaskModal } from './NewTaskModal';
import { QuickTaskModal, type QuickTaskDraft } from './QuickTaskModal';
import type { CreateTaskInput, MemberInfo } from '@/features/core/model';

/** Browser key remembering which form the person last chose. */
const FORM_MODE_STORAGE_KEY = 'swifter-manager:new-task-form';

type FormMode = 'quick' | 'full';

/**
 * Read the remembered form. Storage can be missing, full or blocked
 * (private windows, embedded webviews), so every access is guarded and
 * falls back to the quick form.
 */
function readFormMode(): FormMode {
  try {
    return window.localStorage.getItem(FORM_MODE_STORAGE_KEY) === 'full' ? 'full' : 'quick';
  } catch {
    return 'quick';
  }
}

function rememberFormMode(mode: FormMode): void {
  try {
    window.localStorage.setItem(FORM_MODE_STORAGE_KEY, mode);
  } catch {
    // Not remembering is harmless: the quick form opens next time.
  }
}

type FullFormProps = ComponentProps<typeof NewTaskModal>;

/**
 * The single "New task" entry point. It opens the four-question quick form;
 * "More details" switches to the full form with the answers carried over,
 * and the choice is remembered so people who always want every field get
 * the full form straight away. A subtask (`defaultParentId`) always uses
 * the full form, because the quick form has no parent field.
 */
export function NewTaskFlow({ currentUserId, members, onQuickCreate, ...fullForm }: FullFormProps & {
  currentUserId: string;
  members: MemberInfo[];
  /** Create without opening the task afterwards — the quick form's job is to get out of the way. */
  onQuickCreate: (input: CreateTaskInput) => Promise<string | null>;
}) {
  const isSubtask = Boolean(fullForm.defaultParentId);
  // Read storage after mount only, so server and first client render agree.
  const [mode, setMode] = React.useState<FormMode | null>(isSubtask ? 'full' : null);
  const [draft, setDraft] = React.useState<Partial<QuickTaskDraft> | undefined>(undefined);
  React.useEffect(() => { if (!isSubtask) setMode(readFormMode()); }, [isSubtask]);

  if (mode === null) return null;

  if (mode === 'full') {
    return (
      <NewTaskModal
        {...fullForm}
        members={members}
        initial={draft ?? { assignee: currentUserId }}
        onSwitchToQuick={isSubtask ? undefined : () => { rememberFormMode('quick'); setMode('quick'); }}
      />
    );
  }

  return (
    <QuickTaskModal
      projectName={fullForm.projectName}
      members={members}
      currentUserId={currentUserId}
      onCreate={onQuickCreate}
      onClose={fullForm.onClose}
      onMoreOptions={(answers) => { setDraft(answers); rememberFormMode('full'); setMode('full'); }}
    />
  );
}
