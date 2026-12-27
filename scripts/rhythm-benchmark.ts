// SPDX-License-Identifier: MPL-2.0
// Compare the existing 16rem auto-fit grid to the equivalent 256px constraint.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { chromium } from 'playwright';
import { designCss } from '../lib/project/design';

const widths = [320, 527, 528, 736, 799, 800, 980, 1071, 1072, 1180];
const modes = ['auto-fit', 'balance', 'lead', 'alternate'];
const counts = [5, 47];
const repeats = 10;
const report = {
  platform: os.platform(), release: os.release(), cpu: os.cpus()[0].model, node: process.version, browser: '',
  source: ['lib/project/design.ts', 'lib/project/rhythm.ts', 'scripts/rhythm-benchmark.ts'].map((file) => ({
    file, sha256: createHash('sha256').update(fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')).digest('hex'),
  })),
  widths, repeats, complete: false, cases: [] as unknown[],
};

async function benchmark() {
  const fd = fs.openSync(process.argv[2] ?? 'rhythm.json', 'wx');
  const browser = await chromium.launch();
  report.browser = browser.version();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    for (const count of counts) {
      const cases = modes.map((columns) => {
        const base = { display: 'grid', gap: '16px', trackMin: '256px', columns };
        const css = designCss('journal', { base }, count);
        return { columns, css };
      });
      const items = Array.from({ length: count }, (_, i) =>
        `<article class="component"><strong>Sounding ${i + 1}</strong><p>Rain in the salt marsh. ${'Reeds and water. '.repeat(i % 4)}</p></article>`
      ).join('');
      await page.setContent(`<!doctype html><style>html{font:16px/1.4 sans-serif}.component{min-width:0}</style>
        <style id="layout"></style><main data-rz="journal">${items}</main>`);
      const stats = await page.evaluate(({ widths, cases, repeats }) => {
        const grid = document.querySelector('main')!;
        const style = document.getElementById('layout')!;
        const data = cases.map(({ columns, css }) => ({
          columns, cssBytes: css.length, samplesMs: [] as number[],
          geometry: [] as { width: number; rows: number; unfilled: number; overflow: number; narrowest: number }[],
        }));
        for (let round = 0; round < repeats; round++) {
          for (let m = 0; m < cases.length; m++) {
            const index = (m + round) % cases.length;
            const state = data[index];
            style.textContent = cases[index].css;
            grid.style.width = '1200px';
            void grid.offsetHeight;
            for (const width of widths) {
              const start = performance.now();
              grid.style.width = width + 'px';
              void grid.offsetHeight;
              state.samplesMs.push(Number((performance.now() - start).toFixed(3)));
              if (round) continue;
              const edge = grid.getBoundingClientRect().right;
              const ends = new Map<number, number>();
              const boxes = Array.from(grid.children, (el) => el.getBoundingClientRect());
              for (const box of boxes) ends.set(box.top, box.right);
              state.geometry.push({
                width, rows: ends.size, unfilled: [...ends.values()].filter((x) => edge - x > 1).length,
                overflow: grid.scrollWidth - grid.clientWidth, narrowest: Math.min(...boxes.map((box) => box.width)),
              });
            }
          }
        }
        return data;
      }, { widths, cases, repeats });
      for (const sample of stats) {
        const times = [...sample.samplesMs].sort((a, b) => a - b);
        const percentile = (p: number) => times[Math.ceil(p * times.length) - 1];
        const summary = {
          count, mode: sample.columns, unfilled: sample.geometry.reduce((sum, g) => sum + g.unfilled, 0),
          cssBytes: sample.cssBytes, p50: percentile(.5), p95: percentile(.95), p99: percentile(.99), max: times.at(-1),
        };
        report.cases.push({ ...summary, geometry: sample.geometry, samplesMs: sample.samplesMs });
        console.log(JSON.stringify(summary));
      }
      for (const sample of stats) {
        assert.equal(sample.samplesMs.length, widths.length * repeats);
        for (const g of sample.geometry) {
          assert.equal(g.overflow, 0);
          assert(g.narrowest >= 255.9);
          if (sample.columns !== 'auto-fit') assert.equal(g.unfilled, 0);
        }
      }
    }
    report.complete = true;
  } finally {
    fs.writeFileSync(fd, JSON.stringify(report, null, 2) + '\n');
    fs.closeSync(fd);
    await browser.close();
  }
}
benchmark().catch((error) => { console.error(error); process.exitCode = 1; });
