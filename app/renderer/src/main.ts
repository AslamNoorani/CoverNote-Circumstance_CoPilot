import './styles.css';
import completePackData from '../../../sample-data/pack-complete/manifest.json';
import missingPackData from '../../../sample-data/pack-missing-documents/manifest.json';
import conflictPackData from '../../../sample-data/pack-conflicting-facts/manifest.json';
import completeApplication from '../../../sample-data/pack-complete/source/application.txt?raw';
import completeLossRuns from '../../../sample-data/pack-complete/source/loss-runs.txt?raw';
import completePropertySchedule from '../../../sample-data/pack-complete/source/property-schedule.txt?raw';
import missingApplication from '../../../sample-data/pack-missing-documents/source/application.txt?raw';
import conflictApplication from '../../../sample-data/pack-conflicting-facts/source/application.txt?raw';
import conflictProfile from '../../../sample-data/pack-conflicting-facts/source/business-profile.txt?raw';
import conflictLossRuns from '../../../sample-data/pack-conflicting-facts/source/loss-runs.txt?raw';
import conflictPropertySchedule from '../../../sample-data/pack-conflicting-facts/source/property-schedule.txt?raw';
import { evaluateCompleteness, type CompletenessInput, type StarterRuleKey } from '../../rules/completeness';

interface DemoManifest {
  manifestVersion: 1;
  packId: string;
  displayName: string;
  synthetic: true;
  line: 'property' | 'commercial_auto';
  sourceDocuments: Array<{ id: string; fileName: string; path: string; documentType: string; sourcePage: number }>;
  facts: Array<{
    fieldKey: string;
    status: 'confirmed' | 'conflicting';
    values: Array<{ value: string; documentId: string; page: number }>;
  }>;
  evaluationInput: CompletenessInput;
}

interface TourDocument {
  id: string;
  type: string;
  fileName: string;
  path: string;
  sourcePage: number;
  evidenceEligible: boolean;
  processingStatus: string;
  databasePersisted: boolean;
  syntheticFixture: boolean;
  extraction?: {
    extractionId: string;
    status: 'readable' | 'unreadable' | 'unsupported';
    method: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
    syntheticSuggestion: true;
    pages: Array<{ pageNumber: number | null; sourceUnit: 'page' | 'row' | 'document'; text: string }>;
    errorCode?: string;
  };
}

interface PackState {
  documents: TourDocument[];
  unresolvedConflicts: string[];
  resolvedFacts: Record<string, string>;
  factReviewStates: Record<string, 'confirmed' | 'corrected'>;
  selectedDocumentId: string;
  activeTab: 'Documents' | 'Facts' | 'Completeness' | 'Summary' | 'Drafts' | 'Activity';
  clientDraft: string;
  carrierDraft: string;
  savedDrafts: boolean;
  draftsLoaded: boolean;
  draftMessage: string;
  notApplicableReasons: Partial<Record<StarterRuleKey, string>>;
  intakeMessage: string;
  evaluationHistory: Array<{
    id: string;
    status: 'needs_follow_up' | 'ready' | 'ready_with_warning' | 'unable_to_evaluate';
    satisfiedApplicableCount: number;
    totalApplicableCount: number;
    evaluatedAt: string;
    blockingReasons: string[];
    checks: Array<{ ruleVersionId: string; reason: string; outcome: string; humanApplicabilityReason: string | null }>;
  }>;
  evaluationMessage: string;
  timeline: Array<{
    id: string;
    packVersionNumber: number | null;
    eventType: string;
    occurredAt: string;
    summary: string;
  }>;
  deletionFailed: boolean;
}

const manifests = [completePackData, missingPackData, conflictPackData] as unknown as DemoManifest[];
const documentTypeValues: readonly DemoDocumentType[] = [
  'completed_application',
  'loss_runs',
  'property_schedule',
  'vehicle_schedule',
  'other',
];
for (const manifest of manifests) {
  if (manifest.manifestVersion !== 1 || manifest.synthetic !== true || !manifest.packId || !manifest.sourceDocuments.length) {
    throw new Error(`Invalid bundled synthetic pack manifest: ${manifest.packId || 'unknown pack'}`);
  }
}

const sourceTextByPackAndDocument: Record<string, Record<string, string>> = {
  'pack-complete': { app: completeApplication, loss: completeLossRuns, property: completePropertySchedule },
  'pack-missing-documents': { app: missingApplication },
  'pack-conflicting-facts': {
    app: conflictApplication,
    profile: conflictProfile,
    loss: conflictLossRuns,
    property: conflictPropertySchedule,
  },
};

const appRoot = (() => {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Application root is missing.');
  return root;
})();

let tourStarted = false;
let selectedPackId: string | null = null;
let showingSettings = false;
let appVersion = 'Loading version';
const packStates = new Map<string, PackState>();

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function slug(value: string): string {
  return value.replace(/_/g, ' ');
}

function getPackState(manifest: DemoManifest): PackState {
  let state = packStates.get(manifest.packId);
  if (state) {
    return state;
  }

  state = {
    documents: manifest.evaluationInput.documents.map((document) => {
      const source = manifest.sourceDocuments.find((item) => item.id === document.id);
      return {
        id: document.id,
        type: document.type,
        fileName: source?.fileName ?? document.type,
        path: source?.path ?? '',
        sourcePage: source?.sourcePage ?? 1,
        evidenceEligible: true,
        processingStatus: 'readable',
        databasePersisted: false,
        syntheticFixture: true,
      };
    }),
    unresolvedConflicts: [...(manifest.evaluationInput.unresolvedRequiredFieldConflicts ?? [])],
    resolvedFacts: {},
    factReviewStates: {},
    selectedDocumentId: manifest.sourceDocuments[0]?.id ?? '',
    activeTab: 'Documents',
    clientDraft: '',
    carrierDraft: '',
    savedDrafts: false,
    draftsLoaded: false,
    draftMessage: '',
    notApplicableReasons: {},
    intakeMessage: '',
    evaluationHistory: [],
    evaluationMessage: '',
    timeline: [],
    deletionFailed: false,
  };
  packStates.set(manifest.packId, state);
  return state;
}

function getEvaluation(manifest: DemoManifest, state: PackState) {
  return evaluateCompleteness({
    ...manifest.evaluationInput,
    documents: state.documents.filter((document) => document.evidenceEligible).map(({ id, type }) => ({ id, type })),
    unresolvedRequiredFieldConflicts: state.unresolvedConflicts,
    notApplicableReasons: state.notApplicableReasons,
  });
}

function statusLabel(status: string): string {
  if (status === 'ready') return 'Ready';
  if (status === 'needs_follow_up') return 'Needs follow-up';
  if (status === 'ready_with_warning') return 'Ready with warning';
  return 'Unable to evaluate';
}

function statusClass(status: string): string {
  if (status === 'ready') return 'status status-ready';
  if (status === 'needs_follow_up') return 'status status-attention';
  if (status === 'ready_with_warning') return 'status status-warning';
  return 'status status-unavailable';
}

function renderOnboarding(): string {
  return `
    <main class="onboarding" aria-labelledby="welcome-title">
      <header class="onboarding-header">
        <p class="wordmark">CoverNote <span>&amp;</span> Circumstance</p>
        <span class="local-label">Local workspace</span>
      </header>
      <section class="onboarding-content">
        <p class="eyebrow">Aslam &amp; the Fine Print · Ontario, Canada</p>
        <h1 id="welcome-title">Start with a synthetic pack.</h1>
        <p class="onboarding-intro">Review fabricated submissions, see why each requirement passes or needs follow-up, and try a correction without connecting an account.</p>
        <div class="setup-grid" aria-label="Workspace setup">
          <div class="setup-row"><span>Lines</span><strong>Property · Commercial Auto</strong></div>
          <div class="setup-row"><span>Model provider</span><strong>Not connected · optional</strong></div>
          <div class="setup-row"><span>Google inbox</span><strong>Not connected</strong></div>
          <div class="setup-row"><span>Outlook inbox</span><strong>Not connected</strong></div>
        </div>
        <div class="demo-notice"><span class="synthetic-mark" aria-hidden="true">S</span><div><strong>Synthetic demo data</strong><p>No key, account connection, or real client files are used in this tour.</p></div></div>
        <button class="button button-primary" data-action="start-demo">Start synthetic demo <span aria-hidden="true">→</span></button>
      </section>
      <footer class="onboarding-footer"><span>Local tour · changes reset when the app closes</span><span id="app-version">${escapeHtml(appVersion)}</span></footer>
    </main>`;
}

function renderSidebar(): string {
  return `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">C</span><span>CoverNote <b>&amp;</b><br />Circumstance</span></div>
      <div class="workspace-chip"><span class="online-dot"></span> Local workspace</div>
      <nav class="primary-nav" aria-label="Workspace">
        <button class="nav-item ${showingSettings ? '' : 'is-active'}" data-action="show-submissions"><span class="nav-icon" aria-hidden="true">▤</span>Submissions</button>
        <button class="nav-item ${showingSettings ? 'is-active' : ''}" data-action="show-settings"><span class="nav-icon" aria-hidden="true">⚙</span>Settings</button>
      </nav>
      <div class="sidebar-bottom"><span class="synthetic-mark" aria-hidden="true">S</span><div><strong>Synthetic demo data</strong><small>Tour resets when app closes</small></div></div>
    </aside>`;
}

function renderTopbar(title: string, pack?: DemoManifest): string {
  return `
    <header class="topbar">
      <div><p class="topbar-context">${pack ? 'Submission' : 'Workspace'}</p><h1>${escapeHtml(title)}</h1></div>
      <div class="topbar-actions">
        ${pack ? '<span class="synthetic-badge"><span aria-hidden="true">S</span> Synthetic demo data</span>' : ''}
        <span class="version-label" id="app-version">${escapeHtml(appVersion)}</span>
      </div>
    </header>`;
}

function renderSubmissionList(): string {
  const rows = manifests.map((manifest) => {
    const state = getPackState(manifest);
    const result = getEvaluation(manifest, state);
    const satisfied = result.fraction
      ? `${result.fraction.satisfied} of ${result.fraction.total} checks`
      : 'Unable to evaluate';
    return `
      <tr>
        <td><strong>${escapeHtml(manifest.displayName)}</strong><small>New business · ${manifest.line === 'property' ? 'Property' : 'Commercial Auto'}</small></td>
        <td><span class="${statusClass(result.status)}">${statusLabel(result.status)}</span><small>${satisfied}</small></td>
        <td><button class="button button-secondary row-action" aria-label="Open ${escapeHtml(manifest.displayName)}" data-action="open-pack" data-pack-id="${escapeHtml(manifest.packId)}">Open <span aria-hidden="true">→</span></button></td>
      </tr>`;
  }).join('');

  return `
    ${renderTopbar('Submissions')}
    <div class="page-content">
      <div class="page-heading"><div><p class="eyebrow">Demo workspace</p><h2>Three packs, three different reviews</h2><p>Each submission is fabricated. Open a pack to inspect its sources, facts, and checklist.</p></div><span class="count-label">3 synthetic packs</span></div>
      <div class="table-wrap"><table class="submission-table"><thead><tr><th>Client / submission</th><th>Completeness</th><th><span class="sr-only">Action</span></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="boundary-note"><span aria-hidden="true">i</span><p>This tour uses bundled text excerpts. It does not import files, run a parser, contact providers, or send messages.</p></div>
    </div>`;
}

function documentSourceText(manifest: DemoManifest, document: TourDocument): string {
  if (!document.evidenceEligible) {
    return 'This file is stored locally. Extracted suggestions appear separately below and do not count as evidence until a broker confirms a fact.';
  }
  if (document.syntheticFixture && document.databasePersisted) {
    const sourcePack = manifests.find((candidate) =>
      candidate.sourceDocuments.some((source) => source.documentType === document.type),
    );
    const source = sourcePack?.sourceDocuments.find((item) => item.documentType === document.type);
    if (source && sourcePack) return sourceTextByPackAndDocument[sourcePack.packId]?.[source.id] ?? '';
  }
  return sourceTextByPackAndDocument[manifest.packId]?.[document.id]
    ?? sourceTextByPackAndDocument['pack-complete']?.[document.id]
    ?? 'Synthetic demo source excerpt. No external document was imported.';
}

function renderDocumentTab(manifest: DemoManifest, state: PackState): string {
  const sourceDocument = state.documents.find((document) => document.id === state.selectedDocumentId) ?? state.documents[0];
  const rows = state.documents.map((document) => `
    <tr class="${sourceDocument?.id === document.id ? 'selected-row' : ''}">
      <td><button class="document-name" data-action="select-document" data-document-id="${escapeHtml(document.id)}">${escapeHtml(document.fileName)}</button><small>${document.syntheticFixture ? 'Bundled synthetic excerpt' : document.databasePersisted ? 'Local copy' : 'Bundled synthetic excerpt'} · ${document.evidenceEligible ? `page ${document.sourcePage}` : 'source page unavailable'}</small></td>
      <td><label class="sr-only" for="type-${escapeHtml(document.id)}">Document type for ${escapeHtml(document.fileName)}</label><select id="type-${escapeHtml(document.id)}" data-document-type="${escapeHtml(document.id)}"><option value="completed_application" ${document.type === 'completed_application' ? 'selected' : ''}>Application</option><option value="loss_runs" ${document.type === 'loss_runs' ? 'selected' : ''}>Loss runs</option><option value="property_schedule" ${document.type === 'property_schedule' ? 'selected' : ''}>Property schedule</option><option value="vehicle_schedule" ${document.type === 'vehicle_schedule' ? 'selected' : ''}>Vehicle schedule</option><option value="other" ${document.type === 'other' ? 'selected' : ''}>Other</option></select></td>
      <td><span class="text-state ${document.evidenceEligible ? '' : 'text-pending'}">${escapeHtml(document.databasePersisted && !document.syntheticFixture ? document.extraction ? `${document.extraction.status} · ${document.extraction.method}` : `Not processed · ${document.processingStatus}` : 'Reviewed synthetic source')}</span>${document.databasePersisted && !document.syntheticFixture && !document.extraction ? `<button class="text-button extract-action" data-action="extract-document" data-document-id="${escapeHtml(document.id)}">Extract locally</button>` : ''}</td>
    </tr>`).join('');

  return `
    <div class="work-grid">
      <section class="work-pane" aria-labelledby="documents-title">
        <div class="pane-heading"><div><h3 id="documents-title">Documents</h3><p>Bundled excerpts and local files</p></div><span class="count-label">${state.documents.length} items</span></div>
        <div class="intake-toolbar"><button class="button button-secondary" data-action="select-files">Choose files</button><button class="button button-secondary" data-action="reset-pack">${state.deletionFailed ? 'Retry pack reset' : 'Reset synthetic pack'}</button><span>PDF, DOCX, XLSX, CSV, JPG, PNG · current guardrails: 20 files, 20 MiB each, 100 MiB total; parser limits pending review</span></div>
        ${state.intakeMessage ? `<p class="intake-message" role="status">${escapeHtml(state.intakeMessage)}</p>` : ''}
        ${state.documents.length ? `<div class="table-wrap"><table class="document-table"><thead><tr><th>Source file</th><th>Document type</th><th>State</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty-note">No bundled source excerpts are attached to this pack.</p>'}
        <p class="helper-note">Selected files are copied without changing the original. They remain ineligible as evidence until local extraction and broker review are implemented.</p>
      </section>
      <aside class="source-pane" aria-label="Synthetic source preview">
        <div class="source-heading"><div><p class="eyebrow">Source preview</p><strong>${sourceDocument ? escapeHtml(sourceDocument.fileName) : 'No source selected'}</strong></div>${sourceDocument ? `<span>p. ${sourceDocument.sourcePage}</span>` : ''}</div>
        <pre>${sourceDocument ? escapeHtml(documentSourceText(manifest, sourceDocument)) : 'Select a source file to review its fabricated excerpt.'}</pre>
        <span class="source-footer">${sourceDocument?.syntheticFixture ? 'Synthetic fixture · curated source' : 'Local copy · source not previewed · extraction is suggestion-only'}</span>
        ${renderExtractionResult(sourceDocument)}
      </aside>
    </div>`;
}

function renderFactsTab(manifest: DemoManifest, state: PackState): string {
  const facts = manifest.facts.map((fact) => {
    const resolved = state.resolvedFacts[fact.fieldKey];
    const hasConflict = state.unresolvedConflicts.includes(fact.fieldKey);
    const values = fact.values.map((candidate) => {
      const source = manifest.sourceDocuments.find((document) => document.id === candidate.documentId);
      if (resolved === candidate.value) {
        return `<div class="fact-value chosen"><strong>${escapeHtml(candidate.value)}</strong><span>Resolved by broker</span><small>${escapeHtml(source?.fileName ?? 'Synthetic source')} · p. ${candidate.page}</small></div>`;
      }
      if (!hasConflict) return `<div class="fact-value"><strong>${escapeHtml(candidate.value)}</strong><small>${escapeHtml(source?.fileName ?? 'Synthetic source')} · p. ${candidate.page}</small></div>`;
      const sourceName = source?.fileName.toLowerCase().includes('application') ? 'application' : 'business profile';
      return `<div class="fact-value"><strong>${escapeHtml(candidate.value)}</strong><small>${escapeHtml(source?.fileName ?? 'Synthetic source')} · p. ${candidate.page}</small><button class="text-button" data-action="review-fact" data-review-action="resolve" data-field-key="${escapeHtml(fact.fieldKey)}" data-value="${escapeHtml(candidate.value)}">Use ${sourceName} value</button></div>`;
    }).join('');
    const stateLabel = hasConflict
      ? 'Conflict · human review required'
      : resolved
        ? `${state.factReviewStates[fact.fieldKey] === 'corrected' ? 'Corrected' : 'Confirmed'} by broker`
        : 'Suggested synthetic value · broker review needed';
    const valueMarkup = resolved && !hasConflict
      ? `<div class="fact-value chosen"><strong>${escapeHtml(resolved)}</strong><span>Resolved by broker</span></div>`
      : values || `<div class="fact-value"><strong>Unavailable</strong></div>`;
    const actions = hasConflict || resolved
      ? ''
      : `<div class="fact-review-actions"><button class="button button-secondary compact-button" data-action="review-fact" data-review-action="confirm" data-field-key="${escapeHtml(fact.fieldKey)}" data-value="${escapeHtml(fact.values[0]?.value ?? '')}">Confirm value</button><label class="correction-input"><span class="sr-only">Correct ${escapeHtml(slug(fact.fieldKey))}</span><input type="text" data-correction-field="${escapeHtml(fact.fieldKey)}" value="${escapeHtml(fact.values[0]?.value ?? '')}" /></label><button class="text-button" data-action="review-fact" data-review-action="correct" data-field-key="${escapeHtml(fact.fieldKey)}">Save correction</button></div>`;
    return `<article class="fact-row" data-fact-row="${escapeHtml(fact.fieldKey)}"><div class="fact-label"><strong>${escapeHtml(slug(fact.fieldKey))}</strong><span class="fact-state ${hasConflict ? 'fact-conflict' : ''}">${stateLabel}</span></div><div class="fact-values">${valueMarkup}${actions}</div></article>`;
  }).join('');

  return `<section class="review-pane"><div class="pane-heading"><div><h3>Fact review</h3><p>Suggestions remain unconfirmed until you review them.</p></div></div>${facts}<p class="helper-note">Confirmations and corrections are saved with source-page references and history. Extraction never changes completeness by itself.</p></section>`;
}

function renderCompletenessTab(manifest: DemoManifest, state: PackState): string {
  const result = getEvaluation(manifest, state);
  const latestSaved = state.evaluationHistory[0];
  const checks = result.checks.map((check) => {
    const document = check.supportingDocumentId
      ? state.documents.find((item) => item.id === check.supportingDocumentId)
      : undefined;
    const outcomeText = check.outcome === 'satisfied' ? 'Present' : check.outcome === 'missing' ? 'Missing' : check.outcome === 'not_applicable' ? 'Not applicable' : 'Unable to evaluate';
    const addAction = check.outcome === 'missing' && ['loss_runs', 'property_schedule'].includes(check.requiredDocument)
      ? `<button class="button button-secondary compact-button" data-action="add-evidence" data-document-type="${escapeHtml(check.requiredDocument)}">Add synthetic ${escapeHtml(slug(check.requiredDocument))}</button>`
      : '';
    const naAction = check.outcome === 'missing' && check.reason === 'A non-empty broker-entered not-applicable reason is required.'
      ? `<label class="na-reason-field">Broker reason<textarea data-na-reason="${escapeHtml(check.ruleKey)}" rows="2">${escapeHtml(state.notApplicableReasons[check.ruleKey] ?? '')}</textarea></label><button class="button button-secondary compact-button" data-action="save-na-reason" data-rule-key="${escapeHtml(check.ruleKey)}">Save reason and evaluate</button>`
      : '';
    return `<article class="check-row"><span class="check-mark ${check.outcome === 'satisfied' ? 'mark-good' : 'mark-missing'}" aria-hidden="true">${check.outcome === 'satisfied' ? '✓' : check.outcome === 'missing' ? '!' : '–'}</span><div class="check-copy"><div class="check-title"><strong>${escapeHtml(check.reason.replace(/^Required document (is present|is missing):? ?/, '').replace(/\.$/, '') || slug(check.ruleKey))}</strong><span class="check-outcome ${check.outcome === 'satisfied' ? 'outcome-good' : 'outcome-missing'}">${outcomeText}</span></div><p>${escapeHtml(check.reason)}${document ? ` · ${escapeHtml(document.fileName)} · p. ${document.sourcePage}` : ''}</p>${addAction}${naAction}</div></article>`;
  }).join('');
  const conflictRows = state.unresolvedConflicts.map((fieldKey) => `<li>Unresolved required-field conflict: ${escapeHtml(slug(fieldKey))}</li>`).join('');
  const count = result.fraction ? `${result.fraction.satisfied} of ${result.fraction.total} applicable checks` : 'Unable to evaluate';

  return `
    <section class="evaluation-pane">
      ${latestSaved ? `<section class="canonical-evaluation"><div class="result-banner"><div><p class="eyebrow">Latest saved evaluation</p><strong class="result-count">${latestSaved.status === 'unable_to_evaluate' ? 'No numeric fraction available' : `${latestSaved.satisfiedApplicableCount} of ${latestSaved.totalApplicableCount} applicable checks`}</strong><p>${escapeHtml(new Date(latestSaved.evaluatedAt).toLocaleString())}</p></div><span class="${statusClass(latestSaved.status)}">${statusLabel(latestSaved.status)}</span></div>${latestSaved.blockingReasons.length ? `<div class="blocking-box"><strong>Evaluation blockers</strong><ul>${latestSaved.blockingReasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join('')}</ul></div>` : ''}<ul class="evaluation-history-checks">${latestSaved.checks.map((check) => `<li><strong>${escapeHtml(check.outcome.replace(/_/g, ' '))}:</strong> ${escapeHtml(check.reason)} <small>Rule ${escapeHtml(check.ruleVersionId)}</small>${check.humanApplicabilityReason ? ` Human applicability: ${escapeHtml(check.humanApplicabilityReason)}` : ''}</li>`).join('')}</ul></section>` : ''}
      <p class="eyebrow">${latestSaved ? 'Current preview · not yet saved' : 'Current completeness preview'}</p>
      <div class="result-banner"><div><p class="eyebrow">Document completeness</p><strong class="result-count">${count}</strong><p>Applicable requirements satisfied</p></div><span class="${statusClass(result.status)}">${statusLabel(result.status)}</span></div>
      <h3>Required checks</h3>
      <div class="check-list">${checks}</div>
      ${conflictRows ? `<div class="blocking-box"><strong>Needs human review</strong><ul>${conflictRows}</ul></div>` : ''}
      <div class="evaluation-actions"><p>This measures document completeness only. It is not an underwriting or carrier decision.</p><button class="button button-primary" data-action="rerun">Run and save evaluation</button></div>
      ${state.evaluationMessage ? `<p class="intake-message" role="status">${escapeHtml(state.evaluationMessage)}</p>` : ''}
      ${renderEvaluationHistory(state)}
    </section>`;
}

function renderEvaluationHistory(state: PackState): string {
  if (state.evaluationHistory.length === 0) {
    return '<section class="saved-evaluations"><h3>Saved evaluations</h3><p class="empty-note">No saved evaluation yet. Run completeness to create an immutable snapshot.</p></section>';
  }
  const evaluations = state.evaluationHistory.map((evaluation) => {
    const fraction = evaluation.status === 'unable_to_evaluate'
      ? 'No numeric fraction available'
      : `${evaluation.satisfiedApplicableCount} of ${evaluation.totalApplicableCount} applicable checks`;
    const blockers = evaluation.blockingReasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join('');
    const checks = evaluation.checks.map((check) => `<li><strong>${escapeHtml(check.outcome.replace(/_/g, ' '))}:</strong> ${escapeHtml(check.reason)}${check.humanApplicabilityReason ? ` Human reason: ${escapeHtml(check.humanApplicabilityReason)}` : ''}</li>`).join('');
    return `<article class="saved-evaluation"><div class="saved-evaluation-heading"><strong>${escapeHtml(statusLabel(evaluation.status))}</strong><span>${fraction}</span><time>${escapeHtml(new Date(evaluation.evaluatedAt).toLocaleString())}</time></div>${blockers ? `<ul class="evaluation-blockers">${blockers}</ul>` : ''}<ul class="evaluation-history-checks">${checks}</ul></article>`;
  }).join('');
  return `<section class="saved-evaluations"><h3>Saved evaluations</h3>${evaluations}</section>`;
}

function renderSummaryTab(manifest: DemoManifest, state: PackState): string {
  const confirmedFacts = manifest.facts.filter((fact) =>
    !state.unresolvedConflicts.includes(fact.fieldKey) && Boolean(state.factReviewStates[fact.fieldKey]),
  ).map((fact) => {
    const value = state.resolvedFacts[fact.fieldKey] ?? fact.values[0]?.value ?? '';
    const label = manifest.sourceDocuments.find((source) => source.id === fact.values[0]?.documentId)?.fileName ?? 'Synthetic source';
    return `<li><strong>${escapeHtml(slug(fact.fieldKey))}:</strong> ${escapeHtml(value)} <span>${escapeHtml(label)}</span></li>`;
  }).join('');
  const openConflicts = state.unresolvedConflicts.map((fieldKey) => `<li>${escapeHtml(slug(fieldKey))} has conflicting source values and needs broker review.</li>`).join('');
  const unreviewedFacts = manifest.facts.filter((fact) =>
    !state.unresolvedConflicts.includes(fact.fieldKey) && !state.factReviewStates[fact.fieldKey],
  ).map((fact) => `<li>${escapeHtml(slug(fact.fieldKey))} is a suggestion awaiting broker confirmation.</li>`).join('');
  const result = getEvaluation(manifest, state);
  const missing = result.checks.filter((check) => check.outcome === 'missing').map((check) => `<li>${escapeHtml(check.reason)}</li>`).join('');
  const openItems = `${missing}${unreviewedFacts}`;

  return `<section class="summary-pane"><div class="pane-heading"><div><h3>Submission summary</h3><p>Built only from the selected synthetic pack and your review actions.</p></div></div><div class="summary-section"><h4>Confirmed facts</h4>${confirmedFacts ? `<ul>${confirmedFacts}</ul>` : '<p>No confirmed facts are available yet.</p>'}</div><div class="summary-section"><h4>Open items</h4>${openItems ? `<ul>${openItems}</ul>` : '<p>No open completeness items.</p>'}</div><div class="summary-section"><h4>Conflicts</h4>${openConflicts ? `<ul>${openConflicts}</ul>` : '<p>No unresolved conflicts.</p>'}</div><p class="helper-note">This summary does not recommend coverage, eligibility, pricing, or a carrier decision.</p></section>`;
}

function renderDraftsTab(manifest: DemoManifest, state: PackState): string {
  const result = getEvaluation(manifest, state);
  const missingItems = result.checks.filter((check) => check.outcome === 'missing').map((check) => check.requiredDocument.replace(/_/g, ' '));
  const clientDefault = missingItems.length
    ? `Hello,\n\nCould you please send the ${missingItems.join(' and ')} for ${manifest.displayName}?\n\nThank you.`
    : `Hello,\n\nThe synthetic submission details have been reviewed.\n\nThank you.`;
  const carrierDefault = missingItems.length
    ? `Hello,\n\nThe submission is being reviewed. We are following up on: ${missingItems.join('; ')}.\n\nThank you.`
    : 'Hello,\n\nPlease find the reviewed synthetic submission summary.\n\nThank you.';
  if (!state.clientDraft) state.clientDraft = clientDefault;
  if (!state.carrierDraft) state.carrierDraft = carrierDefault;
  return `<section class="drafts-pane"><div class="pane-heading"><div><h3>Communication drafts</h3><p>Separate local drafts · nothing is sent from this app.</p></div>${state.savedDrafts ? '<span class="saved-label">Saved for this pack version</span>' : ''}</div><div class="draft-grid"><label class="draft-field"><span>Client follow-up <small>Unsent</small></span><textarea data-draft="client" rows="8">${escapeHtml(state.clientDraft)}</textarea></label><label class="draft-field"><span>Carrier clarification <small>Unsent</small></span><textarea data-draft="carrier" rows="8">${escapeHtml(state.carrierDraft)}</textarea></label></div><button class="button button-primary" data-action="save-drafts">Save drafts</button>${state.draftMessage ? `<p class="intake-message" role="status">${escapeHtml(state.draftMessage)}</p>` : ''}<p class="helper-note">Drafts use current missing document checks, are saved locally, and are never sent. A content change starts a new pack version and requires refreshed drafts.</p></section>`;
}

function renderSettings(): string {
  return `${renderTopbar('Settings')}<div class="page-content"><div class="page-heading"><div><p class="eyebrow">Connections</p><h2>Accounts stay disconnected</h2><p>These are future entry points only; no sign-in or provider request is available in this demo.</p></div></div><div class="connection-list"><div><strong>Google inbox</strong><span>Not connected · read-only connection not implemented</span><button class="button button-secondary" disabled>Connect later</button></div><div><strong>Outlook inbox</strong><span>Not connected · read-only connection not implemented</span><button class="button button-secondary" disabled>Connect later</button></div><div><strong>Model provider</strong><span>Not connected · no model calls in this demo</span><button class="button button-secondary" disabled>Choose later</button></div></div></div>`;
}

function renderActivityTab(state: PackState): string {
  if (state.timeline.length === 0) {
    return '<section class="activity-pane"><h3>Pack activity</h3><p class="empty-note">No recorded activity yet.</p></section>';
  }
  const rows = state.timeline.map((event) => `
    <article class="activity-row">
      <time>${escapeHtml(new Date(event.occurredAt).toLocaleString())}</time>
      <div><strong>${escapeHtml(event.summary)}</strong><small>${event.packVersionNumber === null ? 'Submission event' : `Pack version ${event.packVersionNumber}`}</small></div>
    </article>`).join('');
  return `<section class="activity-pane"><div class="pane-heading"><div><h3>Pack activity</h3><p>Recorded actions and evaluation history. Document text and draft bodies are not shown here.</p></div></div>${rows}</section>`;
}

function renderPackDetail(manifest: DemoManifest): string {
  const state = getPackState(manifest);
  const result = getEvaluation(manifest, state);
  const tabContent = state.activeTab === 'Documents' ? renderDocumentTab(manifest, state)
    : state.activeTab === 'Facts' ? renderFactsTab(manifest, state)
      : state.activeTab === 'Completeness' ? renderCompletenessTab(manifest, state)
        : state.activeTab === 'Summary' ? renderSummaryTab(manifest, state)
          : state.activeTab === 'Drafts' ? renderDraftsTab(manifest, state)
            : renderActivityTab(state);
  return `
    ${renderTopbar(manifest.displayName, manifest)}
    <div class="detail-content">
      <div class="detail-toolbar"><button class="back-button" data-action="back-to-packs"><span aria-hidden="true">←</span> All demo packs</button><span class="${statusClass(result.status)}">${statusLabel(result.status)}</span></div>
      <div class="detail-heading"><div><p class="eyebrow">New business · ${manifest.line === 'property' ? 'Property' : 'Commercial Auto'}</p><h2>${escapeHtml(manifest.displayName)}</h2></div><span class="tour-only">Bundled synthetic tour</span></div>
      <div class="tabs" role="tablist" aria-label="Submission review">${(['Documents', 'Facts', 'Completeness', 'Summary', 'Drafts', 'Activity'] as const).map((tab) => `<button role="tab" aria-selected="${state.activeTab === tab}" class="tab ${state.activeTab === tab ? 'is-selected' : ''}" data-action="select-tab" data-tab="${tab}">${tab}</button>`).join('')}</div>
      <div class="tab-panel" role="tabpanel">${tabContent}</div>
    </div>`;
}

function render(): void {
  if (!tourStarted) {
    appRoot.innerHTML = renderOnboarding();
    return;
  }
  const currentPack = manifests.find((manifest) => manifest.packId === selectedPackId);
  const mainContent = showingSettings
    ? renderSettings()
    : currentPack
      ? renderPackDetail(currentPack)
      : renderSubmissionList();
  appRoot.innerHTML = `<div class="app-shell">${renderSidebar()}<main class="main-area">${mainContent}</main></div>`;
}

async function addSyntheticEvidence(manifest: DemoManifest, state: PackState, documentType: string): Promise<void> {
  if (state.documents.some((document) => document.type === documentType && document.syntheticFixture)) return;
  if (!['loss_runs', 'property_schedule'].includes(documentType)) return;
  state.intakeMessage = `Adding bundled synthetic ${slug(documentType)}…`;
  render();
  try {
    const added = await window.covernote.addSyntheticEvidence(
      manifest.packId as DemoPackId,
      documentType as 'loss_runs' | 'property_schedule',
    );
    state.documents.push({
      id: added.id,
      type: added.documentType,
      fileName: added.originalFileName,
      path: '',
      sourcePage: 1,
      evidenceEligible: true,
      processingStatus: added.processingStatus,
      databasePersisted: true,
      syntheticFixture: true,
    });
    state.selectedDocumentId = added.id;
    state.intakeMessage = 'Synthetic evidence attached to this pack version.';
    await loadTimeline(manifest, state);
  } catch {
    state.intakeMessage = 'Synthetic evidence could not be attached. Existing pack contents are unchanged.';
  }
  render();
}

async function loadStoredDocuments(manifest: DemoManifest, state: PackState): Promise<void> {
  const storedDocuments = await window.covernote.listPackDocuments(manifest.packId as DemoPackId);
  const bundledIds = new Set(manifest.sourceDocuments.flatMap((document) => [
    document.id,
    `${manifest.packId}-${document.id}`,
  ]));
  const importedDocuments: TourDocument[] = await Promise.all(storedDocuments
    .filter((document) => !bundledIds.has(document.id))
    .map(async (document) => ({
      id: document.id,
      type: document.documentType,
      fileName: document.originalFileName,
      path: '',
      sourcePage: 0,
      evidenceEligible: document.syntheticFixture,
      processingStatus: document.processingStatus === 'queued' ? 'not processed' : document.processingStatus,
      databasePersisted: true,
      syntheticFixture: document.syntheticFixture,
      extraction: await window.covernote.getLatestExtraction(manifest.packId as DemoPackId, document.id) ?? undefined,
    })));
  state.documents = [
    ...manifest.evaluationInput.documents.map((document) => {
      const source = manifest.sourceDocuments.find((item) => item.id === document.id);
      return {
        id: document.id,
        type: document.type,
        fileName: source?.fileName ?? document.type,
        path: source?.path ?? '',
        sourcePage: source?.sourcePage ?? 1,
        evidenceEligible: true,
        processingStatus: 'readable',
        databasePersisted: false,
        syntheticFixture: true,
      };
    }),
    ...importedDocuments,
  ];
}

async function loadFactReviewHistory(manifest: DemoManifest, state: PackState): Promise<void> {
  const records = await window.covernote.listFactReviewHistory(manifest.packId as DemoPackId);
  const fieldKeys = new Set(records.map((record) => record.fieldKey));
  for (const fieldKey of fieldKeys) {
    const history = records.filter((record) => record.fieldKey === fieldKey);
    const decision = [...history].reverse().find((record) => ['confirmed', 'corrected'].includes(record.reviewState));
    if (!decision) continue;
    const value = decision.displayValue ?? (decision.valueJson ? String(JSON.parse(decision.valueJson)) : '');
    if (!value) continue;
    state.resolvedFacts[fieldKey] = value;
    state.factReviewStates[fieldKey] = decision.reviewState as 'confirmed' | 'corrected';
    state.unresolvedConflicts = state.unresolvedConflicts.filter((key) => key !== fieldKey);
  }
}

async function loadEvaluationHistory(manifest: DemoManifest, state: PackState): Promise<void> {
  state.evaluationHistory = await window.covernote.listCompletenessEvaluations(manifest.packId as DemoPackId);
}

async function runPersistedCompleteness(manifest: DemoManifest, state: PackState): Promise<void> {
  state.evaluationMessage = 'Checking requirements and saving an immutable evaluation…';
  render();
  try {
    const syntheticEvidenceTypes = state.documents
      .filter((document) => document.id.startsWith(`synthetic-fixture-${manifest.packId}-`))
      .map((document) => document.type)
      .filter((documentType): documentType is 'loss_runs' | 'property_schedule' =>
        documentType === 'loss_runs' || documentType === 'property_schedule');
    const notApplicableReasons = Object.fromEntries(
      Object.entries(state.notApplicableReasons).filter(([, reason]) => Boolean(reason?.trim())),
    ) as Partial<Record<StarterRuleKey, string>>;
    await window.covernote.runCompleteness(
      manifest.packId as DemoPackId,
      [...new Set(syntheticEvidenceTypes)],
      notApplicableReasons,
    );
    await loadEvaluationHistory(manifest, state);
    await loadTimeline(manifest, state);
    state.evaluationMessage = 'Evaluation saved with its rule versions, check reasons, and blocker history.';
  } catch {
    state.evaluationMessage = 'Evaluation could not be saved. The displayed preview is not a persisted result.';
  }
  render();
}

async function persistFactReview(
  manifest: DemoManifest,
  state: PackState,
  fieldKey: string,
  value: string,
  action: 'confirm' | 'correct' | 'resolve',
): Promise<void> {
  const fact = manifest.facts.find((item) => item.fieldKey === fieldKey);
  if (!fact || !value.trim()) return;
  const candidates = fact.values.map((candidate) => ({
    value: candidate.value,
    documentId: `${manifest.packId}-${candidate.documentId}`,
    page: candidate.page,
  }));
  try {
    const history = await window.covernote.reviewFact(manifest.packId as DemoPackId, {
      fieldKey,
      value: value.trim(),
      action,
      candidates,
    });
    const decision = [...history].reverse().find((record) => ['confirmed', 'corrected'].includes(record.reviewState));
    if (!decision) throw new Error('Review decision was not persisted.');
    state.resolvedFacts[fieldKey] = decision.displayValue ?? value.trim();
    state.factReviewStates[fieldKey] = decision.reviewState as 'confirmed' | 'corrected';
    state.unresolvedConflicts = state.unresolvedConflicts.filter((key) => key !== fieldKey);
    state.intakeMessage = `Fact review saved for ${slug(fieldKey)}. Extraction suggestions remain separate from confirmed facts.`;
  } catch {
    state.intakeMessage = `Could not save the review for ${slug(fieldKey)}. The field remains unconfirmed.`;
  }
  if (state.draftsLoaded) await loadDrafts(manifest, state);
  await loadTimeline(manifest, state);
  render();
}

async function loadDrafts(manifest: DemoManifest, state: PackState): Promise<void> {
  const drafts = await window.covernote.listDrafts(manifest.packId as DemoPackId);
  const clientDraft = drafts.find((draft) => draft.messageType === 'client_follow_up');
  const carrierDraft = drafts.find((draft) => draft.messageType === 'carrier_clarification');
  state.clientDraft = clientDraft?.body ?? '';
  state.carrierDraft = carrierDraft?.body ?? '';
  state.savedDrafts = drafts.length > 0;
  state.draftsLoaded = true;
}

async function loadTimeline(manifest: DemoManifest, state: PackState): Promise<void> {
  state.timeline = await window.covernote.listTimeline(manifest.packId as DemoPackId);
}

async function resetSyntheticPack(manifest: DemoManifest, state: PackState): Promise<void> {
  state.intakeMessage = 'Resetting local pack data. Bundled synthetic sources will remain available.';
  render();
  try {
    const result = await window.covernote.resetPackData(manifest.packId as DemoPackId);
    if (result.status === 'deleted') {
      packStates.delete(manifest.packId);
      selectedPackId = null;
      render();
      return;
    }
    state.deletionFailed = true;
    state.intakeMessage = `Reset is incomplete (${result.errorCode ?? 'RESET_FAILED'}). This pack is blocked until cleanup succeeds. Choose Retry pack reset.`;
  } catch {
    state.deletionFailed = true;
    state.intakeMessage = 'Reset could not finish. The pack remains blocked; retry the reset or restart after resolving the storage issue.';
  }
  render();
}

async function saveDrafts(manifest: DemoManifest, state: PackState): Promise<void> {
  state.draftMessage = 'Saving both unsent drafts locally…';
  render();
  try {
    await window.covernote.saveDrafts(manifest.packId as DemoPackId, {
      clientBody: state.clientDraft,
      carrierBody: state.carrierDraft,
    });
    state.savedDrafts = true;
    state.draftMessage = 'Both unsent drafts are saved for this pack version.';
    await loadTimeline(manifest, state);
  } catch {
    state.savedDrafts = false;
    state.draftMessage = 'Drafts could not be saved. Nothing was sent; try saving again.';
  }
  render();
}

async function selectAndImportFiles(manifest: DemoManifest, state: PackState): Promise<void> {
  state.intakeMessage = 'Opening the native file picker…';
  render();
  try {
    const results = await window.covernote.selectAndImportDocuments(manifest.packId as DemoPackId);
    if (results.length === 0) {
      state.intakeMessage = 'No files were selected.';
      render();
      return;
    }
    await loadStoredDocuments(manifest, state);
    const copied = results.filter((result) => result.id).length;
    const queued = results.filter((result) => result.processingStatus === 'queued').length;
    const unsupported = results.filter((result) => result.processingStatus === 'unsupported').length;
    const rejected = results.length - copied;
    state.intakeMessage = `${copied} file${copied === 1 ? '' : 's'} copied locally (${queued} queued unprocessed, ${unsupported} unsupported)${rejected ? `; ${rejected} file${rejected === 1 ? '' : 's'} could not be copied` : ''}. None count as evidence.`;
  } catch {
    state.intakeMessage = 'Files could not be added. Your original files were not changed. Try again or keep reviewing the bundled demo sources.';
  }
  render();
}

async function extractImportedDocument(manifest: DemoManifest, state: PackState, documentId: string): Promise<void> {
  const targetDocument = state.documents.find((document) => document.id === documentId && document.databasePersisted);
  if (!targetDocument) return;
  targetDocument.processingStatus = 'extracting locally';
  render();

  try {
    targetDocument.extraction = await window.covernote.extractDocument(manifest.packId as DemoPackId, targetDocument.id);
    targetDocument.processingStatus = targetDocument.extraction.status;
    state.intakeMessage = targetDocument.extraction.status === 'readable'
      ? 'Extraction finished. Review the suggestion and source locations; no fact was confirmed and completeness did not change.'
      : `Extraction needs manual review (${targetDocument.extraction.errorCode ?? targetDocument.extraction.status}). The file does not count as evidence.`;
  } catch {
    targetDocument.processingStatus = 'extraction failed';
    state.intakeMessage = 'Local extraction failed. The managed original is preserved; review it manually or retry.';
  }
  render();
}

appRoot.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;
  const action = target?.dataset.action;
  if (!target || !action) return;

  if (action === 'start-demo') {
    tourStarted = true;
  } else if (action === 'show-submissions') {
    showingSettings = false;
    selectedPackId = null;
  } else if (action === 'show-settings') {
    showingSettings = true;
  } else if (action === 'open-pack') {
    selectedPackId = target.dataset.packId ?? null;
    showingSettings = false;
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest) {
      const state = getPackState(manifest);
      void Promise.all([
        loadStoredDocuments(manifest, state),
        loadFactReviewHistory(manifest, state),
        loadEvaluationHistory(manifest, state),
        loadDrafts(manifest, state),
        loadTimeline(manifest, state),
      ]).then(render).catch(() => {
        state.intakeMessage = 'Stored file metadata could not be loaded. Bundled synthetic sources remain available.';
        render();
      });
    }
  } else if (action === 'back-to-packs') {
    selectedPackId = null;
  } else if (action === 'select-tab') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest && target.dataset.tab) getPackState(manifest).activeTab = target.dataset.tab as PackState['activeTab'];
  } else if (action === 'select-document') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest && target.dataset.documentId) getPackState(manifest).selectedDocumentId = target.dataset.documentId;
  } else if (action === 'add-evidence') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest && target.dataset.documentType) void addSyntheticEvidence(manifest, getPackState(manifest), target.dataset.documentType);
  } else if (action === 'review-fact') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    const fieldKey = target.dataset.fieldKey;
    const actionType = target.dataset.reviewAction;
    if (manifest && fieldKey && ['confirm', 'correct', 'resolve'].includes(actionType ?? '')) {
      const state = getPackState(manifest);
      const value = actionType === 'correct'
        ? appRoot.querySelector<HTMLInputElement>(`[data-correction-field="${CSS.escape(fieldKey)}"]`)?.value
        : target.dataset.value;
      if (value) void persistFactReview(manifest, state, fieldKey, value, actionType as 'confirm' | 'correct' | 'resolve');
    }
  } else if (action === 'rerun') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest) void runPersistedCompleteness(manifest, getPackState(manifest));
  } else if (action === 'save-na-reason') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    const ruleKey = target.dataset.ruleKey as StarterRuleKey | undefined;
    if (manifest && ruleKey) {
      const field = appRoot.querySelector<HTMLTextAreaElement>(`[data-na-reason="${CSS.escape(ruleKey)}"]`);
      const reason = field?.value ?? '';
      if (!reason.trim()) {
        getPackState(manifest).evaluationMessage = 'Enter a non-empty broker reason before marking this requirement not applicable.';
      } else {
        getPackState(manifest).notApplicableReasons[ruleKey] = reason;
        void runPersistedCompleteness(manifest, getPackState(manifest));
      }
    }
  } else if (action === 'save-drafts') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest) void saveDrafts(manifest, getPackState(manifest));
  } else if (action === 'select-files') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest) void selectAndImportFiles(manifest, getPackState(manifest));
  } else if (action === 'reset-pack') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest && window.confirm('Reset this synthetic pack? Local copies, reviews, drafts, evaluations, and activity will be removed. Bundled demo files remain in the project and will reload when you reopen the pack.')) {
      void resetSyntheticPack(manifest, getPackState(manifest));
    }
  } else if (action === 'extract-document') {
    const manifest = manifests.find((item) => item.packId === selectedPackId);
    if (manifest && target.dataset.documentId) {
      void extractImportedDocument(manifest, getPackState(manifest), target.dataset.documentId);
    }
  }
  render();
});

appRoot.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement) || !target.dataset.documentId) return;
  const manifest = manifests.find((item) => item.packId === selectedPackId);
  if (!manifest || !documentTypeValues.includes(target.value as DemoDocumentType)) return;
  const document = getPackState(manifest).documents.find((item) => item.id === target.dataset.documentId);
  if (document) {
    document.type = target.value;
    if (document.databasePersisted) {
      void window.covernote.setDocumentType(
        manifest.packId as DemoPackId,
        document.id,
        target.value as DemoDocumentType,
      ).then(() => {
        document.processingStatus = 'not processed';
        render();
      }).catch(() => {
        document.processingStatus = 'classification save failed';
        render();
      });
    }
  }
  render();
});

appRoot.addEventListener('input', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLTextAreaElement) || !target.dataset.draft) return;
  const manifest = manifests.find((item) => item.packId === selectedPackId);
  if (!manifest) return;
  const state = getPackState(manifest);
  if (target.dataset.draft === 'client') state.clientDraft = target.value;
  if (target.dataset.draft === 'carrier') state.carrierDraft = target.value;
  state.savedDrafts = false;
});

appRoot.addEventListener('input', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLTextAreaElement) || !target.dataset.naReason) return;
  const manifest = manifests.find((item) => item.packId === selectedPackId);
  if (!manifest) return;
  getPackState(manifest).notApplicableReasons[target.dataset.naReason as StarterRuleKey] = target.value;
});

window.covernote.getAppVersion().then((version) => {
  appVersion = `Version ${version}`;
  render();
}).catch(() => {
  appVersion = 'Version unavailable';
  render();
});

render();

const versionLabel = document.querySelector<HTMLElement>('#app-version');

if (versionLabel) {
  window.covernote.getAppVersion().then((version) => {
    versionLabel.textContent = `Version ${version}`;
  }).catch(() => {
    versionLabel.textContent = 'Version unavailable';
  });
}

function renderExtractionResult(document: TourDocument | undefined): string {
  if (!document?.extraction) return '';
  const { extraction } = document;
  const statusText = extraction.status === 'readable'
    ? `Suggestion only · ${extraction.method === 'ocr' ? 'OCR' : 'local text'}`
    : `${extraction.status === 'unsupported' ? 'Unsupported' : 'Unreadable'} · manual review required`;
  const pages = extraction.pages.map((page) => {
    const source = page.sourceUnit === 'page' ? `Page ${page.pageNumber}`
      : page.sourceUnit === 'row' ? `Row ${page.pageNumber}` : 'Document text';
    return `<article class="extracted-page"><span>${source}</span><p>${escapeHtml(page.text)}</p></article>`;
  }).join('');
  return `<section class="extraction-result" aria-label="Local extraction result"><div class="extraction-result-heading"><strong>${statusText}</strong>${extraction.errorCode ? `<code>${escapeHtml(extraction.errorCode)}</code>` : ''}</div>${pages || '<p class="empty-note">No text returned. This file cannot satisfy an evidence check.</p>'}<small>Extraction is a suggestion, not a confirmed fact. It does not change completeness.</small></section>`;
}