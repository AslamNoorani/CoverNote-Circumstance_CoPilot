# CoverNote & Circumstance Architecture

**Status:** Approved by Aslam on 2026-11-29 as a planning baseline; no production code is authorized by this document.  
**Date:** 2026-11-29  
**Planning basis:** Approved constitution, PRD, clarifications, UI spec, design direction, and static mockups.

## Context and Scope

CoverNote & Circumstance is a local-first desktop workbench for one broker to organize commercial submission documents, inspect extracted facts with their sources, review applicable completeness checks, and prepare unsent drafts. The first slice uses synthetic packs. It does not make underwriting decisions, set prices, submit packs, or send messages.

The approved implementation direction is Electron with TypeScript, a small native-web renderer, and a local SQLite database. Original files remain unchanged; working copies and application records live in an app-managed local workspace. External model use is off in the demo and requires an explicitly supported provider, clear disclosure, and broker consent for real-pack processing. Inbox OAuth is not part of Slice 1; future inbox access is optional and read-only.

This document defines component boundaries and trust boundaries. Exact database fields, parser/OCR libraries, provider adapters, OAuth scopes, and detailed security requirements are specified in their dedicated planning documents and remain subject to approval.

## Goals and Non-goals

### Goals

- Keep document bytes and submission records on the broker's computer by default.
- Preserve source links from each reviewed fact to its document and page when available.
- Keep checklist applicability, completeness calculation, and status decisions in plain TypeScript rules code, separate from model output.
- Make corrections, rule changes, and communication drafts explicit, human-controlled, and traceable.
- Isolate operating-system and filesystem access from the renderer behind a narrow, validated preload API.
- Make failures recoverable without silently changing verified facts or reporting an incomplete evaluation as ready.

### Non-goals for Slice 1

- Live Gmail or Outlook OAuth, inbox reading, or email sending.
- Carrier portal access, portal scraping, automated submission, or underwriting decisions.
- Cloud database, hosted processing service, multi-user synchronization, or agency-management migration.
- Automatic activation of carrier-feedback rules or model-confirmed facts.

## The Actual Design

### Component boundaries

- **Electron main process:** Creates and owns the application window; handles native file selection, app-managed workspace operations, database lifecycle, OS secure storage access, and validated IPC handlers. It does not make underwriting decisions.
- **Preload bridge:** Exposes a small set of named, typed operations through `contextBridge`. Each operation validates its input and returns only the data the renderer needs. It exposes no general filesystem, shell, database, or Node.js access.
- **Renderer:** Presents the approved workflow and collects broker actions. It treats extracted values as suggestions until confirmed and never receives API keys or direct filesystem/database handles.
- **Application services:** Coordinate submission lifecycle, document processing, field review, summaries, and timeline events. Services return explicit outcomes, including unreadable-document and evaluation-error states.
- **Rules module:** Pure TypeScript logic determines applicability, satisfied checks, completeness fraction, and status from broker-confirmed facts and approved rules. It does not call a model or infer a missing fact.
- **Extraction adapters:** Read supported local files using the selected parser. PDF text extraction is attempted first; OCR is a fallback for scanned pages. A future, consented model adapter may assist with messy-layout extraction and draft a summary from verified fields. It cannot confirm facts or alter rules.
- **Storage adapters:** Persist structured records in local SQLite and manage copied document bytes in the app-owned workspace. Database rows refer to managed document IDs, not arbitrary paths supplied by the renderer.
- **External adapters:** Model providers and, in a later slice, Google/Microsoft inbox providers sit behind explicit interfaces. Provider-specific authentication, scopes, data handling, and failure behavior are documented in `api-connections.md` before those connections are implemented.

### Data flow

```mermaid
flowchart TD
  Broker[Broker] --> UI[Renderer UI]
  UI --> Bridge[Preload: named validated API]
  Bridge --> IPC[Main process IPC handlers]
  IPC --> App[Application services]
  App --> Files[App-managed document workspace]
  App --> DB[(Local SQLite)]
  App --> Extract[Extraction adapters]
  Extract --> Parse[PDF and office parsers]
  Extract --> OCR[OCR fallback for scanned pages]
  Extract -. Optional, disclosed, consented .-> Model[Supported model adapter]
  Extract --> Review[Suggested fields with source references]
  Review --> UI
  UI --> Confirm[Broker confirms or corrects facts]
  Confirm --> App
  App --> Rules[Pure TypeScript completeness rules]
  Rules --> Result[Checks, fraction, status, reasons]
  Result --> DB
  Result --> UI
  App --> Drafts[Unsent client/carrier drafts]
  Drafts --> DB
  Drafts --> UI
```

### Submission processing sequence

1. The renderer requests file selection through a named preload operation; the main process opens the native picker.
2. The main process validates selected file type and configured limits, copies accepted files into the app-managed workspace without modifying originals, and records their metadata.
3. An extraction service attempts supported text extraction. Scanned pages may use the approved OCR fallback. Processing method and failures are recorded per document.
4. Extracted values are stored as unconfirmed suggestions with source document/page references. Unreadable or unsupported documents remain visible but are not treated as evidence.
5. The broker confirms, edits, or leaves each value unresolved. Corrections retain their provenance and generate timeline events.
6. The rules module evaluates only approved rules and broker-confirmed facts. It returns applicable checks, evidence/reasons, the completeness fraction, and the agreed status.
7. A summary is drafted from verified facts and open items. It remains a draft for broker review; the app does not send it.

### State and persistence

SQLite stores structured records and links to files in the managed workspace. File copies and database changes should be coordinated so a failed import cannot create a record that falsely implies a complete document was stored. Long-running parsing/OCR work reports progress and can be marked failed or interrupted without counting as reviewed evidence. Drafts and confirmed facts must be recoverable after restart. Detailed transaction, migration, backup, deletion, and retention behavior is deferred to `data-model.md` and `security.md`.

## Security and Privacy Boundaries

- Create a sandboxed renderer with `contextIsolation: true` and `nodeIntegration: false`; expose only named preload operations.
- Validate IPC payloads, sender/frame origin, and authorization in the main process. Do not accept renderer-provided arbitrary paths or unrestricted SQL.
- Restrict navigation and new-window creation to an explicit allowlist. Apply a restrictive Content Security Policy.
- Store API keys and OAuth tokens only through OS secure storage; never place them in SQLite, renderer state, local storage, readable configuration, logs, or the repository.
- Do not log document contents, extracted personal information, secrets, or OAuth tokens. Logs should use event IDs and non-sensitive operational details.
- Keep model and inbox network calls disabled in the synthetic demo. For real data, disclose the exact data flow and obtain consent before sending document content to a selected provider.
- Keep inbox scopes read-only if inbox access is implemented later. Do not embed OAuth login pages in the application web view; use the system browser with PKCE as specified in `api-connections.md`.
- Apply Electron security guidance, current supported releases, code-signing and fuse decisions in the dedicated security plan before release.

## Alternatives Considered

- **Hosted database or cloud-first processing:** Rejected for version 1 because the approved requirement is local-first handling of client files and no hosted database.
- **Rules implemented through model prompts:** Rejected because completeness and status must be deterministic, auditable, testable TypeScript logic; a model cannot decide applicability or readiness.
- **Direct Node.js access from the renderer:** Rejected because it expands the renderer's authority and weakens the filesystem and secret-storage boundary.
- **Automatic email sending or carrier portal automation:** Rejected because human review and sending are mandatory, and portal scraping is prohibited.
- **A web-only application:** Rejected because the approved product is a local desktop app requiring native file access and local storage.

## Trade-offs

- A local database and app-managed file workspace reduce hosted exposure and work offline, but backup, migration, corruption recovery, and device-loss behavior need deliberate design.
- Separating main, preload, renderer, services, rules, extraction, and storage adds interfaces, but makes security boundaries and tests easier to inspect.
- PDF extraction followed by OCR keeps simple documents local and avoids unnecessary model calls, but scanned or complex layouts may need slower processing or manual review.
- Deferring inbox OAuth and automatic sending limits Slice 1 convenience, while avoiding account-consent, token-lifecycle, and accidental-send risk in the synthetic demo.
- Interpretable rules may require more human configuration than an opaque model score, but make every completeness result explainable and reproducible.

## Open Questions

1. Verify the approved parser/OCR direction against licensing, file-size/page-count needs, offline asset packaging, and the selected Windows/Electron release; record evidence before implementation.
2. Verify the approved SQLite driver and SQL migration approach against the selected Electron/Windows release before database implementation.
3. What file-size and page-count limits, temporary-file cleanup, and interrupted-import recovery policy should Slice 1 enforce? Set these in the security and test plans.
4. Which model providers and model capabilities will be explicitly tested and supported? No generic compatibility claim should be made until adapters pass tests.
5. What retention and backup obligations apply to Aslam's brokerage and Ontario records? The retryable deletion procedure is defined in `security.md` and `data-model.md`; do not invent a retention period or claim secure erasure from OS backups.
6. What packaging and update channel will be used for the first local demo, and what code-signing credentials are available? Confirm before release planning.

## Testing Strategy

- **Rules unit tests:** Cover applicability, confirmed/missing/conflicting facts, human-entered not-applicable reasons, denominator calculation, status rules, and deterministic explanations.
- **Extraction adapter tests:** Use synthetic fixtures for each supported file type; assert source references and explicit unreadable/error outcomes. No real client documents or network calls.
- **Storage tests:** Use isolated temporary app-data locations to verify document/record consistency, interrupted imports, draft recovery, deletion behavior, and migrations.
- **IPC/security tests:** Reject malformed payloads, unauthorized senders, path traversal attempts, disallowed navigation, and requests outside the named preload API.
- **Synthetic-pack integration tests:** Run the complete, missing-items, and conflicting-facts packs through ingestion, review, rule evaluation, correction, and summary generation.
- **Visible evaluation:** The pack-evaluation command emits canonical JSON and a human-readable HTML report with pack-by-pack expected results and failures. Do not hide failed fields or aggregate away a wrong result.
- **Manual acceptance:** Aslam completes the synthetic missing-pack correction demonstration and confirms the explained result improves. This acceptance happens before moving beyond Slice 1.

The detailed cases, test data, coverage expectations, and evaluation-report behavior belong in `test-strategy.md`; this architecture commits only to the boundaries and observable outcomes.

## Rollout

1. Approve this architecture and the remaining planning documents before production code begins.
2. Build Slice 1 behind the approved local-only boundaries, using synthetic data and no live OAuth or model calls in the demo.
3. Run unit, integration, IPC/security, and synthetic evaluation tests. Review failures rather than relaxing expected outcomes to fit the implementation.
4. Demonstrate the complete/missing/conflicting synthetic packs and the correction loop to Aslam. Do not start Slice 2 until Slice 1 acceptance is explicit.
5. Before distributing a build, complete the security review, choose the packaging/signing path, document limitations, and confirm the user's retention and data-processing decisions.

No production code should be written until this architecture and the complete planning set have been approved in plain language.