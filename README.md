<div align="center">

# CoverNote & Circumstance

**A local-first desktop workbench for a commercial insurance broker.**
**It turns a messy submission pack into a decision-ready summary, with a completeness score and a reason for every gap.**

[![Electron](https://img.shields.io/badge/Electron-45.5.0-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Local-first](https://img.shields.io/badge/Local--first-No%20cloud%2C%20no%20account-2563EB)](docs/security.md)
[![Synthetic demo only](https://img.shields.io/badge/Demo-Synthetic%20data%20only-FF9F45)](docs/FEATURE-INVENTORY.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[What it does](#what-it-does) · [Try it in 3 commands](#try-it-in-3-commands) · [How it works](#how-it-works) · [Customise it](#customise-it-for-your-brokerage) · [Project status](#project-status) · [Safety](#safety-and-privacy)

</div>

![Start screen of the real app, showing Start with a synthetic pack](docs/assets/01-start.png)

*The real app, running locally on synthetic data. No account, no API key, no real client files.*

---

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [What it does not do](#what-it-does-not-do)
- [Try it in 3 commands](#try-it-in-3-commands)
- [How it works](#how-it-works)
- [Customise it for your brokerage](#customise-it-for-your-brokerage)
- [Project status](#project-status)
- [Repo map](#repo-map)
- [Planning documents](#planning-documents)
- [Contributing](#contributing)
- [License](#license)

---

## The problem

A commercial broker re-keys the same risk facts into several different carrier portals. The pack that reaches the underwriter is often incomplete or inconsistent, so the underwriter spends the first pass on paperwork instead of risk, and the business goes to the carrier that was easiest to submit to, not the one that priced it best.

The research behind this build:

- **90 percent** of agents have reduced business with a carrier due to friction around submissions. **74 percent** name re-keying risk data into multiple carrier portals as the top pain point. Source: Applied Systems and Ivans, 2026 Insurance Agency-Carrier Connectivity Trends survey, 702 independent agents, April to May 2026.
- Underwriters spend **70 percent** of time on work other than underwriting, with about **40 percent** on admin. Source: Accenture and The Institutes, P and C Underwriting Survey, 2021.

This project does not claim to fix the whole market. It fixes one side of it, the broker side, for one pack at a time.

---

## What it does

CoverNote & Circumstance is a desktop app that runs on the broker machine. It takes a messy submission pack, reads the key facts, checks the pack for completeness, and drafts a summary the broker can send to an underwriter.

| Step | What happens |
| --- | --- |
| **1. Intake** | Drop in a pack, PDF, DOCX, XLSX, CSV, JPG, or PNG, in any order. The app reads the documents locally, with OCR for scanned pages. |
| **2. Facts** | Every fact shows next to the document and page it came from, so a human can verify it in one click. A conflict stays visible until a broker resolves it. |
| **3. Completeness** | The pack gets a score, starting at 100, with a reason for every deduction, and a missing documents checklist. |
| **4. Summary** | The app drafts a decision-ready summary, with the business, the exposures, the loss history, and the open questions, in that order. |
| **5. Drafts** | Separate unsent drafts for the client and the carrier, saved locally. Nothing is sent from this app. |

![Three synthetic packs, one ready and two needing follow-up](docs/assets/02-submissions.png)

*Three synthetic packs in the demo. Copper Kettle Fabrication is ready, 3 of 3 checks. Fern and Finch Workshop needs follow-up, 1 of 3 checks. Mosaic Industrial Arts needs follow-up, with a conflict to resolve.*

![Completeness screen, 3 of 3 checks satisfied for Copper Kettle Fabrication](docs/assets/03-completeness.png)

*Completeness for Copper Kettle Fabrication, 3 of 3 applicable checks satisfied, with the source for each check. This measures document completeness only. It is not an underwriting decision.*

---

## What it does not do

| It does not | Why it matters |
| --- | --- |
| Make underwriting decisions | It never decides appetite, price, or accept or decline. A human sends the pack. A human makes the underwriting decision. |
| Invent a missing value | A missing value stays blank, and appears as an open question. |
| Send email or talk to a carrier | There is no send action, no inbox, and no carrier connection. Drafts stay local and unsent. |
| Use real client data in the demo | The demo uses fabricated data only. Do not import real client documents. |

---

## Try it in 3 commands

You need Node.js 20 or later and npm. No account, no API key, and no model connection are needed for the demo.

```bash
git clone https://github.com/AslamNoorani/CoverNote-Circumstance_CoPilot.git
cd CoverNote-Circumstance_CoPilot
npm install
npm run dev
```

Then choose **Start synthetic demo**. The app opens three fabricated packs. Open one, review its facts, open **Completeness**, and choose **Run and save evaluation**.

Verify the build the same way the repo does:

```bash
npm run typecheck
npm run build
npm run test:unit
npm run evaluate:packs
```

Expected output, verified locally on November 30, 2026:

- Typecheck passes
- Build passes
- Unit tests: **56 passed, 0 failed**
- Synthetic pack evaluation: **3 of 3 packs passing**

The Electron smoke test, `npm run test:e2e`, covers onboarding, all three packs, evaluation history, fact resolution, local drafts, activity, and reset. It timed out once in this local environment, so run it on your own machine and report what you see.

---

## How it works

### The workflow, in order

1. **Start with a synthetic pack.** No key, account connection, or real client files are used in the tour.
2. **Review the facts.** Each fact links to its source document and page. Confirm a value, save a correction, or resolve a conflict.
3. **Check completeness.** Each requirement lists its status, its reason, and its source. A missing pack can be updated with the bundled synthetic examples.
4. **Run and save the evaluation.** The result is saved as an immutable snapshot for that pack version.
5. **Draft the follow-up.** Use **Summary** for the confirmed facts, missing items, and unresolved conflicts. Use **Drafts** for separate unsent client and carrier text.

### The completeness rules

The starter rules are fixed, deterministic, and versioned, in [`config/rules-starter.yaml`](config/rules-starter.yaml). They check, for Property and Commercial Auto, new business:

- Completed application present
- Requested loss runs present, five years in the starter defaults
- Property schedule present, where applicable

Every deduction lists its document, its field, and its rule. A rule change keeps its source, its date, and its version. Adding, editing, or retiring rules in the UI is not implemented in Slice 1. That work is planned for Slice 2, with carrier feedback.

### The tech, in one paragraph

Electron with TypeScript, plain HTML and CSS in the renderer, no React, no Python. Local SQLite with `better-sqlite3`. Local extraction with `pdfjs-dist` for PDF, `mammoth` for DOCX, `csv-parse` for CSV, and `tesseract.js` for OCR. XLSX intake is accepted, but XLSX extraction is not implemented in Slice 1. No network calls in the demo. Google and Outlook appear only as disconnected future connection entry points.

---

## Customise it for your brokerage

You do not need to edit code to make this yours. Give this file, along with the repo, to your own agent or model, for example Claude Code, Codex, or Cursor:

**[`AGENT-BUILD-PACK.md`](AGENT-BUILD-PACK.md)**

It interviews you in plain language, one section at a time, about your platform name, your carriers, your lines, what complete means to you, your inbox, and your model provider, then it customises the project for you, on your own computer. Your answers live in [`config/user-settings.yaml`](config/user-settings.yaml), [`config/carriers.yaml`](config/carriers.yaml), and [`config/rules-starter.yaml`](config/rules-starter.yaml). Your API key, if you ever add one, lives in OS secure storage only, never in a file or in the repo.

There is no built-in setup agent in the app. The file plus the repo is the setup mechanism.

For a plain-language guide to using the app, with no code, read [`USER-GUIDE.md`](USER-GUIDE.md).

---

## Project status

**Slice 1 is built and verified on synthetic data. Slice 2 is planned, not built.**

| Slice | Status |
| --- | --- |
| Slice 1, intake, local extraction with source tracing, completeness score with reasons, fixed starter rules, evaluation history, drafts, activity | Done, 3 of 3 synthetic packs passing |
| Slice 2, carrier feedback, rule editing in the UI, carrier-specific rules | Planned, not implemented |
| Slice 2, send action, inbox connection, full lifecycle workflow | Planned, not implemented |
| Security audit | Blocked, pending a sandboxed audit, S1-13 |
| Owner acceptance | Pending Aslam acceptance, S1-14 |

See [`docs/FEATURE-INVENTORY.md`](docs/FEATURE-INVENTORY.md) for the full feature-by-feature inventory, with what is implemented, partial, and not implemented, and the verification evidence for each one. See [`docs/decisions.md`](docs/decisions.md) for the decisions behind the build, and [`docs/risks.md`](docs/risks.md) for the open risks.

Do not use this repo with real client documents, and do not distribute it as a production application, until the security audit and the owner acceptance are recorded.

---

## Repo map

A visitor who wants to run the app needs only the files below. Nothing else is in the repo.

```
CoverNote-Circumstance_CoPilot/
├── README.md                 This file
├── LICENSE                   MIT license
├── AGENT-BUILD-PACK.md       The one file to give your agent to customise it
├── USER-GUIDE.md             Plain-language guide, no code
├── package.json              Scripts, Electron 45, TypeScript 5.9
├── app/                      Electron main, preload, renderer, extraction, rules, storage
├── config/                   Your platform name, carriers, lines, and starter rules
├── demo/mockups/             Static HTML mockups for screens 0 to 6, with review notes
├── docs/                     Planning documents, see below
├── docs/assets/              Screenshots used in this README, from the real app
├── sample-data/              Three synthetic packs, complete, missing documents, conflicting facts
├── scripts/                  Pack evaluation runner
├── artifacts/                Generated evaluation results, 3 of 3 packs passing
└── tests/                    Unit tests and the Electron smoke test
```

Files that are **not** in the repo, and why:

- `node_modules/`, `out/`, `dist/`, and test output are generated locally, and are ignored by `.gitignore`. Run `npm install` and `npm run build` to create them.
- No `.env` file is included, and no API key is needed for the demo. Keys live in OS secure storage only, never in the repo.
- The five Impeccable agent workflow files that were in `.github/agents/` have been removed. They were a design-review agent workflow from the builder machine, not files a person needs to run the app, and they are not planning documents.

---

## Planning documents

Every claim in this README is backed by a planning document in [`docs/`](docs/). The planning method is GitHub Spec Kit as primary, BMAD as a review lens, and OpenSpec for changes after version 1.

| Document | What it covers |
| --- | --- |
| [constitution.md](docs/constitution.md) | Project principles and non-negotiables |
| [prd.md](docs/prd.md) | Product requirements |
| [FEATURE-INVENTORY.md](docs/FEATURE-INVENTORY.md) | What is implemented, partial, and not implemented |
| [ui-spec.md](docs/ui-spec.md) | UI specification |
| [DESIGN.md](docs/DESIGN.md) | Design direction |
| [architecture.md](docs/architecture.md) | Architecture plan |
| [data-model.md](docs/data-model.md) | Data model |
| [api-connections.md](docs/api-connections.md) | API connections plan |
| [security.md](docs/security.md) | Security plan and open gates |
| [test-strategy.md](docs/test-strategy.md) | Test strategy |
| [tasks.md](docs/tasks.md) | Dependency-ordered task plan |
| [risks.md](docs/risks.md) | Risk register |
| [decisions.md](docs/decisions.md) | Decision log |
| [clarifications.md](docs/clarifications.md) | Open clarifications and research |

---

## Contributing

Issues and pull requests are welcome. Keep the demo synthetic only, with no real client, employer, carrier-portal, or account data in code, tests, mockups, screenshots, or issue reports. Keep every deduction auditable back to its document, field, and rule. Run `npm run typecheck`, `npm run build`, and `npm run test:unit` before opening a pull request, and report the results in the pull request.

---

## License

MIT, see [LICENSE](LICENSE). Copyright 2026 Mohamed Aslam.
