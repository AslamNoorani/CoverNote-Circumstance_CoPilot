# CoverNote & Circumstance Test Strategy

**Status:** Approved by Aslam on 2026-11-29; unit, storage, security-options, manifest, and Electron smoke tests are implemented. The full Slice 1 integration/evaluation suite is still pending.  
**Date:** 2026-11-29  
**Planning basis:** Approved PRD, constitution, clarifications, architecture, data model, and security plan.

## Purpose

This plan defines how Slice 1 will prove that the local app organizes documents, preserves evidence, calculates completeness consistently, and helps a broker correct a synthetic pack without inventing facts or sending data externally. It separates deterministic unit tests from file/parser integration tests, UI/evaluation checks, and Aslam's plain-language acceptance demonstration.

All tests and fixtures use fabricated businesses, documents, addresses, identifiers, and carrier responses. No employer documents, real client records, real inboxes, provider credentials, network calls, or production OAuth accounts may be used in CI or screenshots.

## Test Principles

- Assert observable behavior and explainable outcomes, not implementation details alone.
- Keep unit tests fast and hermetic. Use injected clocks, deterministic IDs, temporary isolated storage, parser fixtures, and fake provider adapters; tests must not depend on network, real user files, or a live clock.
- Test the rules module as pure TypeScript with table-driven cases and property/invariant checks where useful.
- Keep synthetic expected results hand-reviewed and version-controlled. Never modify expected results merely to make a failing implementation pass.
- Test errors and recovery paths alongside happy paths. A failed parse, model call, database write, or token refresh must never masquerade as success or Ready.
- Keep provider/OAuth integrations disabled in the demo. Provider contracts can be tested using fake responses and synthetic content only.
- Target at least 80% statement/branch coverage for new or changed production code where measurable, while prioritizing meaningful behavioral coverage. Coverage does not replace acceptance tests or security review.

## Test Layers

### 1. Pure unit tests

Run with no Electron window, filesystem fixture outside an isolated temporary directory, network, or provider credential.

- **Completeness rules:** Base application check; carrier/line scope; prior-history and market-request conditions for loss runs; property and vehicle schedule applicability; required non-empty free-text N/A reasons; applicability changes requiring fresh evidence/reason; applicable denominator; satisfied numerator; required-field conflicts blocking Ready until broker resolution; missing-required-item status; zero applicable checks and unable-to-evaluate state; deterministic explanations. Slice 1 has no advisory starter rules and must not emit Ready with warning.
- **Operational status and queue:** Keep `draft`, `in_review`, and `closed` separate from completeness status; test approved transitions/reopening, queue display, and optional effective-date sorting without a next-action sort.
- **Extraction scope:** Test local text parsing/OCR only in Slice 1; no model adapter or provider call is present. Extracted values remain suggestions until broker confirmation.
- **Rule versioning:** Only approved versions affect results; a proposed/rejected/retired version does not; a later approved version does not rewrite an earlier evaluation.
- **Fact review:** Suggested values are not confirmed; a human confirmation/correction records actor/time; unavailable facts stay null/blank; multiple source candidates remain visible; a required-field conflict blocks Ready until explicit broker resolution; a correction links to the superseded value rather than erasing it.
- **Summary composition:** Use only broker-confirmed values and explicit open items; distinguish conflicting and missing facts; never fabricate unknown fields or imply underwriting/coverage approval.
- **Retry and provider error classification:** Retry only approved transient classes within configured attempt/time budgets; do not retry cancellation, invalid credentials, consent denial, quota/billing errors, malformed requests, or schema-invalid output.
- **Data validation:** Reject malformed JSON values, unsupported rule scopes, invalid page numbers, impossible counts, empty N/A reasons, and invalid state transitions.

### 2. Component and service tests

Use injected fakes for repositories, parsers, clock, ID generation, secure storage, and provider clients.

- **Document intake service:** Supported type is detected/validated; source bytes remain unchanged; managed copy and metadata are linked; a failed copy cannot leave a valid-looking complete record; duplicate names do not collide; unreadable, encrypted, corrupt, unsupported, oversized, and interrupted imports remain explicitly unresolved.
- **Extraction orchestration:** PDF text path is recorded when used; OCR fallback is recorded only when invoked; source document/page is retained when available; timeout and parser errors become explicit statuses; no parser output automatically becomes a confirmed fact.
- **Completeness service:** Each run creates an immutable evaluation/check snapshot with exact rule-version references, reasons, counts, trigger, and time. Persisted evidence/fact changes create a new pack version; evaluation reruns without content changes create a new evaluation on the current version. Prior results remain available and unchanged.
- **N/A and applicability:** A non-empty broker reason is stored/displayed for N/A; if a fact change makes the check applicable, a later evaluation cannot reuse the old N/A reason as evidence.
- **Storage services:** Foreign-key and uniqueness rules hold; versions increment within a submission; an interrupted transaction is recoverable; draft and confirmed facts survive restart; two-phase deletion handles partial file/database failure, remains blocked after restart, and succeeds only after an explicit retry completes both stores.
- **Connection services:** Demo reports disconnected and makes zero provider calls; credential save fails closed if encryption is unavailable; token/key values never enter returned UI objects or sanitized log records; disconnect removes local secrets and sync state.

### 3. Electron IPC and security tests

Run with a test Electron build or focused main/preload harness and controlled fixtures.

- BrowserWindow configuration enforces `contextIsolation`, `nodeIntegration: false`, `sandbox: true`, restrictive CSP, and the approved local content protocol.
- Only named preload capabilities are exposed; renderer cannot access raw IPC, Node globals, shell, SQL, arbitrary file paths, or OS secure-storage APIs.
- Reject IPC from an unexpected sender/frame, malformed/oversized payloads, unapproved operation names, path traversal, symlink/junction escapes, and disallowed URL/navigation/window requests.
- Verify external links are limited to fixed provider/OAuth origins and open in the system browser; user-controlled URLs cannot reach `shell.openExternal`.
- Scan built artifacts/configs/test output for API keys, OAuth tokens, client secrets, authorization codes, PKCE verifier values, and real client data.
- Verify secure-storage unavailable/error behavior never falls back to plaintext and that secrets do not appear in UI serialization, database plaintext columns, development logs, crash reports, or exports. Verify packaged Slice 1 creates no persistent diagnostic logs or support export.
- Verify error messages are actionable but do not disclose secrets, local absolute paths, document contents, or unnecessary personal information.

### 4. Parser and storage integration tests

Use fabricated files under the planned `sample-data/` tree and a temporary app-data root created for each test run. Keep test fixtures small and sanitized.

- Supported PDF, DOCX, XLSX, CSV, JPG, and PNG cases cover expected format handling and provenance.
- Include a text PDF, a scanned-style PDF, a deliberately unreadable/corrupt/encrypted example where safely generated, and office files with representative synthetic values.
- Assert source hash/bytes are unchanged by intake; only app-managed copies are written; each extracted value cites its source document and page when available.
- Test file size/page limits, malicious-looking names, Unicode names, duplicate names, parser timeout, OCR failure, disk full, and app restart during import.
- Confirm unsupported/unreadable content remains attachable for manual review but never satisfies a check.

### 5. Synthetic pack end-to-end tests

Each pack is evaluated against a reviewed manifest containing expected facts, evidence references, applicability decisions, conflicts, and statuses. The manifest must state all risk/exposure assumptions that determine conditional checks; do not infer them from the pack filename.

| Pack | Required test behavior | Expected result family |
|---|---|---|
| `pack-complete` | Broker-confirmed application and all applicable requested evidence are present; every fact links to evidence or is explicitly broker-confirmed | All required checks pass; no missing required item or unresolved conflict on a required field; Ready. Slice 1 has no advisory checks. |
| `pack-missing-documents` | The manifest explicitly establishes prior insurance/claims history and a market request for loss runs, plus property schedule applicability; those documents are absent | Missing checks and reasons are listed; status is Needs follow-up; no numeric point deduction is invented |
| `pack-conflicting-facts` | Business name and payroll have conflicting source values | Both source candidates remain visible; any unresolved conflict recorded for a required field yields Needs follow-up; the broker must resolve it explicitly. |

For every pack:

1. Import and sort documents, including a manual type correction.
2. Review suggested fields and their source references.
3. Confirm or correct facts through a human action.
4. Evaluate completeness and compare every result to the expected manifest.
5. Save/reopen the submission and verify provenance, versions, and status persist.
6. Confirm there is no network request, live model call, OAuth operation, automatic send, or carrier portal access.

The missing-pack correction demonstration is a required acceptance scenario: Aslam adds/corrects the explicitly missing evidence, reruns evaluation, sees the exact changed checks and reasons, and confirms the result improves. The expected before/after fraction is derived from the approved fixture manifest at implementation time; do not hard-code an assumed score in this plan.

### 6. UI and evaluation-page checks

- Every relevant sample screen visibly says `Synthetic demo data`.
- Confirmed, suggested, corrected, conflicting, missing, not-applicable, and unable-to-evaluate states are distinguishable without relying on color alone.
- Slice 1 never displays Ready with warning; zero applicable checks and evaluation failures display Unable to evaluate with an actionable explanation.
- Operational status remains distinct from completeness; the timeline shows generated events and has no manual carrier-reply entry in Slice 1.
- Each displayed source link opens the correct managed document/page or presents a clear unavailable-source state.
- The JSON/HTML evaluation report presents expected versus actual results pack by pack, including field-level failures, mismatched rule keys, missing evidence citations, and unexpected network activity. Failed cases remain visible; no aggregate score may hide them.
- Static mockups already passed browser overflow checks at 1366px, 640px, and 390px. Repeat visual/reflow checks against the implemented app, including loading, stale, error, and keyboard-focus states; mockup checks do not prove interactive behavior.
- Keyboard and accessibility checks cover logical focus order, visible focus, labels, text zoom, narrow-window behavior, and no shortcut that silently confirms a fact, approves a rule, or sends a message.

### 7. Manual acceptance with Aslam

Before Slice 1 is considered complete, demonstrate on the local app using synthetic data only:

- Onboarding completes without a key or account connection; Google and Outlook remain clearly disconnected.
- The complete, missing, and conflicting packs each show the reviewed expected outcome and source/reason details.
- Aslam can correct or add evidence to the missing pack, rerun evaluation, and explain why the result changed.
- Unreadable evidence is not counted; conflicting values are not silently resolved; unknown fields remain blank.
- Drafts remain unsent; no carrier decision, quote, coverage approval, or appetite score is implied.
- Restart/recovery and deletion/export behavior match the approved data/security plans.

Record the date, build identifier, pack manifest version, pass/fail for each acceptance item, known issues, and Aslam's approval in the decision log. A failure blocks progression to Slice 2 until fixed or explicitly scoped out through an approved change.

## Synthetic Fixtures and Expected-Result Manifests

The approved PRD's three packs are present under `sample-data/`, with hand-reviewed JSON Schema 2020-12 manifests validated by Ajv 8.20.0 and deterministic source excerpts. They are curated synthetic text, not parser fixtures or evidence that arbitrary-file intake works.

For each pack, commit:

- fabricated source documents and a clear synthetic label;
- a hand-reviewed expected-result manifest keyed by stable field/rule IDs;
- expected extraction/source location where deterministic, and an allowed result range or manual-review expectation where parser behavior varies;
- explicit applicability facts and source evidence for conditional rules;
- expected evaluation status, counts, and each reason;
- a note identifying intentionally unreadable or conflicting content.

Do not use private or employer documents as templates unless recreated from scratch with fabricated content. Ensure sample metadata, embedded document properties, screenshots, and generated outputs contain no real personal/client identifiers.

## Execution and Reporting

- **Pull request/local checks:** strict TypeScript checks, unit tests, manifest/schema validation, and the Electron synthetic-tour smoke pass. Formatting, linting, and production-code coverage gates are not yet configured or measured.
- **Integration/evaluation checks:** run synthetic-pack tests in an isolated temporary workspace; no real network, inbox, provider key, or persistent user directory.
- **Security checks:** dependency scan and security-audit skill before release and after changes to secrets, IPC, or storage. The audit has not yet been run; report the real outcome when performed.
- **Visible results:** `evaluate:packs` and its human-readable HTML report are not implemented. Current fixture tests compare expected and actual pack outcomes in Vitest output only.
- **Failure policy:** no swallowed exceptions, skipped fixture, or conditional test can be reported as a pass. Quarantined/flaky tests are visible, assigned an owner, and fixed before release.

## Open Decisions Before Test Implementation

1. What line/branch coverage measurement is available and appropriate for main, preload, renderer, and pure rules code? Target at least 80% for changed code, but do not use coverage as a substitute for meaningful tests.
2. Which deterministic parser fixtures can assert exact extraction, and which outputs should be asserted as source/provenance or human-review states rather than brittle exact text?
3. Which database encryption/backup policy and parser resource limits must be settled before real-data or parser tests can be finalized?
4. What is the approved first-time-broker persona/task for usability acceptance beyond Aslam's solo workflow?

Latest verified checks cover rules, storage, security options, manifests, bounded intake, local extraction/OCR, fact review, N/A evaluation, immutable evaluation history, pack versioning, draft persistence, Activity, and retryable deletion. On 2026-11-30, `npm test` passed 56 unit tests and the Electron synthetic-tour smoke; strict typecheck and production build passed. `npm run evaluate:packs` emitted JSON/HTML with 3/3 packs passing and no rule/provenance mismatches. `npm audit` and `npm audit --omit=dev` each reported zero vulnerabilities; a key-pattern scan found no matches. File-backed repository tests verify confirmed facts, drafts, and failed-deletion state across SQLite close/reopen. The Electron smoke covers onboarding with zero HTTP(S) requests, all three packs, saved evaluation/version behavior, conflicts, draft save/reopen within a process, Activity, and a successful confirmed reset. A second full Electron process launch timed out; storage-layer restart tests remain the verified persistence evidence. The native picker is excluded by D-037. Disk-full/interrupted-import recovery, packaged-app worker paths/isolation, production-code coverage, the approved sandboxed security audit, fixture-assumption review, and Aslam’s final acceptance remain open. The reset transaction temporarily removes immutable-history triggers only within one SQLite transaction to permit FK cleanup, then restores them before commit; this deserves explicit review in S1-13.