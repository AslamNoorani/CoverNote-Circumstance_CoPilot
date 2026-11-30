import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export interface SuccessorPackVersionInput {
  submissionId: string;
  createdByUserId: string;
  createdReason: 'broker_revision';
  createdAt?: string;
}

export interface SuccessorPackVersion {
  id: string;
  versionNumber: number;
  supersedesPackVersionId: string;
}

export function createSuccessorPackVersion(
  database: Database.Database,
  input: SuccessorPackVersionInput,
  applyChange?: (packVersionId: string) => void,
): SuccessorPackVersion {
  const activeVersion = database.prepare(`
    SELECT pv.id, pv.version_number AS versionNumber
    FROM submissions s
    JOIN pack_versions pv ON pv.id = s.active_pack_version_id
    WHERE s.id = ? AND s.deletion_status = 'active'
  `).get(input.submissionId) as { id: string; versionNumber: number } | undefined;
  if (!activeVersion) throw new Error('Cannot create a successor without an active pack version.');

  const nextVersion: SuccessorPackVersion = {
    id: randomUUID(),
    versionNumber: activeVersion.versionNumber + 1,
    supersedesPackVersionId: activeVersion.id,
  };
  const createdAt = input.createdAt ?? new Date().toISOString();
  const createVersion = database.transaction(() => {
    database.prepare(`
      INSERT INTO pack_versions (
        id, submission_id, version_number, created_reason, created_by_user_id,
        created_at, supersedes_pack_version_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      nextVersion.id,
      input.submissionId,
      nextVersion.versionNumber,
      input.createdReason,
      input.createdByUserId,
      createdAt,
      nextVersion.supersedesPackVersionId,
    );
    database.prepare(`
      INSERT INTO pack_version_documents (pack_version_id, document_id, document_type, sort_order, attached_at)
      SELECT ?, document_id, document_type, sort_order, attached_at
      FROM pack_version_documents WHERE pack_version_id = ?
    `).run(nextVersion.id, activeVersion.id);
    const previousFields = database.prepare(`
      SELECT id, field_key AS fieldKey, value_json AS valueJson,
        display_value AS displayValue, review_state AS reviewState,
        source_document_id AS sourceDocumentId, source_page AS sourcePage,
        extraction_method AS extractionMethod, created_at AS createdAt,
        reviewed_by_user_id AS reviewedByUserId, reviewed_at AS reviewedAt,
        supersedes_field_id AS supersedesFieldId
      FROM extracted_fields WHERE pack_version_id = ? ORDER BY created_at, id
    `).all(activeVersion.id) as Array<{
      id: string;
      fieldKey: string;
      valueJson: string | null;
      displayValue: string | null;
      reviewState: string;
      sourceDocumentId: string | null;
      sourcePage: number | null;
      extractionMethod: string;
      createdAt: string;
      reviewedByUserId: string | null;
      reviewedAt: string | null;
      supersedesFieldId: string | null;
    }>;
    const copiedFieldIds = new Map(previousFields.map((field) => [field.id, randomUUID()]));
    const insertField = database.prepare(`
      INSERT INTO extracted_fields (
        id, pack_version_id, field_key, value_json, display_value, review_state,
        source_document_id, source_page, extraction_method, created_at,
        reviewed_by_user_id, reviewed_at, supersedes_field_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const field of previousFields) {
      insertField.run(
        copiedFieldIds.get(field.id),
        nextVersion.id,
        field.fieldKey,
        field.valueJson,
        field.displayValue,
        field.reviewState,
        field.sourceDocumentId,
        field.sourcePage,
        field.extractionMethod,
        field.createdAt,
        field.reviewedByUserId,
        field.reviewedAt,
        field.supersedesFieldId ? copiedFieldIds.get(field.supersedesFieldId) ?? field.supersedesFieldId : null,
      );
    }
    const previousExtractions = database.prepare(`
      SELECT document_id AS documentId, status, extraction_method AS extractionMethod,
        result_json AS resultJson, created_at AS createdAt
      FROM document_extraction_results WHERE pack_version_id = ?
    `).all(activeVersion.id) as Array<{
      documentId: string;
      status: string;
      extractionMethod: string;
      resultJson: string;
      createdAt: string;
    }>;
    const insertExtraction = database.prepare(`
      INSERT INTO document_extraction_results (
        id, document_id, pack_version_id, status, extraction_method, result_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const extraction of previousExtractions) {
      insertExtraction.run(
        randomUUID(),
        extraction.documentId,
        nextVersion.id,
        extraction.status,
        extraction.extractionMethod,
        extraction.resultJson,
        extraction.createdAt,
      );
    }
    applyChange?.(nextVersion.id);
    const updated = database.prepare(`
      UPDATE submissions SET active_pack_version_id = ?, updated_at = ?
      WHERE id = ? AND active_pack_version_id = ? AND deletion_status = 'active'
    `).run(nextVersion.id, createdAt, input.submissionId, activeVersion.id);
    if (updated.changes !== 1) throw new Error('Active pack version changed before the successor could be committed.');
  });
  createVersion.immediate();
  return nextVersion;
}
