'use client';

import { CheckInList, type CheckInStatus, type CheckInTask } from '@/features/check-ins/CheckInList';

/** Saves each tap with the signed token (no session on this page). */
export function TokenCheckIn({ token, tasks }: { token: string; tasks: CheckInTask[] }) {
  async function save(taskId: string, status: CheckInStatus, note?: string): Promise<boolean> {
    try {
      const res = await fetch('/api/check-ins/act', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, answers: [{ taskId, status, note }] }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
  return <CheckInList tasks={tasks} onAnswer={save} />;
}
