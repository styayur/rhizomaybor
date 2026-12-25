// Editor visual acceptance capture. Usage:
//   node scripts/capture-editor.mjs <outDir> [siteRootDir=out] [device=desktop] [url=http://127.0.0.1:<port>/editor/]
// device: desktop (1440x900 full scene set) | large (1920x1080) | small (1024x768) | tablet (768x1024) | phone (390x844)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createStaticServer } from './serve-static.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  large: { width: 1920, height: 1080 },
  small: { width: 1024, height: 768 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};

const [outDir = 'docs/assets/lucidity', siteRoot = 'out', device = 'desktop'] = process.argv.slice(2);
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const server = createStaticServer(siteRoot);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORTS[device], acceptDownloads: true });
const page = await context.newPage();
const shot = async (name) => page.screenshot({ path: path.join(outDir, `${device}-${name}.png`) });

const openEditor = async () => {
  await page.goto(`${base}/editor/`, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="site-preview"]', { timeout: 30_000 });
  await page.waitForTimeout(1200);
};

await openEditor();
await shot('01-workspace');

// Left navigation collapse round-trip (skipped on builds without the control).
const collapse = page.getByTestId('left-collapse');
if (await collapse.count()) {
  await collapse.click();
  await page.waitForTimeout(500);
  await shot('02-left-collapsed');
  await page.getByTestId('left-expand').click();
  await page.waitForTimeout(400);
} else {
  await shot('02-left-collapsed-skipped-baseline');
}

// Selection-driven inspector: click a section, then a component inside the preview frame.
const frame = page.frameLocator('[data-testid="site-preview"]');
const section = frame.locator('[data-editor-kind="section"]').first();
if (await section.count()) {
  await section.click();
  await page.waitForTimeout(300);
  const component = frame.locator('[data-editor-kind="component"]').first();
  if (await component.count()) await component.click();
  await page.waitForTimeout(400);
  await shot('03-selection-inspector');
}

// Muya visual editor + source mode via the linked markdown content document.
await page.getByTestId('left-content-tab').click();
await page.waitForTimeout(300);
const document0 = page.getByTestId('document-doc-post-building-a-garden');
if (await document0.count()) {
  await document0.click();
  await page.waitForTimeout(2500); // Muya boot
  await shot('04-muya-visual');
  await page.getByTestId('content-mode-source').click();
  await page.waitForTimeout(400);
  await shot('05-source-mode');
  await page.getByTestId('content-mode-preview').click().catch(() => {});
  await page.waitForTimeout(400);
  await shot('06-content-preview');
  await page.keyboard.press('Escape');
  await page.getByTestId('content-mode-visual').click().catch(() => {});
  await page.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => {});
  await page.waitForTimeout(400);
}

// Responsive device preview switch (floating toolbar or header segmented control).
const mobileButton = page.getByTestId('device-mobile');
if (await mobileButton.count()) {
  await mobileButton.click();
  await page.waitForTimeout(600);
  await shot('07-device-mobile');
  await page.getByTestId('device-desktop').click();
  await page.waitForTimeout(400);
}

// Export dialog.
await page.getByTestId('open-export').click();
await page.waitForTimeout(600);
await shot('08-export-dialog');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// Dirty state + autosave text (type into a page title field through the inspector).
await page.getByTestId('left-pages-tab').click();
await page.getByTestId('page-page-home').click();
await page.waitForTimeout(300);
const sectionAgain = frame.locator('[data-editor-kind="section"]').first();
if (await sectionAgain.count()) await sectionAgain.click();
await page.waitForTimeout(300);
await page.getByTestId('inspector-content').click().catch(() => {});
const pageTitle = page.locator('aside input').first();
if (await pageTitle.count()) {
  await pageTitle.fill('Lucidity capture page');
  await page.waitForTimeout(1400); // recovery autosave window
  await shot('09-unsaved-autosave');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
}

await browser.close();
const browser2 = await chromium.launch();

const tail = async (name, run) => {
  try { await run(); } catch (error) { console.warn(`scene ${name} failed: ${error.message.split('\n')[0]}`); }
};

// Recovery banner: seed the legacy localStorage key with a pending copy, then reopen (migration surfaces it).
await tail('recovery', async () => {
  const demo = JSON.parse(fs.readFileSync(path.join(siteRoot, '..', 'examples/project/rhizomaybor.project.json'), 'utf8'));
  demo.name = 'Lucidity seeded copy'; // fingerprint must differ from the shipped demo for the banner to surface
  const record = { version: 1, savedAt: new Date().toISOString(), baselineFingerprint: 'capture-seed', project: demo };
  const ctx = await browser2.newContext({ viewport: VIEWPORTS[device] });
  const pg = await ctx.newPage();
  await pg.addInitScript((payload) => localStorage.setItem('rhizomaybor.recovery.v1', JSON.stringify(payload)), record);
  await pg.goto(`${base}/editor/`, { waitUntil: 'load' });
  await pg.waitForSelector('[data-testid="site-preview"]', { timeout: 30_000 });
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: path.join(outDir, `${device}-09b-recovery-banner.png`) });
  await ctx.close();
});

// Narrow workspace layouts (fresh contexts per viewport).
for (const narrow of ['small', 'tablet', 'phone']) {
  if (narrow === device) continue;
  await tail(narrow, async () => {
    const ctx = await browser2.newContext({ viewport: VIEWPORTS[narrow] });
    const pg = await ctx.newPage();
    await pg.goto(`${base}/editor/`, { waitUntil: 'load' });
    await pg.waitForSelector('[data-testid="site-preview"]', { timeout: 30_000 });
    await pg.waitForTimeout(1200);
    await pg.screenshot({ path: path.join(outDir, `${narrow}-workspace.png`) });
    await ctx.close();
  });
}

// Editor theme toggle + info popover, when present.
await tail('theme-info', async () => {
  const ctx = await browser2.newContext({ viewport: VIEWPORTS[device] });
  const pg = await ctx.newPage();
  await pg.goto(`${base}/editor/`, { waitUntil: 'load' });
  await pg.waitForSelector('[data-testid="site-preview"]', { timeout: 30_000 });
  await pg.waitForTimeout(1000);
  const info = pg.getByTestId('editor-info');
  if (await info.count()) {
    await info.click();
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: path.join(outDir, `${device}-11-info-panel.png`) });
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
  }
  const themeButton = pg.getByTestId('editor-theme');
  if (await themeButton.count()) {
    await themeButton.click();
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(outDir, `${device}-10-dark-theme.png`) });
  } else {
    await pg.screenshot({ path: path.join(outDir, `${device}-10-dark-is-default.png`) });
  }
  await ctx.close();
});

await browser2.close();
server.close();
console.log(`captured -> ${outDir}`);
