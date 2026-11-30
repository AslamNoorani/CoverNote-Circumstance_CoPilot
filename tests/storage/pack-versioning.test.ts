import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../app/storage/database';
import { createRepositories } from '../../app/storage/repositories';
import { createSuccessorPackVersion } from '../../app/storage/pack-versioning';

const databases: ReturnType<typeof openDatabase>[] = [];

function setup() {
  const database = openDatabase(':memory:');
  databases.push(database);
  const repositories = createRepositories(database);
  const userId = randomUUID();
  const clientId = randomUUID();
  const submissionId = randomUUID();
  const firstPackVersionId = randomUUID();
  const documentId = randomUUID();
  const ruleId = randomUUID();
  const ruleVersionId = randomUUID();
  const fieldId = randomUUID();

  repositories.users.create({ id: userId, displayName: 'Demo Broker' });
  repositories.clients.create({ id: clientId, legalName: 'Synthetic Client Ltd.' });
  repositories.submissions.create({ id: submissionId, clientId, lineCode: 'property', businessType: 'new_business' });
  repositories.packVersions.create({
    id: firstPackVersionId,
    submissionId,
    versionNumber: 1,
    createdReason: 'initial_pack',
    createdByUserId: userId,
  });
  repositories.documents.create({
    id: documentId,
    originalFileName: 'application.txt',
    managedFileKey: 'bundle/application.txt',
    mediaType: 'text/plain',
    fileSizeBytes: 40,
    processingStatus: 'readable',
    extractionMethod: 'manual_only',
  });
  repositories.packVersionDocuments.attach({
    packVersionId: firstPackVersionId,
    documentId,
    documentType: 'completed_application',
    sortOrder: 1,
  });
  repositories.extractedFields.create({
    id: fieldId,
    packVersionId: firstPackVersionId,
    fieldKey: 'legal_business_name',
    valueJson: JSON.stringify('Synthetic Client Ltd.'),
    displayValue: 'Synthetic Client Ltd.',
    reviewState: 'confirmed',
    sourceDocumentId: documentId,
    sourcePage: 1,
    extractionMethod: 'broker_confirmation',
    reviewedByUserId: userId,
    reviewedAt: '2026-11-30T12:00:00.000Z',
  });
  repositories.documentExtractions.create({
    id: randomUUID(),
    documentId,
    packVersionId: firstPackVersionId,
    status: 'readable',
    extractionMethod: 'manual_only',
    resultJson: JSON.stringify({ text: 'synthetic excerpt' }),
  });
  repositories.rules.create({ id: ruleId, ruleKey: 'completed-application' });
  repositories.ruleVersions.create({
    id: ruleVersionId,
    ruleId,
    versionNumber: 1,
    name: 'Application',
    description: 'Application attached.',
    scopeJson: '{}',
    applicabilityDefinition: 'always',
    severity: 'required',
    sourceType: 'approved_starter_rule',
    sourceReference: 'test',
    approvalStatus: 'approved',
    approvedByUserId: userId,
  });
  const evaluationId = randomUUID();
  repositories.evaluations.create({
    id: evaluationId,
    packVersionId: firstPackVersionId,
    trigger: 'initial_review',
    status: 'ready',
    satisfiedApplicableCount: 1,
    totalApplicableCount: 1,
    evaluatedByUserId: userId,
    checks: [{
      ruleVersionId,
      applicabilityResult: true,
      outcome: 'satisfied',
      reason: 'Required document is present.',
      supportingDocumentId: documentId,
      extractedFieldId: fieldId,
    }],
  });

  return { database, repositories, userId, submissionId, firstPackVersionId, documentId, fieldId, evaluationId };
}

afterEach(() => {
  while (databases.length) databases.pop()?.close();
});

describe('immutable pack version advancement', () => {
  it('copies current evidence and reviewed fields while keeping prior evaluations on the old version', () => {
    const { database, repositories, userId, submissionId, firstPackVersionId, documentId, fieldId, evaluationId } = setup();
    const addedDocumentId = randomUUID();

    const nextVersion = createSuccessorPackVersion(database, {
      submissionId,
      createdByUserId: userId,
      createdReason: 'broker_revision',
      createdAt: '2026-11-30T13:00:00.000Z',
    }, (packVersionId) => {
      repositories.documents.create({
        id: addedDocumentId,
        originalFileName: 'loss-runs.txt',
        managedFileKey: 'bundle/loss-runs.txt',
        mediaType: 'text/plain',
        fileSizeBytes: 36,
        processingStatus: 'readable',
        extractionMethod: 'manual_only',
      });
      repositories.packVersionDocuments.attach({
        packVersionId,
        documentId: addedDocumentId,
        documentType: 'loss_runs',
        sortOrder: 2,
      });
    });

    expect(nextVersion).toMatchObject({ versionNumber: 2, supersedesPackVersionId: firstPackVersionId });
    expect(repositories.submissions.getById(submissionId)?.activePackVersionId).toBe(nextVersion.id);
    expect(repositories.packVersionDocuments.list(nextVersion.id)).toEqual([
      { documentId, documentType: 'completed_application', sortOrder: 1 },
      { documentId: addedDocumentId, documentType: 'loss_runs', sortOrder: 2 },
    ]);
    const copiedFact = repositories.extractedFields.listForPackVersion(nextVersion.id)[0];
    expect(copiedFact).toMatchObject({
      fieldKey: 'legal_business_name',
      displayValue: 'Synthetic Client Ltd.',
      sourceDocumentId: documentId,
      sourcePage: 1,
      reviewedByUserId: userId,
    });
    expect(copiedFact?.id).not.toBe(fieldId);
    expect(repositories.documentExtractions.getLatest(nextVersion.id, documentId)?.resultJson)
      .toContain('synthetic excerpt');
    expect(repositories.evaluations.getById(evaluationId)?.packVersionId).toBe(firstPackVersionId);
    expect(database.prepare('SELECT version_number AS versionNumber FROM pack_versions WHERE submission_id = ? ORDER BY version_number')
      .all(submissionId)).toEqual([{ versionNumber: 1 }, { versionNumber: 2 }]);
  });

  it('fails without creating a version when the submission has no active pack', () => {
    const { database, repositories, userId } = setup();
    const anotherSubmissionId = randomUUID();
    const anotherClientId = randomUUID();
    repositories.clients.create({ id: anotherClientId, legalName: 'Other Synthetic Client Ltd.' });
    repositories.submissions.create({ id: anotherSubmissionId, clientId: anotherClientId, lineCode: 'property', businessType: 'new_business' });

    expect(() => createSuccessorPackVersion(database, {
      submissionId: anotherSubmissionId,
      createdByUserId: userId,
      createdReason: 'broker_revision',
    })).toThrow(/active pack version/i);
    expect(database.prepare('SELECT COUNT(*) AS count FROM pack_versions WHERE submission_id = ?')
      .get(anotherSubmissionId)).toEqual({ count: 0 });
  });

  it('rolls back the successor and active pointer when the content change fails', () => {
    const { database, repositories, userId, submissionId, firstPackVersionId } = setup();

    expect(() => createSuccessorPackVersion(database, {
      submissionId,
      createdByUserId: userId,
      createdReason: 'broker_revision',
    }, () => {
      throw new Error('simulated content write failure');
    })).toThrow('simulated content write failure');

    expect(repositories.submissions.getById(submissionId)?.activePackVersionId).toBe(firstPackVersionId);
    expect(database.prepare('SELECT COUNT(*) AS count FROM pack_versions WHERE submission_id = ?')
      .get(submissionId)).toEqual({ count: 1 });
  });
});
