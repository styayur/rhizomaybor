import pkg from '../../package.json';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { createExportPlan } from '../../lib/project/export';
import { sanitizeServerHtml } from '../../lib/project/html-server';
import { demoProject } from './fixtures';

function publishableProject() {
  const project = demoProject();
  project.contentDocuments.push(
    {
      id: 'doc-test-draft', kind: 'post', slug: 'test-draft', title: 'Draft test', description: '',
      tags: [], status: 'draft', format: 'markdown', body: 'EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21', unsupportedHtml: [], metadata: {},
    },
    {
      id: 'doc-test-private', kind: 'post', slug: 'test-private', title: 'Private test', description: '',
      tags: [], status: 'private', format: 'html', body: '<p>EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84</p>', unsupportedHtml: [], metadata: {},
    },
  );
  return project;
}

// A missing extractor and a broken archive are different failures and must not report each other.
// The probe distinguishes them: an installed tool that cannot read the archive is an application bug.
function extractIndependently(archivePath: string, destination: string, label: string) {
  const candidates = ['7z', 'C:/Program Files/7-Zip/7z.exe', 'C:/Program Files (x86)/7-Zip/7z.exe'];
  const installed = candidates.filter((candidate) => {
    try {
      execFileSync(candidate, ['i'], { stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  });
  if (!installed.length) {
    throw new Error(
      `No independent 7z-compatible extractor is installed, so ${label} cannot be verified. Install one: ` +
      'Windows "winget install 7zip.7zip" (or put an existing copy on PATH), Debian/Ubuntu ' +
      '"sudo apt-get install -y p7zip-full 7zip", macOS "brew install p7zip".',
    );
  }
  let lastFailure = '';
  for (const executable of installed) {
    try {
      execFileSync(executable, ['x', archivePath, `-o${destination}`, '-y'], { stdio: 'pipe' });
      return executable;
    } catch (caught) {
      const detail = caught as { message?: string; stdout?: Buffer | string };
      lastFailure = `${detail.message ?? String(caught)} ${detail.stdout?.toString() ?? ''}`;
    }
  }
  throw new Error(`${installed.join(', ')} could not extract ${label}: ${lastFailure.slice(0, 400)}`);
}

describe('publication boundary and 7z export', () => {
  it('creates a website plan that contains only approved public content', async () => {
    const project = publishableProject();
    const plan = await createExportPlan(project, 'website', sanitizeServerHtml, new Date('2026-11-06T12:00:00.000Z'));
    expect(plan.manifest.archiveMode).toBe('website');
    expect(plan.manifest.build.toolVersion).toBe(pkg.version);
    expect(plan.manifest.schemaVersion).toBe('0.5.0');
    expect(plan.manifest.files.length).toBeGreaterThan(0);
    expect(plan.files.some((file) => file.path === 'rhizomaybor.project.json')).toBe(false);
    expect(plan.files.some((file) => file.path === 'index.html')).toBe(true);
    const output = plan.files.map((file) => typeof file.content === 'string' ? file.content : '').join('\n');
    expect(output).not.toContain('EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84');
    expect(output).not.toContain('EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21');
    expect(plan.manifest.excluded.some((entry) => entry.status === 'draft')).toBe(true);
    expect(plan.manifest.excluded.some((entry) => entry.status === 'private')).toBe(true);
  });

  it('plans website ZIP and 7z from one shared file plan', async () => {
    const project = publishableProject();
    const now = new Date('2026-11-06T12:00:00.000Z');
    const zipPlan = await createExportPlan(project, 'website', sanitizeServerHtml, now, 'zip');
    const sevenZipPlan = await createExportPlan(project, 'website', sanitizeServerHtml, now, '7z');

    expect(zipPlan.suggestedFilename).toMatch(/-website-2026-11-06T12-00-00-000Z\.zip$/);
    expect(sevenZipPlan.suggestedFilename).toMatch(/-website-2026-11-06T12-00-00-000Z\.7z$/);
    expect(zipPlan.files.length).toBe(sevenZipPlan.files.length);
    expect(zipPlan.manifest).toEqual(sevenZipPlan.manifest);
    expect(zipPlan.manifest.archiveMode).toBe('website');
    expect(zipPlan.files.map((file) => file.path)).toEqual(sevenZipPlan.files.map((file) => file.path));
    expect(zipPlan.files.some((file) => file.path === 'rhizomaybor.project.json')).toBe(false);

    const zipText = zipPlan.files.map((file) => (typeof file.content === 'string' ? file.content : '')).join('\n');
    expect(zipText).toContain('<!doctype html>');
    expect(zipText).not.toContain('EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21');
    expect(zipText).not.toContain('EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84');
    // The container format must never widen the publication boundary.
    const planText = sevenZipPlan.files.map((file) => (typeof file.content === 'string' ? file.content : '')).join('\n');
    expect(planText).not.toContain('EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21');
    expect(planText).not.toContain('EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84');
  });

  it('rejects traversal in validation and aliased duplicates while packing', async () => {
    const now = new Date('2026-11-06T12:00:00.000Z');
    const asset = (id: string, path: string) => ({
      id, path, name: path, mediaType: 'image/png', status: 'published' as const, size: 4,
      dataBase64: Buffer.from('fake').toString('base64'),
    });
    for (const hostile of ['../../outside.png', '/etc/outside.png']) {
      const project = publishableProject();
      project.assets.push(asset('asset-hostile', hostile));
      await expect(createExportPlan(project, 'project', sanitizeServerHtml, now))
        .rejects.toThrow(/must not contain traversal segments/);
    }

    // A Windows-style separator never reaches the archive guard because the schema rejects it.
    const windowsStyle = publishableProject();
    windowsStyle.assets.push(asset('asset-backslash', '..\\outside.png'));
    await expect(createExportPlan(windowsStyle, 'project', sanitizeServerHtml, now))
      .rejects.toThrow(/must match pattern/);

    // './assurance.png' and 'assurance.png' are different strings, so project validation accepts
    // both. Only normalising them inside the archive plan reveals that one would overwrite the
    // other in any extractor that collapses the '.' segment.
    const aliased = publishableProject();
    aliased.assets.push(asset('asset-one', 'assurance.png'), asset('asset-two', './assurance.png'));
    await expect(createExportPlan(aliased, 'project', sanitizeServerHtml, now))
      .rejects.toThrow(/Duplicate archive path/);
  });

  it('writes genuine ZIP and 7z archives that an independent extractor reads identically', async () => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-archive-'));
    const runExport = (format: string) => {
      const output = path.join(temporary, format);
      execFileSync(process.execPath, [
        'node_modules/tsx/dist/cli.mjs', 'scripts/export-project.ts',
        '--mode', 'website', '--format', format, '--output', output,
      ], { stdio: 'pipe' });
      const directory = fs.readdirSync(output);
      return path.join(output, directory.find((file) => file.endsWith(`.${format}`)) ?? '');
    };
    const zipPath = runExport('zip');
    const sevenZipPath = runExport('7z');
    expect([...fs.readFileSync(zipPath).subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect([...fs.readFileSync(sevenZipPath).subarray(0, 6)]).toEqual([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]);

    const extract = (archivePath: string, label: string) => {
      const target = path.join(temporary, `extracted-${label}`);
      fs.mkdirSync(target, { recursive: true });
      extractIndependently(archivePath, target, `the website ${label}`);
      return target;
    };
    const zipDir = extract(zipPath, 'zip');
    const sevenZipDir = extract(sevenZipPath, '7z');

    const listing = (root: string, prefix = ''): string[] => fs.readdirSync(path.join(root, prefix), { withFileTypes: true })
      .flatMap((entry) => {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        return entry.isDirectory() ? listing(root, relative) : [relative];
      })
      .sort();
    const zipFiles = listing(zipDir);
    expect(zipFiles).toEqual(listing(sevenZipDir));
    expect(zipFiles).toContain('index.html');
    expect(zipFiles).toContain('export-manifest.json');
    expect(zipFiles).not.toContain('rhizomaybor.project.json');
    for (const file of zipFiles) {
      const zipBytes = fs.readFileSync(path.join(zipDir, file));
      const sevenZipBytes = fs.readFileSync(path.join(sevenZipDir, file));
      if (file === 'export-manifest.json') {
        // Each export run stamps its own createdAt, so compare the manifest with that one
        // field removed. Everything else, including the SHA-256 inventory and the excluded
        // audit trail, has to match or the two containers did not share one export plan.
        const withoutCreatedAt = (bytes: Buffer) => {
          const manifest = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
          expect(typeof manifest.createdAt, 'export manifest has no createdAt').toBe('string');
          delete manifest.createdAt;
          return JSON.stringify(manifest, Object.keys(manifest).sort());
        };
        expect(withoutCreatedAt(zipBytes)).toEqual(withoutCreatedAt(sevenZipBytes));
        continue;
      }
      expect(
        zipBytes.equals(sevenZipBytes),
        `content differs for ${file}`,
      ).toBe(true);
    }
    fs.rmSync(temporary, { recursive: true, force: true });
  });

  it('writes a genuine 7z archive that an independent extractor can read', async () => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-test-'));
    execFileSync(process.execPath, [
      'node_modules/tsx/dist/cli.mjs',
      'scripts/export-project.ts',
      '--mode',
      'project',
      '--output',
      temporary,
    ], { stdio: 'pipe' });
    const archivePath = path.join(temporary, fs.readdirSync(temporary).find((file) => file.endsWith('.7z')) ?? '');
    const archiveBytes = fs.readFileSync(archivePath);
    expect([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]).toEqual([...archiveBytes.subarray(0, 6)]);
    const extractionPath = path.join(temporary, 'extracted');
    fs.mkdirSync(extractionPath);
    extractIndependently(archivePath, extractionPath, 'the project 7z');
    expect(fs.existsSync(path.join(extractionPath, 'rhizomaybor.project.json'))).toBe(true);
    expect(fs.existsSync(path.join(extractionPath, 'export-manifest.json'))).toBe(true);
    expect(fs.readFileSync(path.join(extractionPath, 'export-manifest.json'), 'utf8')).toContain('"archiveMode": "project"');
  });
});
