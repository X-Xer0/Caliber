# Caliber Styling Guide — Result Sheet

Caliber is a daily scanning tool, not a marketing site. The UI is a pale
ledger sheet: jobs are rows in aligned columns (score, job, salary, posted,
source, actions) so hundreds of listings can be compared by eye. Color is
information or action, never decoration.

## Tokens (`tailwind.config.js`)

| Token | Hex | Role |
|---|---|---|
| `desk` | `#EDEFEA` | App background |
| `sheet` | `#FFFFFF` | The one listing/form surface |
| `paper` | `#F7F8F5` | Row hover wash, band headers |
| `ink` | `#17211B` | Primary text, salary, headings |
| `pine` | `#175E4C` | Primary actions, links, match score |
| `marker` | `#F2C230` | Highlighter: match-bar fill, fresh tick, active-nav underline, focus halo. Never text |
| `fade` | `#57665E` | Secondary text, labels |
| `line` | `#D9DFDA` | Hairlines between sheet sections |
| `danger` | `#B42318` | Errors |
| `li` / `libg` | `#2456A6` / `#E8EEF8` | LinkedIn source label |

Source is always a text label; color is a redundant cue only (LinkedIn in
`li` blue, Naukri in ink with a 3px `marker` tick).

## Type

- One system font stack (`font-sans`); no webfont fetch at runtime.
- Weights 400/600/700. Sentence case everywhere — no uppercase labels.
- Numbers that align in columns (salary, score, dates, counts) use `tabular-nums`.
- Scale: page h1 28px bold · row title 17px bold · company 14px semibold ·
  meta 13px `fade` · salary 15px bold tabular · score 20px bold tabular `pine`.

## Components (`index.css`)

- `.btn-primary` — solid `pine`, white text.
- `.btn-secondary` — `sheet` with `line` border.
- `.input-field` — `sheet` input, `pine` focus ring.
- `.sheet` — bordered white panel; rows inside separate with `border-line`, no shadows.
- `.banner` — status strip; `border-l-pine` success, `border-l-danger` error.

Focus is global: ink outline plus a `marker` halo (`:focus-visible` in
`index.css`). Keep `prefers-reduced-motion` handling intact. Motion is hover
wash only — no entrance animations on rows.

## Layout

- One shared `Header` on every route (brand, nav with `marker` underline
  for the active route, small scrape buttons when the page provides them).
- Content left-aligned at `max-w-[1200px]`; job lists are a filter rail
  (240px, sticky, always visible ≥lg) beside one sheet.
- Mobile: rows stack (score + title, meta row beneath); filters collapse
  behind a disclosure button.

## Rules

- No gradients, shadows-as-decoration, or nested cards. Depth is the
  `desk` vs `sheet` value difference plus 1px `line` borders.
- Radius: sheet 8px, controls 6px, tags 4px.
- Every label has `htmlFor`/`id`; icon-only buttons have `aria-label` and
  ≥40px targets; status text uses `role="status"`/`alert`.
- Copy names the user's job in plain words ("Fetch jobs", "Matches for
  your resume"), sentence case, no fabricated stats.
