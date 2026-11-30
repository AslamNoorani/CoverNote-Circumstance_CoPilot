import { app, BrowserWindow, dialog, ipcMain, net, protocol, type IpcMainInvokeEvent, type OpenDialogOptions } from 'electron';
import Ajv2020 from 'ajv/dist/2020';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase } from '../storage/database';
import { createRepositories } from '../storage/repositories';
import { createDocumentIntake, type IntakeResult } from '../documents/intake';
import { deleteSubmissionData } from '../documents/deletion';
import type { ExtractionResult } from '../extraction/local-extraction';
import { runAndPersistEvaluation } from '../evaluation/service';
import { createSuccessorPackVersion } from '../storage/pack-versioning';
import completePackManifest from '../../sample-data/pack-complete/manifest.json';
import missingPackManifest from '../../sample-data/pack-missing-documents/manifest.json';
import conflictPackManifest from '../../sample-data/pack-conflicting-facts/manifest.json';
import type { CompletenessInput, StarterRuleKey } from '../rules/completeness';
import type { EvaluationHistoryRecord, EvaluationTrigger, RuleVersionRecord } from '../storage/repositories';
import { createWindowOptions } from './window-options';

const appScheme = 'app';
const appHost = 'bundle';
const rendererOutputPath = join(app.getAppPath(), 'out', 'renderer');
const rendererDevUrl = process.env.ELECTRON_RENDERER_URL;
const testUserDataPath = process.env.COVERNOTE_E2E_TEST === '1'
  ? process.env.COVERNOTE_TEST_USER_DATA
  : undefined;
if (testUserDataPath) {
  app.setPath('userData', resolve(testUserDataPath));
}
const demoPackIds = ['pack-complete', 'pack-missing-documents', 'pack-conflicting-facts'] as const;
const documentTypeValues = ['completed_application', 'loss_runs', 'property_schedule', 'vehicle_schedule', 'other'] as const;
type DemoPackId = (typeof demoPackIds)[number];
type DocumentTypeValue = (typeof documentTypeValues)[number];
const demoSubmissionIdByPackId: Record<DemoPackId, string> = {
  'pack-complete': 'synthetic-submission-complete',
  'pack-missing-documents': 'synthetic-submission-missing',
  'pack-conflicting-facts': 'synthetic-submission-conflict',
};
const demoManifestById = {
  'pack-complete': completePackManifest,
  'pack-missing-documents': missingPackManifest,
  'pack-conflicting-facts': conflictPackManifest,
} as const;
const starterRules: Array<{ ruleKey: StarterRuleKey } & Pick<RuleVersionRecord, 'name' | 'description' | 'requiredEvidenceType' | 'applicabilityDefinition'>> = [
  { ruleKey: 'completed-application', name: 'Broker-confirmed application', description: 'A completed application is attached.', requiredEvidenceType: 'completed_application', applicabilityDefinition: 'base_submission_requirement' },
  { ruleKey: 'requested-loss-runs', name: 'Requested loss-run history', description: 'Requested loss runs are attached when prior history and a market request apply.', requiredEvidenceType: 'loss_runs', applicabilityDefinition: 'prior_history_and_market_request' },
  { ruleKey: 'property-schedule', name: 'Property schedule', description: 'A property schedule is attached when applicable.', requiredEvidenceType: 'property_schedule', applicabilityDefinition: 'multiple_locations_or_market_request' },
  { ruleKey: 'vehicle-schedule', name: 'Vehicle schedule', description: 'A vehicle schedule is attached when applicable.', requiredEvidenceType: 'vehicle_schedule', applicabilityDefinition: 'multiple_vehicles_or_market_request' },
];
let closeDatabase: (() => void) | undefined;
const ajv = new Ajv2020();
const validateDemoPackId = ajv.compile({ type: 'string', enum: demoPackIds });
const validateDocumentTypeRequest = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId', 'documentId', 'documentType'],
  properties: {
    packId: { type: 'string', enum: demoPackIds },
    documentId: { type: 'string', pattern: '^[a-zA-Z0-9-]{1,80}$' },
    documentType: { type: 'string', enum: documentTypeValues },
  },
});
const validateDocumentOperation = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId', 'documentId'],
  properties: {
    packId: { type: 'string', enum: demoPackIds },
    documentId: { type: 'string', pattern: '^[a-zA-Z0-9-]{1,80}$' },
  },
});
const validateFactReviewRequest = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId', 'fieldKey', 'value', 'action', 'candidates'],
  properties: {
    packId: { type: 'string', enum: demoPackIds },
    fieldKey: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,79}$' },
    value: { type: 'string', minLength: 1, maxLength: 500 },
    action: { enum: ['confirm', 'correct', 'resolve'] },
    candidates: {
      type: 'array',
      minItems: 1,
      maxItems: 10,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['value', 'documentId', 'page'],
        properties: {
          value: { type: 'string', minLength: 1, maxLength: 500 },
          documentId: { type: 'string', pattern: '^[a-zA-Z0-9-]{1,80}$' },
          page: { type: 'integer', minimum: 1 },
        },
      },
    },
  },
});
const validateCompletenessRequest = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId', 'syntheticEvidenceTypes'],
  properties: {
    packId: { type: 'string', enum: demoPackIds },
    syntheticEvidenceTypes: {
      type: 'array',
      maxItems: 2,
      uniqueItems: true,
      items: { enum: ['loss_runs', 'property_schedule'] },
    },
    notApplicableReasons: {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries([
        'completed-application',
        'requested-loss-runs',
        'property-schedule',
        'vehicle-schedule',
      ].map((ruleKey) => [ruleKey, { type: 'string', maxLength: 500 }])),
    },
  },
});
const validateDraftSaveRequest = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId', 'clientBody', 'carrierBody'],
  properties: {
    packId: { type: 'string', enum: demoPackIds },
    clientBody: { type: 'string', minLength: 1, maxLength: 10000 },
    carrierBody: { type: 'string', minLength: 1, maxLength: 10000 },
  },
});
const validatePackResetRequest = ajv.compile({
  type: 'object',
  additionalProperties: false,
  required: ['packId'],
  properties: { packId: { type: 'string', enum: demoPackIds } },
});
const productionCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([
  {
    scheme: appScheme,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

function isAllowedRendererUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (rendererDevUrl) {
      return url.origin === new URL(rendererDevUrl).origin;
    }
    return url.protocol === `${appScheme}:` && url.hostname === appHost;
  } catch {
    return false;
  }
}

function registerRendererGuards(): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isAllowedRendererUrl(url)) {
        event.preventDefault();
      }
    });
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
}

function assertTrustedRenderer(event: IpcMainInvokeEvent): void {
  if (event.senderFrame !== event.sender.mainFrame || !isAllowedRendererUrl(event.senderFrame.url)) {
    throw new Error('Untrusted renderer');
  }
}

function registerVersionHandler(): void {
  ipcMain.handle('app:get-version', (event) => {
    assertTrustedRenderer(event);
    return app.getVersion();
  });
}

function ensureDemoPack(database: ReturnType<typeof openDatabase>, packId: DemoPackId): string {
  const pack = {
    'pack-complete': {
      clientId: 'synthetic-client-complete', submissionId: 'synthetic-submission-complete', packVersionId: 'synthetic-pack-complete-v1', name: 'Copper Kettle Fabrication',
      documents: [{ id: 'app', fileName: 'Application excerpt.txt', type: 'completed_application' }, { id: 'loss', fileName: 'Loss runs excerpt.txt', type: 'loss_runs' }, { id: 'property', fileName: 'Property schedule excerpt.txt', type: 'property_schedule' }],
    },
    'pack-missing-documents': {
      clientId: 'synthetic-client-missing', submissionId: 'synthetic-submission-missing', packVersionId: 'synthetic-pack-missing-v1', name: 'Fern & Finch Workshop',
      documents: [{ id: 'app', fileName: 'Application excerpt.txt', type: 'completed_application' }],
    },
    'pack-conflicting-facts': {
      clientId: 'synthetic-client-conflict', submissionId: 'synthetic-submission-conflict', packVersionId: 'synthetic-pack-conflict-v1', name: 'Mosaic Industrial Arts',
      documents: [{ id: 'app', fileName: 'Application excerpt.txt', type: 'completed_application' }, { id: 'loss', fileName: 'Loss runs excerpt.txt', type: 'loss_runs' }, { id: 'property', fileName: 'Property schedule excerpt.txt', type: 'property_schedule' }, { id: 'profile', fileName: 'Business profile excerpt.txt', type: 'business_profile' }],
    },
  }[packId];
  const now = new Date().toISOString();
  const userId = 'synthetic-tour-broker';
  const initialize = database.transaction(() => {
    database.prepare(`
      INSERT OR IGNORE INTO users (id, display_name, created_at, updated_at) VALUES (?, ?, ?, ?)
    `).run(userId, 'Synthetic Demo Broker', now, now);
      const insertRule = database.prepare(`
        INSERT OR IGNORE INTO rules (id, rule_key, created_at, created_by_user_id)
        VALUES (?, ?, ?, ?)
      `);
      const insertRuleVersion = database.prepare(`
        INSERT OR IGNORE INTO rule_versions (
          id, rule_id, version_number, name, description, scope_json, required_evidence_type,
          applicability_definition, severity, source_type, source_reference, approval_status,
          approved_by_user_id, approved_at, created_at, created_by_user_id
        ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'required', 'approved_starter_rule', 'config/rules-starter.yaml',
          'approved', ?, ?, ?, ?)
      `);
      for (const rule of starterRules) {
        const ruleId = `synthetic-rule-${rule.ruleKey}`;
        const ruleVersionId = `synthetic-rule-version-${rule.ruleKey}-v1`;
        insertRule.run(ruleId, rule.ruleKey, now, userId);
        insertRuleVersion.run(
          ruleVersionId,
          ruleId,
          rule.name,
          rule.description,
          JSON.stringify({ carriers: 'all_configured', lines: rule.ruleKey === 'property-schedule' ? ['property'] : 'all_configured' }),
          rule.requiredEvidenceType ?? null,
          rule.applicabilityDefinition,
          userId,
          now,
          now,
          userId,
        );
        database.prepare(`UPDATE rules SET active_version_id = ? WHERE id = ? AND active_version_id IS NULL`)
          .run(ruleVersionId, ruleId);
      }
    database.prepare(`
      INSERT OR IGNORE INTO clients (id, legal_name, jurisdiction, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    `).run(pack.clientId, `${pack.name} Ltd.`, 'Ontario, Canada', now, now);
    database.prepare(`
      INSERT OR IGNORE INTO submissions (id, client_id, line_code, business_type, workflow_status, deletion_status, created_at, updated_at)
      VALUES (?, ?, 'property', 'new_business', 'draft', 'active', ?, ?)
    `).run(pack.submissionId, pack.clientId, now, now);
    database.prepare(`
      INSERT OR IGNORE INTO pack_versions (id, submission_id, version_number, created_reason, created_by_user_id, created_at)
      VALUES (?, ?, 1, 'initial_pack', ?, ?)
    `).run(pack.packVersionId, pack.submissionId, userId, now);
    database.prepare(`
      UPDATE submissions SET active_pack_version_id = ? WHERE id = ? AND active_pack_version_id IS NULL
    `).run(pack.packVersionId, pack.submissionId);
    const insertDocument = database.prepare(`
      INSERT OR IGNORE INTO documents (
        id, original_file_name, managed_file_key, media_type, file_size_bytes,
        content_digest, processing_status, extraction_method, created_at
      ) VALUES (?, ?, ?, 'text/plain', 0, NULL, 'readable', 'manual_only', ?)
    `);
    const attachDocument = database.prepare(`
      INSERT OR IGNORE INTO pack_version_documents (pack_version_id, document_id, document_type, sort_order, attached_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const [index, document] of pack.documents.entries()) {
      const documentId = `${packId}-${document.id}`;
      insertDocument.run(documentId, document.fileName, `bundle/${packId}/${document.id}`, now);
      attachDocument.run(pack.packVersionId, documentId, document.type, index, now);
    }
  });
  initialize.immediate();
  const activeVersion = database.prepare(`
    SELECT active_pack_version_id AS packVersionId, deletion_status AS deletionStatus
    FROM submissions WHERE id = ?
  `).get(pack.submissionId) as { packVersionId: string | null; deletionStatus: string } | undefined;
  if (activeVersion?.deletionStatus !== 'active') {
    throw new Error('Synthetic pack reset is incomplete. Retry reset before continuing.');
  }
  if (!activeVersion?.packVersionId) throw new Error('Synthetic pack has no active version.');
  return activeVersion.packVersionId;
}

async function removeManagedFileKey(managedRoot: string, managedFileKey: string): Promise<void> {
  if (managedFileKey.startsWith('bundle/') || managedFileKey.startsWith('bundle-fixture/')) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:pdf|docx|xlsx|csv|jpg|jpeg|png|bin)$/i.test(managedFileKey)) {
    throw new Error('Managed file reference is invalid.');
  }
  const root = resolve(managedRoot);
  const target = resolve(root, managedFileKey);
  const relativeTarget = relative(root, target);
  if (!relativeTarget || relativeTarget.startsWith('..') || isAbsolute(relativeTarget)) {
    throw new Error('Managed file reference is invalid.');
  }
  try {
    await unlink(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

function attachSyntheticEvidence(
  database: ReturnType<typeof openDatabase>,
  repositories: ReturnType<typeof createRepositories>,
  packId: DemoPackId,
  documentType: 'loss_runs' | 'property_schedule',
): string {
  if (packId !== 'pack-missing-documents') throw new Error('Synthetic evidence is only available in the missing-documents showcase pack.');
  const sourceTemplate = demoManifestById['pack-complete'].sourceDocuments.find((item) => item.documentType === documentType);
  if (!sourceTemplate) throw new Error('Synthetic evidence fixture is unavailable.');
  const documentId = `synthetic-fixture-${packId}-${documentType}`;
  const currentPackVersionId = ensureDemoPack(database, packId);
  const attached = database.prepare(`
    SELECT 1 AS found FROM pack_version_documents WHERE pack_version_id = ? AND document_id = ?
  `).get(currentPackVersionId, documentId);
  if (attached) return currentPackVersionId;
  const now = new Date().toISOString();
  const nextVersion = createSuccessorPackVersion(database, {
    submissionId: 'synthetic-submission-missing',
    createdByUserId: 'synthetic-tour-broker',
    createdReason: 'broker_revision',
    createdAt: now,
  }, (packVersionId) => {
    database.prepare(`
      INSERT OR IGNORE INTO documents (
        id, original_file_name, managed_file_key, media_type, file_size_bytes,
        content_digest, processing_status, extraction_method, created_at
      ) VALUES (?, ?, ?, 'text/plain', 0, NULL, 'readable', 'manual_only', ?)
    `).run(documentId, sourceTemplate.fileName, `bundle-fixture/${packId}/${documentType}`, now);
    database.prepare(`
      INSERT OR IGNORE INTO pack_version_documents (pack_version_id, document_id, document_type, sort_order, attached_at)
      VALUES (?, ?, ?, 100, ?)
    `).run(packVersionId, documentId, documentType, now);
    repositories.timelineEvents.append({
      id: randomUUID(),
      submissionId: demoSubmissionIdByPackId[packId],
      packVersionId,
      actorUserId: 'synthetic-tour-broker',
      eventType: 'document_added',
      relatedEntityType: 'document',
      summary: 'A bundled synthetic document was attached to the pack.',
      occurredAt: now,
    });
  });
  return nextVersion.id;
}

function listEvaluationHistory(
  database: ReturnType<typeof openDatabase>,
  repositories: ReturnType<typeof createRepositories>,
  packId: DemoPackId,
): EvaluationHistoryRecord[] {
  const versionRows = database.prepare(`
    SELECT id FROM pack_versions WHERE submission_id = ? ORDER BY version_number DESC
  `).all(demoSubmissionIdByPackId[packId]) as Array<{ id: string }>;
  return versionRows.flatMap((version) => repositories.evaluations.listByPackVersion(version.id))
    .sort((left, right) => right.evaluatedAt.localeCompare(left.evaluatedAt) || right.id.localeCompare(left.id));
}

function registerDocumentHandlers(database: ReturnType<typeof openDatabase>): void {
  const repositories = createRepositories(database);
  const managedRoot = join(app.getPath('userData'), 'documents');
  const intake = createDocumentIntake({ managedRoot });

  ipcMain.handle('documents:list', (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const packVersionId = ensureDemoPack(database, packId as DemoPackId);
    return repositories.documents.listForPackVersion(packVersionId);
  });

  ipcMain.handle('documents:add-synthetic-evidence', (event, request: unknown) => {
    assertTrustedRenderer(event);
    const validate = ajv.compile({
      type: 'object',
      additionalProperties: false,
      required: ['packId', 'documentType'],
      properties: {
        packId: { const: 'pack-missing-documents' },
        documentType: { enum: ['loss_runs', 'property_schedule'] },
      },
    });
    if (!validate(request)) throw new Error('Invalid synthetic evidence request.');
    const { packId, documentType } = request as { packId: 'pack-missing-documents'; documentType: 'loss_runs' | 'property_schedule' };
    attachSyntheticEvidence(database, repositories, packId, documentType);
    const packVersionId = ensureDemoPack(database, packId);
    const documentId = `synthetic-fixture-${packId}-${documentType}`;
    return repositories.documents.listForPackVersion(packVersionId).find((document) => document.id === documentId);
  });

  ipcMain.handle('documents:select-and-import', async (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const confirmation = await dialog.showMessageBox({
      type: 'warning',
      title: 'Synthetic demo files only',
      message: 'Select fabricated demo files only.',
      detail: 'Do not select client, employer, carrier, or other real business documents. This local demo is not approved for real-data use.',
      buttons: ['Cancel', 'Continue'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (confirmation.response !== 1) return [];

    const dialogOptions: OpenDialogOptions = {
      title: 'Add fabricated files to synthetic demo pack',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Supported documents', extensions: ['pdf', 'docx', 'xlsx', 'csv', 'jpg', 'jpeg', 'png'] },
        { name: 'All files', extensions: ['*'] },
      ],
    };
    const focusedWindow = BrowserWindow.getFocusedWindow();
    const selection = focusedWindow
      ? await dialog.showOpenDialog(focusedWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (selection.canceled || selection.filePaths.length === 0) return [];

    const typedPackId = packId as DemoPackId;
    ensureDemoPack(database, typedPackId);
    const results = await intake.importFiles(selection.filePaths);
    const acceptedResults = results.filter((result) => result.id && result.managedFileKey);
    try {
      if (acceptedResults.length > 0) {
        createSuccessorPackVersion(database, {
          submissionId: demoSubmissionIdByPackId[typedPackId],
          createdByUserId: 'synthetic-tour-broker',
          createdReason: 'broker_revision',
        }, (packVersionId) => {
          for (const result of acceptedResults) {
            if (!result.id || !result.managedFileKey) continue;
            repositories.documents.create({
              id: result.id,
              originalFileName: result.originalFileName,
              managedFileKey: result.managedFileKey,
              mediaType: result.mediaType,
              fileSizeBytes: result.fileSizeBytes,
              contentDigest: result.contentDigest,
              processingStatus: result.processingStatus,
              extractionMethod: 'not_processed',
            });
            repositories.packVersionDocuments.attach({
              packVersionId,
              documentId: result.id,
              documentType: 'other',
            });
          }
          repositories.timelineEvents.append({
            id: randomUUID(),
            submissionId: demoSubmissionIdByPackId[typedPackId],
            packVersionId,
            actorUserId: 'synthetic-tour-broker',
            eventType: 'documents_imported',
            relatedEntityType: 'document_batch',
            summary: `${acceptedResults.length} synthetic file${acceptedResults.length === 1 ? '' : 's'} were copied to local storage.`,
          });
        });
      }
    } catch {
      await intake.removeManagedFiles(results).catch(() => undefined);
      return results.map((result) => ({
        originalFileName: result.originalFileName,
        mediaType: result.mediaType,
        fileSizeBytes: result.fileSizeBytes,
        processingStatus: 'failed' as const,
        extractionMethod: 'not_processed' as const,
        evidenceEligible: false as const,
        errorCode: 'STORAGE_FAILED' as const,
      }));
    }

    return results.map((result) => publicDocumentResult(result));
  });

  ipcMain.handle('documents:set-type', (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDocumentTypeRequest(request)) throw new Error('Invalid document classification request.');
    const { packId, documentId, documentType } = request as {
      packId: DemoPackId;
      documentId: string;
      documentType: DocumentTypeValue;
    };
    const packVersionId = ensureDemoPack(database, packId);
    const currentAssociation = repositories.packVersionDocuments.list(packVersionId)
      .find((association) => association.documentId === documentId);
    if (!currentAssociation) throw new Error('Document is not attached to this synthetic pack version.');
    if (currentAssociation.documentType !== documentType) {
      createSuccessorPackVersion(database, {
        submissionId: demoSubmissionIdByPackId[packId],
        createdByUserId: 'synthetic-tour-broker',
        createdReason: 'broker_revision',
      }, (successorPackVersionId) => {
        database.prepare(`
          UPDATE pack_version_documents SET document_type = ?
          WHERE pack_version_id = ? AND document_id = ?
        `).run(documentType, successorPackVersionId, documentId);
        repositories.timelineEvents.append({
          id: randomUUID(),
          submissionId: demoSubmissionIdByPackId[packId],
          packVersionId: successorPackVersionId,
          actorUserId: 'synthetic-tour-broker',
          eventType: 'document_classified',
          relatedEntityType: 'document',
          summary: 'A synthetic document classification was changed.',
        });
      });
    }
    return { documentId, documentType };
  });

  ipcMain.handle('documents:extract', async (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDocumentOperation(request)) throw new Error('Invalid document extraction request.');
    const { packId, documentId } = request as { packId: DemoPackId; documentId: string };
    const packVersionId = ensureDemoPack(database, packId);
    const storedDocument = repositories.documents.getForExtraction(packVersionId, documentId);
    if (!storedDocument) throw new Error('Document is not attached to this synthetic pack version.');
    const { createLocalExtractor } = await import('../extraction/local-extraction');
    const extractor = createLocalExtractor();

    const managedKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:pdf|docx|xlsx|csv|jpg|jpeg|png|bin)$/i;
    if (!managedKeyPattern.test(storedDocument.managedFileKey)) throw new Error('Managed document reference is invalid.');
    const managedRootPath = resolve(managedRoot);
    const absoluteManagedPath = resolve(managedRootPath, storedDocument.managedFileKey);
    const relativeManagedPath = relative(managedRootPath, absoluteManagedPath);
    if (!relativeManagedPath || relativeManagedPath.startsWith('..') || isAbsolute(relativeManagedPath)) {
      throw new Error('Managed document reference is invalid.');
    }

    const extraction = await extractor.extract({
      filePath: absoluteManagedPath,
      fileName: storedDocument.originalFileName,
      mediaType: storedDocument.mediaType,
    });
    const extractionId = randomUUID();
    database.transaction(() => {
      repositories.documentExtractions.create({
        id: extractionId,
        documentId,
        packVersionId,
        status: extraction.status,
        extractionMethod: extraction.method,
        resultJson: JSON.stringify(extraction),
      });
      repositories.documents.setProcessingResult(documentId, extraction.status, extraction.method);
    }).immediate();

    return publicExtractionResult(extractionId, extraction);
  });

  ipcMain.handle('documents:latest-extraction', (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDocumentOperation(request)) throw new Error('Invalid document extraction request.');
    const { packId, documentId } = request as { packId: DemoPackId; documentId: string };
    const packVersionId = ensureDemoPack(database, packId);
    const latest = repositories.documentExtractions.getLatest(packVersionId, documentId);
    if (!latest) return null;
    return publicExtractionResult(latest.id, JSON.parse(latest.resultJson) as ExtractionResult);
  });

  ipcMain.handle('facts:list-review-history', (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const packVersionId = ensureDemoPack(database, packId as DemoPackId);
    return repositories.extractedFields.listForPackVersion(packVersionId);
  });

  ipcMain.handle('facts:review', (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateFactReviewRequest(request)) throw new Error('Invalid fact review request.');
    const { packId, fieldKey, value, action, candidates } = request as {
      packId: DemoPackId;
      fieldKey: string;
      value: string;
      action: 'confirm' | 'correct' | 'resolve';
      candidates: Array<{ value: string; documentId: string; page: number }>;
    };
    const packVersionId = ensureDemoPack(database, packId);
    const attachedDocumentIds = new Set(
      repositories.documents.listForPackVersion(packVersionId).map((document) => document.id),
    );
    if (candidates.some((candidate) => !attachedDocumentIds.has(candidate.documentId))) {
      throw new Error('Fact source is not attached to this synthetic pack version.');
    }
    const userId = 'synthetic-tour-broker';
    const reviewedAt = new Date().toISOString();
    const candidateMatch = candidates.find((candidate) => candidate.value === value);
    const reviewState = action === 'correct' || !candidateMatch ? 'corrected' : 'confirmed';
    const nextVersion = createSuccessorPackVersion(database, {
      submissionId: demoSubmissionIdByPackId[packId],
      createdByUserId: userId,
      createdReason: 'broker_revision',
      createdAt: reviewedAt,
    }, (successorPackVersionId) => {
      let currentHistory = repositories.extractedFields.listForPackVersion(successorPackVersionId)
        .filter((record) => record.fieldKey === fieldKey);
      if (currentHistory.length === 0) {
        const conflict = new Set(candidates.map((candidate) => candidate.value)).size > 1;
        for (const candidate of candidates) {
          repositories.extractedFields.create({
            id: randomUUID(),
            packVersionId: successorPackVersionId,
            fieldKey,
            valueJson: JSON.stringify(candidate.value),
            displayValue: candidate.value,
            reviewState: conflict ? 'conflicting' : 'suggested',
            sourceDocumentId: candidate.documentId,
            sourcePage: candidate.page,
            extractionMethod: 'synthetic_manifest',
          });
        }
        currentHistory = repositories.extractedFields.listForPackVersion(successorPackVersionId)
          .filter((record) => record.fieldKey === fieldKey);
      }
      const supersedesFieldId = currentHistory.at(-1)?.id ?? null;
      repositories.extractedFields.create({
        id: randomUUID(),
        packVersionId: successorPackVersionId,
        fieldKey,
        valueJson: JSON.stringify(value),
        displayValue: value,
        reviewState,
        sourceDocumentId: candidateMatch?.documentId ?? null,
        sourcePage: candidateMatch?.page ?? null,
        extractionMethod: reviewState === 'corrected' ? 'broker_correction' : 'broker_confirmation',
        reviewedByUserId: userId,
        reviewedAt,
        supersedesFieldId,
      });
      repositories.timelineEvents.append({
        id: randomUUID(),
        submissionId: demoSubmissionIdByPackId[packId],
        packVersionId: successorPackVersionId,
        actorUserId: userId,
        eventType: reviewState === 'corrected' ? 'fact_corrected' : 'fact_confirmed',
        relatedEntityType: 'field',
        summary: reviewState === 'corrected'
          ? 'A synthetic fact was corrected by broker review.'
          : 'A synthetic fact was confirmed by broker review.',
      });
    });

    return repositories.extractedFields.listForPackVersion(nextVersion.id)
      .filter((record) => record.fieldKey === fieldKey);
  });

  ipcMain.handle('completeness:run', (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateCompletenessRequest(request)) throw new Error('Invalid completeness evaluation request.');
    const { packId, syntheticEvidenceTypes, notApplicableReasons } = request as {
      packId: DemoPackId;
      syntheticEvidenceTypes: Array<'loss_runs' | 'property_schedule'>;
      notApplicableReasons?: Partial<Record<StarterRuleKey, string>>;
    };
    const typedPackId = packId;
    if (typedPackId !== 'pack-missing-documents' && syntheticEvidenceTypes.length > 0) {
      throw new Error('Synthetic evidence is only available in the missing-documents showcase pack.');
    }
    ensureDemoPack(database, typedPackId);
    for (const documentType of syntheticEvidenceTypes) {
      attachSyntheticEvidence(database, repositories, typedPackId, documentType);
    }
    const packVersionId = ensureDemoPack(database, typedPackId);
    const manifestInput = (demoManifestById[typedPackId] as unknown as { evaluationInput: CompletenessInput }).evaluationInput;
    const documents = repositories.documents.listForPackVersion(packVersionId)
      .filter((document) => document.processingStatus === 'readable' && document.documentType !== 'other')
      .map((document) => ({ id: document.id, type: document.documentType }));
    const fieldHistory = repositories.extractedFields.listForPackVersion(packVersionId);
    const reviewedFieldKeys = new Set(fieldHistory
      .filter((record) => ['confirmed', 'corrected'].includes(record.reviewState))
      .map((record) => record.fieldKey));
    const manifestConflicts = manifestInput.unresolvedRequiredFieldConflicts ?? [];
    const unresolvedRequiredFieldConflicts = manifestConflicts.filter((fieldKey) => !reviewedFieldKeys.has(fieldKey));
    const ruleVersionIds = Object.fromEntries(starterRules.map((rule) => [
      rule.ruleKey,
      `synthetic-rule-version-${rule.ruleKey}-v1`,
    ])) as Record<StarterRuleKey, string>;
    const evaluationId = randomUUID();
    const input = {
      ...manifestInput,
      documents,
      unresolvedRequiredFieldConflicts,
      notApplicableReasons,
    };

    runAndPersistEvaluation({
      id: evaluationId,
      packVersionId,
      evaluatedByUserId: 'synthetic-tour-broker',
      trigger: 'broker_rerun',
      input,
      ruleVersionIds,
      extractedFieldIdsByKey: Object.fromEntries(fieldHistory
        .filter((record) => ['confirmed', 'corrected'].includes(record.reviewState))
        .map((record) => [record.fieldKey, record.id])),
      persist: (record) => repositories.evaluations.create(record),
    });
    repositories.timelineEvents.append({
      id: randomUUID(),
      submissionId: demoSubmissionIdByPackId[typedPackId],
      packVersionId,
      actorUserId: 'synthetic-tour-broker',
      eventType: 'evaluation_saved',
      relatedEntityType: 'evaluation',
      relatedEntityId: evaluationId,
      summary: 'A synthetic completeness evaluation was saved.',
    });

    const persistedEvaluation = listEvaluationHistory(database, repositories, typedPackId)
      .find((record) => record.id === evaluationId);
    if (!persistedEvaluation) throw new Error('Evaluation was not persisted.');
    return persistedEvaluation;
  });

  ipcMain.handle('completeness:list', (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const typedPackId = packId as DemoPackId;
    ensureDemoPack(database, typedPackId);
    return listEvaluationHistory(database, repositories, typedPackId);
  });

  ipcMain.handle('drafts:list', (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const packVersionId = ensureDemoPack(database, packId as DemoPackId);
    return repositories.messages.listDraftsForPackVersion(packVersionId);
  });

  ipcMain.handle('drafts:save', (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDraftSaveRequest(request)) throw new Error('Invalid draft request.');
    const { packId, clientBody, carrierBody } = request as {
      packId: DemoPackId;
      clientBody: string;
      carrierBody: string;
    };
    if (!clientBody.trim() || !carrierBody.trim()) throw new Error('Drafts cannot be empty.');
    const packVersionId = ensureDemoPack(database, packId);
    const submissionId = demoSubmissionIdByPackId[packId];
    const savedAt = new Date().toISOString();
    database.transaction(() => {
      repositories.messages.saveDraft({
        id: `synthetic-draft-${packId}-client`,
        submissionId,
        packVersionId,
        messageType: 'client_follow_up',
        subject: 'Client follow-up',
        body: clientBody,
        createdByUserId: 'synthetic-tour-broker',
        createdAt: savedAt,
        updatedAt: savedAt,
      });
      repositories.messages.saveDraft({
        id: `synthetic-draft-${packId}-carrier`,
        submissionId,
        packVersionId,
        messageType: 'carrier_clarification',
        subject: 'Carrier clarification',
        body: carrierBody,
        createdByUserId: 'synthetic-tour-broker',
        createdAt: savedAt,
        updatedAt: savedAt,
      });
      repositories.timelineEvents.append({
        id: randomUUID(),
        submissionId,
        packVersionId,
        actorUserId: 'synthetic-tour-broker',
        eventType: 'drafts_saved',
        relatedEntityType: 'message',
        summary: 'Synthetic unsent communication drafts were saved.',
        occurredAt: savedAt,
      });
    }).immediate();
    return repositories.messages.listDraftsForPackVersion(packVersionId);
  });

  ipcMain.handle('timeline:list', (event, packId: unknown) => {
    assertTrustedRenderer(event);
    if (!validateDemoPackId(packId)) throw new Error('Invalid synthetic pack identifier.');
    const submissionId = demoSubmissionIdByPackId[packId as DemoPackId];
    return repositories.timelineEvents.listForSubmission(submissionId);
  });

  ipcMain.handle('packs:reset-local-data', async (event, request: unknown) => {
    assertTrustedRenderer(event);
    if (!validatePackResetRequest(request)) throw new Error('Invalid synthetic pack reset request.');
    const { packId } = request as { packId: DemoPackId };
    const submissionId = demoSubmissionIdByPackId[packId];
    return deleteSubmissionData({
      markPending: () => repositories.submissions.markDeletionPending(submissionId),
      listManagedFileKeys: () => repositories.documents.listManagedFileKeysForSubmission(submissionId),
      markFailed: () => repositories.submissions.markDeletionFailed(submissionId),
      finalize: () => repositories.submissions.finalizeDeletion(submissionId),
    }, (managedFileKey) => removeManagedFileKey(managedRoot, managedFileKey));
  });
}

function publicDocumentResult(result: IntakeResult) {
  return {
    id: result.id,
    originalFileName: result.originalFileName,
    mediaType: result.mediaType,
    fileSizeBytes: result.fileSizeBytes,
    processingStatus: result.processingStatus,
    extractionMethod: result.extractionMethod,
    evidenceEligible: result.evidenceEligible,
    errorCode: result.errorCode,
  };
}

function publicExtractionResult(extractionId: string, result: ExtractionResult) {
  return {
    extractionId,
    status: result.status,
    method: result.method,
    syntheticSuggestion: result.syntheticSuggestion,
    pages: result.pages,
    errorCode: result.errorCode,
  };
}

function registerRendererProtocol(): void {
  protocol.handle(appScheme, async (request) => {
    const requestUrl = new URL(request.url);
    if (requestUrl.hostname !== appHost || !['GET', 'HEAD'].includes(request.method)) {
      return new Response('Not found', { status: 404 });
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(requestUrl.pathname);
    } catch {
      return new Response('Bad path', { status: 400 });
    }

    const assetPath = decodedPath === '/' ? '/index.html' : decodedPath;
    const filePath = resolve(rendererOutputPath, `.${assetPath}`);
    const relativePath = relative(rendererOutputPath, filePath);
    if (!relativePath || relativePath.startsWith('..') || isAbsolute(relativePath)) {
      if (relativePath !== '') {
        return new Response('Bad path', { status: 400 });
      }
    }

    const fileResponse = await net.fetch(pathToFileURL(filePath).toString());
    if (!fileResponse.ok) {
      return new Response('Not found', { status: fileResponse.status });
    }

    const headers = new Headers(fileResponse.headers);
    headers.set('Content-Security-Policy', productionCsp);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(request.method === 'HEAD' ? null : fileResponse.body, {
      status: fileResponse.status,
      headers,
    });
  });
}

function createMainWindow(): void {
  const window = new BrowserWindow(createWindowOptions(join(__dirname, '../preload/index.js')));
  window.once('ready-to-show', () => window.show());
  window.loadURL(rendererDevUrl ?? `${appScheme}://${appHost}/`);
}

registerRendererGuards();

app.whenReady().then(() => {
  const database = openDatabase(join(app.getPath('userData'), 'covernote.sqlite'));
  closeDatabase = () => database.close();
  registerRendererProtocol();
  registerVersionHandler();
  registerDocumentHandlers(database);
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('will-quit', () => {
  closeDatabase?.();
  closeDatabase = undefined;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});