import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../app/storage/database';
import { createRepositories } from '../../app/storage/repositories';

const openDatabases: ReturnType<typeof openDatabase>[] = [];
const temporaryDirectories: string[] = [];

function createMemoryRepositories() {
  const database = openDatabase(':memory:');
  openDatabases.push(database);
  return { database, repositories: createRepositories(database) };
}

function seedSubmission(repositories: ReturnType<typeof createRepositories>) {
  const userId = randomUUID();
  const clientId = randomUUID();
  const submissionId = randomUUID();

  repositories.users.create({ id: userId, displayName: 'Demo Broker' });
  repositories.clients.create({ id: clientId, legalName: 'Synthetic Client Ltd.' });
  repositories.submissions.create({
    id: submissionId,
    clientId,
    lineCode: 'property',
    businessType: 'new_business',
    ownerUserId: userId,
  });

  return { userId, clientId, submissionId };
}

afterEach(() => {
  while (openDatabases.length > 0) {
    openDatabases.pop()?.close();
  }
  while (temporaryDirectories.length > 0) {
    const directory = temporaryDirectories.pop();
    if (directory) rmSync(directory, { recursive: true, force: true });
  }
});

describe('storage repositories', () => {
  it('creates submissions with the approved workflow and retrieves them after a database restart', () => {
    const directory = mkdtempSync(join(tmpdir(), 'covernote-storage-'));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, 'workspace.sqlite');
    const firstDatabase = openDatabase(databasePath);
    const firstRepositories = createRepositories(firstDatabase);
    const { userId, clientId, submissionId } = {
      userId: randomUUID(),
      clientId: randomUUID(),
      submissionId: randomUUID(),
    };

    firstRepositories.users.create({ id: userId, displayName: 'Demo Broker' });
    firstRepositories.clients.create({ id: clientId, legalName: 'Synthetic Client Ltd.' });
    firstRepositories.submissions.create({
      id: submissionId,
      clientId,
      lineCode: 'property',
      businessType: 'new_business',
      ownerUserId: userId,
    });
    firstRepositories.submissions.setWorkflowStatus(submissionId, 'in_review');
    expect(() => firstRepositories.submissions.setWorkflowStatus(submissionId, 'draft')).toThrow();
    const packVersion = firstRepositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    const documentId = randomUUID();
    firstRepositories.documents.create({
      id: documentId,
      originalFileName: 'synthetic-application.txt',
      managedFileKey: 'bundle/synthetic-application.txt',
      mediaType: 'text/plain',
      fileSizeBytes: 32,
      processingStatus: 'readable',
      extractionMethod: 'manual_only',
    });
    firstRepositories.packVersionDocuments.attach({
      packVersionId: packVersion.id,
      documentId,
      documentType: 'completed_application',
    });
    firstRepositories.extractedFields.create({
      id: 'persisted-confirmed-fact',
      packVersionId: packVersion.id,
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
    firstRepositories.messages.saveDraft({
      id: 'persisted-client-draft',
      submissionId,
      packVersionId: packVersion.id,
      messageType: 'client_follow_up',
      subject: 'Client follow-up',
      body: 'Synthetic unsent client draft.',
      createdByUserId: userId,
    });
    firstRepositories.messages.saveDraft({
      id: 'persisted-carrier-draft',
      submissionId,
      packVersionId: packVersion.id,
      messageType: 'carrier_clarification',
      subject: 'Carrier clarification',
      body: 'Synthetic unsent carrier draft.',
      createdByUserId: userId,
    });
    firstDatabase.close();

    const reopenedDatabase = openDatabase(databasePath);
    openDatabases.push(reopenedDatabase);
    const reopenedRepositories = createRepositories(reopenedDatabase);
    const submission = reopenedRepositories.submissions.getById(submissionId);

    expect(submission).toMatchObject({
      id: submissionId,
      clientId,
      ownerUserId: userId,
      workflowStatus: 'in_review',
      deletionStatus: 'active',
    });
    expect(reopenedRepositories.extractedFields.listForPackVersion(packVersion.id)).toEqual([
      expect.objectContaining({
        id: 'persisted-confirmed-fact',
        reviewState: 'confirmed',
        displayValue: 'Synthetic Client Ltd.',
        sourceDocumentId: documentId,
      }),
    ]);
    expect(reopenedRepositories.messages.listDraftsForPackVersion(packVersion.id)).toEqual([
      expect.objectContaining({ messageType: 'client_follow_up', body: 'Synthetic unsent client draft.' }),
      expect.objectContaining({ messageType: 'carrier_clarification', body: 'Synthetic unsent carrier draft.' }),
    ]);
  });

  it('creates immutable pack versions and transactionally stores evaluation snapshots', () => {
    const { database, repositories } = createMemoryRepositories();
    const { userId, submissionId } = seedSubmission(repositories);
    const firstPackVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    const ruleId = randomUUID();
    const ruleVersionId = randomUUID();
    repositories.rules.create({ id: ruleId, ruleKey: 'completed-application' });
    const ruleVersion = {
      id: ruleVersionId,
      ruleId,
      versionNumber: 1,
      name: 'Broker-confirmed application',
      description: 'Application is present.',
      scopeJson: '{}',
      applicabilityDefinition: 'base_submission_requirement',
      severity: 'required',
      sourceType: 'approved_clarification',
      sourceReference: 'D-005',
      approvalStatus: 'approved',
      approvedByUserId: userId,
    } as const;
    repositories.ruleVersions.create(ruleVersion);
    expect(() => repositories.ruleVersions.create({ ...ruleVersion, id: randomUUID() })).toThrow();

    const firstEvaluationId = randomUUID();
    repositories.evaluations.create({
      id: firstEvaluationId,
      packVersionId: firstPackVersion.id,
      trigger: 'initial_review',
      status: 'needs_follow_up',
      satisfiedApplicableCount: 1,
      totalApplicableCount: 1,
      evaluatedByUserId: userId,
      blockingReasons: ['Unresolved required-field conflict: legal_business_name'],
      checks: [{
        ruleVersionId,
        applicabilityResult: true,
        outcome: 'satisfied',
        reason: 'Required document is present.',
      }],
    });

    const failedEvaluationId = randomUUID();
    expect(() => repositories.evaluations.create({
      id: failedEvaluationId,
      packVersionId: firstPackVersion.id,
      trigger: 'broker_rerun',
      status: 'ready',
      satisfiedApplicableCount: 1,
      totalApplicableCount: 1,
      evaluatedByUserId: userId,
      checks: [{
        ruleVersionId: randomUUID(),
        applicabilityResult: true,
        outcome: 'satisfied',
        reason: 'This referenced rule version does not exist.',
      }],
    })).toThrow();

    expect(repositories.evaluations.getById(failedEvaluationId)).toBeNull();
    expect(repositories.evaluations.getById(firstEvaluationId)).toMatchObject({
      status: 'needs_follow_up',
      blockingReasons: ['Unresolved required-field conflict: legal_business_name'],
    });
    expect(repositories.evaluations.listByPackVersion(firstPackVersion.id)).toEqual([
      expect.objectContaining({
        id: firstEvaluationId,
        blockingReasons: ['Unresolved required-field conflict: legal_business_name'],
        checks: [expect.objectContaining({
          ruleVersionId,
          applicabilityResult: true,
          outcome: 'satisfied',
        })],
      }),
    ]);
    expect(database.prepare('SELECT COUNT(*) AS count FROM evaluation_check_results WHERE evaluation_id = ?')
      .get(failedEvaluationId)).toEqual({ count: 0 });
    expect(() => database.prepare(`
      UPDATE completeness_evaluations SET status = 'ready' WHERE id = ?
    `).run(firstEvaluationId)).toThrow();
  });

  it('blocks normal use during pending deletion and removes linked records only when finalized', () => {
    const { database, repositories } = createMemoryRepositories();
    const { userId, submissionId } = seedSubmission(repositories);
    const packVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    const documentId = randomUUID();
    repositories.documents.create({
      id: documentId,
      originalFileName: 'synthetic-import.pdf',
      managedFileKey: `${randomUUID()}.pdf`,
      mediaType: 'application/pdf',
      fileSizeBytes: 16,
      processingStatus: 'queued',
      extractionMethod: 'not_processed',
    });
    repositories.packVersionDocuments.attach({ packVersionId: packVersion.id, documentId, documentType: 'other' });

    repositories.submissions.markDeletionPending(submissionId);
    expect(repositories.submissions.getById(submissionId)?.deletionStatus).toBe('deletion_pending');
    expect(repositories.submissions.getActiveById(submissionId)).toBeNull();

    repositories.submissions.finalizeDeletion(submissionId);
    expect(repositories.submissions.getById(submissionId)).toBeNull();
    expect(repositories.packVersions.getById(packVersion.id)).toBeNull();
    expect(database.prepare('SELECT id FROM documents WHERE id = ?').get(documentId)).toBeUndefined();
  });

  it('preserves a failed deletion state across restart and permits an explicit retry', () => {
    const directory = mkdtempSync(join(tmpdir(), 'covernote-delete-retry-'));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, 'workspace.sqlite');
    const firstDatabase = openDatabase(databasePath);
    const firstRepositories = createRepositories(firstDatabase);
    const { userId, clientId, submissionId } = {
      userId: randomUUID(),
      clientId: randomUUID(),
      submissionId: randomUUID(),
    };
    firstRepositories.users.create({ id: userId, displayName: 'Demo Broker' });
    firstRepositories.clients.create({ id: clientId, legalName: 'Synthetic Client Ltd.' });
    firstRepositories.submissions.create({ id: submissionId, clientId, lineCode: 'property', businessType: 'new_business' });
    firstRepositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    firstRepositories.submissions.markDeletionPending(submissionId);
    firstRepositories.submissions.markDeletionFailed(submissionId);
    firstDatabase.close();

    const reopenedDatabase = openDatabase(databasePath);
    openDatabases.push(reopenedDatabase);
    const reopenedRepositories = createRepositories(reopenedDatabase);
    expect(reopenedRepositories.submissions.getById(submissionId)?.deletionStatus).toBe('deletion_failed');
    expect(reopenedRepositories.submissions.getActiveById(submissionId)).toBeNull();
    reopenedRepositories.submissions.markDeletionPending(submissionId);
    reopenedRepositories.submissions.finalizeDeletion(submissionId);
    expect(reopenedRepositories.submissions.getById(submissionId)).toBeNull();
  });

  it('stores target carriers, document-to-pack links, field provenance, and timeline events', () => {
    const { database, repositories } = createMemoryRepositories();
    const { userId, submissionId } = seedSubmission(repositories);
    const carrierId = randomUUID();
    const packVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    const documentId = randomUUID();
    const fieldId = randomUUID();

    repositories.carriers.create({ id: carrierId, name: 'Synthetic Market', verificationStatus: 'example_unverified' });
    repositories.submissions.addCarrier(submissionId, carrierId);
    repositories.documents.create({
      id: documentId,
      originalFileName: 'application.pdf',
      managedFileKey: 'managed/doc-1',
      mediaType: 'application/pdf',
      fileSizeBytes: 128,
      processingStatus: 'readable',
      extractionMethod: 'native_text',
    });
    repositories.packVersionDocuments.attach({
      packVersionId: packVersion.id,
      documentId,
      documentType: 'completed_application',
    });
    repositories.extractedFields.create({
      id: fieldId,
      packVersionId: packVersion.id,
      fieldKey: 'legal_business_name',
      valueJson: JSON.stringify('Synthetic Client Ltd.'),
      reviewState: 'confirmed',
      sourceDocumentId: documentId,
      sourcePage: 1,
      extractionMethod: 'manual',
      reviewedByUserId: userId,
      reviewedAt: new Date().toISOString(),
    });
    repositories.timelineEvents.append({
      id: randomUUID(),
      submissionId,
      packVersionId: packVersion.id,
      actorUserId: userId,
      eventType: 'document_added',
      relatedEntityType: 'document',
      relatedEntityId: documentId,
      summary: 'Added synthetic application document.',
    });

    expect(repositories.submissions.listCarriers(submissionId)).toEqual([carrierId]);
    expect(repositories.packVersionDocuments.list(packVersion.id)).toEqual([
      expect.objectContaining({ documentId, documentType: 'completed_application' }),
    ]);
    const listedDocuments = repositories.documents.listForPackVersion(packVersion.id);
    expect(listedDocuments).toEqual([
      expect.objectContaining({
        id: documentId,
        originalFileName: 'application.pdf',
        mediaType: 'application/pdf',
        processingStatus: 'readable',
        documentType: 'completed_application',
      }),
    ]);
    expect(listedDocuments[0]).not.toHaveProperty('managedFileKey');
    expect(repositories.documents.getForExtraction(packVersion.id, documentId)).toEqual({
      id: documentId,
      managedFileKey: 'managed/doc-1',
      originalFileName: 'application.pdf',
      mediaType: 'application/pdf',
      processingStatus: 'readable',
    });
    repositories.documents.setProcessingResult(documentId, 'unreadable', 'manual_only');
    expect(repositories.documents.getForExtraction(packVersion.id, documentId)?.processingStatus).toBe('unreadable');
    repositories.documentExtractions.create({
      id: randomUUID(),
      documentId,
      packVersionId: packVersion.id,
      status: 'unreadable',
      extractionMethod: 'manual_only',
      resultJson: JSON.stringify({ pages: [], errorCode: 'OCR_NO_TEXT' }),
      createdAt: '2026-11-30T12:00:00.000Z',
    });
    const firstExtraction = repositories.documentExtractions.getLatest(packVersion.id, documentId);
    expect(firstExtraction).toMatchObject({
      status: 'unreadable',
      extractionMethod: 'manual_only',
      resultJson: JSON.stringify({ pages: [], errorCode: 'OCR_NO_TEXT' }),
    });
    repositories.documentExtractions.create({
      id: randomUUID(),
      documentId,
      packVersionId: packVersion.id,
      status: 'readable',
      extractionMethod: 'native_text',
      resultJson: JSON.stringify({ pages: [{ pageNumber: 1, sourceUnit: 'page', text: 'Synthetic suggestion' }] }),
      createdAt: '2026-11-30T12:00:01.000Z',
    });
    expect(repositories.documentExtractions.getLatest(packVersion.id, documentId)?.status).toBe('readable');
    expect(database.prepare('SELECT COUNT(*) AS count FROM document_extraction_results WHERE document_id = ?')
      .get(documentId)).toEqual({ count: 2 });
    repositories.packVersionDocuments.setType(packVersion.id, documentId, 'other');
    expect(repositories.packVersionDocuments.list(packVersion.id)[0].documentType).toBe('other');
    expect(repositories.extractedFields.getById(fieldId)).toMatchObject({
      fieldKey: 'legal_business_name',
      reviewState: 'confirmed',
      sourceDocumentId: documentId,
      sourcePage: 1,
    });
    const suggestedFieldId = randomUUID();
    repositories.extractedFields.create({
      id: suggestedFieldId,
      packVersionId: packVersion.id,
      fieldKey: 'annual_payroll',
      valueJson: JSON.stringify(184000),
      displayValue: '$184,000',
      reviewState: 'suggested',
      sourceDocumentId: documentId,
      sourcePage: 2,
      extractionMethod: 'native_text',
    });
    const correctedFieldId = randomUUID();
    repositories.extractedFields.create({
      id: correctedFieldId,
      packVersionId: packVersion.id,
      fieldKey: 'annual_payroll',
      valueJson: JSON.stringify(186000),
      displayValue: '$186,000',
      reviewState: 'corrected',
      sourceDocumentId: documentId,
      sourcePage: 2,
      extractionMethod: 'broker_correction',
      reviewedByUserId: userId,
      reviewedAt: '2026-11-30T12:00:00.000Z',
      supersedesFieldId: suggestedFieldId,
    });
    expect(repositories.extractedFields.getById(correctedFieldId)).toMatchObject({
      reviewState: 'corrected',
      reviewedByUserId: userId,
      reviewedAt: '2026-11-30T12:00:00.000Z',
      supersedesFieldId: suggestedFieldId,
    });
    expect(repositories.extractedFields.getById(suggestedFieldId)?.reviewState).toBe('suggested');
    expect(repositories.extractedFields.listForPackVersion(packVersion.id)).toHaveLength(3);
    expect(database.prepare('SELECT COUNT(*) AS count FROM timeline_events WHERE submission_id = ?')
      .get(submissionId)).toEqual({ count: 1 });
  });

  it('saves and reloads separate unsent drafts scoped to the current pack version', () => {
    const { repositories } = createMemoryRepositories();
    const { userId, submissionId } = seedSubmission(repositories);
    const firstVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    const secondVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 2,
      createdReason: 'broker_revision',
      createdByUserId: userId,
      supersedesPackVersionId: firstVersion.id,
    });
    repositories.messages.saveDraft({
      id: 'draft-client',
      submissionId,
      packVersionId: firstVersion.id,
      messageType: 'client_follow_up',
      subject: 'Client follow-up',
      body: 'Old draft',
      createdByUserId: userId,
    });
    repositories.messages.saveDraft({
      id: 'draft-client',
      submissionId,
      packVersionId: secondVersion.id,
      messageType: 'client_follow_up',
      subject: 'Client follow-up',
      body: 'Updated draft',
      createdByUserId: userId,
    });
    repositories.messages.saveDraft({
      id: 'draft-carrier',
      submissionId,
      packVersionId: secondVersion.id,
      messageType: 'carrier_clarification',
      subject: 'Carrier clarification',
      body: 'Separate unsent draft',
      createdByUserId: userId,
    });

    expect(repositories.messages.listDraftsForPackVersion(firstVersion.id)).toEqual([]);
    expect(repositories.messages.listDraftsForPackVersion(secondVersion.id)).toEqual([
      expect.objectContaining({ messageType: 'client_follow_up', body: 'Updated draft', status: 'draft' }),
      expect.objectContaining({ messageType: 'carrier_clarification', body: 'Separate unsent draft', status: 'draft' }),
    ]);
  });

  it('lists safe timeline events in time order with pack-version context', () => {
    const { repositories } = createMemoryRepositories();
    const { userId, submissionId } = seedSubmission(repositories);
    const packVersion = repositories.packVersions.create({
      id: randomUUID(),
      submissionId,
      versionNumber: 1,
      createdReason: 'initial_pack',
      createdByUserId: userId,
    });
    repositories.timelineEvents.append({
      id: 'later-event',
      submissionId,
      packVersionId: packVersion.id,
      actorUserId: userId,
      eventType: 'evaluation_saved',
      summary: 'A synthetic completeness evaluation was saved.',
      occurredAt: '2026-11-30T12:01:00.000Z',
    });
    repositories.timelineEvents.append({
      id: 'earlier-event',
      submissionId,
      packVersionId: packVersion.id,
      actorUserId: userId,
      eventType: 'fact_confirmed',
      relatedEntityType: 'field',
      summary: 'A synthetic fact was confirmed by broker review.',
      occurredAt: '2026-11-30T12:00:00.000Z',
    });

    expect(repositories.timelineEvents.listForSubmission(submissionId)).toEqual([
      expect.objectContaining({
        id: 'earlier-event',
        eventType: 'fact_confirmed',
        packVersionId: packVersion.id,
        packVersionNumber: 1,
        summary: 'A synthetic fact was confirmed by broker review.',
      }),
      expect.objectContaining({ id: 'later-event', eventType: 'evaluation_saved' }),
    ]);
  });
});
