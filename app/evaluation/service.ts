import {
  evaluateCompleteness,
  type CompletenessInput,
  type CompletenessResult,
  type StarterRuleKey,
} from '../rules/completeness';
import type { EvaluationCheckInput, EvaluationStatus, EvaluationTrigger } from '../storage/repositories';

export interface PersistedEvaluationInput {
  id: string;
  packVersionId: string;
  evaluatedByUserId: string;
  evaluatedAt?: string;
  trigger: EvaluationTrigger;
  input: CompletenessInput;
  ruleVersionIds: Partial<Record<StarterRuleKey, string>>;
  extractedFieldIdsByKey?: Readonly<Record<string, string>>;
  persist: (record: {
    id: string;
    packVersionId: string;
    trigger: EvaluationTrigger;
    status: EvaluationStatus;
    satisfiedApplicableCount: number;
    totalApplicableCount: number;
    evaluatedByUserId: string;
    evaluatedAt?: string;
    blockingReasons: readonly string[];
    checks: readonly EvaluationCheckInput[];
  }) => void;
}

export function runAndPersistEvaluation(input: PersistedEvaluationInput): CompletenessResult {
  const result = evaluateCompleteness(input.input);
  const checks: EvaluationCheckInput[] = result.checks.map((check) => {
    const ruleVersionId = input.ruleVersionIds[check.ruleKey];
    if (!ruleVersionId) {
      throw new Error(`Missing exact rule version for ${check.ruleKey}.`);
    }
    return {
      ruleVersionId,
      applicabilityResult: check.applicable,
      outcome: check.outcome,
      reason: check.reason,
      humanApplicabilityReason: check.humanApplicabilityReason,
      supportingDocumentId: check.supportingDocumentId,
      extractedFieldId: input.extractedFieldIdsByKey?.[check.ruleKey],
    };
  });

  input.persist({
    id: input.id,
    packVersionId: input.packVersionId,
    trigger: input.trigger,
    status: result.status as EvaluationStatus,
    satisfiedApplicableCount: result.satisfiedApplicableCount,
    totalApplicableCount: result.totalApplicableCount,
    evaluatedByUserId: input.evaluatedByUserId,
    evaluatedAt: input.evaluatedAt,
    blockingReasons: result.blockingReasons,
    checks,
  });
  return result;
}
