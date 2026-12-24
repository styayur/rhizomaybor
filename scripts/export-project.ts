import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

import { migrateProject } from '../lib/project/migrations';
import { createExportPlan, type ArchiveMode } from '../lib/project/export';
import { createArchive, type ArchiveFormat } from '../lib/project/archive';
import { sanitizeServerHtml } from '../lib/project/html-server';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const value = (name: string, fallback: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? path.resolve(ROOT, args[index + 1]) : fallback;
};
const requestedMode = args.includes('--mode') ? args[args.indexOf('--mode') + 1] : 'website';
if (requestedMode !== 'project' && requestedMode !== 'website') throw new Error('--mode must be project or website');
const mode: ArchiveMode = requestedMode;
const requestedFormat = args.includes('--format') ? args[args.indexOf('--format') + 1] : '7z';
if (requestedFormat !== '7z' && requestedFormat !== 'zip') throw new Error('--format must be 7z or zip');
const format: ArchiveFormat = requestedFormat;
const projectPath = value('project', path.join(ROOT, 'examples', 'project', 'rhizomaybor.project.json'));
// Defaults to a scratch directory: the sweep below deletes prior same-mode archives, and
// release-samples/ holds published evidence that a README-driven run must never overwrite.
const outputDirectory = value('output', path.join(ROOT, 'release-output'));
async function main() {
  const project = migrateProject(JSON.parse(fs.readFileSync(projectPath, 'utf8'))).project;
  const plan = await createExportPlan(project, mode, sanitizeServerHtml, new Date(), format);
  const archive = await createArchive(plan.files, plan.format);
  fs.mkdirSync(outputDirectory, { recursive: true });
  for (const existing of fs.readdirSync(outputDirectory)) {
    if (existing.includes(`-${mode}-`) && (existing.endsWith(`.${format}`) || existing.endsWith(`.${format}.sha256`))) {
      fs.rmSync(path.join(outputDirectory, existing), { force: true });
    }
  }
  const archivePath = path.join(outputDirectory, plan.suggestedFilename);
  fs.writeFileSync(archivePath, archive);
  fs.writeFileSync(`${archivePath}.sha256`, `${createHash('sha256').update(archive).digest('hex')}  ${path.basename(archivePath)}\n`, 'utf8');
  fs.writeFileSync(path.join(outputDirectory, `rhizomaybor-${mode}-manifest.json`), `${JSON.stringify(plan.manifest, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote ${archivePath} (${archive.byteLength} bytes) with ${plan.files.length} files.\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});


