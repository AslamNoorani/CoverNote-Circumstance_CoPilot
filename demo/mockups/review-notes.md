# Static Mockup Review Notes

**Date:** 2026-11-29  
**Scope:** Seven primary static HTML mockups plus submissions/rule-suggestion state variants under `demo/mockups/`  
**Status:** All four required passes were attempted in order. Manual unslop and Impeccable review completed; Taste's browser checker could not launch Chrome; Hallmark's static audit ran but its render tier was unavailable.

## Required design passes

Passes were run in the required order. Node.js v26.13.1, npm/npx 11.20.0, and Git 2.56.1 are available; Git was added from its per-user installation to the session PATH. `npx.ps1` is blocked by PowerShell execution policy, so npm commands were retried through `npx.cmd`. `winget` remains blocked by organization policy and was not bypassed.

| Order | Pass | Source | Exact attempt | Result |
|---|---|---|---|---|
| 1 | unslop (nine-pass audit) | https://github.com/heydamir/unslop | Installed under `.agents/skills/unslop`; followed `SKILL.md` and its nine passes across the static mockups | Completed as a manual nine-pass audit. Changes and deliberate exceptions are listed below. |
| 2 | Impeccable | https://github.com/pbakaus/impeccable | `npx impeccable install` (selected GitHub Copilot, project scope, and approved its hook); then `impeccable detect --json demo/mockups` | Installed successfully to `.github/skills/impeccable`; project hook installed. Deterministic detector ran and reported **35 findings**. A separate heuristic review was completed with the installed critique rubric; the detector and design assessments were kept separate until synthesis. |
| 3 | /taste (`design-taste-frontend`) | https://github.com/Leonxlnx/taste-skill | Initial consistency command above; retried with `CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`, then `CHROME_PATH=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` using the same checker arguments | Both retries exited before auditing with `Chrome exited early (0)`. Chrome and Edge processes were observed starting under Taste's isolated profile, but their Windows launcher process exited before the checker received the DevTools endpoint. This appears to be a Windows process-handoff incompatibility in the runner; no Taste findings were produced. The integrated-browser responsive sweep is separate and is not represented as a Taste result. |
| 4 | Hallmark | https://github.com/nutlope/hallmark | `npx.cmd --yes skills add nutlope/hallmark -g`; then `node %USERPROFILE%/.agents/skills/hallmark/scripts/sloplint.mjs demo/mockups/screen-1-submissions.html --genre modern-minimal --render --before --scope app` | Installed to the user-level Copilot skills directory. Initial static audit: 48 FAIL, 14 REFLEX, 3 WARN. After label/spacing corrections, static rerun: 44 FAIL, 5 REFLEX, 3 WARN. Render tier did not run because `puppeteer-core` was unavailable. Initial audit record is in `.hallmark/before.txt`; this was an audit, not a Hallmark redesign. |

Initial prerequisite discovery (later resolved for Git):

- Checked `node`, `npm`, `npx`, and `git` with `Get-Command`; Node was initially absent from PATH; Git was not discoverable.
- Verified the installed Node binaries directly: Node v26.13.1, npm 11.20.0, npx 11.20.0.
- Attempted `winget install --id OpenJS.NodeJS.LTS --exact --scope user --accept-package-agreements --accept-source-agreements`.
- Windows Package Manager returned: `This operation is disabled by Group Policy: Enable Windows Package Manager command line interfaces`.
- Git was later found at `%LOCALAPPDATA%\Programs\Git\cmd\git.exe` and verified as version 2.56.1; the Taste and Hallmark installers then completed.
- No attempt was made to bypass Group Policy or download a portable runtime.

The named tools were genuinely attempted. Taste's checker remains blocked by its Windows browser-process handoff; Hallmark's Puppeteer render tier remains unavailable. Do not describe either as a completed browser review. Hallmark's static findings include global policy rules that conflict with this approved, dense app design and must be interpreted rather than applied blindly.

## Unslop nine-pass record

Direction was already approved by Aslam: calm, exact, reassuring; a broker paper-file/evidence workspace; electric-blue source/page marker as the signature. No direction change was introduced.

1. **Spacing:** corrected shell, navigation, timeline, and action gaps to the 4px grid, removed a duplicate compact table-header sizing issue, and kept the synthetic paper's internal line rhythm intact.
2. **Color:** retained the approved neutral canvas, blue action/source accent, and semantic orange/green/red. No gradients, glows, or hue washes were present.
3. **Icons:** removed alert and checklist glyphs that repeated adjacent text statuses, and the empty-state pictogram. Kept the compact submission/rules navigation marks as a consistent set.
4. **Copy:** removed plus-sign decoration from action labels. Kept directional arrows only where they communicate navigation. Synthetic names, dates, and carrier facts remain clearly in the demo context.
5. **Type:** kept Inter because it is explicitly required by the approved design direction. Removed tracked uppercase treatment from eyebrows, navigation labels, table heads, and rule headers; maintained the compact hierarchy and readable 11px minimum table headers.
6. **Layout:** confirmed all 11 HTML pages at 1366px and 390px. No page/body horizontal overflow; mobile table uses labeled records and action rows wrap.
7. **Details:** used restrained borders, 6px surface corners, visible focus rings, and no decorative shadow/glow. Shared document/source marker remains the product signature.
8. **Visuals:** kept the evidence pane as a synthetic document facsimile; no decorative/generated imagery was added to these app screens.
9. **Motion:** kept the mockups static. They have no live data or state transitions for motion to explain; motion belongs in the later implemented app where it can be validated.

The pass used the installed skill checklist, not a generated unslop story or a separate nine-pass automated test. The browser sweep is the visual/layout validation.

## Impeccable findings and applied changes

Detector summary: **35 findings** across the static mockups. Findings included undersized functional labels (below 11px), 11px body text, borderline 4.4:1 muted-text contrast, and the `overused-font` flag for Inter. Inter is an explicit brand requirement in the supplied build pack and approved design direction, so that flag is recorded as an approved-constraint false positive rather than changed. Shared labels/metadata were increased, the muted color was darkened, and the stylesheet was repaired after browser validation caught duplicate rules. The JSON detector was run before these fixes; per the critique playbook, it was not run a second time in this review cycle.

Heuristic review (Assessment A, averaged across screens before the critique-driven refinements): **32/40, Good**. Lowest averages were Flexibility/Efficiency (2.1/4) and Help/Documentation (2.1/4). Cognitive-load hot spots were three simultaneous focus regions on the Rules screen and four visible onboarding cards. The first is now split into Rule Library and Suggestions states; optional onboarding integrations are collapsed. The score disclaimer is now adjacent to the completeness fraction; the unsent-message warning is shared above both draft tabs.

The independent heuristic review found:

- Rules screen had three simultaneous focus regions. Feedback review was separated into a Suggestions state, with a separate screen and tab.
- The completeness disclaimer was below the main score. It now sits directly above the fraction.
- Optional model/inbox setup competed with the required demo action. Connections are now collapsed under Optional integrations.
- Submissions lacked designed empty/error examples. Added empty and recoverable load-error variants.
- Communication warning appeared only with the carrier draft. A shared unsent/review warning now sits above both draft tabs.
- Mobile table rows initially overlapped and an action row overflowed. Rows now become labeled records on mobile and action groups wrap.

Remaining product-design questions for later planning: explain rule terms for first-time brokers, provide an explicit Settings destination/avatar menu, and define navigation/state persistence and keyboard shortcuts. The approved mockups are static, so loading/error interaction behavior still needs implementation tests.

The final responsive sweep covered 11 HTML pages at 1366px, 640px, and 390px after the latest shared CSS changes. Every page retained the synthetic-data label and reported `scrollWidth <= clientWidth`. Browser scrollbars reduce some viewport widths by 15px; document and body widths match the usable viewport at each size.

## Browser review performed (manual fallback, not a named pass)

- Opened the static mockup index and the submissions queue in the integrated browser.
- Inspected the queue at laptop width. Initial view clipped the due-date column; combined the next action and due date into one column and added fixed table tracks.
- Re-inspected the queue. Initial carrier names broke mid-word; adjusted wrapping to break at word boundaries.
- At 390px, the desktop table became unreadable. Converted rows to labeled compact records for mobile. Checked again and confirmed the page has no horizontal overflow beyond the usable viewport.
- Opened the completeness view at narrow width; checks remain individually readable and the summary continues below the fold.
- Opened the fact-review view at laptop width; fields and page-linked source preview fit side by side, with the conflict clearly called out.
- Added persistent `Synthetic demo data` labels to onboarding and rules screens, which contain demo references.
- Editor diagnostics for the mockup directory and review notes reported no errors.

Impeccable's detector and heuristic critique ran. Unslop's nine passes were applied manually. Taste's checker launch failed before review, and Hallmark's static audit ran without its render tier; both limitations are documented above. The integrated-browser sweep is separate from those tool results. The mockups remain static and contain no live integrations or behavior.
