// SPDX-License-Identifier: MPL-2.0
// Run with tsx after build:example. Pass a clean v0.7.0 out directory for qualification.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createStaticServer } from './serve-static.mjs';
import { fromTemplate } from '../lib/project/templates.ts';
import { createComponent, createSection } from '../lib/project/registry.ts';
import { serializeProject, importProjectJson } from '../lib/project/project-io.ts';
import { createExportPlan } from '../lib/project/export.ts';
import { sanitizeServerHtml } from '../lib/project/html-server.ts';

const [dest = '.build/ropb', baseline] = process.argv.slice(2);
fs.mkdirSync(dest, { recursive: true });
const viewport = { width: 1440, height: 900 };
const builds = baseline ? [baseline, 'out'] : ['out'];
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report = {
  benchmark: 'ROPB v2',
  sha: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  version: JSON.parse(fs.readFileSync('package.json')).version,
  environment: {
    platform: os.platform(),
    release: os.release(),
    cpu: os.cpus()[0].model,
    node: process.version,
    viewport,
  },
  builds: builds.map((dir) => digest(path.join(dir, 'editor/index.html'))),
  assets: process.env.RHIZO_ASSETS
    ? fs
        .readdirSync(process.env.RHIZO_ASSETS)
        .map((name) => ({ name, sha256: digest(path.join(process.env.RHIZO_ASSETS, name)) }))
    : [],
  samples: [],
  memory: [],
  errors: [],
  status: 'INCOMPLETE',
};
const save = () => fs.writeFileSync(path.join(dest, 'ropb-v2.json'), JSON.stringify(report, null, 2));
const sample = (metric, ms, build = builds.length - 1) => report.samples.push({ metric, ms, build });
const stats = (metric, build) => {
  const a = report.samples
    .filter((r) => r.build === build && r.metric === metric)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  const n = a.length;
  return { n, p50: (a[(n - 1) >> 1] + a[n >> 1]) / 2, p95: a[Math.ceil(0.95 * n) - 1], max: a.at(-1) };
};
const summarize = () =>
  builds.map((_, i) =>
    Object.fromEntries(
      [...new Set(report.samples.filter((r) => r.build === i).map((r) => r.metric))].map((k) => [
        k,
        stats(k, i),
      ]),
    ),
  );
const servers = builds.map((dir) => createStaticServer(dir).listen(0, '127.0.0.1'));
await Promise.all(servers.map((s) => once(s, 'listening')));
const browser = await chromium.launch();
report.environment.browser = browser.version();
const url = (i) => 'http://127.0.0.1:' + servers[i].address().port + '/editor/';
const pageFor = async () => {
  const p = await browser.newPage({ viewport });
  p.on('pageerror', (e) => report.errors.push(String(e)));
  p.setDefaultTimeout(15000);
  return p;
};
const preview = (p) => p.frameLocator('[data-testid=site-preview]');
try {
  for (let n = 0; n < (baseline ? 30 : 10); n++) {
    const order = builds.map((_, i) => i);
    for (const i of n % 2 ? order.reverse() : order) {
      const page = await pageFor();
      try {
        const frame = preview(page);
        let start = performance.now();
        await page.goto(url(i), { waitUntil: 'commit' });
        await frame.locator('h1').first().waitFor();
        sample('ready', performance.now() - start, i);
        start = performance.now();
        await frame.locator('.collection h2').first().click();
        await frame.locator('.component-collection.rhizomaybor-editor-active').first().waitFor();
        sample('selection', performance.now() - start, i);
        const width = (await page.getByTestId('site-preview').boundingBox()).width;
        (report.widths ??= []).push({ i, width });
        assert.ok(width >= 1368);
        start = performance.now();
        await page.reload({ waitUntil: 'commit' });
        await frame.locator('h1').first().waitFor();
        sample('warm', performance.now() - start, i);
      } finally {
        await page.close();
        save();
      }
    }
  }
  const page = await pageFor();
  await page.goto(url(builds.length - 1));
  const frame = preview(page);
  await frame.locator('h1').first().waitFor();
  await page.keyboard.press('?');
  await page.getByLabel('Search guide').fill('Rhizomaybor v');
  await page
    .getByText('Rhizomaybor v' + report.version, { exact: false })
    .first()
    .waitFor();
  await page.getByRole('button', { name: 'Close guide' }).click();
  await page.setViewportSize({ width: 1440, height: 2000 });
  await page.getByTestId('insert').click();
  await page.getByTestId('add-container').click();
  await frame.locator('.component-container').first().waitFor();
  for (let n = 0; n < 10; n++) {
    const title = frame.locator('h1').first();
    await title.dblclick();
    await page.keyboard.press('Control+a');
    const start = performance.now();
    await page.keyboard.insertText('Edit ' + n);
    await title.filter({ hasText: 'Edit ' + n }).waitFor();
    sample('edit', performance.now() - start);
    await page.keyboard.press('Escape');
    await frame
      .locator('h1:not([contenteditable])')
      .filter({ hasText: 'Edit ' + n })
      .waitFor();
    await page.getByTestId('inspector-expand').click();
    await page.getByLabel('Title', { exact: true }).first().waitFor();
    await page.keyboard.press('Escape');
    await frame.locator('.component-callout').first().click();
    const handle = page.getByRole('button', { name: 'Drag component' });
    await handle.hover();
    const box = await frame.locator('.component-container').first().boundingBox();
    await page.mouse.down();
    const t = performance.now();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await frame.locator('[data-place]').first().waitFor();
    sample('drag-feedback', performance.now() - t);
    await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await page
    .getByText(/autosaved/)
    .first()
    .waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await frame.locator('h1').filter({ hasText: 'Edit 9' }).waitFor();
  report.recovery = 'restored';
  await page.getByTestId('save-project').click();
  await page.setViewportSize(viewport);
  const cdp = await page.context().newCDPSession(page);
  const memory = async (size, step) => {
    await cdp.send('HeapProfiler.collectGarbage');
    report.memory.push({
      size,
      step,
      ...(await cdp.send('Runtime.getHeapUsage')),
      ...(await cdp.send('Memory.getDOMCounters')),
    });
  };
  for (const size of [100, 500, 1000]) {
    const project = fromTemplate(1);
    project.pages[0].sections = Array.from({ length: size / 20 }, (_, s) => ({
      ...createSection(),
      status: 'published',
      components: Array.from({ length: 20 }, (_, i) => {
        const h = createComponent('heading');
        h.props.title.value = 'Note ' + (s * 20 + i);
        return h;
      }),
    }));
    let start = performance.now();
    const text = serializeProject(project);
    sample('serialize-' + size, performance.now() - start);
    assert.deepEqual(JSON.parse(serializeProject(importProjectJson(text).project)), JSON.parse(text));
    start = performance.now();
    const site = await createExportPlan(project, 'website', sanitizeServerHtml);
    sample('website-' + size, performance.now() - start);
    assert.ok(
      site.files.some((f) => f.path === 'index.html' && String(f.content).includes('Note ' + (size - 1))),
    );
    start = performance.now();
    await page
      .getByTestId('project-file-input')
      .setInputFiles({ name: 'stress.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    const headings = frame.locator('.component-heading');
    await headings.nth(size - 1).waitFor({ state: 'attached' });
    assert.equal(await headings.count(), size);
    sample('import-' + size, performance.now() - start);
    await memory(size, 0);
    for (let n = 0; n < (size === 1000 ? 900 : 100); n++) {
      const index = (n * 7) % size;
      const el = headings.nth(index);
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      start = performance.now();
      await el.click();
      await frame
        .locator('.component-heading.rhizomaybor-editor-active')
        .filter({ hasText: new RegExp('Note ' + index + '$') })
        .waitFor();
      sample('click-' + size, performance.now() - start);
      if (n % 100 === 99) {
        await memory(size, n + 1);
        save();
      }
    }
    const download = page.waitForEvent('download');
    start = performance.now();
    await page.getByTestId('save-project').click();
    const file = await (await download).path();
    sample('save-' + size, performance.now() - start);
    assert.deepEqual(JSON.parse(fs.readFileSync(file)), JSON.parse(text));
  }
  await page.close();
  report.summary = summarize();
  if (baseline) {
    const [a, b] = report.summary;
    report.ratios = { selection: b.selection.p50 / a.selection.p50, ready: b.ready.p50 / a.ready.p50 };
    assert.ok(report.ratios.ready <= 1.1, 'Readiness regression');
    assert.ok(report.ratios.selection <= 1.1, 'Selection regression');
    assert.ok(report.ratios.selection <= 1, 'Selection target missed');
  }
  assert.deepEqual(report.errors, []);
  report.status = baseline ? 'PASS' : 'SELF_TEST_ONLY';
} catch (e) {
  report.status = 'FAIL';
  report.errors.push(String(e));
  throw e;
} finally {
  report.summary ??= summarize();
  save();
  await browser.close();
  servers.forEach((s) => s.close());
}
