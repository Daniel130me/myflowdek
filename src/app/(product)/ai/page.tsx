'use client';

import React from 'react';
import { AIAssistantView } from '@/features/flowdeck/components/views';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { useProjectTasks } from '@/features/flowdeck/hooks/useProjectTasks';

export default function AiAssistantRoutePage() {
  const state = useFlowDeck();
  // This page reads the current project's tasks from the store, so it must
  // load them itself: opening it directly showed no tasks until another
  // project view had been visited.
  useProjectTasks(state.currentProjectId);

  return (
    <AIAssistantView
      projects={state.projects}
      tasks={state.tasks}
      currentProjectId={state.currentProjectId}
      currentUserId={state.currentUserId}
      onAddTask={(task) => {
        if (state.currentProjectId) {
          state.addTask(state.currentProjectId, task);
        }
      }}
      onUpdateTask={(id, patch) => {
        if (state.currentProjectId) {
          state.updateTask(state.currentProjectId, id, patch);
        }
      }}
    />
  );
}
