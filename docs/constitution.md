# CoverNote & Circumstance Project Constitution

**Status:** Approved by Aslam on 2026-11-29  
**Date:** 2026-11-29

CoverNote & Circumstance helps Aslam prepare commercial insurance submissions. It organizes evidence and highlights missing or conflicting information. It does not make underwriting decisions or replace the broker's judgment.

## Non-negotiable principles

1. **No invented facts.** Missing information stays blank. Model output is a suggestion, not evidence.
2. **Human confirmation.** A broker reviews extracted facts, corrections, score results, drafts, and rule changes. A carrier feedback suggestion never becomes a rule without explicit approval.
3. **No underwriting decisions.** CoverNote & Circumstance never decides whether to insure a client, sets a price, or binds coverage. A human decides what to send and makes every underwriting decision.
4. **Auditable scores.** Every score shows the rules applied, evidence considered, and each reason for a deduction or warning. Scores and rules are versioned so prior results can be explained.
5. **Local-first privacy.** Client documents remain on the broker's computer by default. Any external processing is explicit, limited to the selected provider, and documented before use.
6. **Synthetic demo data only.** The shipped demonstration uses fabricated data, clearly labeled as synthetic on every relevant screen. Real client files are not used in tests, screenshots, or demos.
7. **Secure secrets.** API keys and OAuth tokens are held only in operating-system secure storage. They are never placed in readable configuration files, local storage, logs, or the repository.
8. **Read-only inbox in version 1.** Outlook and Gmail connections, if enabled, are read-only. CoverNote & Circumstance never sends an email automatically.
9. **Human-controlled communication.** A person reviews and sends every client or carrier message. The app records what was sent and which pack version was used.
10. **Recoverable work.** Drafts and in-progress uploads should recover after interruption without silently changing verified facts or losing the source evidence.

## Decision rule

When implementation convenience conflicts with these principles, preserve client privacy, evidence traceability, and human control. If a requirement cannot be met safely, make the limitation visible and stop that workflow rather than guessing.

## Planning method

Use GitHub Spec Kit's spec-driven approach as the primary planning framework. This constitution is the first review gate; each subsequent planning document is presented in plain language and requires Aslam's approval before the next document is prepared. Production code remains out of scope until the planning documents are approved.
