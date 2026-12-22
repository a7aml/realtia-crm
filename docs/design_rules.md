# Design Rules (UI / UX)

These rules apply to every screen in `apps/web`. Realtia is a work tool used all day by agents, plus portals for clients and owners.
The goal is a **calm, clean, professional interface**: clear hierarchy, fast to scan, nothing decorative that doesn't help the user.

Stack: **Tailwind CSS + shadcn/ui + lucide-react icons**. Follow `engineering_principles.md` for component structure.

**A screen that breaks a rule here is not done, even if it works.**

---

## 0. The 7 Core Rules

### 1. No decorative gradients or glows
- No purple/blue gradients, glowing blobs, "globe" backgrounds, neon shadows, or glassmorphism.
- Backgrounds are **flat solid colors** from the theme tokens.
- Gradients are allowed only when they carry meaning (e.g. a heatmap scale in a chart). Never as decoration.

### 2. Real icons, never emojis
- Use **`lucide-react`** only. One icon library for the whole app.
- No emojis in the UI: not in buttons, headings, badges, empty states, toasts or menus.
- Icon sizes: `16px` inline with text, `20px` in buttons/nav, `24px` max for feature spots. Stroke width stays default (consistent).
- Icons support text; they don't replace it. Icon-only buttons need `aria-label` and a tooltip.

### 3. No meaningless badges
- A badge must show **real, changing state** the user acts on: deal stage, property status, unread count, overdue.
- No decorative badges ("New!", "Pro", "AI", "Beta", "Hot") unless backed by real data and a real reason.
- Max **one badge per item** in lists unless the second carries different critical info.
- Badge colors come from the status color map (§3). The same status always has the same color everywhere.

### 4. No cards inside cards
- One level of container only. A card never contains another bordered/shadowed card.
- Inside a card, group content with **spacing, dividers (`<Separator />`), headings or subtle background tints**, not nested boxes.
- Page sections don't need to be cards. Use cards only for things that are truly separate objects (a property, a deal, a KPI).
- Avoid "border + shadow + background" on the same element. Pick one way to separate.

### 5. Group related things with spacing (proximity)
- Related items sit **close**; unrelated groups are clearly **further apart**.
- Spacing must show structure: label ↔ field `6–8px`, field ↔ field `16px`, section ↔ section `32–48px`.
- Actions sit next to what they affect (a row's actions in the row, a form's submit under the form).
- Align to a shared left edge. Avoid floating, centered-everything layouts on work screens.

### 6. Nested corner radius must match
- **Inner radius = outer radius − padding** between them. Example: card `radius 12px` + padding `8px` → inner element `radius 4px`.
- If padding is larger than the outer radius, the inner radius uses the small token (`radius-sm`).
- Use only the radius tokens (§4). Never random values like `rounded-[13px]`.
- Elements of the same type have the same radius everywhere (all inputs, all buttons, all cards).

### 7. Animation only when it means something
- **No infinite/looping animations** (pulsing dots, spinning decorations, floating shapes, shimmering backgrounds).
- Exceptions: a loading spinner **while loading**, and skeleton shimmer **while loading**. Both stop when data arrives.
- Animate only **state changes the user should notice**: opening a dialog/menu, a toast appearing, an item added/removed, a row expanding.
- Duration `150–250ms`, `ease-out`. Nothing over `300ms`. No bounce/elastic.
- Respect `prefers-reduced-motion`: disable non-essential motion.

---

## 1. Visual Principles

- **Content first.** Data, names, prices and actions are the design. Chrome stays quiet.
- **One primary action per screen/section.** Everything else is secondary or ghost.
- **Consistency over creativity.** The same thing looks and behaves the same everywhere.
- **Hierarchy by size, weight and spacing**, not by color, boxes or decoration.
- **Density fits the user:** agent/admin screens are compact and scannable; client/owner portals have a bit more air.

---

## 2. Design Tokens

All values come from tokens in `globals.css` (CSS variables) and `tailwind` config, used through shadcn/ui. **No hardcoded hex colors, pixel sizes or shadows in components.**

### Spacing (4px base)
`4, 8, 12, 16, 24, 32, 48, 64` → Tailwind `1, 2, 3, 4, 6, 8, 12, 16`.
Do not use odd values (`p-[13px]`, `mt-5` next to `mt-6` for the same purpose).

### Typography
- One font family: **Inter** (or Geist) via `next/font`. Tabular numbers (`tabular-nums`) for prices, counts and tables.
- Scale (use only these):

| Use | Size / weight |
|---|---|
| Page title | 24px / 600 |
| Section title | 18px / 600 |
| Card / dialog title | 16px / 600 |
| Body | 14px / 400 |
| Small / meta | 13px / 400, muted color |
| Tiny (only labels in dense tables) | 12px / 500 |

- Sentence case everywhere ("Create deal", not "CREATE DEAL" or "Create Deal").
- No ALL-CAPS letter-spaced labels.
- Max line length for reading text ~70 characters.

### Radius
| Token | Value | Use |
|---|---|---|
| `radius-sm` | 4px | badges, small inner elements |
| `radius-md` | 8px | inputs, buttons, dropdown items |
| `radius-lg` | 12px | cards, dialogs, popovers |
| `radius-full` | 9999px | avatars, pills only |

Apply rule #6 when nesting.

### Shadows & borders
- Default separation: **1px border** with the `border` token. Shadows are for floating layers only (dropdowns, popovers, dialogs, toasts).
- One shadow level for floating layers. No big soft glow shadows.

---

## 3. Color

- Neutral base (white / near-black surfaces, gray text scale) + **one brand accent** for primary actions, links and focus.
- Use **semantic tokens** only: `background`, `foreground`, `muted`, `muted-foreground`, `primary`, `secondary`, `accent`, `destructive`, `border`, `ring`, plus `success`, `warning`, `info`.
- Color carries meaning; never use it just for decoration. Never rely on color alone. Pair it with text or an icon.
- **Status color map** (defined once in `lib/status-colors.ts`, used everywhere):
  - success/positive (won, available, paid, confirmed) → `success`
  - in progress (negotiation, pending, requested) → `info` or `warning`
  - negative (lost, rejected, cancelled, overdue) → `destructive`
  - neutral (draft, new, withdrawn) → `muted`
- **Contrast:** text ≥ 4.5:1, large text and UI elements ≥ 3:1 (WCAG AA).
- **Light mode only.** One light theme, defined by the tokens. No dark mode.

---

## 4. Layout

- App shell: **sidebar navigation** (collapsible) + top bar (search, notifications, user menu) + content area.
- Content max width for forms ~`960px`; tables and boards can use full width.
- Record detail pages (deal, property, client, owner, agent) use the full content width with two columns (`DetailColumns`): the record's own details in the main column, its related work (tasks, viewings, activity, documents) in a ~`384px` side column. Below the `xl` breakpoint they stack into one column.
- Page structure: **page title + short description (optional) + primary action on the right**, then content.
- Use a 12-column grid or simple flex/grid layouts; columns in a row end at the same height.
- Breakpoints: mobile first. Agent screens must work on tablet; client/owner portals must work well on phones.
- No horizontal page scroll. Wide tables scroll inside their own container.

---

## 5. Components

Use **shadcn/ui** components. Don't build a new button, input, dialog, dropdown, table or toast when one exists. Extend through variants, not copies.

### Buttons
- Variants: `default` (primary), `secondary`, `outline`, `ghost`, `destructive`, `link`. One `default` button per section.
- Labels are verbs: "Save changes", "Schedule viewing". Not "OK", "Submit", "Click here".
- Destructive actions use `destructive` and a confirmation dialog that names what will be deleted.
- Show loading state on the button itself (spinner + disabled) during submit.

### Forms
- Labels always visible **above** inputs. Placeholders are examples, never labels.
- Inline validation messages under the field (zod + react-hook-form), in plain language.
- Required fields marked consistently; optional fields marked "(optional)" if most are required.
- Group long forms into sections with headings; one column by default.
- Inputs 40px height, 14–16px text (16px on mobile to prevent zoom).

### Tables (main CRM view)
- Use TanStack Table + shadcn table. Sticky header, sortable columns, pagination, column visibility for wide tables.
- Numbers and money right-aligned with `tabular-nums`. Dates in one consistent format.
- Row actions in a `…` menu at the end of the row; primary row click opens the detail.
- Filters and search above the table, in one row.
- Zebra stripes off; use hover highlight and thin row borders.

### Cards
- Only for separate objects (property card, KPI, kanban card). Rule #4 applies.
- Property cards: image, price, title, key facts (beds, baths, size, area), one status badge.

### Dialogs, sheets, popovers
- Dialog for short focused tasks and confirmations; **Sheet (side panel)** for quick create/edit without leaving the list.
- Always closable with Esc and a visible close button. Focus is trapped and returned.

### Kanban (pipeline)
- Columns = stages, with count and total value in the header.
- Cards are compact: title, client, value, next date. No nested boxes inside.
- Drag & drop must have a keyboard/menu alternative ("Move to…").

### Toasts
- `sonner` toasts for results of actions ("Viewing scheduled"). Short, no emojis, auto-dismiss ~4s; errors stay until dismissed.

---

## 6. States (every data view must have all of them)

| State | Rule |
|---|---|
| **Loading** | Skeletons that match the final layout (no full-page spinners for content). |
| **Empty** | Short explanation + the one action to fix it ("No clients yet" + "Add client"). Simple lucide icon, no illustrations of emojis. |
| **Error** | Plain message, retry button, and the `requestId` (see `maintainability_rules.md`). |
| **No results** | Different from empty: show the active filters and a "Clear filters" action. |
| **Partial / disabled** | Explain why something is disabled (tooltip or helper text). |
| **Success** | Toast or inline confirmation; the UI updates immediately (optimistic where safe). |

---

## 7. Accessibility

- Everything works with keyboard only; visible focus ring (`ring` token) on every interactive element.
- Semantic HTML first (`button`, `nav`, `main`, `table`, `label`). shadcn/Radix handles ARIA for complex widgets.
- Icon-only buttons have `aria-label`. Images have meaningful `alt` (decorative → `alt=""`).
- Click/touch targets at least 40×40px (44px on mobile).
- Don't convey info by color alone.
- Test with zoom at 200% and with reduced motion on.

---

## 8. Content & Copy

- Short, plain, specific. Speak to the user's task ("Schedule a viewing"), not the system ("Create viewing entity").
- Same word for the same thing everywhere (pick "Client", never mix with "Customer"/"Buyer" for the same entity).
- Numbers and money formatted with `Intl.NumberFormat` and the record's currency. Dates with one shared formatter, in the user's timezone.
- Error messages say what happened and what to do next. No technical jargon, no blame.

---

## 9. Banned List (quick check)

- ❌ Decorative gradients, glows, blobs, glassmorphism
- ❌ Emojis anywhere in the UI
- ❌ Decorative or fake badges
- ❌ Cards inside cards; border + shadow + tint all on one element
- ❌ Mismatched or random corner radius
- ❌ Infinite/looping animations (except loading indicators while loading)
- ❌ Hardcoded colors, sizes, shadows, radius values
- ❌ More than one primary button in a section
- ❌ ALL-CAPS tracked labels, centered-everything work screens
- ❌ Placeholder-as-label inputs
- ❌ A second icon library or a custom component that duplicates a shadcn one

---

## 10. Design Checklist (every UI task)

- [ ] No gradients/glows, no emojis, no meaningless badges.
- [ ] No nested cards; related items grouped by spacing.
- [ ] Inner radius = outer radius − padding; only radius tokens used.
- [ ] Only meaningful, short animations; nothing loops; reduced motion respected.
- [ ] Only tokens for color, spacing, type, radius, shadow.
- [ ] One primary action; clear hierarchy.
- [ ] Loading, empty, error and no-results states implemented.
- [ ] Light mode only; works on mobile/tablet/desktop.
- [ ] Keyboard accessible, visible focus, contrast AA, `aria-label` on icon buttons.
- [ ] Uses existing shadcn/ui components and lucide icons only.