# Feature Inventory and Boundaries

**As of:** 2026-11-30  
**Purpose:** Single current-state reference for coding agents and reviewers. This describes the implemented synthetic showcase, not the broader product roadmap.  
**Scope:** Slice 1 Electron app in this repository. Synthetic fixtures only.

## Status Vocabulary

- **Verified:** Implemented and covered by the latest passing automated checks named below.
- **Implemented, limited:** Present and usable for the synthetic showcase, but a stated path or acceptance condition is unverified.
- **Not implemented:** No usable application workflow exists; roadmap or schema presence does not imply implementation.
- **Blocked:** Must not be treated as accepted or released until the named external gate is met.

When this inventory conflicts with an older planning/mockup statement, use the code and latest verification record, then update this file and the task/decision records together. Do not treat **implemented** as authorization for real data or distribution.

## Verified Showcase Features

| Area | Current behavior | Status and evidence |
|---|---|---|
| Startup and workspace | Sandboxed Electron window, restricted named preload bridge, local app content, onboarding without an account/key. | **Verified.** `npm test` includes Electron smoke; `npm run typecheck` and `npm run build` pass. |
| Synthetic packs | Three bundled fabricated packs: Copper Kettle Fabrication (complete), Fern & Finch Workshop (missing requested evidence), and Mosaic Industrial Arts (conflicting facts). | **Verified.** `npm run evaluate:packs` reports 3/3 expected outcomes. |
| Bundled document review | Shows curated source excerpts and document type; bundled fixture documents are synthetic and read-only. | **Verified** in Electron smoke for all three packs. |
| Fact review | Broker can confirm, correct, or resolve seeded fact suggestions/conflicts. Review records preserve source document/page, reviewer/time, and supersession lineage. Unreviewed suggestions are not displayed as confirmed. | **Verified for bundled synthetic facts.** Electron smoke covers conflict review; file-backed repository test covers confirmed fact persistence after SQLite reopen. |
| Pack versioning | Evidence/fact changes create immutable successor pack versions and copy current document associations, extraction snapshots, and fact history. Rerunning unchanged content creates another evaluation on the same pack version. | **Verified** by storage tests and Electron smoke. |
| Completeness | Deterministic starter rules for completed application, requested loss runs, property schedule, and commercial-auto vehicle schedule. Per-check N/A requires a non-empty reason. Missing required evidence or unresolved required-field conflict blocks Ready. | **Verified** by rule/service tests, pack report, and Electron smoke. This is document completeness only, not underwriting or carrier appetite. |
| Evaluation history | Persists exact rule-version IDs, outcomes, reasons, N/A reasons, counts, blockers, actor, and timestamp. Old evaluations remain associated with their original pack versions. | **Verified** by storage/service tests and Electron smoke. |
| Summary and drafts | Summary separates confirmed facts, missing items, and unresolved conflicts. Client and carrier drafts are separate, unsent, persisted by pack version, and reload after SQLite restart. | **Verified** by Electron smoke and file-backed repository tests. No send method exists. |
| Activity | Chronological, pack-version-aware activity summaries for broker actions and saved evaluations. The UI omits source text and draft bodies. | **Verified** by repository tests and Electron smoke. |
| Synthetic pack reset | User-confirmed reset removes managed copies before database records; failure blocks the pack and permits retry. Bundled fixture files are retained and can be reloaded. | **Verified** for successful reset and service/repository failure/retry cases. Disk-full and broader interrupted-import recovery remain open. |
| Pack evaluation report | `npm run evaluate:packs` creates `artifacts/slice1-evaluation/pack-evaluation.json` and `.html`, checking expected/actual status, counts, check reasons, blockers, rule mismatches, and source provenance. | **Verified.** Latest run: 3/3 pass. |
| Disconnected integrations | Google, Outlook, and model-provider entry points are visibly disconnected/disabled. No credentials are requested. | **Verified** by Electron smoke; test also asserts zero HTTP(S) requests in the tour. |

## Intake and Extraction

| Capability | Current behavior | Status and limits |
|---|---|---|
| Native file picker | Main-process picker asks for synthetic files and copies selections into app-managed storage with opaque IDs and bounded sizes. | **Implemented, limited.** Native picker/IPC path is not covered by the D-037 showcase smoke and is not required for bundled-pack demo acceptance. Do not use real files. |
| Intake formats | Intake signature checks PDF, DOCX, XLSX, CSV, JPG/JPEG, and PNG. | **Implemented, limited.** File selection/signature recognition does not mean every format can be extracted. |
| Local extraction | CSV rows, selectable/scanned PDF pages, raw DOCX text, and JPG/JPEG/PNG OCR produce suggestion-only text with row/page/document provenance. Tesseract English data is local. | **Implemented and unit-tested** for synthetic fixtures, including OCR. Extraction output does not create confirmed facts. |
| XLSX extraction | XLSX may be selected/copied by intake, but `createLocalExtractor` does not currently implement XLSX parsing; it returns unsupported/manual-review behavior. | **Not implemented.** Do not describe XLSX extraction as available. |
| Processing resource limits | Showcase defaults: 20 MiB/file, 100 PDF pages, 10,000 CSV rows, 1,000,000 extracted text characters, 10 million raster pixels, 30 seconds; intake defaults: 20 files, 20 MiB/file, 100 MiB/batch. | **Provisional only.** Not measured or approved for real-data/production use. |
| Parser isolation and packaged assets | Parsers/OCR currently run through the local extraction service; packaged-app worker/asset paths and process isolation are not proven. | **Open gate.** No real-data use or distribution. |

## Not Implemented

- Editing, creating, approving, retiring, or assigning rules through the UI. Current starter rule versions are seeded demo data.
- Manual carrier feedback/reply entry or carrier-specific rule management.
- Google/Outlook OAuth, inbox sync/search, model-provider calls, or account/token storage.
- Sending email, carrier submission, binding, quoting, appetite/eligibility decisions, pricing, or underwriting recommendations.
- Persistent settings/profile management beyond the fixed disconnected demo entry points.
- Production-grade recovery for database-busy/disk-full conditions and interrupted file imports.
- A visible workflow-status editor/queue, multi-user access, or team collaboration.
- A claim that local SQLite/files are encrypted at rest; deletion from the app cannot promise removal from OS backups.

## Hard Boundaries and Open Gates

- **Synthetic-only:** Never use client, employer, carrier, or account data in this repository, demo, fixtures, or reports.
- **Security audit:** The approved Cloudflare security-audit skill could not be installed because Git is missing. Its official workflow requires an OS-enforced, no-network, resource-limited sandbox with scratch-only writes; this environment does not provide one. No full audit pass is claimed. The pack-reset transaction’s temporary trigger removal/restoration is specifically recorded for audit review.
- **Aslam acceptance:** Fixture assumptions/risk and final pass/fail approval still require Aslam. S1-14 is pending. Do not begin Slice 2 before acceptance.
- **Real-data use:** Blocked pending encryption-at-rest, retention, backup/deletion, and applicable agency/regulatory decisions.
- **Distribution:** Blocked pending security review, packaged parser/OCR verification, signing/update ownership, and release review.
- **Coverage:** Automated production-code coverage percentage is not measured.

## Latest Verification Record

- `npm test`: 56 unit tests pass; Electron smoke passes.
- `npm run typecheck`: both Node/main and renderer TypeScript projects pass.
- `npm run build`: Electron main, preload, and renderer production bundles pass.
- `npm run evaluate:packs`: 3/3 synthetic packs pass; JSON and HTML report generated.
- `npm audit`: zero vulnerabilities.
- `npm audit --omit=dev`: zero vulnerabilities.
- Key-pattern scan over app, scripts, tests, and synthetic data: no matches.

Commands may need the Node installation directory on `PATH` in this Windows workspace: `C:\Program Files\nodejs`.

## Agent Handoff Rules

1. Read this inventory, `docs/tasks.md`, and `docs/decisions.md` before extending Slice 1.
2. Preserve synthetic-only scope, immutable history, exact rule-version linkage, and no-network/no-send behavior.
3. Do not infer support from mockups, file-picker filters, dependencies, schemas, or roadmap plans; confirm an implemented path and test.
4. After changing behavior, rerun the narrow relevant test, then `npm test`, `npm run typecheck`, `npm run build`, and `npm run evaluate:packs` as appropriate; update this inventory and the task/decision records with actual results.
5. Keep S1-13 and S1-14 blocked until their required sandboxed audit and Aslam approval are recorded. Never use real client data or claim production readiness.
