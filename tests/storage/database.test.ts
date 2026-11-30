import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { applyMigrations, openDatabase, migrations } from '../../app/storage/database';

const openDatabases: Database.Database[] = [];

function createMemoryDatabase(): Database.Database {
  const database = openDatabase(':memory:');
  openDatabases.push(database);
  return database;
}

function seedSubmission(database: Database.Database): { submissionId: string; userId: string } {
  const now = '2026-11-29T00:00:00.000Z';
  const userId = randomUUID();
  const clientId = randomUUID();
  const submissionId = randomUUID();

  database.prepare(`
    INSERT INTO users (id, display_name, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(userId, 'Demo Broker', now, now);
  database.prepare(`
    INSERT INTO clients (id, legal_name, created_at, updated_at)
    VALUES (?, ?, ?, ?)
  `).run(clientId, 'Synthetic Client Ltd.', now, now);
  database.prepare(`
    INSERT INTO submissions (
      id, client_id, line_code, business_type, workflow_status,
      deletion_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(submissionId, clientId, 'property', 'new_business', 'draft', 'active', now, now);

  return { submissionId, userId };
}

afterEach(() => {
  while (openDatabases.length > 0) {
    openDatabases.pop()?.close();
  }
});

describe('local database and migrations', () => {
  it('creates the approved entity and relation tables on a fresh database', () => {
    const database = createMemoryDatabase();
    const tableRows = database.prepare(`
      SELECT name FROM sqlite_master WHERE type = 'table'
    `).all() as Array<{ name: string }>;
    const tableNames = tableRows.map((row) => row.name);

    expect(database.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(tableNames).toEqual(expect.arrayContaining([
      'schema_migrations',
      'users',
      'clients',
      'carriers',
      'carrier_lines',
      'submissions',
      'submission_carriers',
      'pack_versions',
      'documents',
      'pack_version_documents',
      'document_extraction_results',
      'extracted_fields',
      'rules',
      'rule_versions',
      'completeness_evaluations',
      'evaluation_check_results',
      'feedback_entries',
      'messages',
      'timeline_events',
    ]));
  });

  it('records each migration once and is safe to rerun', () => {
    const database = createMemoryDatabase();

    applyMigrations(database, migrations);
    applyMigrations(database, migrations);

    const appliedCount = (database.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get() as { count: number }).count;
    expect(appliedCount).toBe(migrations.length);
  });

  it('upgrades an existing database and records the new migration transactionally', () => {
    const database = createMemoryDatabase();
    const laterMigration = {
      version: migrations.length + 1,
      name: 'add_test_marker',
      sql: 'CREATE TABLE migration_test_marker (id TEXT PRIMARY KEY);',
    };

    applyMigrations(database, [...migrations, laterMigration]);
    applyMigrations(database, [...migrations, laterMigration]);

    const appliedRows = database.prepare('SELECT version, name FROM schema_migrations ORDER BY version')
      .all() as Array<{ version: number; name: string }>;
    expect(appliedRows).toEqual([
      { version: 1, name: 'initial' },
      { version: 2, name: 'document_extraction_results' },
      { version: 3, name: 'evaluation_blocking_reasons' },
      { version: 4, name: 'add_test_marker' },
    ]);
    expect(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'migration_test_marker'")
      .get()).toEqual({ name: 'migration_test_marker' });
  });

  it('enforces foreign keys and unique pack version numbers per submission', () => {
    const database = createMemoryDatabase();
    const { submissionId, userId } = seedSubmission(database);
    const now = '2026-11-29T00:00:00.000Z';

    expect(() => database.prepare(`
      INSERT INTO pack_versions (
        id, submission_id, version_number, created_reason, created_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), 'missing-submission', 1, 'initial_pack', userId, now)).toThrow();

    const insertPack = database.prepare(`
      INSERT INTO pack_versions (
        id, submission_id, version_number, created_reason, created_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertPack.run(randomUUID(), submissionId, 1, 'initial_pack', userId, now);

    expect(() => insertPack.run(randomUUID(), submissionId, 1, 'broker_revision', userId, now)).toThrow();
  });

  it('prevents mutation of historical completeness evaluations', () => {
    const database = createMemoryDatabase();
    const { submissionId, userId } = seedSubmission(database);
    const now = '2026-11-29T00:00:00.000Z';
    const packVersionId = randomUUID();
    const ruleId = randomUUID();
    const ruleVersionId = randomUUID();
    const evaluationId = randomUUID();

    database.prepare(`
      INSERT INTO pack_versions (
        id, submission_id, version_number, created_reason, created_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(packVersionId, submissionId, 1, 'initial_pack', userId, now);
    database.prepare(`
      INSERT INTO rules (id, rule_key, created_at, created_by_user_id)
      VALUES (?, ?, ?, ?)
    `).run(ruleId, 'completed-application', now, userId);
    database.prepare(`
      INSERT INTO rule_versions (
        id, rule_id, version_number, name, description, scope_json,
        applicability_definition, severity, source_type, source_reference,
        approval_status, approved_by_user_id, approved_at, created_at, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      ruleVersionId, ruleId, 1, 'Application', 'Application present', '{}',
      'base_submission_requirement', 'required', 'approved_clarification',
      'D-005', 'approved', userId, now, now, userId,
    );
    database.prepare(`
      INSERT INTO completeness_evaluations (
        id, pack_version_id, trigger, status, satisfied_applicable_count,
        total_applicable_count, evaluated_at, evaluated_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(evaluationId, packVersionId, 'initial_review', 'ready', 1, 1, now, userId);

    expect(() => database.prepare(`
      UPDATE completeness_evaluations SET status = 'needs_follow_up' WHERE id = ?
    `).run(evaluationId)).toThrow();
    const storedEvaluation = database.prepare('SELECT status FROM completeness_evaluations WHERE id = ?')
      .get(evaluationId) as { status: string };
    expect(storedEvaluation.status).toBe('ready');
  });
});
