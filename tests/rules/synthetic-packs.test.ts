import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { evaluateCompleteness, type CompletenessInput } from '../../app/rules/completeness';

interface PackManifest {
  manifestVersion: 1;
  packId: string;
  displayName: string;
  synthetic: true;
  line: 'property' | 'commercial_auto';
  applicabilityAssumptions: Record<string, { value: boolean | number | null }>;
  sourceDocuments: Array<{
    id: string;
    fileName: string;
    path: string;
    documentType: string;
    sourcePage: number;
  }>;
  facts: Array<{
    fieldKey: string;
    status: 'confirmed' | 'conflicting';
    values: Array<{ value: string; documentId: string; page: number }>;
  }>;
  evaluationInput: CompletenessInput;
  expectedEvaluation: {
    status: string;
    satisfiedApplicableCount: number;
    totalApplicableCount: number;
    outcomes: Array<{ ruleKey: string; outcome: string; reason: string }>;
    blockingReasons: string[];
  };
}

const sampleDataDirectory = join(process.cwd(), 'sample-data');
const validateManifest = new Ajv2020({ allErrors: true }).compile(
  JSON.parse(readFileSync(join(sampleDataDirectory, 'manifest.schema.json'), 'utf8')),
);
const expectedPackIds = [
  'pack-complete',
  'pack-missing-documents',
  'pack-conflicting-facts',
] as const;

function readManifest(packId: string): PackManifest {
  return JSON.parse(readFileSync(join(sampleDataDirectory, packId, 'manifest.json'), 'utf8')) as PackManifest;
}

function collectStringValues(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStringValues);
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectStringValues);
  return [];
}

describe('synthetic pack manifests', () => {
  it('ships all three labeled packs with source files and explicit fact provenance', () => {
    for (const packId of expectedPackIds) {
      const manifest = readManifest(packId);
      expect(validateManifest(manifest), JSON.stringify(validateManifest.errors)).toBe(true);
      expect(manifest).toMatchObject({ manifestVersion: 1, packId, synthetic: true });
      expect(manifest.sourceDocuments.length).toBeGreaterThan(0);
      expect(collectStringValues(manifest).join(' ')).not.toMatch(/TODO|TBD|placeholder|\{\{|\}\}/i);
      expect(manifest.evaluationInput.line).toBe(manifest.line);
      expect(manifest.evaluationInput.conditions).toEqual(Object.fromEntries(
        Object.entries(manifest.applicabilityAssumptions).map(([key, assumption]) => [key, assumption.value]),
      ));

      for (const document of manifest.sourceDocuments) {
        const documentPath = join(sampleDataDirectory, packId, document.path);
        expect(existsSync(documentPath), `${packId}/${document.path}`).toBe(true);
        const sourceText = readFileSync(documentPath, 'utf8');
        expect(sourceText).toContain('Synthetic demo data');
        expect(document.sourcePage).toBeGreaterThan(0);
        expect(manifest.evaluationInput.documents.some((item) => item.id === document.id && item.type === document.documentType)
          || manifest.facts.some((fact) => fact.values.some((value) => value.documentId === document.id))).toBe(true);
      }

      for (const fact of manifest.facts) {
        expect(fact.values.length).toBeGreaterThan(0);
        for (const value of fact.values) {
          const source = manifest.sourceDocuments.find((document) => document.id === value.documentId);
          expect(source).toBeDefined();
          expect(value.page).toBeGreaterThan(0);
          const sourceText = readFileSync(join(sampleDataDirectory, packId, source!.path), 'utf8');
          expect(sourceText).toContain(value.value);
          expect(sourceText).toContain(`Page ${value.page}`);
        }
      }
    }
  });

  it('matches each hand-reviewed expected outcome to the completeness evaluator', () => {
    const expectedStatuses = new Map([
      ['pack-complete', 'ready'],
      ['pack-missing-documents', 'needs_follow_up'],
      ['pack-conflicting-facts', 'needs_follow_up'],
    ]);

    for (const packId of expectedPackIds) {
      const manifest = readManifest(packId);
      expect(validateManifest(manifest), JSON.stringify(validateManifest.errors)).toBe(true);
      const result = evaluateCompleteness(manifest.evaluationInput);
      expect(result.status).toBe(expectedStatuses.get(packId));
      expect({
        status: result.status,
        satisfiedApplicableCount: result.satisfiedApplicableCount,
        totalApplicableCount: result.totalApplicableCount,
        outcomes: result.checks.map(({ ruleKey, outcome, reason }) => ({ ruleKey, outcome, reason })),
        blockingReasons: result.blockingReasons,
      }).toEqual(manifest.expectedEvaluation);
    }
  });
});