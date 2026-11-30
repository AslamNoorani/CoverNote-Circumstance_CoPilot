import { describe, expect, it } from 'vitest';
import {
  evaluateCompleteness,
  type CompletenessInput,
  type StarterRuleKey,
} from '../../app/rules/completeness';

const completePropertyPack: CompletenessInput = {
  line: 'property',
  documents: [
    { id: 'doc-application', type: 'completed_application' },
    { id: 'doc-loss-runs', type: 'loss_runs' },
    { id: 'doc-property', type: 'property_schedule' },
  ],
  conditions: {
    priorInsuranceOrClaimsHistoryExists: true,
    marketRequestsLossRuns: true,
    propertyExposureCount: 2,
    propertyScheduleRequestedByCarrier: false,
    businessVehicleCount: null,
    vehicleScheduleRequestedByCarrier: null,
  },
};

function evaluateWithRules(
  input: CompletenessInput,
  ruleKeys: readonly StarterRuleKey[],
) {
  return evaluateCompleteness({ ...input, ruleKeys });
}

describe('evaluateCompleteness', () => {
  it('returns Ready and the satisfied-applicable fraction for a complete property pack', () => {
    const result = evaluateWithRules(completePropertyPack, [
      'completed-application',
      'requested-loss-runs',
      'property-schedule',
    ]);

    expect(result.status).toBe('ready');
    expect(result.satisfiedApplicableCount).toBe(3);
    expect(result.totalApplicableCount).toBe(3);
    expect(result.fraction).toEqual({ satisfied: 3, total: 3 });
    expect(result.checks.map((check) => check.outcome)).toEqual([
      'satisfied',
      'satisfied',
      'satisfied',
    ]);
  });

  it('marks a missing required application as Needs follow-up', () => {
    const result = evaluateWithRules(
      { ...completePropertyPack, documents: [] },
      ['completed-application'],
    );

    expect(result.status).toBe('needs_follow_up');
    expect(result.fraction).toEqual({ satisfied: 0, total: 1 });
    expect(result.checks[0]).toMatchObject({
      ruleKey: 'completed-application',
      outcome: 'missing',
      applicable: true,
    });
  });

  it('requires broker-confirmed N/A reasons when loss runs do not apply', () => {
    const input: CompletenessInput = {
      ...completePropertyPack,
      documents: [{ id: 'doc-application', type: 'completed_application' }],
      conditions: {
        ...completePropertyPack.conditions,
        priorInsuranceOrClaimsHistoryExists: false,
      },
      notApplicableReasons: {
        'requested-loss-runs': 'No prior insurance or claims history.',
      },
    };
    const result = evaluateWithRules(input, ['completed-application', 'requested-loss-runs']);

    expect(result.status).toBe('ready');
    expect(result.satisfiedApplicableCount).toBe(1);
    expect(result.totalApplicableCount).toBe(1);
    expect(result.checks[1]).toMatchObject({
      outcome: 'not_applicable',
      applicable: false,
      humanApplicabilityReason: 'No prior insurance or claims history.',
    });
  });

  it('does not accept an empty or whitespace-only N/A reason', () => {
    const input: CompletenessInput = {
      ...completePropertyPack,
      documents: [{ id: 'doc-application', type: 'completed_application' }],
      conditions: {
        ...completePropertyPack.conditions,
        propertyExposureCount: 1,
      },
      notApplicableReasons: { 'property-schedule': '   ' },
    };
    const result = evaluateWithRules(input, ['completed-application', 'property-schedule']);

    expect(result.status).toBe('needs_follow_up');
    expect(result.checks[1]).toMatchObject({
      outcome: 'missing',
      applicable: true,
      reason: expect.stringContaining('reason'),
    });
    expect(result.fraction).toEqual({ satisfied: 1, total: 2 });
  });

  it('requires a new N/A reason after a fact change makes the check applicable', () => {
    const input: CompletenessInput = {
      ...completePropertyPack,
      documents: [{ id: 'doc-application', type: 'completed_application' }],
      conditions: {
        ...completePropertyPack.conditions,
        propertyExposureCount: 2,
      },
      notApplicableReasons: { 'property-schedule': 'One property location.' },
    };
    const result = evaluateWithRules(input, ['completed-application', 'property-schedule']);

    expect(result.status).toBe('needs_follow_up');
    expect(result.checks[1]).toMatchObject({
      outcome: 'missing',
      applicable: true,
    });
    expect(result.checks[1].humanApplicabilityReason).toBeUndefined();
  });

  it('applies the vehicle schedule only on commercial auto and when the broker-confirmed conditions apply', () => {
    const result = evaluateWithRules(
      {
        ...completePropertyPack,
        line: 'commercial_auto',
        documents: [
          { id: 'doc-application', type: 'completed_application' },
          { id: 'doc-vehicle', type: 'vehicle_schedule' },
        ],
        conditions: {
          ...completePropertyPack.conditions,
          businessVehicleCount: 2,
          vehicleScheduleRequestedByCarrier: false,
        },
      },
      ['completed-application', 'vehicle-schedule'],
    );

    expect(result.status).toBe('ready');
    expect(result.checks.map((check) => check.ruleKey)).toEqual([
      'completed-application',
      'vehicle-schedule',
    ]);
    expect(result.fraction).toEqual({ satisfied: 2, total: 2 });
  });

  it('marks an unresolved required-field conflict as Needs follow-up without changing document counts', () => {
    const result = evaluateCompleteness({
      ...completePropertyPack,
      unresolvedRequiredFieldConflicts: ['legal_business_name'],
    });

    expect(result.status).toBe('needs_follow_up');
    expect(result.fraction).toEqual({ satisfied: 3, total: 3 });
    expect(result.blockingReasons).toContain('Unresolved required-field conflict: legal_business_name');
  });

  it('returns Unable to evaluate when applicability facts are unknown', () => {
    const result = evaluateWithRules(
      {
        ...completePropertyPack,
        conditions: {
          ...completePropertyPack.conditions,
          priorInsuranceOrClaimsHistoryExists: null,
        },
      },
      ['completed-application', 'requested-loss-runs'],
    );

    expect(result.status).toBe('unable_to_evaluate');
    expect(result.fraction).toBeNull();
    expect(result.checks[1]).toMatchObject({
      outcome: 'unable_to_evaluate',
      applicable: null,
    });
  });

  it('returns Unable to evaluate instead of a fabricated 0/0 when there are no active checks', () => {
    const result = evaluateWithRules(completePropertyPack, []);

    expect(result.status).toBe('unable_to_evaluate');
    expect(result.satisfiedApplicableCount).toBe(0);
    expect(result.totalApplicableCount).toBe(0);
    expect(result.fraction).toBeNull();
    expect(result.blockingReasons).toContain('No active completeness checks are available.');
  });

  it('returns Unable to evaluate when every active check is not applicable', () => {
    const result = evaluateWithRules(
      {
        ...completePropertyPack,
        conditions: {
          ...completePropertyPack.conditions,
          priorInsuranceOrClaimsHistoryExists: false,
        },
        notApplicableReasons: {
          'requested-loss-runs': 'No prior insurance or claims history.',
        },
      },
      ['requested-loss-runs'],
    );

    expect(result.status).toBe('unable_to_evaluate');
    expect(result.totalApplicableCount).toBe(0);
    expect(result.fraction).toBeNull();
    expect(result.blockingReasons).toContain('No applicable completeness checks are available.');
  });

  it('produces deterministic check explanations', () => {
    const first = evaluateWithRules(completePropertyPack, ['completed-application']);
    const second = evaluateWithRules(completePropertyPack, ['completed-application']);

    expect(first).toEqual(second);
    expect(first.checks[0].reason).toBe('Required document is present.');
  });

  it('never emits Ready with warning for the Slice 1 starter rules', () => {
    const statuses = new Set([
      evaluateCompleteness(completePropertyPack).status,
      evaluateWithRules({ ...completePropertyPack, documents: [] }, ['completed-application']).status,
    ]);

    expect([...statuses]).not.toContain('ready_with_warning');
  });
});
