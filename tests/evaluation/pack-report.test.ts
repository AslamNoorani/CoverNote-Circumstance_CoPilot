import { describe, expect, it } from 'vitest';
import { createPackEvaluationReport } from '../../app/evaluation/pack-report';

const manifest = {
  packId: 'pack-report-test',
  displayName: 'Synthetic Report Test',
  synthetic: true as const,
  sourceDocuments: [{ id: 'app', fileName: 'Application excerpt.txt', path: 'source/application.txt', sourcePage: 1 }],
  facts: [{ fieldKey: 'legal_business_name', values: [{ documentId: 'app', page: 1 }] }],
  evaluationInput: {
    line: 'property' as const,
    documents: [{ id: 'app', type: 'completed_application' }],
    conditions: {
      priorInsuranceOrClaimsHistoryExists: false,
      marketRequestsLossRuns: false,
      propertyExposureCount: 1,
      propertyScheduleRequestedByCarrier: false,
      businessVehicleCount: null,
      vehicleScheduleRequestedByCarrier: null,
    },
    notApplicableReasons: {
      'requested-loss-runs': 'No prior insurance or claims history.',
      'property-schedule': 'Only one location is insured.',
    },
  },
  expectedEvaluation: {
    status: 'ready',
    satisfiedApplicableCount: 1,
    totalApplicableCount: 1,
    outcomes: [
      { ruleKey: 'completed-application', outcome: 'satisfied', reason: 'Required document is present.' },
      { ruleKey: 'requested-loss-runs', outcome: 'not_applicable', reason: 'Broker marked this requirement not applicable.' },
      { ruleKey: 'property-schedule', outcome: 'not_applicable', reason: 'Broker marked this requirement not applicable.' },
    ],
    blockingReasons: [],
  },
};

describe('pack evaluation reports', () => {
  it('matches manifest results and verifies source provenance for synthetic facts', () => {
    const report = createPackEvaluationReport(manifest);

    expect(report).toMatchObject({
      packId: 'pack-report-test',
      status: 'ready',
      expectedStatus: 'ready',
      satisfiedApplicableCount: 1,
      totalApplicableCount: 1,
      passed: true,
      ruleMismatches: [],
      provenanceGaps: [],
    });
    expect(report.actualOutcomes).toHaveLength(3);
  });

  it('reports outcome and provenance mismatches without hiding the pack failure', () => {
    const brokenManifest = {
      ...manifest,
      facts: [{ fieldKey: 'legal_business_name', values: [{ documentId: 'missing-source', page: 0 }] }],
      expectedEvaluation: {
        ...manifest.expectedEvaluation,
        status: 'needs_follow_up',
        outcomes: [{ ruleKey: 'completed-application', outcome: 'missing', reason: 'Application missing.' }],
      },
    };
    const report = createPackEvaluationReport(brokenManifest);

    expect(report.passed).toBe(false);
    expect(report.ruleMismatches).toEqual(expect.arrayContaining([
      expect.objectContaining({ ruleKey: 'completed-application' }),
    ]));
    expect(report.provenanceGaps).toContain('legal_business_name references missing-source page 0.');
  });
});
