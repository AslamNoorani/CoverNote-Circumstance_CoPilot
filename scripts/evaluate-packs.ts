import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { createPackEvaluationReport, renderPackEvaluationHtml, type PackReportManifest } from '../app/evaluation/pack-report';

const sampleDataDirectory = resolve(process.cwd(), 'sample-data');
const outputDirectory = resolve(process.argv[2] ?? join('artifacts', 'slice1-evaluation'));
const packIds = ['pack-complete', 'pack-missing-documents', 'pack-conflicting-facts'] as const;
const schema = JSON.parse(readFileSync(join(sampleDataDirectory, 'manifest.schema.json'), 'utf8')) as object;
const validateManifest = new Ajv2020({ allErrors: true }).compile(schema);
const reports = [];

for (const packId of packIds) {
  const manifestPath = join(sampleDataDirectory, packId, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as PackReportManifest;
  if (!validateManifest(manifest)) {
    throw new Error(`${packId} manifest failed schema validation: ${JSON.stringify(validateManifest.errors)}`);
  }
  if (manifest.synthetic !== true || manifest.packId !== packId) {
    throw new Error(`${packId} is not a correctly labeled synthetic manifest.`);
  }

  const report = createPackEvaluationReport(manifest);
  for (const source of manifest.sourceDocuments) {
    const sourcePath = resolve(sampleDataDirectory, packId, source.path);
    const sourceRelativePath = relative(resolve(sampleDataDirectory, packId), sourcePath);
    if (!sourceRelativePath || sourceRelativePath.startsWith('..') || isAbsolute(sourceRelativePath)) {
      report.provenanceGaps.push(`${source.fileName} has an unsafe source path.`);
      continue;
    }
    try {
      if (!readFileSync(sourcePath, 'utf8').includes('Synthetic demo data')) {
        report.provenanceGaps.push(`${source.fileName} is missing the synthetic-data label.`);
      }
    } catch {
      report.provenanceGaps.push(`${source.fileName} source file is missing or unreadable.`);
    }
  }
  report.passed = report.passed && report.provenanceGaps.length === 0;
  reports.push(report);
}

const generatedAt = new Date().toISOString();
const output = {
  reportVersion: 1,
  generatedAt,
  syntheticOnly: true,
  networkClientsUsed: false,
  overallPassed: reports.every((report) => report.passed),
  packs: reports,
};
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, 'pack-evaluation.json'), `${JSON.stringify(output, null, 2)}\n`, 'utf8');
writeFileSync(join(outputDirectory, 'pack-evaluation.html'), renderPackEvaluationHtml(reports, generatedAt), 'utf8');
const passedCount = reports.filter((report) => report.passed).length;
console.log(`Synthetic pack evaluation: ${passedCount}/${reports.length} passed.`);
console.log(`JSON: ${join(outputDirectory, 'pack-evaluation.json')}`);
console.log(`HTML: ${join(outputDirectory, 'pack-evaluation.html')}`);
if (!output.overallPassed) process.exitCode = 1;
