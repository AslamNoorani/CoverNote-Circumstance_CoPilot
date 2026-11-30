# CoverNote & Circumstance Design Direction

**Status:** Approved by Aslam on 2026-11-29  
**Date:** 2026-11-29  
**Related approved document:** `docs/ui-spec.md`

## Design intent

A calm, precise insurance workbench for repeated daily use. The interface should feel like a broker's working desk: the queue is easy to scan, evidence is close to the fact it supports, and actions are predictable. It is not a marketing site, an underwriting cockpit, or an AI showcase.

## Visual system

### Palette

| Token | Value | Use |
|---|---|---|
| `canvas` | `#F5F6F7` | Main app background; quiet neutral gray. |
| `surface` | `#FFFFFF` | Work areas, tables, document/fact panes. |
| `ink` | `#0A0A0A` | Primary text and highest-priority chrome. |
| `ink-secondary` | `#4B5563` | Supporting labels and metadata. |
| `ink-muted` | `#737B84` | Timestamps and tertiary detail; maintain readable contrast. |
| `line` | `#D9DEE3` | Dividers, table rules, input borders. |
| `blue` | `#2563EB` | Primary action, selected navigation, keyboard focus, links. |
| `blue-soft` | `#EAF1FF` | Selected row or low-emphasis informational state. |
| `cantaloupe` | `#FF9F45` | Warning and needs-attention indicator, paired with text/icon. |
| `success` | `#247A4B` | Confirmed/complete state, paired with a label or icon. |
| `danger` | `#B42318` | Blocking error only, paired with a label or icon. |

Use the source palette direction from the build pack: Midnight Black `#0A0A0A`, Electric Blue `#2563EB`, and Cantaloupe Orange `#FF9F45`. The light neutral surfaces and semantic success/error colors are supporting UI colors, not additional brand accents. Do not use gradients, glow, or purple. Color never carries meaning alone.

### Typography

- Use Inter, matching the source project's specified type family.
- Body and table text: 14px, weight 400, line-height 20px.
- Primary labels and controls: 13–14px, weight 500.
- Screen title: 20px, weight 600, line-height 28px.
- Section title: 15–16px, weight 600.
- Metadata: 12px, weight 400, line-height 16px; never use muted text for essential evidence or status.
- Letter spacing is 0 throughout. Avoid oversized hero-scale headings in the working app.

### Spacing, shape, and depth

- Use a 4px spacing grid. Common steps: 4, 8, 12, 16, 24, 32px.
- Buttons, inputs, chips, and panels use 4–8px corner radii. Prefer compact rectangular controls over pill-shaped labels.
- Main work areas are unframed page layouts. Use borders and alignment to organize them; reserve a contained panel for a document preview, modal, or individually repeated item.
- No nested cards. Do not turn each section into a floating card.
- Default elevation is none. Use a subtle shadow only for transient menus/dialogs that need separation.
- One primary button per screen. Use icon-only buttons for familiar utilities such as search, filter, close, and navigation, with accessible names and hover tooltips.

## Application shell

- A narrow, persistent left navigation rail: Submissions, Rules, Settings. Keep the current workflow location obvious.
- A compact top bar: submission/client context, synthetic-data badge when relevant, and a small set of contextual utilities.
- Main content uses a constrained but generous work area. Prefer tables, checklists, timelines, and split panes.
- In the submission detail workflow, use a left list/detail navigation region and a primary work pane. Source preview may occupy a right pane on wide laptop screens and move below the selected fact on narrow screens.
- Empty, loading, error, and stale-data states use the same layout dimensions as their resolved states to prevent content shift.

## Data and status presentation

- Status labels are text-first: `Needs follow-up`, `Ready with a warning`, `Ready`, `Unreviewed`, `Conflict`, and `Unable to evaluate`.
- Pair status color with an icon or explicit text. Cantaloupe indicates attention, not underwriting severity. Red is reserved for destructive actions or blocking application errors.
- Completeness appears as `3 of 5 applicable checks`, never as an opaque risk score. Show applicable checks, source evidence, and the reason for every unresolved item.
- Keep `Confirmed`, `Suggested`, `Corrected by Aslam`, and `Conflicting` visually distinct. A model suggestion must not look confirmed.
- Display a persistent `Synthetic demo data` label on every screen showing sample submission content.
- Timeline items are compact, chronological rows with event, actor, date/time, and relevant version/source. No decorative timeline cards.

## Interaction and accessibility

- Keyboard first: predictable tab order, visible focus, shortcuts limited to navigation/review, and no shortcut that silently confirms facts, approves rules, or sends a message.
- Minimum 36px desktop control height and 44px touch target on touch layouts.
- Use semantic headings, buttons, tables, and labels. Icon-only controls require accessible names and tooltips.
- Support text zoom and responsive reflow without horizontal page scrolling; wide data tables may use a contained horizontal scroller with sticky row labels where unavoidable.
- Ensure status contrast meets WCAG AA for normal text. Test the final colors in the built interface rather than relying on palette names.

## Research synthesis and recorded choices

- **Linear:** Use dense rows, low-contrast chrome, keyboard-first movement, and restrained surface hierarchy. Do not copy its lavender-blue brand accent or pure-dark theme.
- **Superhuman:** Use a visible next action and fast triage affordances. Do not let speed shortcuts bypass human confirmation.
- **Vercel:** Use precise hierarchy, clear status, and hairline organization. Do not import its promotional gradient or pill-button language into the app.
- **Notion:** Use calm navigation, readable timelines, and a library-like rules view. Do not use its spacious marketing rhythm or decorative sticker palette in the queue.
- **Cytora:** Keep the intake-to-review flow legible and workflows configurable. Do not import autonomous risk decisioning.
- **SortSpoke:** Keep human review at field level, with traceable sources. Confidence is not treated as truth.
- **hyperexponential:** Make rules and audit history inspectable. Do not show appetite scores, prices, or underwriting decisions.

## Mockup review gate

The next design deliverable is seven static HTML mockups, one for each screen in `docs/ui-spec.md`. They will use synthetic content only and no live behavior. Review them at laptop size and a narrow viewport; verify that scores, missing items, source citations, and timeline entries remain readable and do not overlap. Record iteration notes before any Electron wiring.

### Required design-pass attempts

After the seven mockups are drafted and before presenting them for approval, attempt the build-pack's design passes in this order:

1. **unslop** — run its nine-pass audit in the prescribed order.
2. **Impeccable** — install/invoke the project design review.
3. **/taste** — install/invoke the design-taste-frontend review.
4. **Hallmark** — install/invoke the visual review.

For each pass, record in the mockup review notes: the repository/source used, the exact install or invocation attempted, whether it ran, findings, and changes made. Do not claim a pass ran if it did not. If a link is unavailable, an install fails, or the tool cannot be invoked in this environment, pause that pass, record the blocker, and ask Aslam for the relevant repo link or access. Continue only after making a real attempt and documenting the outcome; use a clearly labeled manual critique as a fallback, not as a substitute represented as tool execution.

At the mockup stage, the nine-pass unslop checklist was completed manually across all static screens, Impeccable installed and its detector plus separate heuristic review ran, Taste installed but its checker exited before auditing on both Chrome and Edge under Windows, and Hallmark installed and completed a static app-scope audit. Taste's runner appears incompatible with the Windows browser-process handoff; Hallmark's render tier could not run because `puppeteer-core` is unavailable. The responsive sweep was completed separately in the integrated browser at 1366px, 640px, and 390px. Exact commands, findings, changes, and limitations are recorded in `demo/mockups/review-notes.md`. These remain mockups only; do not begin Electron wiring before Aslam approves them.
