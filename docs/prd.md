# CoverNote & Circumstance Product Requirements

**Status:** Approved by Aslam on 2026-11-29  
**Date:** 2026-11-29  
**Planning basis:** Approved project constitution and interview recorded in `config/user-answers.md`.

## Problem and outcome

Aslam spends time chasing missing information, re-entering facts, and following up on carrier replies. CoverNote & Circumstance should turn a messy commercial submission pack into an evidence-linked review: what was found, what is missing or conflicting, and why the pack is or is not ready to send. Aslam remains responsible for confirming facts and deciding what to send.

## Intended user and initial setup

The first release is for Aslam, working initially as a solo broker in Ontario, Canada. The starting lines are Property and Commercial Auto, with new business as the initial workflow. Carrier examples are stored as editable starter data, not a verified ranking or promise of appetite. The app is in English and begins with synthetic demo packs. No model key or live inbox connection is needed for the demo. Brokers may enter keys for explicitly supported and tested model providers later, and Settings will show optional Google and Outlook connection entry points without connecting accounts in the demo.

## User stories and acceptance criteria

### 1. Configure the workspace
As Aslam, I want to see my platform name, lines, carriers, and starter preferences during onboarding so I can check the workspace before using it.

- The app displays “CoverNote & Circumstance” and the configured Ontario, Property, Commercial Auto, new-business, and English settings.
- The five starter carriers are clearly described as editable examples; no unsupported carrier-specific requirement is implied.
- The demo accepts no model key and makes no live model call. Provider setup is optional and limited to tested provider adapters; real-pack processing requires clear disclosure and consent.
- Google and Outlook connection cards are visible, but remain disconnected in the demo. Any future inbox access is read-only.
- A secret is never requested in chat, written to a config file, or displayed back after entry.

### 2. Open a synthetic submission pack
As Aslam, I want to try a clearly labeled made-up pack before using client data.

- Three synthetic packs are included: complete; missing requested loss-run history and an applicable property schedule; conflicting business name and payroll figures.
- Every demo pack and every screen showing its content is visibly labeled “Synthetic demo data.”
- No real client information is included in demo assets, tests, screenshots, or recorded demonstrations.

### 3. Add and organize documents
As Aslam, I want to add a pack and correct document sorting so the review starts from the right evidence.

- I can add supported local documents to a submission without altering the source files.
- The app identifies document types where possible and lets me correct the type manually.
- An unreadable or unsupported document is clearly identified; the app does not silently treat it as reviewed or complete.
- Each stored document remains linked to its submission and source name.

### 4. Review extracted facts
As Aslam, I want to inspect extracted facts and their sources so I can correct mistakes before they affect readiness.

- Each extracted fact shows its source document and page when available.
- I can correct a fact, and the correction is visibly distinguished from model output.
- Unavailable facts remain blank; the model must not fill them from guesses or unrelated context.
- Conflicting values are shown as conflicts for human review, not resolved silently.

### 5. Understand completeness and improve the pack
As Aslam, I want a checklist and explained score so I can fix gaps and see what changed.

- The base check is a broker-confirmed completed application. Loss runs are conditional on prior insurance or claims history and the target market's request; the requested period is configurable, with five years only as a suggested starting request. Property and vehicle schedules are conditional on the exposure or carrier request; any not-applicable status needs a human reason.
- Completeness is shown as satisfied applicable checks divided by total applicable checks. Not-applicable checks with a human reason are excluded; no arbitrary point deductions are used.
- Every completeness status names the applicable rule and evidence or absence of evidence. A missing required item or unresolved conflict recorded for a required field produces Needs follow-up until the broker resolves it. Slice 1 uses Ready, Needs follow-up, and Unable to evaluate; Ready with a warning is reserved for a future slice with approved advisory rules, because all current starter rules are core.
- The synthetic incomplete pack shows requested loss-run history and an applicable property schedule missing; expected applicability is explicit in the sample case.
- After a broker fixes a gap and reruns the review, the result reflects the changed evidence and explains the score/status change.
- The app does not declare a submission underwritten, accepted, priced, bound, or approved by a carrier.

### 6. Review a carrier-ready summary
As Aslam, I want a concise summary of verified information and open items before I decide what to send.

- The summary separates confirmed facts, unconfirmed or conflicting facts, and missing requirements.
- The summary is derived from the reviewed pack and does not invent facts.
- A human must review and initiate any communication; no message is sent automatically.

## Slice 1 scope

- Desktop onboarding with optional supported-provider setup and visible, disconnected Google/Outlook connection cards; no live credentials or OAuth are required in the synthetic demo.
- Synthetic tour of the three defined packs.
- Local document intake, document-type sorting with manual correction, field extraction with source references, conflict and missing-item review, rule checklist, explainable completeness result, and summary.
- A broker-visible correction flow that reruns completeness.
- A small acceptance demonstration in which a user opens the missing-items pack, sees each reason, corrects/adds evidence, reruns the review, and sees the result improve.

## Non-goals for Slice 1

- Underwriting recommendations, eligibility decisions, pricing, binding, or automatic sending.
- Carrier portal scraping or automated carrier submissions.
- Live Gmail/Outlook OAuth connections; future access is read-only and optional, but the demo only shows connection entry points.
- Production use with real client packs before security, retention, provider, and data-processing decisions are reviewed.
- Carrier-specific requirements not confirmed by Aslam.
- Dashboard analytics, multi-user collaboration, agency-management-system migration, carrier pack building, and the broader operational features listed for later slices.

## Success measures for Slice 1

- Aslam can complete the synthetic tour without reading code or editing configuration files.
- All three synthetic packs produce the expected applicable-check, missing, conflict, and complete states in pack-by-pack tests.
- Every displayed extracted fact has source attribution where available, and every score reason can be traced to a named rule.
- A correction or added document causes a new, explainable result; no missing fact is silently filled.
- The missing-pack demonstration shows the checklist/status improving after the gap is corrected.
- The constitution's privacy, synthetic-data, human-review, and no-auto-send principles pass the Slice 1 acceptance review.

## Open decisions carried forward

- Confirm carrier line appetite, contacts, and any carrier-specific requirements before operational use.
- Review each model provider's data terms and consent text before enabling live document processing.
- Confirm OAuth scopes and app verification requirements before implementing inbox connections.
- Finalize parser limits, local storage path, deletion behavior, and agency/legal retention policy in the technical and security plans.
