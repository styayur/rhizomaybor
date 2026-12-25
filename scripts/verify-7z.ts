import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const archivePath = path.resolve(args[0] ?? '');
if (!fs.existsSync(archivePath)) throw new Error(`Archive not found: ${archivePath}`);
const expectedMode = args[1] ?? 'website';
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-7z-'));
// A missing extractor is an environment gap, not an application defect, so probe for one before
// extracting. A real archive failure must still surface as a failure of the chosen extractor.
const extractorCandidates = ['7z', 'C:/Program Files/7-Zip/7z.exe', 'C:/Program Files (x86)/7-Zip/7z.exe'];
let extractor: string | null = null;
for (const candidate of extractorCandidates) {
  try {
    execFileSync(candidate, ['i'], { stdio: 'pipe' });
    extractor = candidate;
    break;
  } catch {
    // Try the next independently installed 7z-compatible tool.
  }
}
if (!extractor) {
  throw new Error(
    `No independent 7z-compatible extractor is installed, so ${path.basename(archivePath)} cannot be verified. ` +
    'Install one first: Windows "winget install 7zip.7zip", Debian/Ubuntu "sudo apt-get install -y p7zip-full 7zip", ' +
    'macOS "brew install p7zip".',
  );
}
execFileSync(extractor, ['x', archivePath, `-o${output}`, '-y'], { stdio: 'inherit' });
const manifestPath = path.join(output, 'export-manifest.json');
if (!fs.existsSync(manifestPath)) throw new Error('Extraction did not contain export-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { archiveMode: string; files: Array<{ path: string }> };
if (manifest.archiveMode !== expectedMode) throw new Error(`Expected ${expectedMode} archive, got ${manifest.archiveMode}`);
for (const file of manifest.files) {
  if (!fs.existsSync(path.join(output, file.path))) throw new Error(`Manifest file missing after extraction: ${file.path}`);
}
const forbidden = ['content/drafts', 'content/private', '.env', '.env.local'];
for (const relative of forbidden) {
  if (fs.existsSync(path.join(output, relative))) throw new Error(`Forbidden path extracted: ${relative}`);
}
const home = path.join(output, 'index.html');
if (expectedMode === 'website' && !fs.existsSync(home)) throw new Error('Website archive has no index.html');
process.stdout.write(`archive round-trip passed: ${path.basename(archivePath)} -> ${output}\n`);

