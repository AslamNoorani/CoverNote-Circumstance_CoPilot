import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron } from '@playwright/test';
import { it } from 'vitest';

it('launches the local workspace, opens SQLite, and exits cleanly', async () => {
  const userDataDirectory = await mkdtemp(join(tmpdir(), 'covernote-electron-smoke-'));
  const application = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      COVERNOTE_E2E_TEST: '1',
      COVERNOTE_TEST_USER_DATA: userDataDirectory,
    },
    timeout: 30_000,
  });
  const applicationProcess = application.process();
  const processClosed = new Promise<void>((resolve) => {
    applicationProcess.once('close', () => resolve());
  });
  let page: Awaited<ReturnType<typeof application.firstWindow>> | undefined;
  const observedRequests: string[] = [];

  try {
    page = await application.firstWindow({ timeout: 10_000 });
    page.setDefaultTimeout(7_000);
    page.on('request', (request) => observedRequests.push(request.url()));
    assert.equal(await page.title(), 'CoverNote & Circumstance');
    await page.getByRole('heading', { name: 'Start with a synthetic pack.' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByText('Synthetic demo data', { exact: true }).isVisible(), true);
    assert.match(await page.locator('#app-version').textContent() ?? '', /Version/);

    await page.getByRole('button', { name: 'Start synthetic demo' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    assert.equal(await page.getByRole('heading', { name: 'Accounts stay disconnected' }).isVisible(), true);
    assert.equal(await page.getByRole('button', { name: 'Connect later' }).count(), 2);
    assert.equal(await page.getByRole('button', { name: 'Choose later' }).isDisabled(), true);
    assert.equal(await page.locator('input[type="password"]').count(), 0);
    await page.getByRole('button', { name: 'Submissions' }).click();
    await page.getByRole('button', { name: 'Open Fern & Finch Workshop' }).click();
    await page.getByRole('tab', { name: 'Drafts' }).click();
    await page.locator('textarea[data-draft="client"]').fill('Synthetic persisted client follow-up.');
    await page.locator('textarea[data-draft="carrier"]').fill('Synthetic persisted carrier clarification.');
    await page.getByRole('button', { name: 'Save drafts' }).click();
    await page.getByText('Both unsent drafts are saved for this pack version.').waitFor();
    await page.getByRole('button', { name: 'All demo packs' }).click();
    await page.getByRole('button', { name: 'Open Fern & Finch Workshop' }).click();
    await page.getByRole('tab', { name: 'Drafts' }).click();
    assert.equal(await page.locator('.saved-label').getByText('Saved for this pack version', { exact: true }).isVisible(), true);
    assert.equal(await page.locator('textarea[data-draft="client"]').inputValue(), 'Synthetic persisted client follow-up.');
    assert.equal(await page.locator('textarea[data-draft="carrier"]').inputValue(), 'Synthetic persisted carrier clarification.');
    await page.getByRole('tab', { name: 'Completeness' }).click();
    assert.equal(await page.getByRole('tabpanel').getByText('Needs follow-up', { exact: true }).isVisible(), true);
    assert.equal(await page.getByText('1 of 3 applicable checks').isVisible(), true);
    await page.getByRole('button', { name: 'Run and save evaluation' }).click();
    await page.getByText('Evaluation saved with its rule versions, check reasons, and blocker history.').waitFor();
    await page.getByRole('button', { name: 'Add synthetic loss runs' }).click();
    await page.locator('.check-row').filter({ hasText: 'Loss runs excerpt.txt' }).waitFor();
    await page.getByRole('button', { name: 'Add synthetic property schedule' }).click();
    await page.locator('.check-row').filter({ hasText: 'Property schedule excerpt.txt' }).waitFor();
    await page.getByRole('button', { name: 'Run and save evaluation' }).click();
    await page.getByText('Evaluation saved with its rule versions, check reasons, and blocker history.').waitFor();
    assert.equal(await page.locator('.canonical-evaluation .status-ready').getByText('Ready', { exact: true }).isVisible(), true);
    assert.equal(await page.locator('.saved-evaluation').getByText('3 of 3 applicable checks').isVisible(), true);
    const savedMissingPackEvaluations = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listCompletenessEvaluations: (packId: 'pack-missing-documents') => Promise<Array<{ status: string; packVersionId: string; checks: Array<{ ruleVersionId: string }> }>> } })
        .covernote.listCompletenessEvaluations('pack-missing-documents'),
    );
    assert.equal(savedMissingPackEvaluations[0]?.status, 'ready');
    assert.equal(savedMissingPackEvaluations[0]?.checks.length, 3);
    assert.ok(savedMissingPackEvaluations[0]?.checks.every((check) => check.ruleVersionId.endsWith('-v1')));
    assert.equal(savedMissingPackEvaluations[1]?.status, 'needs_follow_up');
    assert.notEqual(savedMissingPackEvaluations[0]?.packVersionId, savedMissingPackEvaluations[1]?.packVersionId);
    const missingPackTimeline = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listTimeline: (packId: 'pack-missing-documents') => Promise<Array<{ eventType: string; packVersionNumber: number | null; summary: string }>> } })
        .covernote.listTimeline('pack-missing-documents'),
    );
    assert.ok(missingPackTimeline.some((event) => event.eventType === 'evaluation_saved' && event.packVersionNumber === 3));
    assert.equal(JSON.stringify(missingPackTimeline).includes('Synthetic persisted client follow-up.'), false);
    await page.getByRole('tab', { name: 'Activity' }).click();
    const activityRows = page.locator('.activity-row');
    assert.equal(await activityRows.count(), missingPackTimeline.length);
    assert.equal(await activityRows.last().getByText('Pack version 3', { exact: true }).isVisible(), true);
    await page.getByRole('tab', { name: 'Completeness' }).click();
    await page.evaluate(() =>
      (globalThis as unknown as { covernote: { runCompleteness: (packId: 'pack-missing-documents', evidence: []) => Promise<unknown> } })
        .covernote.runCompleteness('pack-missing-documents', []),
    );
    const unchangedPackEvaluations = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listCompletenessEvaluations: (packId: 'pack-missing-documents') => Promise<Array<{ packVersionId: string }>> } })
        .covernote.listCompletenessEvaluations('pack-missing-documents'),
    );
    assert.equal(unchangedPackEvaluations.length, 3);
    assert.equal(unchangedPackEvaluations[0]?.packVersionId, unchangedPackEvaluations[1]?.packVersionId);

    await page.getByRole('button', { name: 'All demo packs' }).click();
    await page.getByRole('button', { name: 'Open Mosaic Industrial Arts' }).click();
    await page.getByRole('tab', { name: 'Facts' }).click();
    assert.equal(await page.getByText('Mosaic Industrial Arts Ltd.').isVisible(), true);
    assert.equal(await page.getByText('Mosaic Arts & Works Ltd.').isVisible(), true);
    assert.equal(await page.locator('.detail-toolbar').getByText('Needs follow-up', { exact: true }).isVisible(), true);
    const unresolvedConflictEvaluation = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { runCompleteness: (packId: 'pack-conflicting-facts', evidence: []) => Promise<{ packVersionId: string; blockingReasons: string[] }> } })
        .covernote.runCompleteness('pack-conflicting-facts', []),
    );
    assert.equal(unresolvedConflictEvaluation.blockingReasons.length, 2);
    await page.getByRole('tab', { name: 'Summary' }).click();
    assert.equal(await page.getByText('No confirmed facts are available yet.').isVisible(), true);
    assert.equal(await page.getByText('legal business name has conflicting source values and needs broker review.').isVisible(), true);
    await page.getByRole('tab', { name: 'Facts' }).click();
    await page.getByRole('button', { name: 'Use application value' }).first().click();
    assert.equal(await page.locator('.detail-toolbar').getByText('Needs follow-up', { exact: true }).isVisible(), true);
    assert.equal(await page.getByText('Confirmed by broker', { exact: true }).isVisible(), true);
    const partiallyResolvedEvaluation = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { runCompleteness: (packId: 'pack-conflicting-facts', evidence: []) => Promise<{ packVersionId: string; blockingReasons: string[] }> } })
        .covernote.runCompleteness('pack-conflicting-facts', []),
    );
    assert.deepEqual(partiallyResolvedEvaluation.blockingReasons, ['Unresolved required-field conflict: annual_payroll']);
    const conflictEvaluationHistory = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listCompletenessEvaluations: (packId: 'pack-conflicting-facts') => Promise<Array<{ packVersionId: string; blockingReasons: string[] }>> } })
        .covernote.listCompletenessEvaluations('pack-conflicting-facts'),
    );
    assert.equal(conflictEvaluationHistory.length, 2);
    assert.equal(conflictEvaluationHistory[1]?.blockingReasons.length, 2);
    assert.notEqual(conflictEvaluationHistory[0]?.packVersionId, conflictEvaluationHistory[1]?.packVersionId);
    await page.getByRole('button', { name: 'All demo packs' }).click();
    await page.getByRole('button', { name: 'Open Mosaic Industrial Arts' }).click();
    await page.getByRole('tab', { name: 'Facts' }).click();
    assert.equal(await page.getByText('Confirmed by broker', { exact: true }).isVisible(), true);
    const savedFactHistory = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listFactReviewHistory: (packId: 'pack-conflicting-facts') => Promise<Array<{ fieldKey: string; reviewState: string; sourceDocumentId: string | null; sourcePage: number | null; supersedesFieldId: string | null }>> } })
        .covernote.listFactReviewHistory('pack-conflicting-facts'),
    );
    const savedBusinessName = savedFactHistory.find((record) => record.fieldKey === 'legal_business_name' && record.reviewState === 'confirmed');
    assert.equal(savedBusinessName?.sourceDocumentId, 'pack-conflicting-facts-app');
    assert.equal(savedBusinessName?.sourcePage, 1);
    assert.ok(savedBusinessName?.supersedesFieldId);

    await page.getByRole('button', { name: 'All demo packs' }).click();
    await page.getByRole('button', { name: 'Open Copper Kettle Fabrication' }).click();
    await page.getByRole('tab', { name: 'Documents' }).click();
    assert.equal(await page.getByText('3 items', { exact: true }).isVisible(), true);
    await page.getByRole('tab', { name: 'Facts' }).click();
    await page.getByRole('button', { name: 'Confirm value' }).first().click();
    await page.getByText('Confirmed by broker', { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Summary' }).click();
    assert.equal(await page.getByText('Copper Kettle Fabrication Ltd.').isVisible(), true);
    await page.getByRole('tab', { name: 'Completeness' }).click();
    assert.equal(await page.getByRole('tabpanel').getByText('Ready', { exact: true }).count(), 1);
    assert.equal(await page.getByText('3 of 3 applicable checks').isVisible(), true);
    await page.getByRole('tab', { name: 'Documents' }).click();
    page.once('dialog', async (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Reset synthetic pack' }).click();
    const resetOutcome = await Promise.race([
      page.getByRole('button', { name: 'Open Copper Kettle Fabrication' }).waitFor({ state: 'visible' }).then(() => 'deleted'),
      page.getByRole('button', { name: 'Retry pack reset' }).waitFor({ state: 'visible' }).then(() => 'retry_required'),
    ]);
    assert.equal(resetOutcome, 'deleted', await page.locator('#app').innerText());
    await page.getByRole('button', { name: 'Open Copper Kettle Fabrication' }).click();
    await page.getByRole('tab', { name: 'Documents' }).click();
    assert.equal(await page.getByRole('button', { name: 'Application excerpt.txt' }).isVisible(), true);

    const databaseFile = await application.evaluate(({ app }) => {
      const fileSystem = process.getBuiltinModule('node:fs');
      const path = process.getBuiltinModule('node:path');
      const filePath = path.join(app.getPath('userData'), 'covernote.sqlite');
      return { filePath, exists: fileSystem.existsSync(filePath) };
    });
    assert.equal(databaseFile.exists, true, `Expected app database at ${databaseFile.filePath}`);
    assert.deepEqual(observedRequests.filter((url) => /^https?:/i.test(url)), []);

    const bridgeKeys = await page.evaluate(() =>
      Object.keys((globalThis as unknown as { covernote: object }).covernote),
    );
    assert.deepEqual(bridgeKeys, [
      'getAppVersion',
      'listPackDocuments',
      'selectAndImportDocuments',
      'setDocumentType',
      'extractDocument',
      'getLatestExtraction',
      'addSyntheticEvidence',
      'listFactReviewHistory',
      'reviewFact',
      'runCompleteness',
      'listCompletenessEvaluations',
      'listDrafts',
      'saveDrafts',
      'listTimeline',
      'resetPackData',
    ]);

    const listedDocuments = await page.evaluate(() =>
      (globalThis as unknown as { covernote: { listPackDocuments: (packId: 'pack-missing-documents') => Promise<unknown[]> } })
        .covernote.listPackDocuments('pack-missing-documents'),
    );
    assert.equal(Array.isArray(listedDocuments), true);
    assert.equal((listedDocuments as Array<{ originalFileName: string }>).some((document) =>
      document.originalFileName === 'Application excerpt.txt'), true);
    assert.equal(JSON.stringify(listedDocuments).includes('managedFileKey'), false);

    const invalidPackRejected = await page.evaluate(async () => {
      try {
        await (globalThis as unknown as { covernote: { listPackDocuments: (packId: string) => Promise<unknown[]> } })
          .covernote.listPackDocuments('not-a-demo-pack');
        return false;
      } catch {
        return true;
      }
    });
    assert.equal(invalidPackRejected, true);

    const invalidDocumentRejected = await page.evaluate(async () => {
      try {
        await (globalThis as unknown as { covernote: { extractDocument: (packId: 'pack-missing-documents', documentId: string) => Promise<unknown> } })
          .covernote.extractDocument('pack-missing-documents', '../outside');
        return false;
      } catch {
        return true;
      }
    });
    assert.equal(invalidDocumentRejected, true);

    const sqliteProbe = await application.evaluate(({ app }) => {
      const { createRequire } = process.getBuiltinModule('node:module');
      const applicationRequire = createRequire(`${app.getAppPath()}/package.json`);
      const Database = applicationRequire('better-sqlite3');
      const database = new Database(':memory:');
      const result = database.prepare('SELECT 1 AS value').get().value;
      const version = database.prepare('SELECT sqlite_version() AS version').get().version;
      database.close();
      return { result, version };
    });
    assert.equal(sqliteProbe.result, 1);
    assert.match(sqliteProbe.version, /^\d+\.\d+\.\d+$/);

    await application.evaluate(({ app }) => app.quit());
    const gracefulExit = await Promise.race([
      processClosed.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 15_000)),
    ]);
    assert.equal(gracefulExit, true, 'Electron should exit gracefully after app.quit()');
  } finally {
    if (page && !page.isClosed()) {
      await page.close();
    }
    await application.close().catch(() => undefined);
    if (applicationProcess.exitCode === null && applicationProcess.signalCode === null) {
      applicationProcess.kill('SIGKILL');
    }
    await rm(userDataDirectory, { recursive: true, force: true });
  }
}, 90_000);