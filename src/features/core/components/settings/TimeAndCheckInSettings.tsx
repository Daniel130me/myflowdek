'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { Globe2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { detectTimeZone, describeLocalTime, listTimeZones } from '@/shared/time/time-zone';
import { SettingsSection } from './SettingsSection';

const LABEL = 'mb-1.5 block text-[13px] font-semibold text-foreground';
const INPUT = 'w-full min-w-0 rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary';
const SECONDARY_BUTTON = 'cursor-pointer whitespace-nowrap rounded-lg border border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-muted disabled:opacity-60';

interface Profile { timezone: string | null; timezoneManual: boolean; checkInsEnabled: boolean }

/**
 * The person's time zone and their daily check-in switch.
 *
 * The zone normally follows the device automatically. Picking one here pins
 * it (handy for travel or a VPN); "Use this device's time zone" unpins it.
 * Every change saves at once — no Save button to forget.
 */
export function TimeAndCheckInSettings() {
  const ids = { zone: useId(), checkIns: useId() };
  const zones = useMemo(() => listTimeZones(), []);
  const deviceZone = useMemo(() => detectTimeZone(), []);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchJson<{ profile: Profile }>('/api/users/me').then((res) => {
      if (!cancelled && res.ok) setProfile(res.data.profile);
    });
    return () => { cancelled = true; };
  }, []);

  async function save(body: Record<string, unknown>, success: string) {
    setSaving(true);
    const res = await fetchJson<{ profile: Profile }>('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.ok) { toast.error(res.error); return; }
    setProfile(res.data.profile);
    toast.success(success);
  }

  if (!profile) {
    return <SettingsSection title="Time zone and check-ins" icon={Globe2}><p className="text-[13px] text-muted-foreground">Loading…</p></SettingsSection>;
  }

  const current = profile.timezone ?? deviceZone;
  const options = zones.includes(current) ? zones : [current, ...zones];

  return (
    <SettingsSection title="Time zone and check-ins" icon={Globe2}>
      <p className="mb-4 text-[13px] text-muted-foreground">
        Due dates are calendar dates, the same for the whole team wherever they are. Your time zone decides when
        &ldquo;today&rdquo; starts for you and when your morning check-in arrives.
      </p>

      <label htmlFor={ids.zone} className={LABEL}>Your time zone</label>
      <select
        id={ids.zone}
        value={current}
        disabled={saving}
        onChange={(e) => void save({ timezone: e.target.value, timezoneSource: 'manual' }, 'Time zone saved')}
        className={INPUT}
      >
        {options.map((zone) => <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>)}
      </select>
      <p className="mt-1.5 text-xs text-muted-foreground">
        It&apos;s {describeLocalTime(current)}.{' '}
        {profile.timezoneManual ? 'Set by you.' : 'Follows your device automatically.'}
      </p>
      {profile.timezoneManual && current !== deviceZone && (
        <button
          type="button"
          disabled={saving}
          onClick={() => void save({ timezone: deviceZone, timezoneSource: 'device' }, 'Following this device again')}
          className={`${SECONDARY_BUTTON} mt-2`}
        >
          Use this device&apos;s time zone ({deviceZone.replace(/_/g, ' ')})
        </button>
      )}

      <div className="mt-5 flex items-start gap-3">
        <input
          id={ids.checkIns}
          type="checkbox"
          checked={profile.checkInsEnabled}
          disabled={saving}
          onChange={(e) => void save({ checkInsEnabled: e.target.checked }, e.target.checked ? 'Daily check-ins on' : 'Daily check-ins off')}
          className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
        />
        <label htmlFor={ids.checkIns} className="cursor-pointer text-[13px] text-foreground">
          <span className="font-semibold">Morning check-in</span>
          <span className="block text-muted-foreground">Weekdays at 9am your time: a few taps to say how your tasks are going. Your managers see it without having to ask.</span>
        </label>
      </div>
    </SettingsSection>
  );
}
