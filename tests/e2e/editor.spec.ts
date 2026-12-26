import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';

function find7z() {
  const candidates = ['7z', 'C:/Program Files/7-Zip/7z.exe', 'C:/Program Files (x86)/7-Zip/7z.exe'];
  for (const candidate of candidates) {
    try { execFileSync(candidate, ['i'], { stdio: 'pipe' }); return candidate; } catch { /* next */ }
  }
  throw new Error(
    'These archive tests need an independent 7z-compatible extractor. Install one: Windows ' +
    '"winget install 7zip.7zip", Debian/Ubuntu "sudo apt-get install -y p7zip-full 7zip", macOS "brew install p7zip".',
  );
}

function verifyReadmeArchive(archivePath: string, mode: 'project' | 'website', receiptPath: string) {
  const npmCli = process.env.npm_execpath;
  if (!npmCli || !path.isAbsolute(npmCli)) throw new Error('Run this workflow through npm run test:e2e.');
  const output = execFileSync(process.execPath, [npmCli, 'run', 'verify:7z', '--', archivePath, mode], { encoding: 'utf8' });
  expect(output).toContain('archive round-trip passed:');
  const bytes = fs.readFileSync(archivePath);
  const receipt = { command: `npm run verify:7z -- ${path.basename(archivePath)} ${mode}`, mode, archive: path.basename(archivePath), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), passed: true, fixture: 'Committed fictional demo project only' };
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
}

async function serveExport(root: string) {
  const { createStaticServer } = await import('../../scripts/serve-static.mjs');
  const server = createStaticServer(root).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Static server did not bind to a loopback port.');
  }
  return { server, origin: 'http://127.0.0.1:' + address.port };
}

test('export dialog traps focus, closes on Escape and restores the trigger', async ({ page }) => {
  await page.goto('/editor/');
  await expect(page.getByTestId('open-export')).toBeVisible();

  const trigger = page.getByTestId('open-export');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-autofocus]')).toBeFocused();

  const focusInsideDialog = () => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  expect(await focusInsideDialog()).toBe(true);
  for (let index = 0; index < 12; index += 1) await page.keyboard.press('Tab');
  expect(await focusInsideDialog()).toBe(true);
  for (let index = 0; index < 12; index += 1) await page.keyboard.press('Shift+Tab');
  expect(await focusInsideDialog()).toBe(true);

  await expect(dialog.getByRole('heading', { name: 'Save Project' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Publish Website' })).toBeVisible();
  // The private-content warning stays visible while technical detail is collapsed.
  await expect(dialog.getByText('Keeps drafts and private notes. Do not publish this file.')).toBeVisible();
  await expect(dialog.getByText('Draft and private notes are excluded.')).toBeVisible();
  await expect(dialog.getByText(/7-Zip WASM build/)).toBeHidden();
  await dialog.getByText('Technical details').click();
  await expect(dialog.getByText(/7-Zip WASM build/)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('export settles after Cancel and never leaves its controls stuck', async ({ page }) => {
  await page.goto('/editor/');
  const trigger = page.getByTestId('open-export');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();

  await page.getByTestId('export-website-zip').click();
  // Cancel only exists while the archive is being written; a small site can finish first.
  // Either way the dialog must stay open, settle and re-enable its controls.
  const cancelClicked = await page.getByTestId('export-cancel')
    .click({ timeout: 3000 }).then(() => true).catch(() => false);
  await expect(page.getByTestId('export-website-zip')).toBeEnabled({ timeout: 90_000 });
  if (cancelClicked) await expect(dialog.getByText('Export cancelled. Nothing was downloaded.')).toBeVisible();
  else await expect(dialog.getByText(/^Downloaded /)).toBeVisible();
  await expect(dialog).toBeVisible();
});

test('publishes a website ZIP whose content matches the website 7z', async ({ page }, testInfo) => {
  await page.goto('/editor/');
  const trigger = page.getByTestId('open-export');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();

  const zipPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-website-zip').click();
  const zipDownload = await zipPromise;
  const zipPath = testInfo.outputPath(zipDownload.suggestedFilename());
  await zipDownload.saveAs(zipPath);
  expect(zipDownload.suggestedFilename()).toMatch(/-website-.*\.zip$/);
  expect([...fs.readFileSync(zipPath).subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);

  const sevenZipPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-website-7z').click();
  const sevenZipDownload = await sevenZipPromise;
  const sevenZipPath = testInfo.outputPath(sevenZipDownload.suggestedFilename());
  await sevenZipDownload.saveAs(sevenZipPath);
  expect([...fs.readFileSync(sevenZipPath).subarray(0, 6)]).toEqual([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]);

  const zipOut = testInfo.outputPath('website-zip');
  const sevenZipOut = testInfo.outputPath('website-7z');
  fs.mkdirSync(zipOut, { recursive: true });
  fs.mkdirSync(sevenZipOut, { recursive: true });
  const extractor = find7z();
  execFileSync(extractor, ['x', zipPath, `-o${zipOut}`, '-y'], { stdio: 'pipe' });
  execFileSync(extractor, ['x', sevenZipPath, `-o${sevenZipOut}`, '-y'], { stdio: 'pipe' });

  const listing = (root: string, prefix = ''): string[] => fs.readdirSync(path.join(root, prefix), { withFileTypes: true })
    .flatMap((entry) => {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      return entry.isDirectory() ? listing(root, relative) : [relative];
    })
    .sort();
  const zipFiles = listing(zipOut);
  expect(zipFiles).toEqual(listing(sevenZipOut));
  expect(zipFiles).toContain('index.html');
  expect(zipFiles).toContain('export-manifest.json');
  expect(zipFiles).not.toContain('rhizomaybor.project.json');
  for (const file of zipFiles) {
    const zipBytes = fs.readFileSync(path.join(zipOut, file));
    const sevenZipBytes = fs.readFileSync(path.join(sevenZipOut, file));
    if (file === 'export-manifest.json') {
      // The two downloads are stamped seconds apart, so only createdAt may differ.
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
  // Fetch every page of both standalone sites with no garden host present.
  for (const root of [zipOut, sevenZipOut]) {
    const site = await page.context().newPage();
    const { server, origin } = await serveExport(root);
    try {
      let count = 0;
      for (const file of zipFiles.filter(path => path.endsWith('.html'))) {
        const response = await site.goto(origin + '/' + file);
        expect(response?.status(), file).toBe(200);
        const images = site.locator('img');
        for (const img of await images.all()) {
          await img.scrollIntoViewIfNeeded();
          await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
          count++;
        }
      }
      expect(count).toBeGreaterThan(0);
    } finally {
      await site.close();
      server.close();
    }
  }
  const indexHtml = fs.readFileSync(path.join(zipOut, 'index.html'), 'utf8');
  expect(indexHtml).not.toContain('EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21');
  expect(indexHtml).not.toContain('EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84');
});

test('create, edit HTML, change layout, drag, undo, save, export 7z, rebuild and preview', async ({ page, context }, testInfo) => {
  await page.goto('/editor/');
  await expect(page.getByTestId('open-export')).toBeVisible();
  const frame = page.frameLocator('[data-testid="site-preview"]');
  await expect(frame.locator('h1').first()).toBeVisible();

  await frame.locator('h1').first().click();
  await page.getByTestId('inspector-expand').click();
  const editedTitle = `Garden title ${Date.now()}`;
  await page.getByLabel('Title').fill(editedTitle);
  await expect(frame.locator('h1').first()).toHaveText(editedTitle);

  await page.getByTestId('left-expand').click();
  await page.getByTestId('left-content-tab').click();
  await page.getByTestId('document-doc-about-profile').click();
  await page.getByTestId('content-mode-source').click();
  const sourceEditor = page.getByTestId('content-source-editor');
  const originalSource = await sourceEditor.inputValue();
  const editedSource = originalSource.replace('until it is intentionally converted', 'with a deliberately edited sentence');
  await sourceEditor.fill(editedSource);
  await page.getByTestId('apply-content').click();
  await expect(page.getByTestId('content-source-editor')).toHaveCount(0);

  await page.getByTestId('left-pages-tab').click();
  await page.getByTestId('page-page-home').click();
  await frame.locator('h1').first().click();
  await page.getByTestId('inspector-expand').click();
  await page.getByTestId('inspector-layout').click();
  await page.getByTestId('section-layout').selectOption('stack');

  await page.getByTestId('insert').click();
  await page.getByTestId('add-callout').click();
  const firstSection = frame.locator('[data-editor-kind="section"]').first();
  await expect(firstSection.locator('.component')).toHaveCount(2);
  await firstSection.locator('.component-callout').evaluate((source) => {
    const target = source.closest('[data-editor-kind="section"]')?.querySelector('.component-hero');
    if (!target) throw new Error('Drag target not found');
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(frame.locator('[data-editor-kind="section"]').first().locator('.component').first()).toHaveClass(/component-callout/);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  await page.getByTestId('device-mobile').click();
  await expect(page.getByTestId('preview-shell')).toHaveAttribute('data-device', 'mobile');

  const projectDownloadPromise = page.waitForEvent('download');
  await page.getByTestId('save-project').click();
  const projectDownload = await projectDownloadPromise;
  const savedProjectPath = testInfo.outputPath('saved-project.json');
  await projectDownload.saveAs(savedProjectPath);
  const savedProject = JSON.parse(fs.readFileSync(savedProjectPath, 'utf8'));
  expect(savedProject.pages[0].sections[0].layout).toBe('stack');
  expect(JSON.stringify(savedProject)).toContain('deliberately edited sentence');

  await page.getByTestId('open-export').click();
  const archiveDownloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-project-7z').click();
  const archiveDownload = await archiveDownloadPromise;
  const archivePath = testInfo.outputPath(archiveDownload.suggestedFilename());
  await archiveDownload.saveAs(archivePath);
  expect([...fs.readFileSync(archivePath).subarray(0, 6)]).toEqual([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]);
  verifyReadmeArchive(archivePath, 'project', testInfo.outputPath('readme-verify-project.json'));

  const extractedDirectory = testInfo.outputPath('extracted-project');
  fs.mkdirSync(extractedDirectory, { recursive: true });
  execFileSync(find7z(), ['x', archivePath, `-o${extractedDirectory}`, '-y'], { stdio: 'pipe' });
  expect(fs.existsSync(path.join(extractedDirectory, 'rhizomaybor.project.json'))).toBe(true);
  expect(fs.existsSync(path.join(extractedDirectory, 'export-manifest.json'))).toBe(true);

  await page.reload();
  await page.getByTestId('project-file-input').setInputFiles(archivePath);
  await expect(page.getByText(/Imported Rhizomaybor Demo Garden/)).toBeVisible({ timeout: 30_000 });
  await expect(page.frameLocator('[data-testid="site-preview"]').locator('h1').first()).toContainText(editedTitle);

  const rebuiltDirectory = testInfo.outputPath('rebuilt-site');
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/build-project.ts', '--project', path.join(extractedDirectory, 'rhizomaybor.project.json'), '--output', rebuiltDirectory], { stdio: 'pipe' });
  expect(fs.readFileSync(path.join(rebuiltDirectory, 'index.html'), 'utf8')).toContain(editedTitle);

  const { server, origin } = await serveExport(rebuiltDirectory);
  const rebuiltPage = await context.newPage();
  try {
    const response = await rebuiltPage.goto(origin + '/');
    expect(response?.status()).toBe(200);
    await expect(rebuiltPage.getByRole('heading', { level: 1 })).toContainText(editedTitle);
  } finally {
    await rebuiltPage.close();
    server.close();
  }

  await page.getByTestId('open-export').click();
  const websiteDownloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.getByTestId('export-website-7z').click();
  const websiteDownload = await websiteDownloadPromise;
  const websiteArchivePath = testInfo.outputPath(websiteDownload.suggestedFilename());
  await websiteDownload.saveAs(websiteArchivePath);
  verifyReadmeArchive(websiteArchivePath, 'website', testInfo.outputPath('readme-verify-website.json'));
  const websiteExtraction = testInfo.outputPath('website-extracted');
  fs.mkdirSync(websiteExtraction, { recursive: true });
  execFileSync(find7z(), ['x', websiteArchivePath, `-o${websiteExtraction}`, '-y'], { stdio: 'pipe' });
  expect(fs.existsSync(path.join(websiteExtraction, 'index.html'))).toBe(true);
  const websiteText = fs.readFileSync(path.join(websiteExtraction, 'index.html'), 'utf8');
  expect(websiteText).toContain(editedTitle);
  expect(websiteText).not.toMatch(/data-editor-|data-card-index|rhizomaybor-editor-active|contenteditable/i);
  expect(websiteText).not.toContain('EXAMPLE_DRAFT_MUST_NOT_PUBLISH_9f21');
  expect(websiteText).not.toContain('EXAMPLE_PRIVATE_MUST_NOT_PUBLISH_2d84');
});
