# CoverNote & Circumstance Data Model

**Status:** Approved by Aslam on 2026-11-29 as a planning baseline; no production code is authorized by this document.  
**Date:** 2026-11-29  
**Planning basis:** Approved constitution, PRD, clarifications, architecture, and starter configuration.

## Purpose and Boundaries

This model describes the local records needed to manage a submission, preserve source evidence, reproduce completeness results, and trace human decisions. SQLite stores structured records. Original source files are copied unchanged into the app-managed workspace; database records refer to managed document IDs, never renderer-supplied paths.

The model is local to one broker profile in Slice 1. It does not introduce user accounts, cloud synchronization, underwriting data, prices, carrier appetite, or automatic sending. API keys and OAuth tokens are not database fields; they belong only in operating-system secure storage.

## Storage Conventions

- Every entity has an opaque, app-generated stable ID. Use Node `crypto.randomUUID()` and `better-sqlite3` with numbered SQL migrations as approved in `decisions.md`; native packaging was verified against Electron 45.5.0 on Windows (D-036).
- Store timestamps as UTC instants; render them in the user's local timezone. A date-only business value remains a date, not a timestamp.
- Store monetary values as integer minor units with an ISO currency code; do not use floating-point currency values.
- Store normalized values separately from the original displayed text when normalization is needed. Never discard the source wording.
- Nullable means genuinely unknown or not yet supplied. Do not write inferred values into confirmed fields.
- Rows that explain historical scores or approvals are immutable after creation. Corrections create new linked records.
- User-visible timeline history is application data. Diagnostic logs are separate and must not contain document text, extracted personal information, secrets, or message bodies.

## Entities and Fields

Fields marked `required` must exist before that record is considered valid. Enumerated values are proposed constraints for approval, not a claim that the implementation is already built.

### User

One local broker profile in Slice 1; this is not an authentication or multi-user account system.

| Field | Meaning |
|---|---|
| `id` | Stable local profile ID; primary key |
| `display_name` | Broker name shown in the app |
| `created_at`, `updated_at` | Profile lifecycle timestamps |

### Client

A minimal local identity record for the insured business. Avoid collecting contact or personal details that Slice 1 does not need.

| Field | Meaning |
|---|---|
| `id` | Stable client ID; primary key |
| `legal_name` | Broker-entered or broker-confirmed legal name; required before a submission can be identified |
| `trade_name` | Optional name used in operations |
| `jurisdiction` | Optional country/province or state associated with the risk |
| `created_at`, `updated_at` | Record timestamps |

### Carrier

A configurable market example or later broker-confirmed carrier record. Starter entries remain labeled unverified until the broker confirms appointment, line, and availability.

| Field | Meaning |
|---|---|
| `id` | Stable carrier ID; primary key |
| `name` | Display name |
| `verification_status` | Proposed values: `example_unverified`, `broker_confirmed`, `inactive` |
| `contact_channel` | Optional configured channel; not an inbox credential |
| `created_at`, `updated_at` | Record timestamps |

Carrier-to-line support is many-to-many and should use a `carrier_lines` relation with `carrier_id`, `line_code`, and `verification_status`. Starter carrier presence does not imply appetite or a carrier-specific rule.

### Submission

A working case for one client and line of business. A submission may be prepared for multiple target carriers; carrier targets are associated separately.

| Field | Meaning |
|---|---|
| `id` | Stable submission ID; primary key |
| `client_id` | Required relation to `Client` |
| `line_code` | Required configured line, initially `property` or `commercial_auto` |
| `business_type` | Proposed values: `new_business`, `renewal` |
| `owner_user_id` | Optional relation to `User`; defaults to the local broker when enabled |
| `workflow_status` | Operational state, separate from completeness; new submissions start `draft`. Allowed transitions: `draft` to `in_review`; `draft` or `in_review` to `closed`; `closed` to `draft` by explicit reopen. |
| `deletion_status` | Separate data-lifecycle state: `active`, `deletion_pending`, or `deletion_failed`; a pending/failed submission is blocked from normal use until deletion completes or is explicitly retried. |
| `effective_date` | Optional date-only value used for display/filter/sort when supplied; not a timestamp |
| `active_pack_version_id` | Optional pointer to the current working pack version |
| `created_at`, `updated_at` | Record timestamps |

Use a `submission_carriers` relation (`submission_id`, `carrier_id`, `created_at`) for target markets. Do not put an underwriting or acceptance decision in `workflow_status`.

### Pack Version

An immutable snapshot of the documents and reviewed facts associated with one submission revision. Pack version numbering is sequential within a submission. Evaluations are separate immutable records linked to the pack version and exact rule versions used. A later send, if approved for a future slice, must reference an exact pack version; Slice 1 does not send.

| Field | Meaning |
|---|---|
| `id` | Stable pack-version ID; primary key |
| `submission_id` | Required relation to `Submission` |
| `version_number` | Required positive sequence number, unique per submission |
| `created_reason` | Proposed values: `initial_pack`, `broker_revision`, `send_snapshot` |
| `created_by_user_id` | Required relation to `User` |
| `created_at` | Snapshot creation time |
| `supersedes_pack_version_id` | Optional prior version relation for explicit revision lineage |
| `summary_text` | Optional reviewed/draft summary for this snapshot; not evidence and not automatically sent |

A pack version has many documents, field records, evaluations, and messages through explicit relations. Subsequent edits do not rewrite a snapshot used by an earlier evaluation or send record.

### Document

Metadata for an app-managed copy of an original file. The bytes are stored in the workspace; the database stores a private managed-file key, not an arbitrary absolute path.

| Field | Meaning |
|---|---|
| `id` | Stable document ID; primary key |
| `original_file_name` | Source name shown to the broker |
| `managed_file_key` | Opaque key resolved only by the main process |
| `media_type` | Detected/declared media type |
| `file_size_bytes` | Size validated against configured limits |
| `content_digest` | Optional integrity identifier; not a substitute for source review |
| `processing_status` | Proposed values: `queued`, `extracting`, `readable`, `unreadable`, `unsupported`, `failed` |
| `extraction_method` | Proposed values: `native_text`, `ocr`, `manual_only`, `not_processed` |
| `created_at` | Import time |

Use `pack_version_documents` (`pack_version_id`, `document_id`, `document_type`, `sort_order`, `attached_at`) to associate a document with one or more snapshots and the broker-corrected document type. An unreadable/unsupported document can remain attached but cannot satisfy an evidence check.

### Extracted Field

An immutable candidate or broker decision for a normalized fact within a pack version. Multiple candidate rows may share a `field_key` to represent conflicting source values. Model output remains suggested until a broker confirms or corrects it.

| Field | Meaning |
|---|---|
| `id` | Stable field-record ID; primary key |
| `pack_version_id` | Required relation to `Pack Version` |
| `field_key` | Stable normalized identifier, such as `legal_business_name` or `annual_payroll` |
| `value_json` | Typed value encoded as validated JSON; null only for an explicitly unavailable value |
| `display_value` | Optional source-faithful text for review; do not use it as a normalized numeric value |
| `review_state` | Proposed values: `suggested`, `confirmed`, `corrected`, `conflicting`, `unavailable` |
| `source_document_id` | Optional relation to `Document` |
| `source_page` | Optional 1-based page number when applicable |
| `extraction_method` | How this candidate was produced, including manual entry |
| `created_at` | Candidate/decision creation time |
| `reviewed_by_user_id`, `reviewed_at` | Required for `confirmed` or `corrected` states |
| `supersedes_field_id` | Optional prior field row for correction lineage |

If a field is supported by multiple sources, store candidate rows per source. A broker resolution creates a new row and retains the conflicting candidates. Source document/page and review state travel with the value; a value without usable provenance is not presented as source-verified.

### Rule and Rule Version

`Rule` is the stable identity. Every material edit creates an immutable `RuleVersion`; evaluations point to the exact versions they used. Carrier feedback can create a proposed version, but only an explicit human approval makes it active.

| Rule field | Meaning |
|---|---|
| `id` | Stable rule ID; primary key |
| `rule_key` | Stable, human-readable configuration key |
| `active_version_id` | Optional pointer to the currently approved version |
| `created_at`, `created_by_user_id` | Rule creation metadata |

| RuleVersion field | Meaning |
|---|---|
| `id` | Stable rule-version ID; primary key |
| `rule_id` | Required relation to `Rule` |
| `version_number` | Required positive sequence number, unique per rule |
| `name`, `description` | Plain-language check and explanation |
| `scope_json` | Validated carrier, line, class, and applicability scope; no arbitrary executable code |
| `required_evidence_type` | Optional configured document/evidence type |
| `applicability_definition` | Explicit conditions; applicability cannot be guessed by a model |
| `severity` | Proposed values: `required`, `advisory` |
| `source_type`, `source_reference` | Broker-confirmed experience, named source document/request, or approved clarification reference |
| `approval_status` | Proposed values: `proposed`, `approved`, `rejected`, `retired` |
| `approved_by_user_id`, `approved_at` | Required when approval status is `approved` |
| `created_at`, `created_by_user_id` | Version creation metadata |
| `supersedes_rule_version_id` | Optional prior version relation |

Keep coverage periods and alternatives in validated structured rule parameters. No global numeric point deductions are stored; completeness is calculated from applicable checks.

### Completeness Evaluation and Check Result

These additional records are required so the score and its reasons can be reproduced without applying current rules to old evidence.

| Evaluation field | Meaning |
|---|---|
| `id` | Stable evaluation ID; primary key |
| `pack_version_id` | Required relation to `Pack Version` |
| `trigger` | Proposed values: `initial_review`, `broker_rerun`, `document_change`, `fact_change`, `rule_change` |
| `status` | Slice 1 values: `needs_follow_up`, `ready`, `unable_to_evaluate`. `ready_with_warning` is reserved for a future slice with approved advisory rules. |
| `satisfied_applicable_count` | Numerator for the displayed fraction |
| `total_applicable_count` | Denominator; zero means no numeric fraction is shown |
| `evaluated_at`, `evaluated_by_user_id` | Evaluation time and initiating broker |

Each `evaluation_check_results` row stores one rule outcome: `evaluation_id`, exact `rule_version_id`, applicability result, outcome (`satisfied`, `missing`, `conflict`, `advisory`, `not_applicable`, `unable_to_evaluate`), reason, human applicability reason when required, and optional supporting `document_id`/`extracted_field_id` references. Any unresolved conflict recorded for a required field prevents a `ready` result until the broker explicitly resolves it. A not-applicable result requires a broker action and non-empty free-text reason; display that reason with the check and exclude the result from both numerator and denominator. If applicability later changes, preserve this evaluation and require evidence or a fresh reason in the next evaluation. Store outcome snapshots; do not recompute historical evaluations in place.

The displayed fraction is derived from the two counts. If there are no applicable checks or evaluation cannot be completed, show an explicit unable-to-evaluate state rather than a fabricated `0/0` or Ready result.

### Feedback Entry

A locally recorded carrier response or synthetic example that may inform a proposed rule. It is not itself an active requirement.

| Field | Meaning |
|---|---|
| `id` | Stable feedback ID; primary key |
| `submission_id` | Required relation to `Submission` |
| `carrier_id` | Optional relation to `Carrier` |
| `pack_version_id` | Optional exact pack version discussed |
| `channel` | Proposed values: `email_manual`, `phone`, `portal_manual`, `meeting`, `synthetic_example` |
| `received_at` | Reply/interaction time, if known |
| `summary` | Broker-entered summary; keep only what is needed |
| `missing_or_conflicting_items` | Structured list of reported gaps, not executable rules |
| `created_by_user_id`, `created_at` | Entry provenance |

A proposed rule version may reference a feedback entry as its source. Feedback does not change rule status or past evaluation results by itself.

### Message

A client or carrier communication draft associated with a submission and, when relevant, a pack version. Slice 1 drafts are local and unsent.

| Field | Meaning |
|---|---|
| `id` | Stable message ID; primary key |
| `submission_id` | Required relation to `Submission` |
| `pack_version_id` | Optional version the draft describes |
| `message_type` | `client_follow_up` or `carrier_clarification` |
| `recipient_label` | Optional human-readable intended recipient; no account credential |
| `subject`, `body` | Draft content stored locally |
| `status` | Slice 1 permits `draft`; later values require a separately approved send workflow |
| `created_by_user_id`, `created_at`, `updated_at` | Draft provenance |

Do not store OAuth tokens, email credentials, or automatically sent messages here. If sending is added later, record an immutable send event with the exact pack version, recipient, channel, time, and proof reference in a future approved schema change.

### Timeline Event

An append-only user-visible history event that links to the relevant local records. It is distinct from diagnostic logging.

| Field | Meaning |
|---|---|
| `id` | Stable event ID; primary key |
| `submission_id` | Required relation to `Submission` |
| `pack_version_id` | Optional related version |
| `actor_user_id` | Optional relation to `User` for system-generated events; human actions identify the broker |
| `event_type` | Validated event key, such as `submission_created`, `workflow_status_changed`, `document_added`, `document_type_changed`, `fact_confirmed`, `fact_corrected`, `evaluation_completed`, `draft_saved` |
| `occurred_at` | Event time |
| `related_entity_type`, `related_entity_id` | Optional reference to the affected local record |
| `summary` | Short display-safe description; no document body, secret, or full message body |

User-visible events for a submission are deleted with that submission and its related records when the broker confirms deletion. Diagnostic logs must not be used as a hidden retention copy.

For Slice 1, the timeline is generated from recorded application and broker actions. Manual carrier-reply notes are deferred to a later operations slice.

## Relationships and Cardinality

- One `Client` has many `Submission` records; each submission has one client.
- One `User` may own many submissions; an owner may be absent in a solo workflow.
- One `Submission` has one or more `PackVersion` records; each version belongs to one submission.
- `Submission` and `Carrier` are many-to-many through `submission_carriers`; carrier line support is many-to-many through `carrier_lines`.
- `PackVersion` and `Document` are many-to-many through `pack_version_documents`.
- A pack version has many `ExtractedField` records, `CompletenessEvaluation` records, and `Message` drafts.
- One `Rule` has many immutable `RuleVersion` records; one version may be referenced by many check results.
- One `CompletenessEvaluation` has many check results; each result points to the exact rule version used.
- A `FeedbackEntry` may be linked to one submission and may be the source for one or more proposed rule versions.
- A `Submission` has many `TimelineEvent` records; events may link to pack versions and other affected entities.

## Versioning, Integrity, and Deletion

- Pack version numbers are unique and sequential per submission. Create the initial version with the first pack, then create a new version for each persisted evidence/fact change. A completeness rerun with unchanged content creates a new immutable evaluation linked to the current pack version, not a new pack version. Any future send must bind to an immutable snapshot.
- Rule versions are immutable. Approval changes the rule's active-version pointer; it does not rewrite the prior rule or evaluations.
- Extracted-field corrections create linked rows; source candidates and prior broker decisions remain available while their parent submission is retained.
- Completeness evaluations and check results are immutable snapshots containing their numerator, denominator, status, reasons, and rule versions.
- Enforce foreign keys and uniqueness constraints for version sequence, stable rule keys, and relation tables. Filesystem and database deletion cannot share one atomic transaction. After confirmation, mark `deletion_pending` transactionally, remove managed files idempotently, then remove database records in a transaction. On either failure, retain a blocked `deletion_failed` record sufficient for retry, report partial completion, and never claim deletion succeeded until both stores are resolved. Resume or offer retry after restart.
- Provide user-visible export and confirmed per-submission deletion. Do not invent a retention period or claim secure erasure from OS backups. Deleting a submission removes its user-visible history and associated managed files; backup copies may remain under OS backup policy.

## Indexing and Query Needs

Index foreign keys and common queue filters: submission workflow status, line, optional effective date, owner, target carriers, latest evaluation time/status, and event time. Enforce unique `(submission_id, version_number)` and `(rule_id, version_number)`. Do not add analytics or risk-scoring indexes for deferred dashboard features until their scope is approved.

## Open Decisions

1. Confirm the smallest client fields necessary for the demo and operational workflow; avoid adding personal contacts without an approved need.
2. Verify the approved Ajv 8.20.0 / JSON Schema 2020-12 approach for rule scopes and IPC payloads before implementation.
This approved planning model authorizes S1-03 schema and repository implementation under the task plan. Real-client data remains prohibited until the separate encryption, retention, backup, and regulatory decisions are resolved.