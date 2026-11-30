# CoverNote & Circumstance

A local-first desktop workbench planned for an independent commercial insurance broker. It is intended to organize submission documents, present source-linked facts for human review, explain missing or conflicting items, and prepare separate unsent client/carrier drafts.

It does **not** make underwriting decisions, determine eligibility or appetite, set prices, bind coverage, submit packs to carriers, or send messages automatically.

## Project Status

The Slice 1 planning baseline and repository handoff were approved on 2026-11-29. The runnable synthetic-only Electron tour opens three bundled packs, supports source-linked fact review and conflict resolution, persists immutable evaluations, and keeps separate unsent drafts. Evidence/fact changes create successor pack versions; evaluation reruns stay on the current version. Per-check N/A reasons, a version-aware Activity view, and a confirmed/retryable synthetic-pack reset are implemented. `npm run evaluate:packs` generates canonical JSON and HTML results; the latest run reports 3/3 packs passing. The Electron smoke covers onboarding, all three packs, evaluation history, fact resolution, local drafts, activity, and reset. Optional file intake remains a prototype with provisional limits; its native picker is not part of D-037 showcase acceptance. The approved mockups are available at [the static mockup index](demo/mockups/index.html). No security audit is claimed: the approved audit skill could not be installed because Git is missing, and its full workflow requires a sandbox unavailable in this environment. Do not use this repository with real client documents.

## Demo Data and Privacy

The planned demonstration uses fabricated data only. No real client, employer, carrier-portal, or account data belongs in the mockups, sample packs, screenshots, tests, or issue reports. Google and Outlook are shown only as disconnected future connection entry points; no OAuth or live inbox access is part of the demo.

## Planning Documents

- [Feature inventory and boundaries](docs/FEATURE-INVENTORY.md) (current implementation status for agents and reviewers)
- [Project constitution](docs/constitution.md)
- [Product requirements](docs/prd.md)
- [Open clarifications and research](docs/clarifications.md)
- [UI specification](docs/ui-spec.md)
- [Design direction](docs/DESIGN.md)
- [Static mockup review notes](demo/mockups/review-notes.md)
- [Architecture plan](docs/architecture.md)
- [Data model](docs/data-model.md)
- [API connections plan](docs/api-connections.md)
- [Security plan](docs/security.md)
- [Test strategy](docs/test-strategy.md)
- [Dependency-ordered task plan](docs/tasks.md)
- [Risk register](docs/risks.md)
- [Decision log](docs/decisions.md)
- [Plain-language user guide](USER-GUIDE.md)

## Next Gate

PLAN-02 and PLAN-03 are complete. S1-01 through S1-10 and S1-12 are implemented/verified for the synthetic showcase; S1-11 is partially complete. Latest `npm test` passes 56 unit tests and the Electron smoke, `npm run typecheck` and `npm run build` pass, `npm run evaluate:packs` reports 3/3, and the dependency audit reports zero vulnerabilities. Remaining technical recovery tests include disk-full and interrupted-import scenarios. S1-13 is blocked on the approved sandboxed security audit; S1-14 requires Aslam’s fixture review and written acceptance. Parser-worker isolation, packaged OCR asset verification, native-picker IPC, and production-approved resource caps remain open. Real-data, provider, and distribution gates remain closed; see the [decision log](docs/decisions.md) and [risk register](docs/risks.md).

The Electron/Vite/TypeScript toolchain, SQLite, parser packages, and approved test runner are installed. Parser limits remain provisional showcase guardrails, and OCR worker/asset packaging must be verified before real-data use or distribution. `npm run dev`, `npm run build`, `npm run typecheck`, `npm run test:unit`, `npm run test:e2e`, and `npm test` are available. A plain-language `USER-GUIDE.md` is a final handoff deliverable and will be written against the completed app, not guessed from static mockups.