// SPDX-License-Identifier: MPL-2.0
// Diagnostic only. The release gate is still scripts/assurance.mjs.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createStaticServer } from './serve-static.mjs';

const [dest, before, after, rounds = '20', edits = '8'] = process.argv.slice(2);
if (!dest || !before || !after || [rounds, edits].some(n => !Number.isSafeInteger(+n) || +n < 1)) {
  throw Error('Usage: node scripts/fluidity.mjs NEW.json BASELINE_OUT CANDIDATE_OUT [pairs] [edits]');
}
const dirs = [before, after];
const viewport = { width: 1440, height: 900 };
const report = {
  start: new Date().toISOString(),
  os: [os.platform(), os.release(), os.cpus()[0].model],
  node: process.version,
  viewport,
  digest: dirs.map((dir) =>
    createHash('sha256').update(fs.readFileSync(path.join(dir, 'editor/index.html'))).digest('hex'),
  ),
  samples: [],
  errors: [],
  complete: false,
};
fs.writeFileSync(dest, JSON.stringify(report), { flag: 'wx' });
const save = () => fs.writeFileSync(dest, JSON.stringify(report, null, 2));
const browser = await chromium.launch();
report.chromium = browser.version();
const servers = dirs.map((dir) => createStaticServer(dir).listen(0, '127.0.0.1'));
await Promise.all(servers.map((s) => once(s, 'listening')));

async function measure(pair, build) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => report.errors.push({ pair, build, message: e.message }));
  const row = { pair, build };
  report.samples.push(row);
  try {
    const frame = page.frameLocator('[data-testid=site-preview]');
    const t = performance.now();
    await page.goto('http://127.0.0.1:' + servers[build].address().port + '/editor/', { waitUntil: 'commit' });
    await frame.locator('h1').first().waitFor();
    row.ready = performance.now() - t;
    // Observe from the parent. No scripts run inside the sandbox.
    await page.evaluate(() => {
      const d = document.querySelector('[data-testid=site-preview]').contentDocument;
      const block = d.querySelector('.component-collection');
      const start = performance.now();
      const timing = window.fluidity = {};
      const once = { capture: true, once: true };
      d.addEventListener('pointerdown', () => timing.pointer = performance.now() - start, once);
      d.addEventListener('click', () => {
        timing.click = performance.now() - start;
        const observer = new MutationObserver(() => {
          if (!block.classList.contains('rhizomaybor-editor-active')) return;
          observer.disconnect();
          timing.outline = performance.now() - start - timing.click;
          requestAnimationFrame(() => timing.frame = performance.now() - start - timing.click);
        });
        observer.observe(block, { attributes: true, attributeFilter: ['class'] });
      }, once);
    });
    const click = performance.now();
    await frame.locator('.collection h2').first().click();
    await frame.locator('.component-collection.rhizomaybor-editor-active').first().waitFor();
    row.selection = performance.now() - click;
    await page.waitForFunction(() => window.fluidity.frame != null);
    Object.assign(row, await page.evaluate(() => window.fluidity));
    if (pair % 4 === 0) {
      const cdp = await page.context().newCDPSession(page);
      const heap = async () => {
        await cdp.send('HeapProfiler.collectGarbage');
        return (await cdp.send('Runtime.getHeapUsage')).usedSize;
      };
      row.heapBefore = await heap();
      const handle = page.getByRole('button', { name: 'Resize width' });
      const block = frame.locator('.component-collection.rhizomaybor-editor-active').first();
      row.resize = [];
      row.loads = 0;
      page.on('framenavigated', (child) => {
        if (child.url() === 'about:srcdoc') row.loads++;
      });
      for (let i = 0; i < +edits; i++) {
        await handle.waitFor();
        const width = (await block.boundingBox()).width;
        const left = i % 16 < 8;
        const now = performance.now();
        await handle.press(left ? 'ArrowLeft' : 'ArrowRight');
        await page.waitForFunction(({ width, left }) => {
          const d = document.querySelector('[data-testid=site-preview]').contentDocument;
          const el = d.querySelector('.component-collection.rhizomaybor-editor-active');
          return el && (el.getBoundingClientRect().width - width) * (left ? -1 : 1) > 1;
        }, { width, left });
        row.resize.push(performance.now() - now);
        if ((i + 1) % 40 === 0) {
          (row.retention ??= []).push({
            edits: i + 1,
            heap: await heap(),
            ...(await cdp.send('Memory.getDOMCounters')),
          });
        }
      }
      row.heapAfter = await heap();
      await cdp.detach();
    }
  } finally {
    await page.close();
    save();
  }
}
try {
  for (let pair = 0; pair < +rounds; pair++) {
    for (const build of pair % 2 ? [1, 0] : [0, 1]) await measure(pair, build);
  }
  report.complete = true;
  for (const build of [0, 1]) {
    const rows = report.samples.filter((r) => r.build === build);
    for (const metric of ['ready', 'selection', 'pointer', 'click', 'outline', 'frame', 'resize', 'loads', 'heapBefore', 'heapAfter']) {
      const a = rows.flatMap((r) => r[metric] ?? []).sort((a, b) => a - b);
      const percentiles = [0.5, 0.95, 0.99].map((p) => +a[Math.ceil(a.length * p) - 1].toFixed(2));
      console.log(build, metric, a.length, ...percentiles);
    }
  }
  if (report.errors.length) process.exitCode = 1;
} catch (error) {
  report.errors.push({ message: error.message });
  throw error;
} finally {
  save();
  await browser.close();
  for (const server of servers) server.close();
}
