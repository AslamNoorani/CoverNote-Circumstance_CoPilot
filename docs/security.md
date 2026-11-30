# CoverNote & Circumstance Security Plan

**Status:** Slice 1 built and verified on synthetic data, November 30, 2026. This document records the security requirements and the Slice 1 implementation status, not only a plan.  
**Date:** 2026-11-29, refreshed November 30, 2026  
**Basis:** Approved constitution, PRD, clarifications, architecture, data model, and API connections, plus the Slice 1 code in `app/`.

## Purpose and Scope

This document records the security requirements for the local-first Electron application and its future optional provider connections, and it states what Slice 1 actually implements. Slice 1 uses synthetic data only; it has no live model calls, OAuth, inbox access, or message sending. A local demo is not evidence that real client data is ready for production.

Controls below are marked as implemented, partial, or planned, with the file that implements them where one exists. A security audit is still required before release and after changes to secrets, IPC, or storage. Findings must be fixed or explicitly recorded before release. No security audit is claimed in this repo. The audit is blocked, S1-13, and owner acceptance is pending, S1-14.

## Slice 1 implementation status, November 30, 2026

Verified locally on November 30, 2026, from the code in this repo and a local build. Typecheck and build pass, 56 unit tests pass, and the synthetic pack evaluation reports 3 of 3 packs passing.

| Control | Slice 1 status | Where it lives |
| --- | --- | --- |
| Renderer isolation, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` | Implemented | `app/main/window-options.ts` |
| Named preload methods only, through `contextBridge`, no raw `ipcRenderer`, `require`, filesystem, or database access in the renderer | Implemented | `app/preload/index.ts` |
| Restrictive Content Security Policy, `default-src 'self'`, no remote code, no `object-src` | Implemented | `app/main/index.ts`, `electron.vite.config.ts` |
| Local SQLite only, no network calls in the demo, Google and Outlook shown as disconnected | Implemented | `app/storage/database.ts`, renderer Settings screen |
| Synthetic data only, no real client documents in code, tests, mockups, or screenshots | Implemented | `sample-data/`, `docs/assets/` |
| Secrets in OS secure storage, `safeStorage` | Not implemented, and not needed in Slice 1, because Slice 1 holds no API keys or OAuth tokens. This is a requirement for Slice 2, when a broker-supplied key is added. Do not claim it is implemented today. | Planned, see Secrets section below |
| Database and document files encrypted at rest | Not implemented. SQLite and document copies are not claimed to be encrypted at rest. See the encryption decision below. | Open decision, see below |
| Security audit with the approved audit skill | Blocked, S1-13. The audit skill could not be installed on the review machine, and its full workflow requires a sandbox. No audit is claimed. | Blocked |
| Owner acceptance | Pending Aslam acceptance, S1-14. | Pending |

## Security Objectives

- Keep client documents and structured submission data on the broker's computer by default.
- Minimize data sent to model or inbox providers, require explicit consent, and keep provider access optional.
- Prevent renderer content or imported documents from gaining unrestricted filesystem, shell, database, or credential access.
- Preserve integrity and provenance for original files, extracted suggestions, broker corrections, rules, and evaluation history.
- Fail closed when secure storage, authentication, validation, or extraction is unavailable; never silently convert a failure into a complete/ready result.
- Make deletion, backup limitations, provider access, and operational failures understandable to the broker.

## Data Classification

| Data | Classification | Handling |
|---|---|---|
| Client documents, source pages, extracted values, client/business names | Sensitive client information | Local app-managed workspace by default; least-privilege file access; never included in diagnostic logs, tests, screenshots, or demos unless synthetic |
| Broker corrections, carrier feedback, summaries, drafts, timelines | Sensitive business records | Local SQLite only by default; restrict diagnostic logging; delete with the submission when deletion is confirmed |
| Model API keys, OAuth access/refresh tokens, PKCE verifier | Secrets | Main process only; encrypt at rest using OS secure storage; memory only as needed; never log, export, or commit |
| Carrier starter records, rules, synthetic sample packs | Non-secret configuration/demo data | Clearly mark unverified carrier examples and synthetic samples; no real client or employer documents |
| Operational diagnostics | Potentially sensitive metadata | Minimize and sanitize; use correlation IDs and error categories, not document names, body text, keys, or tokens |

## Threat Model

### Protected assets

- Original files and app-managed working copies.
- Client identities, extracted fields, correction history, rule/evaluation versions, message drafts, and carrier feedback.
- Model API keys, OAuth tokens, OAuth callback state, and provider account identifiers.
- Integrity of completeness results and the audit trail that explains them.

### Trust boundaries

1. **Renderer to preload/IPC:** The renderer is not trusted with Node.js, arbitrary filesystem paths, shell commands, SQL, or secrets. Every request is narrowly named, validated, and authorized in the main process.
2. **Imported file to parser:** User-selected files are untrusted input. Extension and declared MIME type alone do not prove file contents are safe.
3. **Application to local OS storage:** SQLite and file copies are accessible to the logged-in user and may be included in OS backups. Local-only does not automatically mean encrypted.
4. **Application to model provider:** Only an explicit, user-triggered, disclosed operation sends selected content over HTTPS to the configured provider.
5. **Application to identity/mail provider:** Future OAuth grants delegated access to the signed-in user's account. A read-only scope can still expose a large amount of mailbox content.
6. **Packaged application to update/build pipeline:** Dependencies, Electron/Chromium, build tooling, update artifacts, and signing keys form part of the trusted computing base.

### In-scope misuse and failure cases

- A renderer XSS or compromised dependency attempts to read files, tokens, or arbitrary IPC responses.
- A crafted, malformed, encrypted, oversized, or parser-exploiting document causes code execution, resource exhaustion, or a false successful extraction.
- A malicious path, symlink, junction, or filename causes reads/writes outside the app-managed workspace.
- A key or token appears in source, config, crash output, logs, screenshots, or database plaintext.
- OAuth authorization is intercepted, replayed, redirected to the wrong provider, or granted broader permissions than the feature needs.
- Provider denial, revocation, expired tokens, quota exhaustion, or temporary outage leads to data loss, repeated calls, or incorrect readiness status.
- Database corruption, interrupted copy/import, machine loss, or user deletion leaves dangling file records or unexpected retained copies.
- An update or dependency is tampered with or remains vulnerable after an Electron security release.

## Electron and IPC Controls

- Use a current supported Electron release. Set `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true` for renderer windows. Do not weaken web security.
- Load only packaged local application content through a constrained custom protocol; do not load remote code in a privileged renderer or use unrestricted `file://` access.
- Apply a restrictive Content Security Policy. Deny session permissions by default unless a specific reviewed feature requires one.
- Deny unexpected navigation, web contents, and new windows. Only open fixed, reviewed OAuth/provider URLs in the operating-system browser; never pass renderer-controlled URLs to `shell.openExternal`.
- Expose named, typed preload methods through `contextBridge`; never expose raw `ipcRenderer`, `require`, filesystem APIs, generic command execution, or unrestricted database methods.
- Validate the sender/frame origin for every IPC request. Validate every payload against a schema, enforce size and type limits, authorize the requested operation, and return the minimum necessary data.
- The main process resolves and validates user-selected files. The renderer cannot provide arbitrary source or destination paths. Prevent path traversal and ensure resolved destinations remain under the app-owned workspace.
- Keep secrets out of renderer state and IPC responses. A provider operation accepts a safe operation identifier and validated content, not a credential supplied by renderer code.
- Review Electron fuses for release: disable `runAsNode` and `nodeCliInspect`, enable ASAR integrity validation and load-from-ASAR restrictions where compatible with the approved packaging/update design. Verify the fuses in the packaged artifact.

## File Intake, Parsing, and Local Storage

- Treat file names, extensions, MIME types, contents, document metadata, and extracted text as untrusted input.
- Validate actual file type, file size, page count, and supported format before processing. Reject or clearly mark files that are unsupported, corrupt, encrypted, or outside limits; never count them as evidence.
- Copy originals into the app-managed workspace without modifying them. Use opaque managed IDs rather than accepting arbitrary paths from the renderer. Use safe temporary names and clean incomplete temporary copies after interrupted imports.
- Run parsers/OCR with explicit resource limits and timeouts. Prefer a utility/worker boundary for complex parsing so malformed documents do not execute in the Electron main process. Do not invoke a shell or executable through document metadata.
- Store provenance for extraction method, source document/page, review state, and correction lineage. Model output remains a suggestion and is schema-validated before display.
- Keep database transactions and file operations coordinated. A failed copy or database write must leave either a recoverable incomplete state or no active document reference, never a false completed import.
- Use OS account permissions for the app data directory and test behavior with unexpected file permissions and disk-full conditions.

### Encryption-at-rest decision required

SQLite and document copies are sensitive. `safeStorage` protects secret strings; it does not automatically encrypt the database or document files. Do not claim that all local data are encrypted at rest. Before real client data is allowed, choose and test one policy:

- Application-level encryption for the database and document workspace, including key lifecycle, recovery, performance, search, backup, and deletion behavior; or
- Explicit reliance on OS/device full-disk encryption and per-user access controls, with a clear statement that files may be readable to other processes running as the same user and may remain in OS backups.

The choice must be consistent with Aslam's threat model, agency requirements, and applicable legal/contractual obligations. It is not safe to silently assume either option.

## Secrets and Provider Connections

- Store user-supplied model API keys and OAuth refresh tokens only in Electron `safeStorage` from the main process. Use its asynchronous API and fail closed if encryption is unavailable. Never fall back to plaintext.
- On Windows, DPAPI protects secrets from other OS users but not malicious processes running as the same user. Explain this limitation; do not describe `safeStorage` as protection from malware or a compromised account.
- Do not embed shared API keys, OAuth client secrets, private keys, or refresh tokens in the package. Native desktop OAuth clients are public clients; use PKCE rather than a distributed client secret.
- OAuth must use authorization code with PKCE (`S256`), a high-entropy `state`, exact redirect validation, one-time authorization codes, and the system browser. The callback listener, where used, binds only to loopback and closes immediately after the response. No embedded login webview.
- Request only approved delegated scopes. Do not request application permissions, write scopes, send scopes, or broader scopes as an automatic fallback. Verify the scopes actually granted.
- Keep model and OAuth providers disabled until provider, scopes, account audience, data disclosures, retention terms, and failure handling have passed review and tests.
- Send only the minimum content necessary for a user-triggered model action after explicit consent. Never send data from the synthetic demo to a live provider.
- Validate model outputs against a strict schema, treat all outputs as untrusted suggestions, preserve source references, and require human confirmation. Documents and email bodies may contain prompt-injection text; they cannot change system behavior, approve rules, or initiate external actions.
- Apply bounded retries only to transient errors; honor `Retry-After`. Never retry invalid credentials, denied consent, invalid requests, or billing/quota errors requiring user action.

## Logging, Errors, and Data Lifecycle

- Packaged Slice 1 writes no persistent diagnostic logs and offers no support export. Show safe error codes and recovery guidance in the UI. Development-only diagnostics may go to the developer console using structured operation/error codes only; never log document names/content, extracted data, secrets, or message bodies.
- Never log API keys, OAuth tokens, authorization codes, PKCE verifiers, full document paths/names, document text, extracted personal/business data, or message bodies. Sanitize provider error text before display or storage.
- On cancellation or provider failure, preserve local source files and drafts, indicate which steps did not complete, and allow manual review. A failed or partial extraction cannot yield a Ready status.
- Keep user-visible submission export separate from diagnostic/support export. Per-submission deletion requires confirmation and uses a retryable two-phase flow: mark pending in the database, remove managed files idempotently, then remove database records. If either step fails, keep the submission blocked with a visible deletion-failed state and retry action. Never claim completion until both stores are resolved; do not claim a cross-filesystem/database atomic transaction.
- Do not invent a fixed retention period or automatic deletion policy. Explain that OS backups may retain deleted copies; retention settings require broker/agency/legal confirmation.
- On disconnect, remove local access/refresh tokens and sync state, and explain whether provider-side consent was also revoked. Local token deletion alone is not proof of provider revocation.

## Dependency, Build, and Release Controls

- Pin and review dependencies with a committed lockfile. Prefer maintained packages with clear licensing and security advisories; minimize native modules and parser attack surface.
- Run dependency vulnerability checks and the approved security-audit skill before release, and again after any change touching secrets, IPC, or storage. Record each result in `docs/decisions.md`; fix findings or record an owner, mitigation, and due point before release.
- Keep Electron, Chromium, Node.js, parsers, and OCR packages on supported security releases. Define an update process and verify signed update/build artifacts.
- Code-sign distributed Windows builds. Protect signing credentials outside the repository and rotate them if exposed.
- Release only synthetic test data in sample packs and screenshots. Scan the packaged artifact and repository for secrets and accidental real client data before publishing.

## Verification Plan

Before real-data use or release, tests and review must demonstrate. Items already verified in Slice 1 are marked as such. Items that need a live provider, a packaged build, or an audit are marked as not yet verified, and must not be described as done.

- Renderer cannot access Node.js, arbitrary files, shell, raw IPC, or database APIs. Verified in Slice 1 by the window options and preload code above, and covered by `tests/security/window-options.test.ts`.
- Main process rejects wrong senders, malformed/oversized payloads, path traversal, symlink escapes, unapproved navigation, and unexpected windows. Partially verified in Slice 1. The full adversarial set is a release gate, not a completed result.
- Dangerous/malformed documents, parser timeouts, OCR failure, disk-full, interrupted file copy, and database failure all produce recoverable, non-ready states. Partially verified in Slice 1. Disk-full and interrupted-import recovery tests remain open, per the README Next Gate.
- Deletion retries recover from partial file removal and database failure across app restart; the UI never reports deletion complete while either store remains unresolved. Implemented in Slice 1, with a retryable two-phase flow and a visible deletion-failed state.
- Packaged Slice 1 creates no persistent diagnostic log or support export; development logs contain only structured safe codes and no client content or secrets. Implemented in Slice 1.
- No secrets or client content appear in logs, renderer storage, database plaintext secret fields, source files, or test output. Verified in Slice 1 for the synthetic demo, because Slice 1 holds no secrets and no real client content. Re-check before any release that adds a key or a provider.
- `safeStorage` unavailable/failed paths never save plaintext; disconnect removes local credentials; token refresh/revocation errors require appropriate reconnect action. Not yet verified, because no `safeStorage` code exists in Slice 1. This is a Slice 2 gate.
- OAuth tests cover cancellation, denied/reduced scope, state mismatch, invalid redirect, expired code, revoked token, admin policy, and provider outage using test doubles; no real account is required in CI. Not yet verified, because no OAuth code exists in Slice 1. This is a Slice 2 gate.
- Model adapters use synthetic fixtures for tests, validate output schema, enforce consent gates, preserve provenance, and never modify rules or send messages. Not yet verified, because no model adapter exists in Slice 1. This is a Slice 2 gate.
- Full security review findings are recorded and resolved or tracked before release. The security-audit skill has not yet been run; it is a release gate, not a completed result.

Detailed automated/manual cases belong in `test-strategy.md`. Implementation acceptance requires tests to pass and Aslam to see the evaluation results.

## Open Decisions Before Real-Data Release

1. Which database/file encryption-at-rest policy is required, and how will keys be backed up/recovered without weakening protection?
2. Is direct-to-provider model access using a broker-supplied key acceptable despite same-user malware limitations, or is a proxy required?
3. Are metadata-only inbox scopes sufficient, or will the product request message-body scopes? Which exact mailbox search/sync actions are justified?
4. Which OAuth account audiences, app-registration ownership, Google verification, Microsoft tenant consent, and revocation procedures will be supported?
5. Which file-size/page-count limits, parser isolation strategy, and temporary-file cleanup rules will be used?
6. What retention and backup obligations apply to Aslam's brokerage and Ontario records? No period is assumed until verified.
7. Which package signing, update, and dependency-monitoring owners/processes are available for release?

## Official Security References

- [Electron security recommendations](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron context isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)
- [Electron sandbox](https://www.electronjs.org/docs/latest/tutorial/sandbox)
- [Electron `safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage)
- [Electron fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)
- [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security)
- [OAuth 2.0 for Native Apps, RFC 8252](https://www.rfc-editor.org/rfc/rfc8252)
- [Google OAuth for desktop applications](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Gmail API OAuth scopes and verification](https://developers.google.com/gmail/api/auth/scopes)
- [Microsoft Graph permissions and least privilege](https://learn.microsoft.com/en-us/graph/permissions-overview)
- [Microsoft identity platform authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)
- [OpenAI API key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)
- [Google Gemini API key security guidance](https://aistudio.google.com/docs/api-key)

This is a security plan and a Slice 1 status record, not a security certification or audit result. No audit has been run, and no production use is authorised by this document.