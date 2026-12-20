/**
 * Centralized Tailwind class maps for closed enum palettes.
 *
 * Before the token migration these colors lived as hex strings in
 * `constants.ts` and were sprinkled into components via inline style objects.
 * They are now static Tailwind utility strings backed by the CSS variables
 * declared in `src/app/globals.css`, which carry light **and** dark values —
 * so a single class string here is automatically dark-mode aware.
 *
 * Two kinds of palettes exist in Swifter Manager:
 *
 * 1. Closed enums (task status, priority, RAID, impact, due-status) — every
 *    member is known at compile time, so each maps to a constant class string.
 *    These are the preferred form: zero runtime work, fully purgeable by
 *    Tailwind's scanner.
 *
 * 2. Data-driven palettes (tag colors, epic colors, project colors) — the
 *    color is picked at runtime by indexing into a palette array. Those use
 *    the CSS-variable bridge: the consumer sets `--tag-*` / `--epic-*`
 *    variables on the element from the palette entry (see the bridge helpers
 *    below) and applies the paired classes. The only remaining inline styles
 *    in the app are these data-driven values, which cannot be known at build
 *    time.
 */

import type { CSSProperties } from 'react';
import type { TaskStatus, TaskPriority } from './types';

/* ------------------------------------------------------------------ */
/*  Closed enums → static class strings                                */
/* ------------------------------------------------------------------ */

/** Task status pill: text + background pair (globals.css `--status-*`). */
export const STATUS_PILL_CLASSES: Record<TaskStatus, string> = {
  backlog: 'bg-status-backlog-bg text-status-backlog-fg',
  in_progress: 'bg-status-progress-bg text-status-progress-fg',
  review: 'bg-status-review-bg text-status-review-fg',
  done: 'bg-status-done-bg text-status-done-fg',
};

/** Status-colored dots/legend markers (background-only). */
export const STATUS_DOT_CLASSES: Record<TaskStatus, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};

/**
 * Status colors as CSS-var strings for APIs that need a color VALUE, not a
 * class (recharts fills, SVG strokes, canvas, etc.). Both themes resolve
 * correctly because the vars flip with the `.dark` class.
 */
export const STATUS_FG_VAR: Record<TaskStatus, string> = {
  backlog: 'var(--status-backlog-fg)',
  in_progress: 'var(--status-progress-fg)',
  review: 'var(--status-review-fg)',
  done: 'var(--status-done-fg)',
};

/** Priority icon/label text colors. */
export const PRIORITY_TEXT_CLASSES: Record<TaskPriority, string> = {
  low: 'text-muted-foreground',
  medium: 'text-teal-deep',
  high: 'text-amber-deep',
  urgent: 'text-red-deep',
};

/** RAID log category pills. */
export const RAID_PILL_CLASSES: Record<string, string> = {
  risk: 'bg-red-soft text-red',
  assumption: 'bg-teal-soft text-teal-deep',
  issue: 'bg-amber-soft text-amber',
  dependency: 'bg-purple-soft text-purple',
};

/** Impact severity text colors. */
export const IMPACT_TEXT_CLASSES: Record<string, string> = {
  low: 'text-muted-foreground',
  medium: 'text-amber',
  high: 'text-red',
};

/** Due-date chips. */
export const DUE_CHIP_CLASSES: Record<string, string> = {
  overdue: 'bg-red-soft text-red-deep',
  today: 'bg-amber-soft text-amber-deep',
  tomorrow: 'bg-amber-wash text-amber-deep',
  soon: 'bg-teal-soft text-teal-deep',
  normal: 'bg-muted text-status-backlog-fg',
  none: 'bg-gray-wash text-muted-foreground',
};

/* ------------------------------------------------------------------ */
/*  Data-driven palettes → CSS-variable bridge                         */
/* ------------------------------------------------------------------ */

/**
 * Class pairs for the index-cycled tag palette (`TAG_COLORS` in constants.ts).
 * The consumer reads `TAG_COLORS[index]` and passes it to `tagPaletteStyle`,
 * then applies these classes. The classes stay constant for every tag; only
 * the CSS variables change per tag.
 */
export const TAG_PILL_CLASSES = 'bg-(--tag-bg) text-(--tag-fg) border-(--tag-border)';

/**
 * Inline style fragment that feeds `TAG_PILL_CLASSES`. Returns `undefined`
 * when no palette entry exists so callers can spread it safely.
 */
export function tagPaletteStyle(colors: { bg: string; text: string; border: string } | undefined): CSSProperties | undefined {
  if (!colors) return undefined;
  return { '--tag-bg': colors.bg, '--tag-fg': colors.text, '--tag-border': colors.border } as CSSProperties;
}

/**
 * Class pairs for the index-cycled epic palette (`EPIC_PALETTE` in
 * constants.ts). Same bridge pattern as tags.
 */
export const EPIC_BAR_CLASSES = 'bg-(--epic-bar) text-(--epic-text)';
export const EPIC_BG_CLASSES = 'bg-(--epic-bg)';
export const EPIC_BAR_LIGHT_CLASSES = 'bg-(--epic-bar-light)';

/** Inline style fragment feeding the epic classes. */
export function epicPaletteStyle(colors: { bg: string; bar: string; barLight: string; text: string } | undefined): CSSProperties | undefined {
  if (!colors) return undefined;
  return { '--epic-bg': colors.bg, '--epic-bar': colors.bar, '--epic-bar-light': colors.barLight, '--epic-text': colors.text } as CSSProperties;
}

/**
 * Bridge for user-chosen colors (project color swatches, member avatar
 * colors) that arrive as raw hex strings from user data:
 *
 *   <div style={dataColorStyle(project.color)} className="bg-(--data-color) text-(--data-color)">
 */
export function dataColorStyle(hex: string): CSSProperties {
  return { '--data-color': hex } as CSSProperties;
}
