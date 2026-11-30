import Database from 'better-sqlite3';
import initialSchema from './migrations/001_initial.sql?raw';
import documentExtractionResults from './migrations/002_document_extraction_results.sql?raw';
import evaluationBlockingReasons from './migrations/003_evaluation_blocking_reasons.sql?raw';

export interface SqlMigration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: readonly SqlMigration[] = [
  { version: 1, name: 'initial', sql: initialSchema },
  { version: 2, name: 'document_extraction_results', sql: documentExtractionResults },
  { version: 3, name: 'evaluation_blocking_reasons', sql: evaluationBlockingReasons },
];

export function applyMigrations(
  database: Database.Database,
  pendingMigrations: readonly SqlMigration[] = migrations,
): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY CHECK (version > 0),
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const recordedMigrations = database.prepare('SELECT version, name FROM schema_migrations ORDER BY version')
    .all() as Array<{ version: number; name: string }>;
  const appliedMigrations = new Map<number, string>(
    recordedMigrations.map((row) => [row.version, row.name]),
  );
  const orderedMigrations = [...pendingMigrations].sort((left, right) => left.version - right.version);
  const versions = new Set<number>();

  for (const migration of orderedMigrations) {
    if (!Number.isInteger(migration.version) || migration.version < 1 || versions.has(migration.version)) {
      throw new Error(`Invalid or duplicate migration version: ${migration.version}`);
    }
    versions.add(migration.version);

    const appliedName = appliedMigrations.get(migration.version);
    if (appliedName !== undefined) {
      if (appliedName !== migration.name) {
        throw new Error(`Migration ${migration.version} name does not match the recorded migration.`);
      }
      continue;
    }

    const applyMigration = database.transaction(() => {
      database.exec(migration.sql);
      database.prepare(`
        INSERT INTO schema_migrations (version, name, applied_at)
        VALUES (?, ?, ?)
      `).run(migration.version, migration.name, new Date().toISOString());
    });
    applyMigration.immediate();
  }
}

export function openDatabase(filename = ':memory:'): Database.Database {
  const database = new Database(filename);
  try {
    database.pragma('foreign_keys = ON');
    database.pragma('busy_timeout = 5000');
    if (filename !== ':memory:') {
      database.pragma('journal_mode = WAL');
    }
    applyMigrations(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}