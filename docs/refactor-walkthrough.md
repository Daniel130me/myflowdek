# Walkthrough: centralizing styling in Tailwind CSS

Scope of the `refactor/tailwind-centralization` branch, with the
post-implementation compliance check required by `instruction.md`.

## 1. Problems being fixed

1. **CSS was inline and low quality.** 2,668 `style={{ ... }}` occurrences
   across the component tree, driven by JS theme constants
   (`COLORS`, `DARK_COLORS`, `LAYOUT`, `FONT_FAMILY`) that duplicated tokens
   that should live in CSS. Inline styles cannot be purged, cannot express
   `:focus-visible`/`@media`/`::after`, fight the dark theme, and forced
   compensating hacks elsewhere in the stylesheet.
2. **The URL pattern was not good.** Navigation went through a
   string-switched view-id layer (`getRouteForView` / `getViewFromPathname`,
   magic strings like `'_fav_' + id`, a `deps`/`dependencies` alias, and
   callback props instead of links).

## 2. Architecture after the refactor

### 2.1 Single source of truth: `src/app/globals.css`

- Every color, radius, shadow and font is declared as a CSS custom property
  and exposed to Tailwind via `@theme inline`, so components write semantic
  utilities (`bg-card`, `text-ink-faint`, `shadow-card-lg`, `rounded-btn`)
  instead of hex literals or style objects.
- Light values live in `:root`, dark values in `.dark`. Dark mode is toggled
  by `next-themes` adding the class to `<html>`
  (`@custom-variant dark (&:is(.dark *))`): a theme switch is a class swap +
  repaint — no React re-render, no JS token objects.
- The values reproduce the old `COLORS` / `DARK_COLORS` palettes so the
  migration is visually faithful; status pill pairs are checked for contrast
  in both themes.

### 2.2 Enum palettes: `src/features/flowdeck/model/palette.ts`

Two kinds of palettes, each with the cheapest correct mechanism:

1. **Closed enums** (task status, priority, RAID, impact, due-status) map to
   *static class strings* backed by the tokens — zero runtime work, fully
   purgeable by Tailwind's scanner.
2. **Data-driven palettes** (tag / epic / project colors picked at runtime)
   use a CSS-variable bridge: the consumer sets `--tag-*` / `--epic-*` from
   the palette entry and applies the paired classes.

### 2.3 Shared idioms: `src/features/flowdeck/components/ui/styles.ts`

Recurring form/popover class strings (formerly shared `CSSProperties`
objects) are now static, composable through `cn()`.

### 2.4 URLs: `src/shared/navigation/routes.ts`

- A typed `routes` object is the only place URLs are built; every dynamic
  segment goes through `encodeURIComponent`.
- The view-id routing layer, the `deps` alias and the `'_fav_'` magic
  strings are gone; state is the pathname itself, and links use `<Link>`.
- `replaceProjectInPath` collapses resource-id tails (`/tasks/:id`,
  `/files/:id`) when switching projects, because the old project's resource
  id under the new project's route is a guaranteed 404; safe overlays
  (`/tasks/new`) are kept so switching stays context-preserving.

## 3. Migration results

| Metric | Before (`main`) | After (this branch) |
| --- | --- | --- |
| Inline `style={{` occurrences | 2,668 | 73 |
| Files changed | — | 116 (+5,673 / −7,588) |
| JS theme constants driving styles | 4 exported objects | removed |
| `!important` rules | compensating hacks | 0 |
| Dark mode | JS `DARK_COLORS` re-render | CSS class swap |

The 73 remaining inline styles are the documented dynamic cases — values
that are only known at runtime and therefore cannot be a static class:
resizable sheet column widths, progress/percentage fills, timeline bar
geometry computed from dates, indent depth, prop-driven sizes, measured
popover positions, and the CSS-variable bridge for data-driven colors.
Each site carries a `/* dynamic ... */` marker.

**Regression gate.** `npm run lint:styles` (scripts/audit-inline-styles.mjs,
wired into CI) fails the build if any inline style appears without the
`dynamic` marker on its own or an adjacent line — so a *static* inline
style that reappears gets converted, not copied. Test files are exempt:
they quote the pattern as assertion fixtures.

**One other non-standard implementation, kept on purpose:** the
`@media (max-width: 767px)` rule that forces form controls to `font-size:
16px` sits *outside* `@layer utilities` so it wins over utility classes
(unlayered styles beat layered ones) without `!important`. This works around
iOS Safari auto-zoom on inputs below 16px; it is scoped to phone widths and
documented at the rule.

## 4. Verification

Run on this branch, Node 22 / Next 16:

- `npx tsc --noEmit` — clean (exit 0)
- `npm run lint` — 0 errors, 3 pre-existing warnings (unchanged from baseline)
- `npm run lint:styles` — 73 occurrences, 0 unmarked
- `npm run build` — production build succeeds, all routes prerendered
- Tests: the suites covering the refactored logic pass locally —
  `routes.test.ts` (canonical hrefs, active-state derivation, sheet-path
  scoping, the 404 tail collapse), `reorder.test.ts`, `corrections.test.ts`,
  selector tests. The DB-backed suites require the Postgres service and run
  in CI.

Commits on the branch (Conventional Commits):

1. `refactor(theme)` — single-source design tokens in globals.css; dark mode via next-themes
2. `refactor(ui)` — shared primitives from inline styles to Tailwind utilities
3. `refactor(layout)` — shell and nav chrome; typed nav model with Link routing
4. `refactor(routing)` — drop the view-id routing layer; typed routes + pathname state
5. `refactor(views)` — all views, modals, and toolbars to Tailwind utilities
6. `refactor(app)` — auth, app pages, talent screens; audit gates repointed at CSS tokens
7. `refactor(ui)` — remaining shared ui sections and product pages
8. `chore(ci)` — enforce the inline-style audit gate; mark the remaining dynamic-style sites
9. `docs` — this walkthrough

## 5. Post-implementation compliance check (per `instruction.md`)

| Requirement | Status |
| --- | --- |
| Conventional Commits | All commits on the branch follow `type(scope): summary`. |
| Readable, well-structured | Components own their classes; shared strings live in `palette.ts` / `styles.ts`; URLs live in `routes.ts`. |
| Commented where logic is non-obvious | Non-obvious decisions carry comments at the site: token provenance in `globals.css`, the two-tier palette strategy in `palette.ts`, the 404-tail collapse in `routes.ts`, the iOS zoom rule, and every kept inline style is marked `/* dynamic ... */`. |
| Easy to maintain / extend | New tokens are one CSS line; new enums are one palette entry; new routes are one `routes` entry. No component edits needed. |
| Reduce queries / performance | Static class maps do zero runtime work; dark mode needs no re-render; Tailwind purges unused utilities. |
| No over-engineering | `class-variance-authority` was evaluated for the primitives and deliberately not added: the app has no high-variant-count Button primitive, and closed enums already map to plain class strings — cva would add a dependency without removing complexity. `cn()` composes variants where they exist. |
| No magic values | Former literals (13.5px text, hex colors, ad-hoc radii) are named tokens; remaining numeric literals are documented (e.g. `--radius-btn: 10px`, the 767px cutoff matching Tailwind `md`). |
| No hard-coded assumptions | Route params are encoded; resource tails are validated against a named set; the mobile breakpoint is tied to the unified `md` breakpoint. |
| Mark non-standard implementations | The 73 dynamic inline styles and the unlayered mobile rule are the only two; both are flagged in §3 and at their sites. |
| No short-term patches | The fix removes the *cause* (JS theme constants, view-id routing) rather than patching symptoms; the old `!important` compensations are gone. |
| Edge cases checked | Project switch with an open resource id (404 risk), iOS viewport zoom, dark-mode contrast pairs, sticky sheet columns during horizontal scroll. |

## 6. How to extend

- **New color / radius / shadow token:** declare the `:root` and `.dark`
  pair in `globals.css`, expose it in the `@theme inline` block, use it as a
  utility.
- **New closed-enum color:** add a static class string in `palette.ts` —
  do not write hex in components.
- **New route:** add a builder in `routes.ts` and link with `<Link
  href={routes.x(...)}>`. Never concatenate route strings in components.
- **Truly dynamic styling** (value known only at runtime): set a CSS
  variable via `style` and consume it with an arbitrary-value utility
  (`bg-(--tag-bg)`), and mark the site with `/* dynamic ... */`.
