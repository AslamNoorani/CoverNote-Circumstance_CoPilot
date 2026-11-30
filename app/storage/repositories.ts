import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export type WorkflowStatus = 'draft' | 'in_review' | 'closed';
export type DeletionStatus = 'active' | 'deletion_pending' | 'deletion_failed';
export type RuleSeverity = 'required' | 'advisory';
export type RuleApprovalStatus = 'proposed' | 'approved' | 'rejected' | 'retired';
export type EvaluationStatus = 'needs_follow_up' | 'ready_with_warning' | 'ready' | 'unable_to_evaluate';
export type EvaluationTrigger = 'initial_review' | 'broker_rerun' | 'document_change' | 'fact_change' | 'rule_change';
export type CheckOutcome = 'satisfied' | 'missing' | 'conflict' | 'advisory' | 'not_applicable' | 'unable_to_evaluate';

interface Timestamps {
  createdAt?: string;
  updatedAt?: string;
}

export interface UserRecord extends Timestamps {
  id: string;
  displayName: string;
}

export interface ClientRecord extends Timestamps {
  id: string;
  legalName: string;
  tradeName?: string | null;
  jurisdiction?: string | null;
}

export interface CarrierRecord extends Timestamps {
  id: string;
  name: string;
  verificationStatus: 'example_unverified' | 'broker_confirmed' | 'inactive';
  contactChannel?: string | null;
}

export interface SubmissionRecord {
  id: string;
  clientId: string;
  lineCode: 'property' | 'commercial_auto';
  businessType: 'new_business' | 'renewal';
  ownerUserId?: string | null;
  effectiveDate?: string | null;
  workflowStatus: WorkflowStatus;
  deletionStatus: DeletionStatus;
  activePackVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PackVersionRecord {
  id: string;
  submissionId: string;
  versionNumber: number;
  createdReason: 'initial_pack' | 'broker_revision' | 'send_snapshot';
  createdByUserId: string;
  createdAt: string;
  supersedesPackVersionId: string | null;
  summaryText: string | null;
}

export interface RuleVersionRecord {
  id: string;
  ruleId: string;
  versionNumber: number;
  name: string;
  description: string;
  scopeJson: string;
  requiredEvidenceType?: string | null;
  applicabilityDefinition: string;
  severity: RuleSeverity;
  sourceType: string;
  sourceReference: string;
  approvalStatus: RuleApprovalStatus;
  approvedByUserId?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  createdByUserId?: string | null;
  supersedesRuleVersionId?: string | null;
}

export interface EvaluationCheckInput {
  ruleVersionId: string;
  applicabilityResult: boolean | null;
  outcome: CheckOutcome;
  reason: string;
  humanApplicabilityReason?: string | null;
  supportingDocumentId?: string | null;
  extractedFieldId?: string | null;
}

export interface EvaluationRecord {
  id: string;
  packVersionId: string;
  trigger: EvaluationTrigger;
  status: EvaluationStatus;
  satisfiedApplicableCount: number;
  totalApplicableCount: number;
  evaluatedAt: string;
  evaluatedByUserId: string;
  blockingReasons: string[];
}

export interface EvaluationHistoryRecord extends EvaluationRecord {
  checks: Array<{
    id: string;
    ruleVersionId: string;
    applicabilityResult: boolean | null;
    outcome: CheckOutcome;
    reason: string;
    humanApplicabilityReason: string | null;
    supportingDocumentId: string | null;
    extractedFieldId: string | null;
  }>;
}

function timestamp(value?: string): string {
  return value ?? new Date().toISOString();
}

function requireChanged(changes: number, entity: string, id: string): void {
  if (changes !== 1) {
    throw new Error(`${entity} was not found or is not in a state that permits this operation: ${id}`);
  }
}

export function createRepositories(database: Database.Database) {
  const users = {
    create(record: UserRecord): void {
      const createdAt = timestamp(record.createdAt);
      database.prepare(`
        INSERT INTO users (id, display_name, created_at, updated_at)
        VALUES (?, ?, ?, ?)
      `).run(record.id, record.displayName, createdAt, timestamp(record.updatedAt ?? createdAt));
    },
  };

  const clients = {
    create(record: ClientRecord): void {
      const createdAt = timestamp(record.createdAt);
      database.prepare(`
        INSERT INTO clients (id, legal_name, trade_name, jurisdiction, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.legalName,
        record.tradeName ?? null,
        record.jurisdiction ?? null,
        createdAt,
        timestamp(record.updatedAt ?? createdAt),
      );
    },
  };

  const carriers = {
    create(record: CarrierRecord): void {
      const createdAt = timestamp(record.createdAt);
      database.prepare(`
        INSERT INTO carriers (id, name, verification_status, contact_channel, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.name,
        record.verificationStatus,
        record.contactChannel ?? null,
        createdAt,
        timestamp(record.updatedAt ?? createdAt),
      );
    },

    setLine(carrierId: string, lineCode: string, verificationStatus: CarrierRecord['verificationStatus']): void {
      database.prepare(`
        INSERT INTO carrier_lines (carrier_id, line_code, verification_status)
        VALUES (?, ?, ?)
        ON CONFLICT(carrier_id, line_code) DO UPDATE SET verification_status = excluded.verification_status
      `).run(carrierId, lineCode, verificationStatus);
    },
  };

  const submissions = {
    create(record: Pick<SubmissionRecord, 'id' | 'clientId' | 'lineCode' | 'businessType'> &
      Partial<Pick<SubmissionRecord, 'ownerUserId' | 'effectiveDate' | 'createdAt' | 'updatedAt'>>): void {
      const createdAt = timestamp(record.createdAt);
      database.prepare(`
        INSERT INTO submissions (
          id, client_id, line_code, business_type, owner_user_id, workflow_status,
          deletion_status, effective_date, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'draft', 'active', ?, ?, ?)
      `).run(
        record.id,
        record.clientId,
        record.lineCode,
        record.businessType,
        record.ownerUserId ?? null,
        record.effectiveDate ?? null,
        createdAt,
        timestamp(record.updatedAt ?? createdAt),
      );
    },

    getById(id: string): SubmissionRecord | null {
      return database.prepare(`
        SELECT id, client_id AS clientId, line_code AS lineCode, business_type AS businessType,
          owner_user_id AS ownerUserId, effective_date AS effectiveDate,
          workflow_status AS workflowStatus, deletion_status AS deletionStatus,
          active_pack_version_id AS activePackVersionId, created_at AS createdAt, updated_at AS updatedAt
        FROM submissions WHERE id = ?
      `).get(id) as SubmissionRecord | undefined ?? null;
    },

    getActiveById(id: string): SubmissionRecord | null {
      return database.prepare(`
        SELECT id, client_id AS clientId, line_code AS lineCode, business_type AS businessType,
          owner_user_id AS ownerUserId, effective_date AS effectiveDate,
          workflow_status AS workflowStatus, deletion_status AS deletionStatus,
          active_pack_version_id AS activePackVersionId, created_at AS createdAt, updated_at AS updatedAt
        FROM submissions WHERE id = ? AND deletion_status = 'active'
      `).get(id) as SubmissionRecord | undefined ?? null;
    },

    addCarrier(submissionId: string, carrierId: string): void {
      database.prepare(`
        INSERT INTO submission_carriers (submission_id, carrier_id, created_at)
        VALUES (?, ?, ?)
      `).run(submissionId, carrierId, timestamp());
    },

    listCarriers(submissionId: string): string[] {
      return database.prepare(`
        SELECT carrier_id AS carrierId FROM submission_carriers
        WHERE submission_id = ? ORDER BY carrier_id
      `).all(submissionId).map((row) => (row as { carrierId: string }).carrierId);
    },

    setWorkflowStatus(id: string, workflowStatus: WorkflowStatus): void {
      const result = database.prepare(`
        UPDATE submissions SET workflow_status = ?, updated_at = ? WHERE id = ?
      `).run(workflowStatus, timestamp(), id);
      requireChanged(result.changes, 'Submission', id);
    },

    markDeletionPending(id: string): void {
      const result = database.prepare(`
        UPDATE submissions SET deletion_status = 'deletion_pending', updated_at = ?
        WHERE id = ? AND deletion_status IN ('active', 'deletion_failed', 'deletion_pending')
      `).run(timestamp(), id);
      requireChanged(result.changes, 'Submission deletion', id);
    },

    markDeletionFailed(id: string): void {
      const result = database.prepare(`
        UPDATE submissions SET deletion_status = 'deletion_failed', updated_at = ?
        WHERE id = ? AND deletion_status = 'deletion_pending'
      `).run(timestamp(), id);
      requireChanged(result.changes, 'Pending submission deletion', id);
    },

    finalizeDeletion(id: string): void {
      const finalize = database.transaction(() => {
        const documentIds = database.prepare(`
          SELECT DISTINCT pvd.document_id AS documentId
          FROM pack_versions pv
          JOIN pack_version_documents pvd ON pvd.pack_version_id = pv.id
          WHERE pv.submission_id = ?
        `).all(id).map((row) => (row as { documentId: string }).documentId);
        database.exec(`
          DROP TRIGGER IF EXISTS pack_versions_immutable;
          DROP TRIGGER IF EXISTS extracted_fields_immutable;
          DROP TRIGGER IF EXISTS completeness_evaluations_immutable;
          DROP TRIGGER IF EXISTS evaluation_check_results_immutable;
        `);
        const result = database.prepare(`
          DELETE FROM submissions WHERE id = ? AND deletion_status = 'deletion_pending'
        `).run(id);
        requireChanged(result.changes, 'Pending submission deletion', id);
        const deleteUnattachedDocument = database.prepare(`
          DELETE FROM documents WHERE id = ? AND NOT EXISTS (
            SELECT 1 FROM pack_version_documents WHERE document_id = ?
          )
        `);
        for (const documentId of documentIds) {
          deleteUnattachedDocument.run(documentId, documentId);
        }
        database.exec(`
          CREATE TRIGGER pack_versions_immutable
          BEFORE UPDATE ON pack_versions
          BEGIN
            SELECT RAISE(ABORT, 'pack versions are immutable');
          END;
          CREATE TRIGGER extracted_fields_immutable
          BEFORE UPDATE ON extracted_fields
          BEGIN
            SELECT RAISE(ABORT, 'extracted fields are immutable');
          END;
          CREATE TRIGGER completeness_evaluations_immutable
          BEFORE UPDATE ON completeness_evaluations
          BEGIN
            SELECT RAISE(ABORT, 'completeness evaluations are immutable');
          END;
          CREATE TRIGGER evaluation_check_results_immutable
          BEFORE UPDATE ON evaluation_check_results
          BEGIN
            SELECT RAISE(ABORT, 'evaluation check results are immutable');
          END;
        `);
      });
      finalize.immediate();
    },
  };

  const packVersions = {
    create(record: Pick<PackVersionRecord, 'id' | 'submissionId' | 'versionNumber' | 'createdReason' | 'createdByUserId'> &
      Partial<Pick<PackVersionRecord, 'createdAt' | 'supersedesPackVersionId' | 'summaryText'>>): PackVersionRecord {
      const createdAt = timestamp(record.createdAt);
      const createPackVersion = database.transaction(() => {
        database.prepare(`
          INSERT INTO pack_versions (
            id, submission_id, version_number, created_reason, created_by_user_id,
            created_at, supersedes_pack_version_id, summary_text
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          record.id,
          record.submissionId,
          record.versionNumber,
          record.createdReason,
          record.createdByUserId,
          createdAt,
          record.supersedesPackVersionId ?? null,
          record.summaryText ?? null,
        );
        database.prepare(`
          UPDATE submissions SET active_pack_version_id = ?, updated_at = ? WHERE id = ?
        `).run(record.id, timestamp(), record.submissionId);
      });
      createPackVersion.immediate();
      return this.getById(record.id)!;
    },

    getById(id: string): PackVersionRecord | null {
      return database.prepare(`
        SELECT id, submission_id AS submissionId, version_number AS versionNumber,
          created_reason AS createdReason, created_by_user_id AS createdByUserId,
          created_at AS createdAt, supersedes_pack_version_id AS supersedesPackVersionId,
          summary_text AS summaryText
        FROM pack_versions WHERE id = ?
      `).get(id) as PackVersionRecord | undefined ?? null;
    },
  };

  const documents = {
    listManagedFileKeysForSubmission(submissionId: string): string[] {
      return database.prepare(`
        SELECT DISTINCT d.managed_file_key AS managedFileKey
        FROM pack_versions pv
        JOIN pack_version_documents pvd ON pvd.pack_version_id = pv.id
        JOIN documents d ON d.id = pvd.document_id
        WHERE pv.submission_id = ?
      `).all(submissionId).map((row) => (row as { managedFileKey: string }).managedFileKey);
    },

    create(record: {
      id: string;
      originalFileName: string;
      managedFileKey: string;
      mediaType: string;
      fileSizeBytes: number;
      contentDigest?: string | null;
      processingStatus: 'queued' | 'extracting' | 'readable' | 'unreadable' | 'unsupported' | 'failed';
      extractionMethod: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
      createdAt?: string;
    }): void {
      database.prepare(`
        INSERT INTO documents (
          id, original_file_name, managed_file_key, media_type, file_size_bytes,
          content_digest, processing_status, extraction_method, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.originalFileName,
        record.managedFileKey,
        record.mediaType,
        record.fileSizeBytes,
        record.contentDigest ?? null,
        record.processingStatus,
        record.extractionMethod,
        timestamp(record.createdAt),
      );
    },

    listForPackVersion(packVersionId: string): Array<{
      id: string;
      originalFileName: string;
      mediaType: string;
      fileSizeBytes: number;
      processingStatus: string;
      extractionMethod: string;
      documentType: string;
      syntheticFixture: boolean;
    }> {
      return database.prepare(`
        SELECT d.id, d.original_file_name AS originalFileName, d.media_type AS mediaType,
          d.file_size_bytes AS fileSizeBytes, d.processing_status AS processingStatus,
          d.extraction_method AS extractionMethod, pvd.document_type AS documentType,
          CASE WHEN d.managed_file_key LIKE 'bundle-fixture/%' THEN 1 ELSE 0 END AS syntheticFixture
        FROM pack_version_documents pvd
        JOIN documents d ON d.id = pvd.document_id
        WHERE pvd.pack_version_id = ?
        ORDER BY pvd.sort_order, d.created_at, d.id
      `).all(packVersionId) as Array<{
        id: string;
        originalFileName: string;
        mediaType: string;
        fileSizeBytes: number;
        processingStatus: string;
        extractionMethod: string;
        documentType: string;
        syntheticFixture: boolean;
      }>;
    },

    getForExtraction(packVersionId: string, documentId: string): {
      id: string;
      managedFileKey: string;
      originalFileName: string;
      mediaType: string;
      processingStatus: string;
    } | null {
      return database.prepare(`
        SELECT d.id, d.managed_file_key AS managedFileKey,
          d.original_file_name AS originalFileName, d.media_type AS mediaType,
          d.processing_status AS processingStatus
        FROM pack_version_documents pvd
        JOIN documents d ON d.id = pvd.document_id
        WHERE pvd.pack_version_id = ? AND pvd.document_id = ?
      `).get(packVersionId, documentId) as {
        id: string;
        managedFileKey: string;
        originalFileName: string;
        mediaType: string;
        processingStatus: string;
      } | undefined ?? null;
    },

    setProcessingResult(
      documentId: string,
      processingStatus: 'readable' | 'unreadable' | 'unsupported' | 'failed',
      extractionMethod: 'native_text' | 'ocr' | 'manual_only' | 'not_processed',
    ): void {
      const result = database.prepare(`
        UPDATE documents SET processing_status = ?, extraction_method = ? WHERE id = ?
      `).run(processingStatus, extractionMethod, documentId);
      requireChanged(result.changes, 'Document processing result', documentId);
    },
  };

  const documentExtractions = {
    create(record: {
      id: string;
      documentId: string;
      packVersionId: string;
      status: 'readable' | 'unreadable' | 'unsupported';
      extractionMethod: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
      resultJson: string;
      createdAt?: string;
    }): void {
      database.prepare(`
        INSERT INTO document_extraction_results (
          id, document_id, pack_version_id, status, extraction_method, result_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.documentId,
        record.packVersionId,
        record.status,
        record.extractionMethod,
        record.resultJson,
        timestamp(record.createdAt),
      );
    },

    getLatest(packVersionId: string, documentId: string): {
      id: string;
      status: string;
      extractionMethod: string;
      resultJson: string;
      createdAt: string;
    } | null {
      return database.prepare(`
        SELECT id, status, extraction_method AS extractionMethod,
          result_json AS resultJson, created_at AS createdAt
        FROM document_extraction_results
        WHERE pack_version_id = ? AND document_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `).get(packVersionId, documentId) as {
        id: string;
        status: string;
        extractionMethod: string;
        resultJson: string;
        createdAt: string;
      } | undefined ?? null;
    },
  };

  const packVersionDocuments = {
    attach(record: { packVersionId: string; documentId: string; documentType: string; sortOrder?: number; attachedAt?: string }): void {
      database.prepare(`
        INSERT INTO pack_version_documents (pack_version_id, document_id, document_type, sort_order, attached_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        record.packVersionId,
        record.documentId,
        record.documentType,
        record.sortOrder ?? 0,
        timestamp(record.attachedAt),
      );
    },

    list(packVersionId: string): Array<{ documentId: string; documentType: string; sortOrder: number }> {
      return database.prepare(`
        SELECT document_id AS documentId, document_type AS documentType, sort_order AS sortOrder
        FROM pack_version_documents WHERE pack_version_id = ? ORDER BY sort_order, document_id
      `).all(packVersionId) as Array<{ documentId: string; documentType: string; sortOrder: number }>;
    },

    setType(packVersionId: string, documentId: string, documentType: string): void {
      const result = database.prepare(`
        UPDATE pack_version_documents SET document_type = ?
        WHERE pack_version_id = ? AND document_id = ?
      `).run(documentType, packVersionId, documentId);
      requireChanged(result.changes, 'Pack document association', documentId);
    },
  };

  const extractedFields = {
    create(record: {
      id: string;
      packVersionId: string;
      fieldKey: string;
      valueJson?: string | null;
      displayValue?: string | null;
      reviewState: 'suggested' | 'confirmed' | 'corrected' | 'conflicting' | 'unavailable';
      sourceDocumentId?: string | null;
      sourcePage?: number | null;
      extractionMethod: string;
      reviewedByUserId?: string | null;
      reviewedAt?: string | null;
      supersedesFieldId?: string | null;
      createdAt?: string;
    }): void {
      database.prepare(`
        INSERT INTO extracted_fields (
          id, pack_version_id, field_key, value_json, display_value, review_state,
          source_document_id, source_page, extraction_method, created_at,
          reviewed_by_user_id, reviewed_at, supersedes_field_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.packVersionId,
        record.fieldKey,
        record.valueJson ?? null,
        record.displayValue ?? null,
        record.reviewState,
        record.sourceDocumentId ?? null,
        record.sourcePage ?? null,
        record.extractionMethod,
        timestamp(record.createdAt),
        record.reviewedByUserId ?? null,
        record.reviewedAt ?? null,
        record.supersedesFieldId ?? null,
      );
    },

    getById(id: string): {
      id: string;
      packVersionId: string;
      fieldKey: string;
      valueJson: string | null;
      displayValue: string | null;
      reviewState: string;
      sourceDocumentId: string | null;
      sourcePage: number | null;
      extractionMethod: string;
      reviewedByUserId: string | null;
      reviewedAt: string | null;
      supersedesFieldId: string | null;
    } | null {
      return database.prepare(`
        SELECT id, pack_version_id AS packVersionId, field_key AS fieldKey,
          value_json AS valueJson, display_value AS displayValue,
          review_state AS reviewState, source_document_id AS sourceDocumentId,
          source_page AS sourcePage, extraction_method AS extractionMethod,
          reviewed_by_user_id AS reviewedByUserId, reviewed_at AS reviewedAt,
          supersedes_field_id AS supersedesFieldId
        FROM extracted_fields WHERE id = ?
      `).get(id) as {
        id: string;
        packVersionId: string;
        fieldKey: string;
        valueJson: string | null;
        displayValue: string | null;
        reviewState: string;
        sourceDocumentId: string | null;
        sourcePage: number | null;
        extractionMethod: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        supersedesFieldId: string | null;
      } | undefined ?? null;
    },

    listForPackVersion(packVersionId: string): Array<{
      id: string;
      fieldKey: string;
      valueJson: string | null;
      displayValue: string | null;
      reviewState: string;
      sourceDocumentId: string | null;
      sourcePage: number | null;
      extractionMethod: string;
      reviewedByUserId: string | null;
      reviewedAt: string | null;
      supersedesFieldId: string | null;
      createdAt: string;
    }> {
      return database.prepare(`
        SELECT id, field_key AS fieldKey, value_json AS valueJson,
          display_value AS displayValue, review_state AS reviewState,
          source_document_id AS sourceDocumentId, source_page AS sourcePage,
          extraction_method AS extractionMethod, reviewed_by_user_id AS reviewedByUserId,
          reviewed_at AS reviewedAt, supersedes_field_id AS supersedesFieldId,
          created_at AS createdAt
        FROM extracted_fields WHERE pack_version_id = ?
        ORDER BY field_key, created_at, id
      `).all(packVersionId) as Array<{
        id: string;
        fieldKey: string;
        valueJson: string | null;
        displayValue: string | null;
        reviewState: string;
        sourceDocumentId: string | null;
        sourcePage: number | null;
        extractionMethod: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        supersedesFieldId: string | null;
        createdAt: string;
      }>;
    },
  };

  const rules = {
    create(record: { id: string; ruleKey: string; createdAt?: string; createdByUserId?: string | null }): void {
      database.prepare(`
        INSERT INTO rules (id, rule_key, created_at, created_by_user_id) VALUES (?, ?, ?, ?)
      `).run(record.id, record.ruleKey, timestamp(record.createdAt), record.createdByUserId ?? null);
    },

    setActiveVersion(ruleId: string, ruleVersionId: string): void {
      const result = database.prepare(`UPDATE rules SET active_version_id = ? WHERE id = ?`)
        .run(ruleVersionId, ruleId);
      requireChanged(result.changes, 'Rule', ruleId);
    },
  };

  const ruleVersions = {
    create(record: RuleVersionRecord): void {
      const createdAt = timestamp(record.createdAt);
      const approvedAt = record.approvalStatus === 'approved'
        ? timestamp(record.approvedAt ?? createdAt)
        : record.approvedAt ?? null;
      database.prepare(`
        INSERT INTO rule_versions (
          id, rule_id, version_number, name, description, scope_json, required_evidence_type,
          applicability_definition, severity, source_type, source_reference, approval_status,
          approved_by_user_id, approved_at, created_at, created_by_user_id, supersedes_rule_version_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.ruleId,
        record.versionNumber,
        record.name,
        record.description,
        record.scopeJson,
        record.requiredEvidenceType ?? null,
        record.applicabilityDefinition,
        record.severity,
        record.sourceType,
        record.sourceReference,
        record.approvalStatus,
        record.approvedByUserId ?? null,
        approvedAt,
        createdAt,
        record.createdByUserId ?? record.approvedByUserId ?? null,
        record.supersedesRuleVersionId ?? null,
      );
    },

  };

  const evaluations = {
    create(record: {
      id: string;
      packVersionId: string;
      trigger: EvaluationTrigger;
      status: EvaluationStatus;
      satisfiedApplicableCount: number;
      totalApplicableCount: number;
      evaluatedByUserId: string;
      evaluatedAt?: string;
      blockingReasons?: readonly string[];
      checks: readonly EvaluationCheckInput[];
    }): EvaluationRecord {
      const evaluatedAt = timestamp(record.evaluatedAt);
      const createEvaluation = database.transaction(() => {
        database.prepare(`
          INSERT INTO completeness_evaluations (
            id, pack_version_id, trigger, status, satisfied_applicable_count,
            total_applicable_count, evaluated_at, evaluated_by_user_id, blocking_reasons_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          record.id,
          record.packVersionId,
          record.trigger,
          record.status,
          record.satisfiedApplicableCount,
          record.totalApplicableCount,
          evaluatedAt,
          record.evaluatedByUserId,
          JSON.stringify(record.blockingReasons ?? []),
        );

        const insertCheck = database.prepare(`
          INSERT INTO evaluation_check_results (
            id, evaluation_id, rule_version_id, applicability_result, outcome,
            reason, human_applicability_reason, supporting_document_id, extracted_field_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const check of record.checks) {
          insertCheck.run(
            randomUUID(),
            record.id,
            check.ruleVersionId,
            check.applicabilityResult === null ? null : Number(check.applicabilityResult),
            check.outcome,
            check.reason,
            check.humanApplicabilityReason ?? null,
            check.supportingDocumentId ?? null,
            check.extractedFieldId ?? null,
          );
        }
      });

      createEvaluation.immediate();
      return this.getById(record.id)!;
    },

    getById(id: string): EvaluationRecord | null {
      const row = database.prepare(`
        SELECT id, pack_version_id AS packVersionId, trigger, status,
          satisfied_applicable_count AS satisfiedApplicableCount,
          total_applicable_count AS totalApplicableCount, evaluated_at AS evaluatedAt,
          evaluated_by_user_id AS evaluatedByUserId, blocking_reasons_json AS blockingReasonsJson
        FROM completeness_evaluations WHERE id = ?
      `).get(id) as (Omit<EvaluationRecord, 'blockingReasons'> & { blockingReasonsJson: string }) | undefined;
      if (!row) return null;
      const { blockingReasonsJson, ...record } = row;
      return { ...record, blockingReasons: JSON.parse(blockingReasonsJson) as string[] };
    },

    listByPackVersion(packVersionId: string): EvaluationHistoryRecord[] {
      const rows = database.prepare(`
        SELECT id, pack_version_id AS packVersionId, trigger, status,
          satisfied_applicable_count AS satisfiedApplicableCount,
          total_applicable_count AS totalApplicableCount, evaluated_at AS evaluatedAt,
          evaluated_by_user_id AS evaluatedByUserId, blocking_reasons_json AS blockingReasonsJson
        FROM completeness_evaluations WHERE pack_version_id = ?
        ORDER BY evaluated_at DESC, id DESC
      `).all(packVersionId) as Array<Omit<EvaluationRecord, 'blockingReasons'> & { blockingReasonsJson: string }>;
      const checkQuery = database.prepare(`
        SELECT id, rule_version_id AS ruleVersionId, applicability_result AS applicabilityResult,
          outcome, reason, human_applicability_reason AS humanApplicabilityReason,
          supporting_document_id AS supportingDocumentId, extracted_field_id AS extractedFieldId
        FROM evaluation_check_results WHERE evaluation_id = ? ORDER BY id
      `);

      return rows.map((row) => {
        const { blockingReasonsJson, ...record } = row;
        const checks = (checkQuery.all(row.id) as Array<{
          id: string;
          ruleVersionId: string;
          applicabilityResult: number | null;
          outcome: CheckOutcome;
          reason: string;
          humanApplicabilityReason: string | null;
          supportingDocumentId: string | null;
          extractedFieldId: string | null;
        }>).map((check) => ({
          ...check,
          applicabilityResult: check.applicabilityResult === null ? null : Boolean(check.applicabilityResult),
        }));
        return { ...record, blockingReasons: JSON.parse(blockingReasonsJson) as string[], checks };
      });
    },
  };

  const feedbackEntries = {
    create(record: {
      id: string;
      submissionId: string;
      carrierId?: string | null;
      packVersionId?: string | null;
      channel: 'email_manual' | 'phone' | 'portal_manual' | 'meeting' | 'synthetic_example';
      receivedAt?: string | null;
      summary: string;
      missingOrConflictingItems?: readonly string[];
      createdByUserId: string;
      createdAt?: string;
    }): void {
      database.prepare(`
        INSERT INTO feedback_entries (
          id, submission_id, carrier_id, pack_version_id, channel, received_at,
          summary, missing_or_conflicting_items_json, created_by_user_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.submissionId,
        record.carrierId ?? null,
        record.packVersionId ?? null,
        record.channel,
        record.receivedAt ?? null,
        record.summary,
        JSON.stringify(record.missingOrConflictingItems ?? []),
        record.createdByUserId,
        timestamp(record.createdAt),
      );
    },

  };

  const messages = {
    listDraftsForPackVersion(packVersionId: string): Array<{
      id: string;
      messageType: 'client_follow_up' | 'carrier_clarification';
      subject: string;
      body: string;
      status: 'draft';
      createdAt: string;
      updatedAt: string;
    }> {
      return database.prepare(`
        SELECT id, message_type AS messageType, subject, body, status,
          created_at AS createdAt, updated_at AS updatedAt
        FROM messages
        WHERE pack_version_id = ? AND status = 'draft'
        ORDER BY CASE message_type WHEN 'client_follow_up' THEN 0 ELSE 1 END
      `).all(packVersionId) as Array<{
        id: string;
        messageType: 'client_follow_up' | 'carrier_clarification';
        subject: string;
        body: string;
        status: 'draft';
        createdAt: string;
        updatedAt: string;
      }>;
    },

    saveDraft(record: {
      id: string;
      submissionId: string;
      packVersionId?: string | null;
      messageType: 'client_follow_up' | 'carrier_clarification';
      recipientLabel?: string | null;
      subject: string;
      body: string;
      createdByUserId: string;
      createdAt?: string;
      updatedAt?: string;
    }): void {
      const createdAt = timestamp(record.createdAt);
      const updatedAt = timestamp(record.updatedAt ?? createdAt);
      database.prepare(`
        INSERT INTO messages (
          id, submission_id, pack_version_id, message_type, recipient_label,
          subject, body, status, created_by_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          pack_version_id = excluded.pack_version_id,
          recipient_label = excluded.recipient_label,
          subject = excluded.subject,
          body = excluded.body,
          updated_at = excluded.updated_at
      `).run(
        record.id,
        record.submissionId,
        record.packVersionId ?? null,
        record.messageType,
        record.recipientLabel ?? null,
        record.subject,
        record.body,
        record.createdByUserId,
        createdAt,
        updatedAt,
      );
    },
  };

  const timelineEvents = {
    listForSubmission(submissionId: string): Array<{
      id: string;
      packVersionId: string | null;
      packVersionNumber: number | null;
      actorUserId: string | null;
      eventType: string;
      occurredAt: string;
      relatedEntityType: string | null;
      summary: string;
    }> {
      return database.prepare(`
        SELECT te.id, te.pack_version_id AS packVersionId,
          pv.version_number AS packVersionNumber, te.actor_user_id AS actorUserId,
          te.event_type AS eventType, te.occurred_at AS occurredAt,
          te.related_entity_type AS relatedEntityType, te.summary
        FROM timeline_events te
        LEFT JOIN pack_versions pv ON pv.id = te.pack_version_id
        WHERE te.submission_id = ?
        ORDER BY te.occurred_at, te.id
      `).all(submissionId) as Array<{
        id: string;
        packVersionId: string | null;
        packVersionNumber: number | null;
        actorUserId: string | null;
        eventType: string;
        occurredAt: string;
        relatedEntityType: string | null;
        summary: string;
      }>;
    },

    append(record: {
      id: string;
      submissionId: string;
      packVersionId?: string | null;
      actorUserId?: string | null;
      eventType: string;
      occurredAt?: string;
      relatedEntityType?: string | null;
      relatedEntityId?: string | null;
      summary: string;
    }): void {
      database.prepare(`
        INSERT INTO timeline_events (
          id, submission_id, pack_version_id, actor_user_id, event_type, occurred_at,
          related_entity_type, related_entity_id, summary
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        record.id,
        record.submissionId,
        record.packVersionId ?? null,
        record.actorUserId ?? null,
        record.eventType,
        timestamp(record.occurredAt),
        record.relatedEntityType ?? null,
        record.relatedEntityId ?? null,
        record.summary,
      );
    },
  };

  return {
    users,
    clients,
    carriers,
    submissions,
    packVersions,
    documents,
    documentExtractions,
    packVersionDocuments,
    extractedFields,
    rules,
    ruleVersions,
    evaluations,
    feedbackEntries,
    messages,
    timelineEvents,
  };
}
