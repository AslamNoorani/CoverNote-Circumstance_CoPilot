import { evaluateCompleteness, type CompletenessInput } from '../rules/completeness';

export interface PackReportManifest {
  packId: string;
  displayName: string;
  synthetic: true;
  sourceDocuments: Array<{ id: string; fileName: string; path: string; sourcePage: number }>;
  facts: Array<{ fieldKey: string; values: Array<{ documentId: string; page: number }> }>;
  evaluationInput: CompletenessInput;
  expectedEvaluation: {
    status: string;
    satisfiedApplicableCount: number;
    totalApplicableCount: number;
    outcomes: Array<{ ruleKey: string; outcome: string; reason: string }>;
    blockingReasons: string[];
  };
}

export interface PackEvaluationReport {
  packId: string;
  displayName: string;
  synthetic: true;
  expectedStatus: string;
  status: string;
  expectedSatisfiedApplicableCount: number;
  satisfiedApplicableCount: number;
  expectedTotalApplicableCount: number;
  totalApplicableCount: number;
  actualOutcomes: Array<{ ruleKey: string; outcome: string; reason: string }>;
  blockingReasons: string[];
  ruleMismatches: Array<{
    ruleKey: string;
    expected: { outcome: string; reason: string } | null;
    actual: { outcome: string; reason: string } | null;
  }>;
  resultMismatches: string[];
  provenanceGaps: string[];
  passed: boolean;
}

export function createPackEvaluationReport(manifest: PackReportManifest): PackEvaluationReport {
  const result = evaluateCompleteness(manifest.evaluationInput);
  const actualOutcomes = result.checks.map(({ ruleKey, outcome, reason }) => ({ ruleKey, outcome, reason }));
  const expectedByRule = new Map(manifest.expectedEvaluation.outcomes.map((item) => [item.ruleKey, item]));
  const actualByRule = new Map<string, (typeof actualOutcomes)[number]>(
    actualOutcomes.map((item) => [item.ruleKey, item]),
  );
  const allRuleKeys = new Set([...expectedByRule.keys(), ...actualByRule.keys()]);
  const ruleMismatches = [...allRuleKeys].flatMap((ruleKey) => {
    const expected = expectedByRule.get(ruleKey);
    const actual = actualByRule.get(ruleKey);
    if (expected && actual && expected.outcome === actual.outcome && expected.reason === actual.reason) return [];
    return [{
      ruleKey,
      expected: expected ? { outcome: expected.outcome, reason: expected.reason } : null,
      actual: actual ? { outcome: actual.outcome, reason: actual.reason } : null,
    }];
  });
  const resultMismatches: string[] = [];
  if (result.status !== manifest.expectedEvaluation.status) {
    resultMismatches.push(`Expected status ${manifest.expectedEvaluation.status}; received ${result.status}.`);
  }
  if (result.satisfiedApplicableCount !== manifest.expectedEvaluation.satisfiedApplicableCount) {
    resultMismatches.push(`Expected ${manifest.expectedEvaluation.satisfiedApplicableCount} satisfied applicable checks; received ${result.satisfiedApplicableCount}.`);
  }
  if (result.totalApplicableCount !== manifest.expectedEvaluation.totalApplicableCount) {
    resultMismatches.push(`Expected ${manifest.expectedEvaluation.totalApplicableCount} applicable checks; received ${result.totalApplicableCount}.`);
  }
  if (JSON.stringify(result.blockingReasons) !== JSON.stringify(manifest.expectedEvaluation.blockingReasons)) {
    resultMismatches.push('Blocking reasons do not match the reviewed manifest.');
  }

  const sourceDocumentIds = new Set(manifest.sourceDocuments.map((document) => document.id));
  const provenanceGaps = manifest.facts.flatMap((fact) => fact.values.flatMap((value) => {
    if (sourceDocumentIds.has(value.documentId) && Number.isInteger(value.page) && value.page > 0) return [];
    return [`${fact.fieldKey} references ${value.documentId} page ${value.page}.`];
  }));
  for (const check of result.checks) {
    if (check.supportingDocumentId && !sourceDocumentIds.has(check.supportingDocumentId)) {
      provenanceGaps.push(`${check.ruleKey} support ${check.supportingDocumentId} is absent from the source manifest.`);
    }
  }

  return {
    packId: manifest.packId,
    displayName: manifest.displayName,
    synthetic: manifest.synthetic,
    expectedStatus: manifest.expectedEvaluation.status,
    status: result.status,
    expectedSatisfiedApplicableCount: manifest.expectedEvaluation.satisfiedApplicableCount,
    satisfiedApplicableCount: result.satisfiedApplicableCount,
    expectedTotalApplicableCount: manifest.expectedEvaluation.totalApplicableCount,
    totalApplicableCount: result.totalApplicableCount,
    actualOutcomes,
    blockingReasons: result.blockingReasons,
    ruleMismatches,
    resultMismatches,
    provenanceGaps,
    passed: ruleMismatches.length === 0 && resultMismatches.length === 0 && provenanceGaps.length === 0,
  };
}

export function renderPackEvaluationHtml(reports: readonly PackEvaluationReport[], generatedAt: string): string {
  const escape = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
  const sections = reports.map((report) => {
    const checks = report.actualOutcomes.map((check) =>
      `<tr><td>${escape(check.ruleKey)}</td><td>${escape(check.outcome)}</td><td>${escape(check.reason)}</td></tr>`,
    ).join('');
    const mismatches = [...report.resultMismatches, ...report.ruleMismatches.map((item) =>
      `${item.ruleKey}: expected ${item.expected?.outcome ?? 'no check'}, actual ${item.actual?.outcome ?? 'no check'}`,
    ), ...report.provenanceGaps];
    return `<section><h2>${escape(report.displayName)}</h2><p class="${report.passed ? 'pass' : 'fail'}">${report.passed ? 'PASS' : 'FAIL'} · ${escape(report.status)} · ${report.satisfiedApplicableCount}/${report.totalApplicableCount} applicable checks (expected ${report.expectedSatisfiedApplicableCount}/${report.expectedTotalApplicableCount}, ${escape(report.expectedStatus)})</p><table><thead><tr><th>Rule</th><th>Outcome</th><th>Reason</th></tr></thead><tbody>${checks}</tbody></table>${report.blockingReasons.length ? `<h3>Blocking reasons</h3><ul>${report.blockingReasons.map((reason) => `<li>${escape(reason)}</li>`).join('')}</ul>` : ''}${mismatches.length ? `<h3>Failures and provenance gaps</h3><ul>${mismatches.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>` : ''}</section>`;
  }).join('');
  const overallPassed = reports.every((report) => report.passed);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Synthetic pack evaluation</title><style>body{max-width:1100px;margin:32px auto;padding:0 20px;font:14px/1.5 system-ui,sans-serif;color:#202b35}header{border-bottom:1px solid #d9e0e5;margin-bottom:24px;padding-bottom:16px}h1{font-size:24px}h2{font-size:18px;margin:0}section{border-bottom:1px solid #d9e0e5;padding:20px 0}.pass{color:#17643a}.fail{color:#a33127}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:8px;border-bottom:1px solid #e6eaed;vertical-align:top}th{font-size:11px;color:#52616c}td:first-child{white-space:nowrap}li{margin:4px 0}footer{padding:20px 0;color:#52616c;font-size:12px}</style></head><body><header><p>SYNTHETIC DATA ONLY</p><h1>Slice 1 pack evaluation</h1><p class="${overallPassed ? 'pass' : 'fail'}">Overall: ${overallPassed ? 'PASS' : 'FAIL'} · ${reports.filter((report) => report.passed).length}/${reports.length} packs match reviewed manifests</p><p>Generated ${escape(generatedAt)} · no network clients are used by this local runner</p></header>${sections}<footer>No underwriting, eligibility, pricing, or carrier decision is made by this report.</footer></body></html>`;
}
