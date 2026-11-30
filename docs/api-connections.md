# CoverNote & Circumstance API Connections

**Status:** Approved by Aslam on 2026-11-29 as a planning baseline; no production code or live connection is authorized by this document.
**Date:** 2026-11-29  
**Research checked:** Official provider and platform documentation reviewed on 2026-11-29.  
**Planning basis:** Approved constitution, PRD, clarifications, architecture, and data model.

## Purpose and Current Scope

The synthetic demo makes no model API calls and does not connect Google or Outlook accounts. The inbox cards remain disconnected. Local extraction, OCR fallback, completeness rules, and draft creation work without network access.

For a later real-data workflow, model processing is optional, requires an explicitly supported provider and informed consent, and is limited to messy-layout extraction or drafting a summary from broker-verified facts. Inbox access is optional and read-only. A human continues to review messages and drafts; the app never sends email automatically.

The provider list is not yet selected. OpenAI, Anthropic Claude, and Google Gemini are documented as candidates because official APIs exist and the interview allowed broker-supplied credentials for tested adapters. No claim is made that any adapter is implemented or supported today.

## Shared Connection Rules

- The broker starts a connection or model request from the app. No provider, OAuth, or model request runs in the synthetic demo.
- Explain what information leaves the computer, which provider receives it, the task it will perform, and any known cost/data-retention considerations before first use. Obtain affirmative consent for real submission data.
- Use HTTPS and send only the minimum content needed for the requested task. Do not send a complete pack when locally extracted text or selected evidence is sufficient.
- Keep all credentials in the Electron main process. Persist user-supplied API keys and OAuth refresh tokens only as encrypted values using Electron `safeStorage`; never put them in the renderer, SQLite plaintext columns, environment/config files, logs, screenshots, source code, or chat.
- Electron `safeStorage` is protection at rest, not protection from malicious software running as the same Windows user. On Windows, Electron documents its use of DPAPI as protecting against other users on the machine, not other apps in the same user space. A credential is also present in process memory while a request is made.
- Use the asynchronous `safeStorage` API. If the OS secure-storage facility is unavailable or encryption fails, fail closed: do not persist a credential in plaintext and do not enable that connection.
- Support only provider-specific, tested adapters. Do not accept arbitrary base URLs or claim that a key for one provider works with another. Model provider, model ID, API format, and data terms must be recorded for each supported adapter.
- Redact secrets, tokens, message bodies, and document text from diagnostic logs. Logs may include operation IDs, provider status codes, and non-sensitive timing/error categories.

## Model Provider API

### Purpose and provider

Optional extraction help for locally unreadable-by-layout but text-readable documents, and summary drafting from facts the broker has confirmed. The model never decides applicability/readiness, confirms facts, creates an active rule, or sends a message. The broker selects a provider from the explicitly tested adapters in Settings. Provider choice and model choice remain unresolved until supported adapters are tested and Aslam approves the list.

### Authentication and storage

These are user-supplied provider API keys, not OAuth inbox tokens. A desktop app is a public client: a bundled developer/shared key must never be shipped. The broker enters their own key in the app, not in chat or a readable file. The main process validates it with a minimal synthetic test request only after the broker asks to test, then stores it through asynchronous OS-backed `safeStorage`.

| Candidate provider | Authentication documented by provider | Implementation note |
|---|---|---|
| OpenAI API | `Authorization: Bearer <API key>` | Use a tested provider adapter and the selected current API endpoint. OpenAI recommends keeping API keys out of code/repositories and using controlled secret storage. |
| Anthropic Claude API | `x-api-key` and required `anthropic-version` request headers; the provider also documents bearer credentials for certain federation flows | Direct Console API-key use is the initial candidate. Do not treat cloud-platform federation as supported without a separate adapter and approval. |
| Google Gemini API | API-key authentication; current AI Studio documentation distinguishes standard keys and authorization keys and advises restricting keys to the Gemini API | Validate key type/restrictions during the adapter test. Do not assume legacy unrestricted keys remain accepted. |

### Data sent and consent

1. Parse documents locally first. Run OCR locally where the selected OCR library supports it.
2. If a broker invokes model help for a messy layout, send only the necessary extracted text or selected page content, plus the narrow extraction instructions. Preserve the local source document and record that model assistance was used.
3. For summaries, send only broker-confirmed fields and explicit open items. Do not use a model to fill unknown facts.
4. Display the proposed output as unconfirmed until the broker accepts or corrects it. The model response never changes the completeness score until a person confirms the underlying fact.
5. Do not send inbox data to a model unless a separate, explicit, user-triggered workflow and disclosure are approved. Inbox content is outside the synthetic demo.

Before enabling a provider, review its current terms, data-use/retention controls, supported region, limits, model access, and billing behavior. The user is responsible for their provider account and charges. Do not promise zero retention, no training, or regulatory compliance until verified for the exact provider, account type, and service configuration.

### Refresh, errors, and limits

API keys do not use OAuth refresh tokens. If a key expires, is revoked, or fails validation, mark that adapter unavailable, preserve local work, and ask the broker to replace the key in Settings. Never retry authentication, invalid-request, policy, or billing/quota errors automatically.

For temporary network/service errors and rate limits, honor a provider `Retry-After` header when present; otherwise use bounded exponential backoff with jitter and a total retry/time budget. Stop retrying when the user cancels or the budget expires. Show a clear retry/manual-review path and never turn a failed model call into a missing or confirmed fact. Limits vary by provider, model, key, and account tier; read them at runtime and consult each provider's current console/docs rather than hard-coding quota numbers.

### Provider-specific notes

- **OpenAI:** The provider documents bearer API-key auth, per-model/project/organization rate limits, and rate-limit headers. Honor `Retry-After`; distinguish temporary `429`/overload from insufficient quota, billing limits, invalid credentials, and other permanent errors. Consider provider-console spend alerts/limits where available.
- **Anthropic:** Requests require an API key and API-version header; rate and spend limits depend on organization/workspace tier. Preserve provider request IDs in sanitized diagnostics so support can trace failures without recording user content.
- **Google Gemini:** Use a restricted Gemini-only key/auth-key setup where applicable, verify that the selected key type works with the chosen API, and make billing/quota status visible. Treat key revocation, project restrictions, and API access restrictions as connection failures requiring broker action.

## Gmail Connection

### Purpose and provider

Optional future read-only access to the broker's Gmail mailbox to help find and link carrier replies to a submission. No connection or mailbox query occurs in the demo. Matching is a suggestion; the broker confirms a linked reply. Do not read, modify, label, trash, create drafts, or send messages unless a separately approved scope change permits it.

### Authentication flow

- Register Google OAuth as a desktop/installed public client. A desktop app cannot keep a client secret confidential; no client secret is embedded or treated as proof of identity.
- Use authorization code flow with PKCE (`S256`) and a high-entropy `state` value. Open the authorization URI in the system browser, not an Electron webview.
- For Windows desktop, Google documents a loopback redirect using `127.0.0.1` with an ephemeral port. Bind only to loopback, accept one response for the active attempt, verify state and redirect, and close the listener immediately afterward.
- Verify exactly which scopes Google granted. If consent is denied, the loopback callback fails, or account policy blocks access, remain disconnected and keep the manual workflow available.
- Do not use the deprecated out-of-band copy/paste flow.

### Scope decision and mailbox breadth

Google classifies both `gmail.metadata` and `gmail.readonly` as **restricted** scopes. `gmail.metadata` returns labels/headers without message bodies; `gmail.readonly` permits reading messages and settings. The smallest viable scope depends on whether reply matching can be done from sender, subject, date, and headers alone. Reading body content requires a broader scope and must be justified separately.

Proposed first increment: evaluate metadata-only matching with `gmail.metadata`; do not request `gmail.readonly` until a documented acceptance test shows metadata is insufficient and Aslam approves the additional access. Do not request `gmail.modify`, `gmail.compose`, `gmail.send`, or `mail.google.com`.

Google requires OAuth verification for public applications using sensitive/restricted user-data scopes. Its policy also describes additional security-assessment obligations for some restricted-scope data storage/transmission patterns; whether those apply to this local-only product and distribution model must be confirmed with Google before release. This document does not assert an exemption.

### Token storage, refresh, disconnect

Store provider account identity and granted-scope metadata in the local database; store OAuth access/refresh tokens only via `safeStorage`. Refresh tokens are long-lived credentials and must never be logged. Refresh access tokens only when needed. If Google returns `invalid_grant`, scopes are withdrawn, or the account is disabled, clear the local token, mark the connection disconnected, and request a fresh interactive authorization.

On disconnect, delete local credentials and sync cursors, and attempt provider revocation where supported. Tell the user that local deletion and remote consent revocation are distinct; provide the provider's account-permissions route if the app cannot confirm revocation. Do not cache full email bodies or attachments by default. The persistence/deletion policy for any message a broker explicitly links or logs needs approval in the data model/security plan.

### Limits and failure behavior

Gmail quotas are expressed in quota units and can change by project/method. Check the project's current quota console and API response. Handle user/project rate limits (including quota-related `403` and `429`) with bounded backoff; do not poll continuously or scan an entire mailbox without an approved sync window. OAuth consent, workspace administrator policy, app verification, invalid/revoked refresh tokens, network failures, and rate limits all leave the connection disconnected or temporarily unavailable without changing local submission records.

## Outlook Connection

### Purpose and provider

Optional future read-only access to the signed-in user's Outlook mailbox through Microsoft Graph. The demo shows an available, disconnected Outlook entry point only. A suggested reply-to-submission link requires broker confirmation; the app does not modify messages or send email.

### Authentication flow

- Register as a native public client for the supported account audience; do not embed a client secret or use application permissions.
- Use authorization code flow with PKCE (`S256`) and a random `state`, through the system browser. Do not embed the login page in an Electron webview.
- Microsoft's desktop app configuration lists an Electron redirect URI pattern for MSAL Node. The current Microsoft documentation labels MSAL Node as Public Preview, so its release status and support must be rechecked before choosing it. Select and test a production-suitable library/redirect strategy before implementation; do not hand-roll a raw token flow if a supported library meets the requirements.
- Request delegated scopes for the signed-in mailbox only. Tenant policy may require admin consent or block the app; in that case, keep the connection disconnected and explain the next step without weakening the scope.

### Scope decision and mailbox breadth

For message-list operations, Microsoft Graph lists `Mail.ReadBasic` as the least-privileged permission. It returns basic message properties but excludes body, preview body, attachments, and extended properties. If matching requires body content, delegated `Mail.Read` is the minimum practical broader scope for message content. Both are read-only; `Mail.Read` can expose the signed-in user's mailbox content broadly even when the app's own queries are narrow.

Proposed first increment: test whether `Mail.ReadBasic` can support user-confirmed reply matching with sender, subject, timestamps, and headers. Request delegated `Mail.Read` only if a documented acceptance test proves body access necessary and Aslam explicitly approves the broader access. Do not request `Mail.ReadWrite`, `Mail.Send`, `Mail.Send.Shared`, application permissions, or tenant-wide mailbox access.

Use `$select` to request only fields needed by the approved function; avoid downloading attachments or full bodies by default. Polling/sync windows and automatic background scans are not approved yet.

### Token storage, refresh, disconnect

Store only account/tenant identifiers and granted-scope metadata in the database. Persist refresh tokens through `safeStorage`; obtain access tokens through the selected authentication library and replace rotated refresh tokens when returned. Never store tokens in plaintext or expose them to the renderer. If refresh fails, consent is withdrawn, or conditional-access policy requires interaction, mark the account disconnected and require interactive sign-in.

On disconnect, delete local tokens and sync cursors. Local deletion may not revoke the Microsoft Entra grant; show the account/organization consent-management route for revocation. Do not call broad session-revocation APIs to simulate app disconnect.

### Limits and failure behavior

Microsoft Graph limits vary by request and service load. On `429 Too Many Requests`, honor `Retry-After`; otherwise use bounded backoff only for transient failures. Use `$select`, page results with the server-provided `@odata.nextLink`, and do not issue continuous mailbox scans. Handle consent/admin restrictions, invalid/expired refresh tokens, network/service failures, and throttling as visible connection states. None may silently trigger write permissions or prevent manual submission review.

## Electron Secure Storage

`safeStorage` runs in the Electron main process and protects credential material at rest with OS facilities. Use the current asynchronous API, check availability before storing credentials, and keep encrypted blobs separate from ordinary settings and message records. On Windows, DPAPI protection is scoped to the logged-in user and does not protect against malicious software running as that same user. Therefore:

- Never claim the user's key is impossible to extract from a compromised local account.
- Do not offer a plaintext fallback if secure storage is unavailable.
- Keep decrypted values in memory only for the request, avoid crash/log dumps, and clear references when practical.
- Do not store shared developer keys in the installed app; each broker configures their own provider key.
- Before real-data release, decide if direct user-key calls from a local desktop app are acceptable or if a broker-controlled proxy is required. A proxy changes the local-first data boundary and would require a separate approved architecture and operating model.

## Failure and Recovery Matrix

| Condition | User-visible behavior | Data/credential action |
|---|---|---|
| Demo mode | Provider and inbox cards remain disconnected; synthetic tasks still work | No network calls, keys, or OAuth tokens |
| User cancels consent | Return to disconnected state without alarming error copy | Do not save partial tokens |
| OAuth state, redirect, or PKCE validation fails | Show connection failed and offer a fresh connect attempt | Discard authorization code and in-memory verifier/state |
| Provider refuses scope/admin consent | Explain that access was not granted; keep manual workflow available | Do not attempt a broader scope automatically |
| Key invalid/revoked or token invalid | Mark adapter/account disconnected; offer Settings/reconnect path | Clear invalid local secret/token after confirmed response |
| `429`/temporary `5xx`/network timeout | Preserve local work; show retry later; use bounded provider-aware retry only for transient errors | No repeated calls after retry budget/cancel |
| Secure storage unavailable | Keep integration disabled and explain secure storage is unavailable | Never save plaintext credentials |
| Provider response malformed/unexpected | Treat result as failed/unverified; allow manual review | Do not mark facts confirmed or change rules |

## Open Decisions Before Implementation

1. Which model provider(s), model IDs, and API endpoints will be explicitly tested and supported? Which provider data terms, retention, and spend controls will Aslam accept?
2. Will the first Outlook/Gmail feature match replies using metadata only, or is body access necessary? The latter materially broadens mailbox data access and needs explicit approval.
3. Is the planned direct-to-provider, user-supplied API-key model acceptable despite desktop same-user extraction risk, or is a separately governed proxy required?
4. What account audiences must Outlook support: Aslam's Microsoft 365 work account only, personal Microsoft accounts as well, or both?
5. What app registration, consent verification, publication/review, and future revocation responsibilities will apply to Google and Microsoft OAuth clients?
6. Should matched email bodies ever be persisted locally, or should the app store only broker-confirmed feedback summaries and provider message IDs? What deletion behavior is expected?
7. Does the future inbox connector operate only on explicit user sync/search actions, or may it run a background read-only sync? Define the time window and stop/disconnect behavior before any background polling.
8. Confirm each provider's current quotas, rate-limit policy, model retention/data controls, and regional availability again at implementation time; do not bake changing quotas into code.

## Official Documentation Reviewed

- [Google OAuth for desktop applications](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Gmail API OAuth scopes and verification](https://developers.google.com/gmail/api/auth/scopes)
- [Gmail API quota and rate-limit guidance](https://developers.google.com/gmail/api/reference/quota)
- [Microsoft identity platform authorization code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)
- [Microsoft desktop app registration and redirect configuration](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-overview)
- [Microsoft Graph permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [Microsoft Graph list messages, fields, and least-privileged permissions](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0)
- [Microsoft Graph throttling and `Retry-After`](https://learn.microsoft.com/en-us/graph/throttling)
- [RFC 8252: OAuth 2.0 for Native Apps](https://www.rfc-editor.org/rfc/rfc8252)
- [Electron `safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage)
- [Electron security recommendations](https://www.electronjs.org/docs/latest/tutorial/security)
- [OpenAI API authentication overview](https://developers.openai.com/api/reference/overview#authentication)
- [OpenAI API key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)
- [OpenAI rate-limit guidance](https://developers.openai.com/api/docs/guides/rate-limits)
- [Anthropic API authentication and getting started](https://platform.claude.com/docs/en/api/getting-started)
- [Anthropic rate limits](https://platform.claude.com/docs/en/api/rate-limits)
- [Google Gemini API keys and key restrictions](https://aistudio.google.com/docs/api-key)

No live credentials were used, no provider connection was attempted, and no library was installed. This document records a proposed plan from public documentation, not a completed security review or an implemented integration.
