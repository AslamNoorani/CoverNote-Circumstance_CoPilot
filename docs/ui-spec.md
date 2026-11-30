# CoverNote & Circumstance UI Specification

**Status:** Approved by Aslam on 2026-11-29  
**Date:** 2026-11-29  
**Scope:** Seven desktop workflow screens, in order. Static HTML mockups are a separate next deliverable after this spec and the visual direction are approved. No production UI code is authorized yet.

## Product UI principles

- One obvious primary action per screen; secondary actions remain visually quiet.
- Dense, scannable work surfaces: tables and split panes instead of decorative card stacks.
- Every extracted value links directly to the source document and page when available.
- Human review is visible at each decision point. Model suggestions are labeled; confirmed facts, corrections, unresolved conflicts, and missing evidence are distinct.
- Scores describe document completeness only. They never imply underwriting eligibility, pricing, or carrier approval.
- Synthetic packs carry a persistent **Synthetic demo data** label on every relevant screen.
- Design for a laptop-first workflow, keyboard navigation, readable focus, and responsive narrow windows. On narrow windows, move detail panes below the list rather than squeezing source evidence unreadably.
- Define the app's visual tokens in `docs/DESIGN.md`; do not copy any reference brand wholesale.

## Reference research

These are independent design-system analyses and public product descriptions, not endorsements. Enterprise product tours and marketing pages do not expose every operational screen, so observations below are limited to published material.

| Reference | Three patterns to use | One pattern not to use |
|---|---|---|
| [Linear DESIGN.md](https://getdesign.md/linear.app/design-md) | Dense, single-row work lists; keyboard-first navigation and command discovery; low-contrast chrome that leaves content prominent. | Do not copy its lavender-on-near-black brand treatment. CoverNote needs its own light, high-legibility work surface and approved blue/orange accents. |
| [Superhuman DESIGN.md](https://getdesign.md/superhuman/design-md) | Clear next action per item; fast triage with keyboard support; compact action placement close to the item being handled. | Do not optimize for speed by skipping confirmation or making send actions one-keystroke defaults; broker review must remain explicit. |
| [Vercel DESIGN.md](https://getdesign.md/vercel/design-md) | Precise typography hierarchy; status labels that are easy to scan; restrained hairline borders and compact controls. | Do not use the marketing hero mesh gradient or marketing pill-button language in the daily workbench. |
| [Notion DESIGN.md](https://getdesign.md/notion/design-md) | Calm navigation rail; readable event timeline; a library-like organization for rules and reference material. | Do not use its decorative sticker palette, spacious marketing rhythm, or card grid for the submission queue. |
| [Cytora](https://www.cytora.com/) | Model intake as a flow from unstructured submission to organized, decision-ready information; keep configurable schemas and workflow stages visible; preserve review/approval gates. | Do not import carrier-scale agentic automation or risk decisioning into this broker tool; it only checks completeness and assembles evidence. |
| [SortSpoke](https://www.sortspoke.com/) | Make human oversight explicit at the field level; make extracted values traceable to their source; triage work without hiding the reason for priority. | Do not show confidence as if it were correctness, or let a confidence threshold silently approve a material fact. A person confirms facts. |
| [hyperexponential](https://hyperexponential.com/) | Show the reason behind a status; make rules and versions inspectable; surface audit history alongside actions. | Do not borrow appetite scoring, risk pricing, or automated underwriting decisions. The app's score is document completeness only. |

## Screen 0: Onboarding

**Most important element:** A plain-language setup checklist that makes optional connections and the synthetic demo choice unmistakable.

**Primary action:** `Start synthetic demo`.

**Mockup:**

```text
CoverNote & Circumstance                           Setup 1 of 1

Your workspace
Aslam & the Fine Print · Ontario, Canada
Property · Commercial Auto · New business

Model provider                  Google inbox       Outlook inbox
Not connected · optional        Not connected      Not connected
[Choose provider later]         [Connect later]     [Connect later]

Synthetic demo data is ready. No real account or API key is needed.

                                      [Start synthetic demo]
```

**Empty state:** No saved preferences: show the interview-derived defaults and allow continuation without changing them.

**Error state:** A settings file cannot be read: explain that defaults will load for this session, offer retry, and do not block the synthetic demo.

**Loading state:** Briefly show “Loading workspace settings” with a stable form layout; do not flash empty integration errors while settings load.

## Screen 1: Submissions list

**Most important element:** A scannable triage table that puts incomplete packs first and makes completeness and optional effective dates easy to compare.

**Primary action:** `New submission`.

**Mockup:**

```text
Submissions                                  [Search] [Filters] [New submission]
Completeness  Carrier  Line  Owner  Effective date       Sort: Completeness / effective date

Client / submission       Completeness          Effective date
Northstar Fabrication     Needs follow-up       Nov 30
Maple Office Supply       Ready                 Dec 15

                                      [Open selected submission]
```

Rows support filters for completeness, carrier, line, and owner, and sorting by completeness or optional effective date. Incomplete work appears first by default. Operational status (`draft`, `in_review`, or `closed`) is shown separately in the submission detail. Do not show next-action sorting until its field and behavior are defined. Owner remains optional in Aslam's solo setup.

**Empty state:** Offer `Start synthetic demo` and `New submission`; label the demo packs synthetic.

**Error state:** If local records fail to load, preserve the current view, explain that no data was removed, and offer `Retry`.

**Loading state:** Show fixed-height table-row skeletons so the list does not jump when data arrives.

## Screen 2: Upload and sort

**Most important element:** A document-to-type review list where the original file and its proposed classification are visible together.

**Primary action:** `Review documents`.

**Mockup:**

```text
Submission: Northstar Fabrication                Synthetic demo data

[Choose files]  or drop files here
PDF · DOCX · XLSX · CSV · JPG · PNG

File                         Suggested type          Review
Application_v3.pdf           Application             Confirm / change
BuildingSchedule.xlsx        Property schedule       Confirm / change
LossRuns_2021-25.pdf         Loss runs                Confirm / change
Unreadable_scan.pdf          Could not read           Keep for manual review

                                       [Review documents]
```

The app copies files into its app-managed local workspace without modifying originals. Unsupported, encrypted, corrupt, or unreadable files remain visible and are never treated as reviewed evidence.

**Empty state:** Explain supported formats briefly beside the native file chooser; no decorative dropzone card.

**Error state:** Identify the specific file and reason, allow retry/removal, and keep successfully added files intact.

**Loading state:** Show per-file progress and distinguish upload/copying from text extraction; provide a stable cancel action.

## Screen 3: Review the facts

**Most important element:** The selected fact and its source excerpt/page are visible together so confirmation is evidence-led.

**Primary action:** `Save confirmed facts`.

**Mockup:**

```text
Submission facts                       Source: Application.pdf · page 2

Field                     Extracted value        Review
Legal business name       Northstar Fabrication  [Confirm] [Edit]
Annual payroll            Conflicting candidates  [Review sources] [Resolve] [Leave unresolved]
Year established          2014                   [Confirm] [Edit]

Source excerpt
“Northstar Fabrication Ltd. ... established in 2014 ...”
[Open source document]                         [Save confirmed facts]
```

Each field shows source document and page where available. Extracted output is marked as a suggestion until confirmed. For a required field with conflicting candidates, show both sources and let the broker choose a candidate, enter a correction, or leave the conflict unresolved. Corrections record the prior value, author, and time. Unknowns remain blank.

**Empty state:** If no text could be extracted, explain the document limitation and offer manual entry with source attribution.

**Error state:** If source preview fails, retain the extracted value and open the original file through the app's safe document viewer or request manual review; never imply source evidence was checked.

**Loading state:** Keep the fact table visible with per-document extraction progress and allow review of already processed files.

## Screen 4: Completeness and summary

**Most important element:** A concise completeness fraction plus a rule-by-rule explanation tied to evidence.

**Primary action:** `Re-run completeness` after any correction or document change; before changes, `Review next gap`.

**Mockup:**

```text
Completeness                                  Synthetic demo data
3 of 5 applicable checks satisfied           Needs follow-up

Required checks
✓ Broker-confirmed application              Application.pdf · p.1
! Loss runs requested by carrier             Not attached
! Property schedule applies to this risk      Not attached
✓ Prior insurance history confirmed          Broker-confirmed
– Vehicle schedule not applicable            Human reason: one vehicle

Summary
Confirmed facts: ...
Open items: loss runs; property schedule
Conflicts: payroll differs across two sources

[Review next gap]                           [Re-run completeness]
```

“Not applicable” requires a human-entered reason and is excluded from the denominator. A missing required check or any unresolved conflict recorded for a required field yields Needs follow-up until the broker explicitly resolves it. Slice 1 statuses are Ready, Needs follow-up, and Unable to evaluate. Ready with a warning is reserved for a future slice with approved advisory rules; no current starter rule is advisory. No arbitrary point deductions or underwriting labels.

N/A is an explicit per-check action with a required, non-empty free-text reason and no minimum length. Display the reason beside that check. If a later fact change makes the check applicable, preserve the earlier evaluation and require evidence or a fresh reason in the next evaluation.

**Empty state:** If no applicable checks can yet be determined, show Unable to evaluate and explain what information is missing; do not show a fabricated 0% score.

**Error state:** If a source or rule cannot be evaluated, mark that check `Unable to evaluate`, explain why, and prevent a misleading Ready status. Provide a retry or manual-review next step where applicable.

**Loading state:** Show a short “Checking applicable requirements” state while keeping the prior result visible as stale until the new result finishes.

## Screen 5: Communication and timeline

**Most important element:** A clear separation between client follow-up and carrier follow-up, with each draft visibly unsent.

**Primary action:** `Save draft` for the selected message.

**Mockup:**

```text
Communication & timeline                   Synthetic demo data
[Client draft] [Carrier draft] [Timeline]

Client draft: Request missing loss runs
Plain-language request to the client. Not sent.
[Edit draft]                                      [Save draft]

Carrier draft: Items to confirm
Missing loss runs; property schedule; payroll conflict.
Not sent. A human reviews and sends outside this demo.

Timeline  Submission created → files reviewed → facts corrected → completeness rerun
```

For Slice 1, keep drafts local and unsent. The timeline is generated from recorded application and broker actions; manual carrier-reply notes are deferred to a later operations slice. Later sending flows must require explicit human action and preserve the exact pack version, date, recipient, channel, and evidence of what was sent. No portal scraping.

**Empty state:** Offer to create the separate client or carrier draft from current missing/conflicting items; do not send.

**Error state:** If a draft cannot be saved locally, keep the editor content in memory, show a clear retry action, and do not claim it was recorded.

**Loading state:** Show a compact timeline loading placeholder while the editor remains usable.

## Screen 6: Rules and operations

**Most important element:** A rule detail view that shows scope, applicability, evidence/source, version, and approval state.

**Primary action:** `Review rule suggestion` when a feedback suggestion exists; otherwise `Add rule`.

**Mockup:**

```text
Rules & operations                 [Rules] [Operations dashboard: later slice]

Rules                                    Selected: Loss-run request
Application present                      Applies when prior history exists
Loss runs requested                      Source: carrier request / broker entry
Property schedule when applicable        Coverage period: configured per market
Vehicle schedule when applicable         Status: active · version 1

Suggestion from carrier feedback
“Please include 5 years of loss history”
Source: logged carrier response · [Approve] [Edit] [Reject]
```

A rule suggestion is never activated automatically. Record who approved it, when, its source, and the previous version. The operations dashboard is requested but analytics are deferred beyond Slice 1; keep its tab/entry point out of the first demo unless a future scope change is approved.

**Empty state:** Explain that no carrier-specific rules are configured and allow adding a sourced rule; never fill this with guessed market requirements.

**Error state:** If a rule source/version is missing or invalid, mark the rule as unverified and block it from affecting readiness until repaired.

**Loading state:** Preserve the selected rule panel and show a small inline loading state while the list refreshes.

## Responsive and interaction notes

- Desktop target: laptop viewport around 1366 × 768, with the work area visible without requiring a hero or marketing intro.
- At widths below 900px, collapse side navigation to an icon rail and move source/detail panes below the active item; preserve fact-to-source association.
- At widths below 640px, stack filters and actions, preserve readable table values through row-to-detail conversion, and keep 44px minimum touch targets.
- Use familiar icons for file actions, search, filters, and navigation; provide tooltips and accessible names. Use text labels for status and actions, not color alone.
- Focus order follows the visible reading order; keyboard shortcuts are discoverable and never bypass confirmation for facts, rules, or sending.

## Next design gate

After Aslam approves this UI spec, prepare `docs/DESIGN.md` with the selected palette, type, spacing, component rules, responsive treatment, and decisions taken from the references. Then prepare the seven static HTML mockups for review. Do not wire these screens to Electron until the mockups and planning set are approved.
