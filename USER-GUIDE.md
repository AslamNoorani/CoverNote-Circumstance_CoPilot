# CoverNote & Circumstance User Guide

For the detailed feature-by-feature implemented/partial/not-implemented inventory and verification evidence, see [Feature Inventory and Boundaries](docs/FEATURE-INVENTORY.md).

## What This Demo Does

This is a local Electron showcase for reviewing three fabricated commercial insurance submissions. It displays bundled synthetic source excerpts, lets you review selected facts, explains document-completeness checks, saves evaluation history, and keeps separate client and carrier drafts on the current pack version.

The app does not make underwriting, eligibility, appetite, pricing, coverage, or carrier decisions. It does not connect to Google, Outlook, or a model provider, and it cannot send messages.

## Start a Review

1. Open the app and choose **Start synthetic demo**. No account or API key is needed.
2. Open one of the three named synthetic packs.
3. Review its bundled source excerpts under **Documents** and its suggested or conflicting values under **Facts**.
4. Use **Confirm value**, **Save correction**, or a source-specific conflict action only after reviewing the displayed synthetic source.
5. Open **Completeness** to review each requirement and its reason. A missing pack can be updated with the bundled synthetic loss-run and property-schedule examples. Choose **Run and save evaluation** to record an immutable result.
6. Use **Summary** to see confirmed facts, missing items, and unresolved conflicts. A conflict remains a blocker until a broker reviews it.
7. Use **Drafts** to edit and save separate unsent client and carrier text. Saving stores drafts locally for the active pack version; it never sends them.
8. Use **Activity** to review recorded actions and evaluation history. It omits source text and draft bodies.

## Not Available In This Demo

- **Add or edit a rule:** rule administration is not implemented. The starter checks are fixed, versioned demo rules. Do not edit the database or treat these as carrier requirements.
- **Log carrier feedback:** manual carrier-reply and feedback entry are not implemented.
- **Disconnect an inbox:** no inbox connection can be established. Google and Outlook are shown as disconnected, and there is no token or account to revoke from this app.
- **Send a draft:** no sending action exists. Copy or send text only through a separate broker-controlled workflow after independent review.

## Reset Local Demo Data

Choose **Reset synthetic pack** under Documents and confirm the prompt. The app removes local copies and stored review, draft, evaluation, and activity data for that pack. The bundled synthetic examples remain in the project and will load again when the pack is reopened.

If cleanup fails, the pack stays blocked and shows **Retry pack reset**. Retry after resolving the local storage problem. The app must not be treated as reset until it reports success.

## Data and Safety Limits

Use fabricated data only. Do not import client, employer, carrier, or account information. Optional native file intake has provisional showcase limits and has not been approved for real-data use. The database and copied files are not claimed to be encrypted at rest. OS backups may retain deleted copies.

A dependency audit reported no known vulnerabilities in the current package set, but the approved sandboxed security audit and Aslam's final acceptance demonstration are still pending. Do not use this repository with real client documents or distribute it as a production application.
