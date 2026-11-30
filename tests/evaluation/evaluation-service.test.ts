import { describe, expect, it } from 'vitest';
import { runAndPersistEvaluation } from '../../app/evaluation/service';
import { evaluateCompleteness, type CompletenessInput, type StarterRuleKey } from '../../app/rules/completeness';

const ruleVersionIds: Record<StarterRuleKey, string> = {
  'completed-application': 'rule-version-application',
  'requested-loss-runs': 'rule-version-loss-runs',
  'property-schedule': 'rule-version-property',
  'vehicle-schedule': 'rule-version-vehicles',
};

const missingPackInput: CompletenessInput = {
  line: 'property',
  documents: [{ id: 'document-application', type: 'completed_application' }],
  conditions: {
    priorInsuranceOrClaimsHistoryExists: true,
    marketRequestsLossRuns: true,
    propertyExposureCount: 2,
    propertyScheduleRequestedByCarrier: false,
    businessVehicleCount: null,
    vehicleScheduleRequestedByCarrier: null,
  },
};

describe('persisted completeness evaluation service', () => {
  it('persists exact evaluator statuses, checks, reasons, fractions, and blockers without rewriting results', () => {
    const stored: unknown[] = [];
    const result = runAndPersistEvaluation({
      id: 'evaluation-conflict-1',
      packVersionId: 'pack-version-1',
      evaluatedByUserId: 'synthetic-tour-broker',
      evaluatedAt: '2026-11-30T12:00:00.000Z',
      trigger: 'initial_review',
      input: {
        ...missingPackInput,
        conditions: { ...missingPackInput.conditions, priorInsuranceOrClaimsHistoryExists: false },
        notApplicableReasons: { 'requested-loss-runs': 'No prior insurance history.' },
        unresolvedRequiredFieldConflicts: ['legal_business_name'],
      },
      ruleVersionIds,
      persist: (record) => stored.push(record),
    });

    expect(result).toEqual(evaluateCompleteness({
      ...missingPackInput,
      conditions: { ...missingPackInput.conditions, priorInsuranceOrClaimsHistoryExists: false },
      notApplicableReasons: { 'requested-loss-runs': 'No prior insurance history.' },
      unresolvedRequiredFieldConflicts: ['legal_business_name'],
    }));
    expect(stored).toEqual([expect.objectContaining({
      id: 'evaluation-conflict-1',
      status: 'needs_follow_up',
      satisfiedApplicableCount: 1,
      totalApplicableCount: 2,
      blockingReasons: ['Unresolved required-field conflict: legal_business_name'],
      checks: expect.arrayContaining([
        expect.objectContaining({
          ruleVersionId: 'rule-version-loss-runs',
          outcome: 'not_applicable',
          reason: 'Broker marked this requirement not applicable.',
          humanApplicabilityReason: 'No prior insurance history.',
        }),
        expect.objectContaining({
          ruleVersionId: 'rule-version-property',
          outcome: 'missing',
          reason: 'Required document is missing: property_schedule.',
        }),
      ]),
    })]);
  });

  it('persists unable-to-evaluate outcomes without inventing a numeric fraction', () => {
    const stored: unknown[] = [];
    const result = runAndPersistEvaluation({
      id: 'evaluation-unknown-1',
      packVersionId: 'pack-version-1',
      evaluatedByUserId: 'synthetic-tour-broker',
      trigger: 'broker_rerun',
      input: {
        ...missingPackInput,
        conditions: { ...missingPackInput.conditions, priorInsuranceOrClaimsHistoryExists: null },
        ruleKeys: ['requested-loss-runs'],
      },
      ruleVersionIds,
      persist: (record) => stored.push(record),
    });

    expect(result.fraction).toBeNull();
    expect(result.status).toBe('unable_to_evaluate');
    expect(stored[0]).toMatchObject({
      status: 'unable_to_evaluate',
      satisfiedApplicableCount: 0,
      totalApplicableCount: 0,
      checks: [expect.objectContaining({
        outcome: 'unable_to_evaluate',
        applicabilityResult: null,
      })],
    });
  });

  it('fails closed if an evaluated check has no exact approved rule-version mapping', () => {
    const persist = () => { throw new Error('must not persist an unbound check'); };
    expect(() => runAndPersistEvaluation({
      id: 'evaluation-unbound-1',
      packVersionId: 'pack-version-1',
      evaluatedByUserId: 'synthetic-tour-broker',
      trigger: 'initial_review',
      input: { ...missingPackInput, ruleKeys: ['completed-application'] },
      ruleVersionIds: {},
      persist,
    })).toThrow(/rule version/i);
  });
});