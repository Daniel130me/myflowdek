/* ---------------------------------- label metadata ---------------------------------- */
/* Colors for these closed enums live in src/app/globals.css tokens and are
   consumed through the static class maps in `palette.ts` — these records
   carry only the human labels (and are typed label-only for that reason). */

export const STATUS_META: Record<string, { label: string }> = {
  backlog: { label: "Backlog" },
  in_progress: { label: "In Progress" },
  review: { label: "In Review" },
  done: { label: "Done" },
};
export const STATUS_ORDER = ["backlog", "in_progress", "review", "done"];

export const PRIORITY_META: Record<string, { label: string }> = {
  low: { label: "Low" },
  medium: { label: "Medium" },
  high: { label: "High" },
  urgent: { label: "Urgent" },
};

/** `pluralLabel` is spelled out because naive "+ s" pluralising gave "Dependencys". */
export const RAID_META: Record<string, { label: string; pluralLabel: string }> = {
  risk: { label: "Risk", pluralLabel: "Risks" },
  assumption: { label: "Assumption", pluralLabel: "Assumptions" },
  issue: { label: "Issue", pluralLabel: "Issues" },
  dependency: { label: "Dependency", pluralLabel: "Dependencies" },
};
export const RAID_ORDER = ["risk", "assumption", "issue", "dependency"];

export const IMPACT_META: Record<string, { label: string }> = {
  low: { label: "Low" },
  medium: { label: "Medium" },
  high: { label: "High" },
};

/* ---------------------------------- user-facing color swatches ---------------------------------- */
/* These are DATA (hex values the user picks from), not styling tokens — they
   are stored on records and rendered through the CSS-variable bridge
   (dataColorStyle in palette.ts). Do not use them for static component styling. */

export const PROJECT_COLORS = ["#FE8029", "#0891B2", "#D97706", "#DC2626", "#16A34A", "#7C3AED", "#DB2777", "#2D2F33"];

export const COLOR_SWATCHES = ["#FE8029", "#0891B2", "#D97706", "#DC2626", "#16A34A", "#7C3AED", "#DB2777", null];

/* ---------------------------------- tag colors ---------------------------------- */
/* Index-cycled palette resolved per tag at runtime → CSS-variable bridge
   (see TAG_PILL_CLASSES / tagPaletteStyle in palette.ts). */
export const TAG_COLORS = [
  { bg: '#FFF4EB', text: '#9A3412', border: '#FED7AA' },  // orange
  { bg: '#CFFAFE', text: '#155E75', border: '#A5F3FC' },  // teal
  { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' },  // amber
  { bg: '#FEE2E2', text: '#991B1B', border: '#FECACA' },  // red
  { bg: '#DCFCE7', text: '#166534', border: '#BBF7D0' },  // green
  { bg: '#EDE9FE', text: '#5B21B6', border: '#DDD6FE' },  // purple
  { bg: '#FCE7F3', text: '#9D174D', border: '#FBCFE8' },  // pink
  { bg: '#F3F4F6', text: '#374151', border: '#D1D5DB' },  // gray
];

/* ---------------------------------- epic palette ---------------------------------- */
export interface ColorInfo { bg: string; bar: string; barLight: string; text: string; }
/* Index-cycled like TAG_COLORS; rendered through epicPaletteStyle. */
export const EPIC_PALETTE: ColorInfo[] = [
  { bg: '#FFF4EB', bar: '#C2410C', barLight: '#FED7AA', text: '#9A3412' },
  { bg: '#CFFAFE', bar: '#0891B2', barLight: '#A5F3FC', text: '#155E75' },
  { bg: '#FEF3C7', bar: '#D97706', barLight: '#FDE68A', text: '#92400E' },
  { bg: '#FEE2E2', bar: '#DC2626', barLight: '#FECACA', text: '#991B1B' },
  { bg: '#DCFCE7', bar: '#16A34A', barLight: '#BBF7D0', text: '#166534' },
  { bg: '#EDE9FE', bar: '#7C3AED', barLight: '#DDD6FE', text: '#5B21B6' },
  { bg: '#FCE7F3', bar: '#DB2777', barLight: '#FBCFE8', text: '#9D174D' },
  { bg: '#F3F4F6', bar: '#6B7280', barLight: '#D1D5DB', text: '#374151' },
];
export const TASK_COLOR_FALLBACK = '#9CA3AF';

/* ---------------------------------- view config ---------------------------------- */

export const ZOOM_LEVELS = [
  { label: "Compact", width: 14 },
  { label: "Default", width: 28 },
  { label: "Wide", width: 44 },
];

export const SHEET_COLUMNS = [
  { key: "name", label: "Task", width: 240, type: "text" },
  { key: "assignee", label: "Assignee", width: 150, type: "select-assignee" },
  { key: "dueDate", label: "Due Date", width: 130, type: "date" },
  { key: "start", label: "Start", width: 130, type: "date" },
  { key: "duration", label: "Duration", width: 110, type: "duration" },
  { key: "progress", label: "Progress %", width: 110, type: "progress" },
  { key: "priority", label: "Priority", width: 120, type: "select-priority" },
  { key: "status", label: "Status", width: 140, type: "select-status" },
];
