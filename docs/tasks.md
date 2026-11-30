# CoverNote & Circumstance Task Plan

**Status:** Approved by Aslam on 2026-11-29; PLAN-02 and PLAN-03 are complete. S1-01 through S1-10 and S1-12 have implementation evidence for the synthetic showcase, with S1-11 still in progress. S1-13 is blocked on the approved sandboxed security audit, and S1-14 awaits Aslam's review and written acceptance. No real-data or distribution authorization is implied.  
**Date:** 2026-11-29  
**Planning basis:** Approved PRD, constitution, clarifications, UI spec, design direction, mockups, architecture, data model, API connections, security plan, and test strategy.

## How to Use This Plan

Tasks are ordered by dependency. A task is complete only when its acceptance criteria pass and its proving test/evidence is recorded. Keep each implementation task on its own branch/PR-sized slice as directed by the build pack. Do not mark a task done because a screen or function exists if its test fails.

Paths below are expected touch points. Do not begin a task until its dependencies and any linked decision/verification gates are satisfied. Approved directions and remaining checks are recorded in `docs/decisions.md`.

## Gate 0: Finish and Approve Planning

### PLAN-01: Resolve blocking technical and data decisions

- **Depends on:** Approved architecture, data model, API connections, security plan, and test strategy.
- **Acceptance criteria:** Record decisions and rationale for the SQLite driver/migrations, test runner and evaluation runner, ID/manifest format, data-at-rest protection policy, parser/OCR package verification and file/page/resource limits, runtime structured-data validation, model-adapter first candidate, inbox metadata/body scope question, and supported Outlook account audience. Apply approved Slice 1 behavior and directions from D-021 through D-033. Mark unresolved items with an owner and state whether they block Slice 1, real-data use, or release.
- **Expected files:** `docs/decisions.md`, `docs/risks.md`; update `docs/data-model.md`, `docs/security.md`, `docs/api-connections.md`, or `docs/test-strategy.md` only where an approved decision changes them.
- **Proving check:** Review the decision/risk register against all open questions in the planning docs; no production-blocking ambiguity is silently treated as decided.

### PLAN-02: Approve the complete Slice 1 planning set

- **Depends on:** PLAN-01.
- **Status:** Complete; approved by Aslam on 2026-11-29 and recorded as D-034.
- **Acceptance criteria:** Aslam has approved the planning documents in plain language: constitution, PRD, clarifications, UI spec/design and mockups, architecture, data model, API connections, security, test strategy, tasks, risks, and decisions. Any remaining open question has an owner and explicit non-blocking status or blocks implementation.
- **Expected files:** `docs/constitution.md`, `docs/prd.md`, `docs/clarifications.md`, `docs/ui-spec.md`, `docs/DESIGN.md`, `docs/architecture.md`, `docs/data-model.md`, `docs/api-connections.md`, `docs/security.md`, `docs/test-strategy.md`, `docs/tasks.md`, `docs/risks.md`, `docs/decisions.md`.
- **Proving check:** Written approval recorded in `docs/decisions.md`; no code task begins before this gate passes.

### PLAN-03: Finalize repository handoff and contributor instructions

- **Depends on:** PLAN-02.
- **Status:** Complete as a planning-stage handoff on 2026-11-29. Runnable setup/test commands remain deferred until the selected toolchain passes compatibility checks and the app exists.
- **Acceptance criteria:** Finalize the planning-stage README draft with setup, environment/config boundaries, and test/evaluation commands only after the toolchain and app are selected. The current README describes the project as planning-stage and explicitly says no runnable app or commands exist yet. Reusable build pack remains at repository root. No real client material, secret, or unsupported carrier claim is added.
- **Expected files:** `README.md`, `AGENT-BUILD-PACK.md`, `.gitignore`, `docs/decisions.md`.
- **Proving check:** Documentation links/commands are checked against the selected toolchain; secret/sample-data scan is clean.

## Gate 1: Slice 1 Implementation Backlog

### S1-01: Establish the TypeScript Electron workspace and safe window baseline

- **Depends on:** PLAN-02 and PLAN-03; selected package/build/test tools recorded.
- **Status:** Complete on 2026-11-29. Typecheck, production build, security-options unit test, and standalone Playwright smoke pass. The smoke verifies renderer content, the restricted preload bridge, zero remaining windows, and graceful Electron exit (see `docs/decisions.md`).
- **Acceptance criteria:** App launches as a local desktop window. Renderer uses `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, the approved local content protocol, restrictive CSP, and no remote code. A narrow preload bridge is present; no general filesystem, shell, SQL, or raw IPC capability is exposed.
- **Expected files:** `package.json`, lockfile, TypeScript/build configuration, `app/main/`, `app/preload/`, `app/renderer/`, `tests/security/`.
- **Proving test:** Build/typecheck/lint pass; automated window-configuration test asserts security settings; smoke test launches and closes the app.

### S1-02: Build pure rules and evaluation result types test-first

- **Depends on:** S1-01 and approved rules/data-model decisions.
- **Status:** Complete on 2026-11-29. The pure evaluator and 13 table-driven tests cover applicability, document presence, N/A reasons, conflicts, unknowns, zero applicable checks, deterministic reasons, and no Slice 1 warning state.
- **Acceptance criteria:** Implemented TypeScript rules match `config/rules-starter.yaml`: applicability is explicit, not-applicable requires a human reason, any unresolved conflict recorded for a required field or missing required item yields Needs follow-up, and Slice 1 does not emit Ready with warning because no starter rule is advisory. Completeness is satisfied applicable checks over total applicable checks; no arbitrary deductions or model inference.
- **Expected files:** `app/rules/`, `tests/rules/`, `config/rules-starter.yaml` only if a reviewed correction is needed.
- **Proving test:** Table-driven unit tests pass for base application, conditional loss runs, property/vehicle schedule applicability, required non-empty N/A reason, fresh reason/evidence after applicability changes, denominator/numerator, missing requirement, required-field conflict, absence of a Slice 1 warning outcome, zero applicable checks, unable-to-evaluate, and deterministic explanations.

### S1-03: Add local database schema, migrations, and repositories

- **Depends on:** PLAN-01, S1-01, and S1-02 types.
- **Status:** Complete on 2026-11-29. Initial schema/migration, SQLite userData lifecycle, and repositories are implemented. TypeScript checks, all 22 unit tests, production build, and the Electron database smoke pass.
- **Gate:** O-001 native SQLite/Electron packaging spike passed on 2026-11-29 (D-036). Use the verified `better-sqlite3` 13.2.0 / Electron 45.5.0 combination; keep migration/repository tests isolated and continue to honor real-data encryption/retention gates.
- **Acceptance criteria:** Persist approved entities and relations from `data-model.md`, including immutable pack/rule versions, extracted-field provenance, evaluation/check snapshots, feedback, drafts, and timeline events. Use foreign keys and uniqueness constraints. No OAuth/API credential is stored in ordinary database fields.
- **Expected files:** `app/storage/`, `app/main/` database lifecycle, `tests/storage/`, `docs/data-model.md` if an approved implementation detail needs recording.
- **Proving test:** Migration tests cover fresh and upgraded databases; repository tests cover foreign keys, unique version numbering, approved workflow transitions, immutable historical evaluation snapshots, restart persistence, rollback, and deletion consistency in temporary isolated storage.

### S1-04: Create synthetic pack fixtures and expected-result manifests

- **Depends on:** PLAN-01, S1-02, and approved sample-data format.
- **Status:** Complete on 2026-11-29. Three fabricated source packs and versioned JSON manifests validate with Ajv 8.20.0 / JSON Schema 2020-12; fixture tests verify source labels, fact/page provenance, explicit assumptions, and exact evaluator outcomes.
- **Acceptance criteria:** Three fabricated packs exist: complete, explicitly missing requested loss runs plus applicable property schedule, and conflicting business name/payroll. Each has a hand-reviewed manifest for facts, source references, applicability assumptions, expected statuses, and check reasons. Synthetic labels exist in the fixture metadata and visible app surfaces.
- **Expected files:** `sample-data/pack-complete/`, `sample-data/pack-missing-documents/`, `sample-data/pack-conflicting-facts/`, test manifests under `tests/fixtures/` or the format approved in PLAN-01.
- **Proving test:** Fixture validation checks required files, manifest schema, synthetic labels, source/page references, absence of placeholders/real client identifiers, and correspondence between manifest rule IDs and configured rules.

### S1-05: Implement secure local document intake and classification

- **Depends on:** S1-01, S1-03, S1-04, and approved format/resource limits.
- **Status:** Complete for the synthetic showcase scope on 2026-11-30. Main-process native selection, synthetic-only confirmation, bounded managed copies, metadata persistence, classification updates, path-free preload responses, and focused service/storage tests are implemented. Assumption: bundled synthetic packs are the acceptance/demo path; arbitrary file intake is optional prototype functionality with provisional 20-file/20-MiB-per-file/100-MiB-batch limits. Electron IPC smoke for the native picker remains an unverified limitation; do not use real client files or treat these limits as production-approved.
- **Acceptance criteria:** Native file selection routes through main/preload. Accepted files are copied without modifying originals; names are safe to display; managed IDs replace arbitrary renderer paths. Classification can be corrected by the broker. Unsupported, encrypted, corrupt, oversized, or unreadable files remain visible and cannot satisfy evidence checks.
- **Expected files:** `app/main/` file handlers, `app/preload/` named file operations, `app/storage/` file/document services, `app/renderer/` upload screen, `tests/documents/`.
- **Proving test:** Hermetic tests verify source bytes unchanged, safe managed destination, duplicate-name handling, path/symlink rejection, file limits, interruption recovery, and explicit unreadable/error outcomes.

### S1-06: Add local extraction adapters with provenance

- **Depends on:** S1-05 and D-032 parser/OCR package verification plus approved file/page/resource limits.
- **Status:** Complete for the synthetic showcase on 2026-11-30, with limitations. Local CSV/PDF/DOCX/image OCR adapters produce suggestion-only text with row/page/document provenance; extraction snapshots persist by pack/document and renderer retrieval never makes them completeness evidence. OCR uses the locally packaged English model. Latest full suite: 56 unit tests plus Electron smoke pass; strict typecheck/build pass. Parser worker isolation and packaged-app asset-path verification are unproven; native-picker smoke is excluded under D-037; caps are showcase-only and not approved for real-data use.
- **Acceptance criteria:** Supported text extraction is attempted locally; OCR is used only as the approved fallback for scanned pages. Processing method, document/page source, and error state are retained. Output is a suggestion, never a confirmed fact. Slice 1 contains no model adapter and makes no provider calls.
- **Expected files:** `app/extraction/`, `app/main/` worker/process coordination, `app/storage/` extraction persistence, `tests/extraction/`, lockfile.
- **Proving test:** Synthetic parser fixtures verify deterministic fields and source locations; scanned-style fixture verifies OCR-path labeling; timeout, malformed file, and OCR failure tests assert manual-review/unreadable states and no evidence satisfaction.

### S1-07: Implement fact review, correction, and conflict history

- **Depends on:** S1-03, S1-05, and S1-06.
- **Status:** Implemented for the synthetic showcase on 2026-11-30. Broker confirm/correct/resolve actions create immutable successor pack versions with source document/page, reviewer/time, supersession lineage, and safe timeline events. Conflicts remain blocking until each field is reviewed; unreviewed suggestions stay out of confirmed Summary. The Electron smoke covers conflict resolution and all three pack walkthroughs; file-backed repository tests verify confirmed fact history across SQLite close/reopen. Dedicated keyboard/accessibility coverage remains part of final acceptance.
- **Acceptance criteria:** Renderer distinguishes suggested, confirmed, corrected, conflicting, and unavailable values. Broker can confirm, correct, or leave unresolved. Any unresolved conflict recorded for a required field blocks Ready until explicit broker resolution. Corrections retain prior candidate/source and record actor/time. Unknown values remain blank; conflicts are not silently resolved.
- **Expected files:** `app/renderer/` fact-review screen, `app/main/` application service/IPC operations, `app/storage/` repositories, `tests/facts/`, `tests/ui/`.
- **Proving test:** Service and UI tests cover source links, correction lineage, unresolved conflicts, blank unknowns, keyboard focus/order, and persisted review state after restart.

### S1-08: Implement completeness evaluations and visible evaluation results

- **Depends on:** S1-02, S1-03, S1-04, and S1-07.
- **Status:** Implemented and technically verified for the synthetic showcase on 2026-11-30. Evaluations persist exact approved rule versions, outcomes, N/A reasons, counts, blockers, and timestamps; history remains immutable and visible across successor pack versions. Evidence/fact mutations advance the pack version, while unchanged reruns do not. Per-check non-empty N/A reasons are available and are recorded with each run. Unit, typecheck, build, and Electron acceptance smoke pass. Full keyboard/focus review remains for final acceptance.
- **Acceptance criteria:** Each run writes an immutable evaluation with exact rule-version references, applicability reasons, check outcomes, numerator/denominator, status, and timestamp. Persisted evidence/fact changes create a new pack version; rerunning unchanged content creates a new evaluation linked to the current version. N/A requires a per-check, non-empty free-text reason; when applicability changes, the next evaluation requires evidence or a fresh reason. No `0/0` or misleading Ready state is shown when checks cannot be evaluated. UI lists each reason and presents the score as document completeness only.
- **Expected files:** `app/rules/`, `app/main/` evaluation service, `app/storage/` evaluation/check repositories, `app/renderer/` completeness screen and evaluation view, `tests/evaluation/`.
- **Proving test:** Unit/service tests compare every pack to its expected manifest; tests verify historical evaluations do not change after later rule versions or corrections; UI test confirms all expected/actual failures are visible pack by pack.

### S1-09: Implement summary and separate unsent drafts

- **Depends on:** S1-07 and S1-08.
- **Status:** Implemented for the synthetic showcase on 2026-11-30. Summary distinguishes reviewed facts, missing items, and unresolved conflicts. Client and carrier drafts persist separately against the active pack version, reload after SQLite restart, and have no send capability. Storage and Electron tests verify draft separation, version scoping, persistence, and unsent UI copy.
- **Acceptance criteria:** Summary separates verified facts, open items, and unresolved conflicts. Client and carrier drafts remain distinct, local, and visibly unsent. Drafting uses confirmed values/open items only; no provider call or send action occurs in the demo.
- **Expected files:** `app/renderer/` summary/communication screens, `app/main/` draft service, `app/storage/` message repository, `tests/messages/`, `tests/ui/`.
- **Proving test:** Tests assert synthetic draft content, no invented fields, no automatic send/provider request, local save/reopen, and clear recovery if save fails.

### S1-10: Implement onboarding and disconnected integration entry points

- **Depends on:** S1-01, S1-03, and S1-09.
- **Status:** Implemented and smoke-verified for the synthetic showcase on 2026-11-30. Onboarding needs no credentials; Google, Outlook, and model connections remain disconnected/disabled. Electron smoke asserts no password field and no HTTP(S) requests during the tour. Settings remain intentionally static because there are no user-configurable provider credentials in this slice.
- **Acceptance criteria:** Onboarding reflects the approved local settings and lets Aslam start the synthetic tour without entering a key or connecting an account. Google and Outlook are shown as available but disconnected; provider cards do not claim support for untested adapters.
- **Expected files:** `app/renderer/` onboarding/settings screens, `app/main/` settings loader, `app/storage/` non-secret settings only, `tests/onboarding/`.
- **Proving test:** UI/integration test completes onboarding with no credentials, asserts zero network activity and disconnected states, and verifies secrets are never requested in chat or persisted to readable settings.

### S1-11: Complete recovery states and local timeline

- **Depends on:** S1-03, S1-05 through S1-10.
- **Status:** In progress on 2026-11-30. Added a version-aware activity timeline with content-free summaries, visible failure/retry messages, and a user-confirmed two-phase synthetic-pack reset. Managed files are removed idempotently before transactional database finalization; the final deletion transaction temporarily removes immutable-history update guards to permit SQLite FK cleanup, then restores them before commit. Partial deletion remains blocked and retryable after restart. Focused fault/restart tests pass and Electron smoke verifies reset plus bundled-source reload. Database-busy/disk-full and interrupted-import recovery remain untested; arbitrary file-intake picker remains outside D-037 showcase acceptance.
- **Acceptance criteria:** Document, extraction, evaluation, storage, and draft failures have explicit next steps. Timeline is generated from recorded application and broker actions, with pack-version context, and has no manual carrier-reply entry in Slice 1. It does not leak document/message contents into diagnostics. Drafts and confirmed facts resume after app restart.
- **Expected files:** `app/main/` recovery/event services, `app/storage/` timeline/recovery persistence, `app/renderer/` loading/error/stale states, `tests/recovery/`, `tests/ui/`.
- **Proving test:** Fault-injection tests cover database busy/disk full, interrupted import, parser/OCR failure, evaluation unable-to-run, draft save failure, partial deletion/retry after restart, and recovery; no failure is rendered as success/Ready.

### S1-12: Run pack-level integration and evaluation suite

- **Depends on:** S1-04 through S1-11.
- **Status:** Report implementation and verification complete on 2026-11-30; overall slice acceptance remains dependent on S1-11 recovery completion. `npm run evaluate:packs` emits canonical JSON and HTML for all three synthetic manifests, including expected/actual statuses and counts, every check/reason, blockers, rule mismatches, provenance gaps, and an overall pass/fail. Latest report: 3/3 packs pass. `npm test` passes 56 unit tests and the Electron synthetic walkthrough; report outputs are under `artifacts/slice1-evaluation/`. Coverage percentage is not measured by the current toolchain.
- **Acceptance criteria:** All three synthetic packs traverse intake, sorting, review, evaluation, correction, and summary. The evaluation command emits canonical JSON and a readable HTML report with expected and actual pack-level results, provenance gaps, rule mismatches, and failures. CI and local commands use isolated temporary storage and no live provider/network access.
- **Expected files:** `tests/integration/`, `tests/fixtures/`, evaluation/report scripts, package scripts, and `docs/test-strategy.md` if measured commands/coverage need clarification.
- **Proving test:** Full synthetic suite passes; evaluate no-unexpected-network assertion; record coverage and attach/show the human-readable pack-level results. Failed cases block the slice.

### S1-13: Run security and dependency review

- **Depends on:** S1-01, S1-03, S1-05, S1-10, and S1-11.
- **Status:** Blocked/incomplete on 2026-11-30. `npm audit` and `npm audit --omit=dev` both report zero vulnerabilities, and Electron tests cover the restricted bridge/no external requests. The approved Cloudflare security-audit skill install failed because `git` is unavailable (`spawn git ENOENT`). Its official workflow also requires an OS-enforced, no-network, resource-limited sandbox with scratch-only writes; this VS Code environment exposes no such sandbox, so the full audit was not run. No security-audit pass is claimed; rerun S1-13 in a compliant isolated environment, including review of the deletion transaction’s trigger handling, before release.
- **Acceptance criteria:** The approved security-audit skill is installed/invoked as required; dependency scan and security checks are run. Findings are fixed or recorded with owner, mitigation, and due point. Secrets/content scans are clean. This is a gate, not a claim that the audit has already run.
- **Expected files:** `docs/decisions.md`, `docs/risks.md`, CI/security configuration, touched security implementation files if findings require fixes.
- **Proving test:** Security audit report, dependency scan output, IPC/security test results, and secret/sample-data scan are reviewed before release; no untriaged critical/high finding remains.

### S1-14: Run Aslam's Slice 1 acceptance demonstration

- **Depends on:** S1-12 and S1-13.
- **Status:** Pending Aslam. The technical synthetic walkthrough and pack report are ready, but the official security audit is blocked and Aslam’s fixture-assumption review and written acceptance have not been performed. No Slice 2 work should begin until both gates are satisfied.
- **Acceptance criteria:** Aslam completes onboarding without credentials, reviews each synthetic pack, sees evidence-linked reasons, corrects the missing pack and sees the evaluation improve, and verifies conflicts remain unresolved until human action. No real-client data, carrier portal, live OAuth/model call, or automatic sending is used. Known issues and explicit acceptance are recorded.
- **Expected files:** `docs/decisions.md`, `docs/risks.md`, evaluation report/recording using synthetic-only content, `README.md`.
- **Proving test:** Plain-language walkthrough against the PRD success measures; written pass/fail for each acceptance criterion and Aslam's approval. Do not begin Slice 2 until this passes.

## Cross-Task Rules

- Follow test-first development for behavior: add a failing focused test before the smallest implementation change, then rerun the same test.
- Keep new/changed code at or above 80% statement/branch coverage where the selected tooling can measure it; report uncovered security/decision branches explicitly.
- Keep tests hermetic. Use fakes for filesystem, clock, randomness, network, OS secure storage, and providers except in isolated local parser/storage integration tests.
- Do not use real client documents or credentials. Do not scrape carrier portals. Do not add a sending path in Slice 1.
- Update README, decision log, risk register, and test/evaluation notes with each meaningful slice. Do not commit or tag a release unless Aslam requests/approves the repository workflow and acceptance is complete.
- PLAN-02 is approved. Begin only tasks whose stated prerequisites and decision/verification gates are satisfied; do not treat planning approval as authorization for real-client use, live providers, or distribution.

## Deferred Slices

Slice 2 and Slice 3 tasks are intentionally not decomposed here. Add them through a separately approved plan/change after Slice 1 acceptance. The broad features in `AGENT-BUILD-PACK.md` Step 4/5 remain roadmap items, not implicit scope for this backlog.