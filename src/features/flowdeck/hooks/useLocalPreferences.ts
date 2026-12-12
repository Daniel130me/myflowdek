'use client';

import { useEffect, useState } from 'react';

/** Preferences are scoped to the signed-in user and browser, not shared project state. */
export function useLocalPreferences<T>(key: string, fallback: T, validate: (value: unknown) => value is T) {
  const [record, setRecord] = useState<{ key: string; value: T } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const value: unknown = raw ? JSON.parse(raw) : null;
      if (validate(value)) setRecord({ key, value });
    } catch { /* Storage is optional. */ }
    // The validator is a pure module-level function; key changes are the only reload trigger.
  }, [key, validate]);
  const value = record?.key === key ? record.value : fallback;
  function save(next: T) {
    setRecord({ key, value: next });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Continue in memory. */ }
  }
  return [value, save] as const;
}
