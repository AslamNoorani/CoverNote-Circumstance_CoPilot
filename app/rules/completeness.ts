export type StarterRuleKey =
  | 'completed-application'
  | 'requested-loss-runs'
  | 'property-schedule'
  | 'vehicle-schedule';

export type CompletenessStatus = 'ready' | 'needs_follow_up' | 'unable_to_evaluate';
export type CheckOutcome = 'satisfied' | 'missing' | 'not_applicable' | 'unable_to_evaluate';
export type SubmissionLine = 'property' | 'commercial_auto';

export interface EvidenceDocument {
  id: string;
  type: string;
}

export interface ApplicabilityConditions {
  priorInsuranceOrClaimsHistoryExists: boolean | null;
  marketRequestsLossRuns: boolean | null;
  propertyExposureCount: number | null;
  propertyScheduleRequestedByCarrier: boolean | null;
  businessVehicleCount: number | null;
  vehicleScheduleRequestedByCarrier: boolean | null;
}

export interface CompletenessInput {
  line: SubmissionLine;
  documents: readonly EvidenceDocument[];
  conditions: ApplicabilityConditions;
  notApplicableReasons?: Partial<Record<StarterRuleKey, string>>;
  unresolvedRequiredFieldConflicts?: readonly string[];
  ruleKeys?: readonly StarterRuleKey[];
}

export interface CheckResult {
  ruleKey: StarterRuleKey;
  outcome: CheckOutcome;
  applicable: boolean | null;
  reason: string;
  requiredDocument: string;
  supportingDocumentId?: string;
  humanApplicabilityReason?: string;
}

export interface CompletenessResult {
  status: CompletenessStatus;
  satisfiedApplicableCount: number;
  totalApplicableCount: number;
  fraction: { satisfied: number; total: number } | null;
  checks: CheckResult[];
  blockingReasons: string[];
}

const starterRuleKeys: readonly StarterRuleKey[] = [
  'completed-application',
  'requested-loss-runs',
  'property-schedule',
  'vehicle-schedule',
];

const requiredDocumentByRule: Record<StarterRuleKey, string> = {
  'completed-application': 'completed_application',
  'requested-loss-runs': 'loss_runs',
  'property-schedule': 'property_schedule',
  'vehicle-schedule': 'vehicle_schedule',
};

function findDocument(
  documents: readonly EvidenceDocument[],
  documentType: string,
): EvidenceDocument | undefined {
  return documents.find((document) => document.type === documentType);
}

function requiredDocumentCheck(
  ruleKey: StarterRuleKey,
  documents: readonly EvidenceDocument[],
): CheckResult {
  const requiredDocument = requiredDocumentByRule[ruleKey];
  const document = findDocument(documents, requiredDocument);

  if (document) {
    return {
      ruleKey,
      outcome: 'satisfied',
      applicable: true,
      reason: 'Required document is present.',
      requiredDocument,
      supportingDocumentId: document.id,
    };
  }

  return {
    ruleKey,
    outcome: 'missing',
    applicable: true,
    reason: `Required document is missing: ${requiredDocument}.`,
    requiredDocument,
  };
}

function notApplicableCheck(
  ruleKey: StarterRuleKey,
  reason: string | undefined,
): CheckResult {
  const normalizedReason = reason?.trim();
  const requiredDocument = requiredDocumentByRule[ruleKey];

  if (!normalizedReason) {
    return {
      ruleKey,
      outcome: 'missing',
      applicable: true,
      reason: 'A non-empty broker-entered not-applicable reason is required.',
      requiredDocument,
    };
  }

  return {
    ruleKey,
    outcome: 'not_applicable',
    applicable: false,
    reason: 'Broker marked this requirement not applicable.',
    requiredDocument,
    humanApplicabilityReason: normalizedReason,
  };
}

function unableToEvaluateCheck(ruleKey: StarterRuleKey, reason: string): CheckResult {
  return {
    ruleKey,
    outcome: 'unable_to_evaluate',
    applicable: null,
    reason,
    requiredDocument: requiredDocumentByRule[ruleKey],
  };
}

function evaluateLossRuns(input: CompletenessInput): CheckResult {
  const { priorInsuranceOrClaimsHistoryExists, marketRequestsLossRuns } = input.conditions;

  if (priorInsuranceOrClaimsHistoryExists === null || marketRequestsLossRuns === null) {
    return unableToEvaluateCheck(
      'requested-loss-runs',
      'Prior history and market-request conditions must be confirmed before applicability can be evaluated.',
    );
  }

  if (!priorInsuranceOrClaimsHistoryExists || !marketRequestsLossRuns) {
    return notApplicableCheck(
      'requested-loss-runs',
      input.notApplicableReasons?.['requested-loss-runs'],
    );
  }

  return requiredDocumentCheck('requested-loss-runs', input.documents);
}

function evaluatePropertySchedule(input: CompletenessInput): CheckResult | undefined {
  if (input.line !== 'property') {
    return undefined;
  }

  const { propertyExposureCount, propertyScheduleRequestedByCarrier } = input.conditions;
  if (propertyExposureCount === null || propertyScheduleRequestedByCarrier === null) {
    return unableToEvaluateCheck(
      'property-schedule',
      'Property exposure and carrier-request conditions must be confirmed before applicability can be evaluated.',
    );
  }
  if (!Number.isInteger(propertyExposureCount) || propertyExposureCount < 0) {
    return unableToEvaluateCheck('property-schedule', 'Property exposure count is invalid.');
  }

  if (propertyExposureCount <= 1 && !propertyScheduleRequestedByCarrier) {
    return notApplicableCheck(
      'property-schedule',
      input.notApplicableReasons?.['property-schedule'],
    );
  }

  return requiredDocumentCheck('property-schedule', input.documents);
}

function evaluateVehicleSchedule(input: CompletenessInput): CheckResult | undefined {
  if (input.line !== 'commercial_auto') {
    return undefined;
  }

  const { businessVehicleCount, vehicleScheduleRequestedByCarrier } = input.conditions;
  if (businessVehicleCount === null || vehicleScheduleRequestedByCarrier === null) {
    return unableToEvaluateCheck(
      'vehicle-schedule',
      'Business vehicle count and carrier-request conditions must be confirmed before applicability can be evaluated.',
    );
  }
  if (!Number.isInteger(businessVehicleCount) || businessVehicleCount < 0) {
    return unableToEvaluateCheck('vehicle-schedule', 'Business vehicle count is invalid.');
  }

  if (businessVehicleCount <= 1 && !vehicleScheduleRequestedByCarrier) {
    return notApplicableCheck(
      'vehicle-schedule',
      input.notApplicableReasons?.['vehicle-schedule'],
    );
  }

  return requiredDocumentCheck('vehicle-schedule', input.documents);
}

function evaluateRule(input: CompletenessInput, ruleKey: StarterRuleKey): CheckResult | undefined {
  switch (ruleKey) {
    case 'completed-application':
      return requiredDocumentCheck(ruleKey, input.documents);
    case 'requested-loss-runs':
      return evaluateLossRuns(input);
    case 'property-schedule':
      return evaluatePropertySchedule(input);
    case 'vehicle-schedule':
      return evaluateVehicleSchedule(input);
  }
}

export function evaluateCompleteness(input: CompletenessInput): CompletenessResult {
  const ruleKeys = input.ruleKeys ?? starterRuleKeys;
  const checks = ruleKeys
    .map((ruleKey) => evaluateRule(input, ruleKey))
    .filter((check): check is CheckResult => check !== undefined);
  const blockingReasons = [...new Set(
    (input.unresolvedRequiredFieldConflicts ?? [])
      .map((fieldKey) => fieldKey.trim())
      .filter(Boolean)
      .sort()
      .map((fieldKey) => `Unresolved required-field conflict: ${fieldKey}`),
  )];

  if (checks.length === 0) {
    blockingReasons.push('No active completeness checks are available.');
    return {
      status: 'unable_to_evaluate',
      satisfiedApplicableCount: 0,
      totalApplicableCount: 0,
      fraction: null,
      checks,
      blockingReasons,
    };
  }

  const applicableChecks = checks.filter((check) => check.applicable === true);
  const satisfiedApplicableCount = applicableChecks.filter((check) => check.outcome === 'satisfied').length;
  const totalApplicableCount = applicableChecks.length;
  const unableToEvaluate = checks.some((check) => check.outcome === 'unable_to_evaluate');
  const missingRequiredCheck = checks.some((check) => check.outcome === 'missing');
  const hasBlockingConflict = blockingReasons.length > 0;

  if (totalApplicableCount === 0) {
    blockingReasons.push('No applicable completeness checks are available.');
    return {
      status: 'unable_to_evaluate',
      satisfiedApplicableCount,
      totalApplicableCount,
      fraction: null,
      checks,
      blockingReasons,
    };
  }

  const status: CompletenessStatus = unableToEvaluate
    ? 'unable_to_evaluate'
    : missingRequiredCheck || hasBlockingConflict
      ? 'needs_follow_up'
      : 'ready';

  return {
    status,
    satisfiedApplicableCount,
    totalApplicableCount,
    fraction: unableToEvaluate || totalApplicableCount === 0
      ? null
      : { satisfied: satisfiedApplicableCount, total: totalApplicableCount },
    checks,
    blockingReasons,
  };
}
