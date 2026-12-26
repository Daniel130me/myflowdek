'use client';

import React from 'react';
import { teamById, initials } from '@/features/core/model';
import { dataColorStyle } from '@/features/core/model/palette';
import { useMemberDirectory } from './MemberDirectory';
import { describeLocalTime } from '@/shared/time/time-zone';

/**
 * Deterministic hash → colour so unknown user ids still render a stable
 * avatar instead of falling back to a placeholder. Used as the last-resort
 * branch when neither the MemberDirectory nor `teamById` know the id.
 */
const AVATAR_PALETTE = [
  '#FE8029', '#0891B2', '#D97706', '#DC2626', '#16A34A',
  '#7C3AED', '#DB2777', '#2563EB', '#0EA5E9', '#9333EA',
];

function hashColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

function hashInitials(id: string): string {
  // Use the first 2 chars of the id uppercased when we have no name.
  const clean = id.replace(/[^a-zA-Z0-9]/g, '');
  return (clean || '?').slice(0, 2).toUpperCase();
}

/**
 * Resolve a user id to a displayable avatar.
 *
 * Resolution order:
 *   1. MemberDirectory (real `GET /api/projects/:id/members` data)
 *   2. `teamById` (legacy mock seed — kept so existing demo data renders
 *      before the members API responds)
 *   3. Hash-coloured last resort (deterministic colour + id-derived
 *      initials) so the UI never shows a blank gap.
 *
 * The avatar color is user/data-derived (member record or deterministic
 * hash), so it goes through the CSS-variable bridge: `dataColorStyle` sets
 * `--data-color` and `bg-(--data-color)` consumes it. The numeric `size` prop
 * is genuinely dynamic, so those three declarations stay inline; everything
 * static is utility classes.
 */
export function Avatar({ id, size = 26 }: { id: string; size?: number }) {
  const { lookup } = useMemberDirectory();
  const person = lookup(id) ?? teamById[id];
  const name = person?.name ?? '';
  const color = person?.color ?? hashColor(id);
  const label = name ? initials(name) : hashInitials(id);
  // Global teams: hovering a teammate shows their local time, so nobody
  // pings a colleague at 3am without knowing it.
  const timezone = person && 'timezone' in person ? person.timezone : undefined;
  const title = name ? (timezone ? `${name} · ${describeLocalTime(timezone)}` : name) : 'Team member';
  return (
    <div
      // Never surface a raw database id as a tooltip.
      title={title}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), ...dataColorStyle(color) /* dynamic: prop-driven size + data color */ }}
      className="flex shrink-0 items-center justify-center rounded-full bg-(--data-color) font-bold text-white shadow-sm"
    >
      {label}
    </div>
  );
}
