# AGENT BUILD PACK: Submission Intake Copilot

## Give this one file to your agent. That is all it needs to start.

This is the single file Aslam gives to his building agent to build the Submission Intake Copilot. The building agent interviews Aslam in plain language, then plans, then builds.

## How a future broker uses this file

This file is reusable. It is not only for Aslam's first build. It ships in the GitHub repo, at the repo root, as AGENT-BUILD-PACK.md.

When a broker gets interested and wants to run it, that broker does this, in plain language, with no built-in setup agent in the app, and no code to read:

1. Download or clone the GitHub repo.
2. Give this file, AGENT-BUILD-PACK.md, along with the repo, to their own model or agent, for example Claude Code, Codex, or Cursor.
3. That agent interviews the broker in plain language, using the questions in Step 1 below, one section at a time, no more than five questions at a time, and customises the project for that broker, on that broker's own computer.
4. The broker answers in plain words, says "I do not know" to any question, and the agent offers one sensible default, explains it in one sentence, and records it.
5. The agent sets the platform name, carriers, lines, rules, inbox, and model key accordingly, shows a one-page summary in plain language, asks "Is this right?", waits for a yes, and only then applies the changes.
6. Later, the broker can change anything by giving the same file and repo to their agent again, and saying, in plain language, "Change the platform name to X", or "Add Carrier Y, it asks for 5 years of loss runs."

So: Interview 1, with Aslam, builds version 1. The same interview, run again by any broker with their own agent, using this file plus the repo, customises their own version. There is no built-in setup agent in the app. The file plus the repo is the setup mechanism.

If you are the building agent reading this: follow this file in order. Do not skip the interview. Do not write production code until the planning documents in Step 3 are approved by the user in plain language. Do not invent answers for the user. Ask, wait, record, then build.

If you are a user giving this to an agent: paste this whole file to your agent, along with the repo, then answer its questions in plain words. You can say "I do not know" to any question. The agent must offer a sensible default and explain it in one sentence.

---

## What this product is, in plain language

A desktop app for an independent insurance broker. The broker uploads a messy pack of documents for a commercial client. The app reads the documents, pulls out the important facts, and gives the pack a completeness score, with a list of what is missing or wrong. The broker fixes the gaps, then sends a clean pack to the carrier. When a carrier replies and says something is missing, the broker saves that feedback in the app, and the app remembers it for next time.

The app never decides whether to insure a client, never sets a price, and never invents a missing fact. A human sends the pack. A human makes the underwriting decision.

The app runs on the broker's own computer. The broker's client files stay on that computer. The demo uses made-up data only.

---

## Step 0: The agent's job, in one paragraph

You are the building agent. Your job is to turn this pack into a working, open-source Electron desktop app in TypeScript, on the user's local machine, personalised to that user, with their platform name, their carriers, their lines of business, and their completeness rules. You must first interview the user in plain language, then write planning documents, get the user's approval in plain language, then build in small slices, then show the user a working demo with made-up data, then hand over a plain-language user guide. You must not ask the user to read code, edit a config file, or use a terminal, unless they ask to. Ship this file in the repo root, so a future broker can give it, along with the repo, to their own agent to customise their own version.

---

## Step 1: Interview the user, in plain language, before you plan anything

Ask these questions, one section at a time, in plain language. Ask no more than five questions at a time. Wait for the answers. If the user says "I do not know", offer one sensible default, explain it in one sentence, and record that you used the default. Record every answer in `config/user-answers.md`, in the user's own words, with the date.

Do not ask technical questions. Do not ask about frameworks, databases, or libraries. Those are your decisions, and you must explain them in plain language later, in the planning documents.

### 1A. You and your platform

1. What do you want to call your platform? Example: "Submission Intake Copilot". If you have no name yet, say so, and I will use "Submission Intake Copilot" for now.
   - Placeholder: `{{PLATFORM_NAME}}`
2. What is your name, and what is your brokerage called, if you want it shown in the app?
   - Placeholder: `{{USER_NAME}}`, `{{BROKERAGE_NAME}}`
3. What country and province or state do you work in? Example: Ontario, Canada.
   - Placeholder: `{{LOCATION}}`
4. Do you work alone, or with other brokers in the same agency? If with others, how many, and do you want each submission to have an owner?
   - Placeholder: `{{TEAM_SIZE}}`, `{{NEED_OWNERS}}`

### 1B. The carriers and lines you place most

5. Which carriers do you send submissions to most often? Name up to five. You can add more later.
   - Placeholder: `{{CARRIER_1}}`, `{{CARRIER_2}}`, `{{CARRIER_3}}`, `{{CARRIER_4}}`, `{{CARRIER_5}}`
6. Which lines of business do you place most? Example: general liability, property, workers compensation, commercial auto, cyber.
   - Placeholder: `{{LINE_1}}`, `{{LINE_2}}`, `{{LINE_3}}`
7. Are most of your submissions new business, renewals, or a mix? A renewal needs the expiring policy and last year's loss runs. A new submission does not.
   - Placeholder: `{{NEW_OR_RENEWAL}}`

### 1C. What "complete" means to you

This is the most important section. The app does not know what complete means until you tell it. Start from your experience, not from a textbook.

8. When you send a pack to a carrier, what documents do you always include? List them in your own words. Example: main application, loss runs for 3 years, statement of values.
   - Placeholder: `{{ALWAYS_INCLUDED_DOCS}}`
9. How many years of loss runs do you usually need? Example: 3 years, 5 years, or it depends on the carrier.
   - Placeholder: `{{LOSS_RUN_YEARS}}`
10. What is the most common reason a carrier asks you for more information? Example: missing loss run years, missing property schedule, different business name on two documents.
    - Placeholder: `{{MOST_COMMON_GAP}}`
11. Is there a carrier that asks for something special, that other carriers do not ask for? Name the carrier and what it asks for.
    - Placeholder: `{{CARRIER_SPECIAL_RULES}}`
12. How strict should the score be? If a pack is missing one small thing, should it still count as Ready, or should it count as Needs follow-up?
    - Placeholder: `{{SCORE_STRICTNESS}}`

The agent must turn the answers to questions 8 to 12 into the first rules in the app, in plain language, one rule per check, with the carrier, line, and document it applies to. Show the user that list and ask: "Is this right? What would you add or remove?" Do not build until the user says yes.

### 1D. How you work today

13. Where do your submission documents live today? Example: email attachments, a folder on your computer, a shared drive.
    - Placeholder: `{{DOCS_TODAY}}`
14. How do carriers usually reply to you? Example: email, phone, carrier portal.
    - Placeholder: `{{CARRIER_REPLY_CHANNEL}}`
15. Do you use Outlook, Gmail, both, or neither for carrier email? Do you want the app to read that inbox, read-only, so it can link replies to a submission? You can say no, and you can change your mind later in Settings.
    - Placeholder: `{{INBOX_CHOICE}}`
16. Do you want the app to ask the client for missing documents, in plain language, separate from the message to the carrier? Yes or no.
    - Placeholder: `{{CLIENT_FOLLOWUP}}`
17. What is your biggest time waster today? Example: re-typing the same facts into three carrier portals, chasing loss runs, or waiting for a quote with no reminder.
    - Placeholder: `{{BIGGEST_TIME_WASTER}}`

### 1E. How you want the app to behave

18. When a carrier says something is missing, do you want the app to suggest a new rule, and ask you to approve it, or do you want to add rules yourself, by hand, only?
    - Placeholder: `{{FEEDBACK_MODE}}`
19. Do you want reminders when a quote is overdue? If yes, after how many days?
    - Placeholder: `{{REMINDER_DAYS}}`
20. Do you want a dashboard that shows repeat gaps, average score, and win rate by carrier, or do you only want the submissions list for now?
    - Placeholder: `{{WANT_DASHBOARD}}`
21. What language should the app use? Example: English.
    - Placeholder: `{{LANGUAGE}}`

### 1F. Your model and your data

22. Do you have an API key for an AI model, for example OpenAI, Anthropic, or Google? If yes, which one? If no, the agent will explain how to get one, in plain language, and will help you test it in onboarding. The key is stored safely on your computer, never in a file you can read, never sent anywhere except to the model provider you pick.
    - Placeholder: `{{MODEL_PROVIDER}}`
23. Are you happy to start with made-up demo data, so you can try the app before you add a real client pack? Yes or no.
    - Placeholder: `{{USE_DEMO_DATA}}`

After the interview, the agent must write a one-page summary in plain language, with the platform name, the carriers, the lines, the first rules, and the choices the user made, and ask: "Is this right? Shall I build this?" Wait for a yes.

---

## Step 2: Personalise the open-source project

The project is open source. The user can change anything later, in plain language, by asking their agent. The agent must set up the project so that every personal choice lives in one place, and every technical choice lives somewhere else.

Create the repo with this structure, and fill every placeholder from the interview. Do not leave a placeholder unfilled without telling the user what you used as a default.

```
submission-intake-copilot/
  README.md
  USER-GUIDE.md
  AGENT-BUILD-PACK.md
  LICENSE
  package.json
  config/
    user-settings.yaml
    rules-starter.yaml
    carriers.yaml
  docs/
    constitution.md
    prd.md
    ui-spec.md
    DESIGN.md
    architecture.md
    data-model.md
    api-connections.md
    security.md
    test-strategy.md
    tasks.md
    decisions.md
    clarifications.md
    risks.md
  app/
    main/
    preload/
    renderer/
    rules/
    extraction/
    storage/
  sample-data/
    pack-complete/
    pack-missing-documents/
    pack-conflicting-facts/
  tests/
  demo/
```

### Placeholders, and where they live

- Platform name, `{{PLATFORM_NAME}}`: shown in the app title, in the README, and in the user guide. Change it in `config/user-settings.yaml` only, and the app picks it up everywhere.
- User name and brokerage, `{{USER_NAME}}`, `{{BROKERAGE_NAME}}`: shown in onboarding and in Settings only.
- Location, `{{LOCATION}}`: used in examples and in the LinkedIn post, not in scoring.
- Carriers, `{{CARRIER_1}}` to `{{CARRIER_5}}`: listed in `config/carriers.yaml`, with their lines, their special rules, and their contact channel.
- Lines, `{{LINE_1}}` to `{{LINE_3}}`: listed in `config/carriers.yaml` and in the rules file.
- Starter rules: listed in `config/rules-starter.yaml`, in plain language, one rule per check. Example format, in plain language, not code:
  - Rule: Loss runs must cover `{{LOSS_RUN_YEARS}}` years.
  - Applies to: all carriers, all lines.
  - If missing: deduct 20 points, mark as Needs follow-up.
  - Source: broker experience, from the interview on `{{INTERVIEW_DATE}}`.
- Model provider, `{{MODEL_PROVIDER}}`: chosen in onboarding, stored safely, never in a config file the user can read.
- Inbox choice, `{{INBOX_CHOICE}}`: Outlook, Gmail, both, or neither, chosen in onboarding, changeable in Settings.

The agent must also create a `config/user-settings.yaml` template with every placeholder, a comment in plain language beside each one, and an example value. The user should never need to open this file. The agent changes it for them, when they ask in plain language. The file exists so a technical reviewer can see what is personalised, and so the user can move their settings to a new computer.

---

## Step 3: Plan before you build, and get approval in plain language

Use GitHub Spec Kit as the primary method. Repo: https://github.com/github/spec-kit

Workflow, in order: constitution, specify, clarify, plan, tasks, analyze, implement.

Create these planning documents in `docs/`, in this order, and get the user's approval in plain language before you move to the next one. Present each document to the user as a one-page plain-language summary, with three questions: "What is this?", "What did I decide?", and "What do you want to change?" Do not show the user the full technical document unless they ask for it.

1. `docs/constitution.md`: non-negotiable principles, in one page. No invented values, no underwriting decision, human confirms facts, local-first privacy, synthetic data only in the demo, every score auditable, rule changes need human approval, API keys and tokens in OS secure storage only, inbox read-only in version 1, no auto-send.
2. `docs/prd.md`: what to build and why, user stories with acceptance criteria, scope and non-goals, success measures for Slice 1.
3. `docs/clarifications.md`: every open question from the interview, who owns it, and the answer once the user gives it.
4. `docs/ui-spec.md` and `docs/DESIGN.md`: seven screens in workflow order, with a mockup for each screen, before code. Screens: 0 Onboarding, 1 Submissions list, 2 Upload and sort, 3 Review the facts, 4 Completeness and summary, 5 Communication and timeline, 6 Rules and operations. For each screen, name the one element that matters most, the primary action, the empty state, the error state, and the loading state.
5. `docs/architecture.md`: Google design doc template, Context and Scope, Goals and Non-goals, The Actual Design with one diagram, Alternatives Considered, Trade-offs, Open Questions, Testing Strategy, Rollout.
6. `docs/data-model.md`: every entity, its fields, its relations, and its versioning. Entities: Submission, Pack Version, Document, Extracted Field, Rule, Rule Version, Feedback Entry, Message, Timeline Event, User, Carrier, Client. A missing value stays blank, it is never filled by the model.
7. `docs/api-connections.md`: one section per connection, purpose, provider, auth flow, scopes, token storage, refresh, error handling, rate limits, and what happens when it fails. Model providers, Microsoft Graph for Outlook, Gmail API, all OAuth with PKCE through the system browser, never an embedded web view, per RFC 8252. Read-only scopes in version 1.
8. `docs/security.md`: Electron hardening, contextIsolation true, nodeIntegration false, sandbox true, preload exposes named actions only through contextBridge, IPC handlers validate input, sender, and authorization, navigation limited to an allowlist, CSP, Electron kept current, code signing, fuses off, ASAR integrity on. Secrets in Electron safeStorage only, never localStorage, never a plain file, never logs, never the repo.
9. `docs/test-strategy.md`: unit tests for every rule and for scoring, one end-to-end test per synthetic pack, evaluation page with accuracy pack by pack, failures shown, not hidden.
10. `docs/tasks.md`: dependency-ordered tasks, one per story, each with acceptance criteria, files touched, and the test that proves it.
11. `docs/risks.md` and `docs/decisions.md`: risks with mitigation, decisions with date, decision, reason, and who made it.

Use BMAD-METHOD as a review lens, not as the primary method. Repo: https://github.com/bmad-code-org/BMAD-METHOD. Run the Analyst, PM, Architect, and QA personas over the spec and plan. Use OpenSpec for changes after version 1. Repo: https://github.com/Fission-AI/OpenSpec. One change folder per feature, with proposal, spec deltas, design, and tasks.

Do not write production code until the user has approved the planning documents in plain language.

---

## Step 4: Build in slices, with acceptance tests the user can see

### Slice 1: proof
Goal: one messy pack goes in and one decision-ready summary comes out, on the desktop, with onboarding complete.
- Onboarding runs, model key tests pass, inbox connect works or is skipped, starter rules load, synthetic tour pack runs.
- Three synthetic packs ship, labelled synthetic on every screen: one complete, one with missing loss run years and a missing property schedule, one with conflicting business name and payroll figures.
- Upload, document sorting with manual correction, field extraction, checklist, completeness score with reasons, and summary all work on those three packs.
- Acceptance, in plain language: the user uploads a made-up pack, sees a score with every deduction listed, fixes a gap, re-runs, and sees the score rise. No code moves to Slice 2 until this passes.

### Slice 2: quality
Goal: extraction holds up on packs the builder did not design for, and the broker stops re-typing.
- Five more synthetic packs, varied layout, file type, and naming, including a spreadsheet statement of values and a scanned-style PDF.
- Evaluation page, extraction results pack by pack against hand-labelled expected values.
- Export: broker downloads verified facts as JSON or CSV and reuses them for the next carrier.
- Correction loop: a human correction is saved, the score re-runs automatically, and the correction is recorded.
- Carrier pack builder: from one verified fact set, build a carrier-specific pack, with that carrier checklist and supplemental forms.

### Slice 3: operations
Goal: the operations view.
- Dashboard: packs received, average score, top missing items, repeat gaps by carrier and document type, average days to quote, win rate by carrier.
- Follow-up draft history, so a viewer can see how a pack score improves after the broker fixes the listed gaps.
- Lifecycle and communication timeline, with reminders and SLAs.
- Record the short demo at this point.

---

## Step 5: Address every UX gap, with a test the user can see

Address every gap below. Do not mark a gap done until its acceptance test passes, in plain language, with the user watching or with a recorded demo.

1. Triage queue: submissions list sorts by deadline, effective date, and score, with filters by state, carrier, line, and owner. Urgent, incomplete packs show first.
2. Duplicate and renewal check: creating a submission warns if the same client and carrier already has an open submission, and asks whether this is a renewal or a new submission. A renewal loads the expiring policy and last year's loss runs as required items.
3. Client follow-up, separate from carrier follow-up: two drafts, one for the client in plain language, one for the carrier listing only missing or conflicting items. Both are logged when sent.
4. Correction loop: a human can correct any extracted field, the correction is saved with author and date, the score re-runs automatically, and the correction is recorded.
5. Send step, with proof: a real send action, not a label. Pick a carrier, attach the summary and the pack, record the exact pack version sent, the date, the carrier, and the channel, and keep proof of what was sent.
6. Pack versioning: every send creates a new pack version, v1, v2, with its own score, files, and summary. The timeline shows the score per version.
7. Reminders and SLAs: every submission in Awaiting quote or Follow-up needed has a next action, an owner, and a due date. Overdue items show clearly. Dashboard shows average days to quote by carrier.
8. Non-email replies: manual log entries for phone calls, portal messages, and meetings, with the same feedback form as email replies, so feedback enters the rules loop even when it did not arrive by email.
9. Assignment and handover: every submission has an owner, a handover note, and a comment thread.
10. Error and recovery states: clear next steps for a scanned PDF that OCR cannot read, a model key that fails, an inbox that disconnects, and a laptop that closes mid-upload. Drafts autosave, and the app resumes where the broker left off.
11. Existing data and migration, later slice: import from an existing folder of packs and from an agency management system, with a mapping step.

---

## Step 6: UI direction, clean and functional, research first

Do not start with a blank page. Research first, then mock up, then code. Record what you took from each reference in `docs/ui-spec.md`.

What clean means here: one primary action per screen, low-contrast chrome and high-contrast content, dense scannable tables, not cards everywhere, keyboard first, plain labels a broker already uses, every extracted value shows its source document and page in one click, empty states, error states, and loading states are designed, not left blank.

Palette and type, from the original project: Midnight Black #0A0A0A at 70 percent, Electric Blue #2563EB at 20 percent, Cantaloupe Orange #FF9F45 at 10 percent, sparingly. No blends, no gradients, no glow. Type: Inter, weights 400 and 500, 600 only for rare emphasis. 4px spacing grid. One accent per chart. No emoji as UI icons, use line icons from one set.

Inspirations to study, with what to take from each. Study these live, and record the specific pattern you took.
- Linear, https://linear.app: dense table, one row per item, keyboard first, command palette, low-contrast chrome. Take the submissions list and triage queue from Linear. Design system: https://getdesign.md/linear.app/design-md
- Raycast, https://raycast.com: list on the left, detail pane on the right, action bar at the bottom, footer hints. Take the submission detail view from Raycast.
- Superhuman, https://superhuman.com: speed, triage, keyboard-first, clear next action per item. Take the triage queue and next action from Superhuman.
- Notion, https://notion.com: clean sidebar, timeline view, rules library layout.
- Vercel, https://vercel.com: black and white precision, data-dense dashboard, status chips.
- Cytora, SortSpoke, and hyperexponential, underwriting workbenches: submission queue, triage, extraction review, one value flagged for a human to confirm, with its source beside it.

How to research UI, step by step:
- Fetch the DESIGN.md files for Linear, Superhuman, Vercel, and Notion from https://getdesign.md, repo https://github.com/VoltAgent/awesome-design-md.
- Note three patterns per app that fit this product, and one pattern per app that does not fit, with a reason.
- Build static mockups for the seven screens first, in HTML, with no logic, and get the user to approve them. Only then wire them to the Electron app.
- Run the design skills over the mockups, in this order: unslop, then Impeccable, then /taste, then Hallmark. Record each pass and what changed.
- Check the mockups at small size, because the score, the missing list, and the timeline must read on a laptop screen.

---

## Step 7: Skills to use, and gaps to name plainly

Use these skills from the AI skills repository, in this order, and record the install and the result in `docs/decisions.md`.
- security-audit, https://github.com/cloudflare/security-audit-skill, install `npx skills add https://github.com/cloudflare/security-audit-skill --skill security-audit`. Run it before release, and after every change that touches secrets, IPC, or storage.
- Modern Web Guidance, https://github.com/GoogleChrome/modern-web-guidance, install `npx modern-web-guidance@latest install`.
- Hallmark, https://github.com/nutlope/hallmark, install `npx skills add nutlope/hallmark -g`.
- Impeccable, https://github.com/pbakaus/impeccable, install `npx impeccable install`.
- /taste, https://github.com/Leonxlnx/taste-skill, install `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`.
- unslop, https://github.com/heydamir/unslop. Nine-pass audit, in order.
- Ponytail, https://github.com/DietrichGebert/ponytail. Keep the code small.
- Graphify, https://github.com/Graphify-Labs/graphify, install `uv tool install graphifyy` then `graphify install`. Note the official PyPI package is graphifyy with a double-y.
- Diagram Design, https://github.com/cathrynlavery/diagram-design, install `npx skills add cathrynlavery/diagram-design`.
- AI Iceberg, YEKAR Guide 03. Use its plain definitions for API keys and context in the onboarding copy.

Do not use MotionSites, Humanizer, Winston Talk Builder, Socratic Tutor, or ai-job-search for this build. Do not use Scrapling. Do not scrape carrier portals.

Gaps in the repository, to name plainly: there is no skill in the repository for Electron, for OAuth with Gmail and Outlook, for PDF extraction and OCR, for a local database, or for a rules engine and its tests. Use the official docs for those, Electron, Microsoft Graph, Google Gmail API, and the PDF and OCR libraries you pick, and do not invent a skill for them. Record the docs you used in `docs/api-connections.md`.

---

## Step 8: Tech stack, locked unless the user changes it

- Runtime: Electron, current supported release, with TypeScript throughout, one language across interface and backend.
- Interface: small desktop app, no heavy component library, native web platform features first.
- Storage: local SQLite file on the user's machine, with a clear schema in `docs/data-model.md`. No hosted database in version 1.
- Extraction: PDF text extraction first, OCR as a fallback for scanned pages, record which path each document took. Call a model only for extraction from messy layouts and for drafting the summary from verified fields. Keep the checklist and scoring in plain TypeScript rules code that anyone can read and test.
- Repo habits: commit in small steps that match the slices, one branch per slice, pull request in plain language, issues for known limits, tag Slice 1 as the first demo release.

---

## Step 9: Definition of done, and handover to the user

For every slice:
- Planning documents for that slice are approved by the user in plain language before code starts.
- All tests for that slice pass, and the evaluation page shows the results.
- The security-audit skill has run, and its findings are fixed or recorded as issues.
- The design skills have run over the mockups for that slice, and the changes are recorded.
- The demo uses synthetic data only, labelled on every screen, with no real client data, no real carrier logos, and no documents from any employer.
- The README is updated, the decision log is updated, and the release is tagged.

At the end, hand over:
- The working app, installed on the user's computer, with onboarding complete.
- The user guide, `USER-GUIDE.md`, in plain language, with no code in it.
- A one-page summary, in plain language: what the app does, what it does not do, how to add a rule, how to log carrier feedback, how to disconnect the inbox, and how to ask the agent for a change.
- The repo, with the placeholders filled in, and a note that says: "To change the platform name, the carriers, the lines, or the rules, ask your agent in plain language. Do not edit a file yourself."

---

## What not to do

- Do not write code before the planning documents are approved.
- Do not invent a value, a score, a carrier rule, or a client fact.
- Do not decide appetite, price, or accept or decline, in code, in copy, or in the interface.
- Do not store a secret in a plain file, in logs, or in the repo.
- Do not auto-send an email, in version 1. Drafts are copied out by a human.
- Do not scrape a carrier portal.
- Do not claim a result you did not measure on the test packs.
- Do not ask the user to read code, edit a config file, or use a terminal, unless they ask to.
- Do not show a raw tagged URL in the post or in the README. Put tagged links behind short display text.

---

## Sources

- GitHub Spec Kit, https://github.com/github/spec-kit
- BMAD-METHOD, https://github.com/bmad-code-org/BMAD-METHOD
- OpenSpec, https://github.com/Fission-AI/OpenSpec
- awesome-design-md, https://github.com/VoltAgent/awesome-design-md, at https://getdesign.md
- Electron security, https://blog.openreplay.com/add-authentication-electron-app/
- Electron security checklist, https://sik.limited/en/thinking/electron-security-preload-contextbridge-ipc
