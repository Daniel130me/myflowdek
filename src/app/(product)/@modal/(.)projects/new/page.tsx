'use client';

import React from 'react';
import { NewProjectModal } from '@/features/core/components/modals';
import { useProjectCreation } from '@/features/core/hooks/useProjectCreation';
import { useCloseOverlay } from '@/shared/navigation/useCloseOverlay';
import { routes } from '@/shared/navigation/routes';

export default function InterceptedNewProjectPage() {
  const { createBlank, createFromTemplate, creating } = useProjectCreation({ navigateOnCreate: false, navigateOnTemplateCreate: false });
  const close = useCloseOverlay(routes.projects());

  return (
    <NewProjectModal
      onClose={close}
      onCreate={createBlank}
      onCreateFromTemplate={createFromTemplate}
      onCreated={close}
      submitting={creating}
    />
  );
}
