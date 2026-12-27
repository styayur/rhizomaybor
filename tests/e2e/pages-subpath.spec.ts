import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { checkEditorImages } from './image-checks';

async function waitForServer(url: string) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try { const response = await fetch(url); if (response.ok) return; } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Server did not start: ${url}`);
}

test('GitHub Pages subpath build loads the garden and visual editor', async ({ browser }, testInfo) => {
  const root = path.resolve('out-pages');
  expect(fs.existsSync(path.join(root, 'editor', 'index.html'))).toBe(true);
  const server = spawn(process.execPath, ['scripts/serve-static.mjs', root, '4175', '/rhizomaybor'], { stdio: 'ignore' });
  const page = await browser.newPage();
  try {
    await waitForServer('http://127.0.0.1:4175/rhizomaybor/editor/');
    await page.goto('http://127.0.0.1:4175/rhizomaybor/');
    await expect(page.locator('body')).toContainText('Alex Example');
    await expect(page.locator('a[href="/writing/"]')).toHaveCount(0);

    const prefetches: string[] = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/rhizomaybor/feed.xml/') ||
          (path === '/rhizomaybor/feed.xml' && request.headers()['next-router-prefetch'])) {
        prefetches.push(request.url());
      }
    });
    const rss = page.getByRole('link', { name: 'RSS', exact: true });
    await expect(rss).toHaveAttribute('href', '/rhizomaybor/feed.xml');
    await rss.hover();
    await page.waitForLoadState('networkidle');
    await page.goto('http://127.0.0.1:4175/rhizomaybor/writing/building-a-garden/');
    const leaf = page.getByRole('img', { name: 'A simple leaf illustration' });
    await expect(leaf).toHaveAttribute('src', '/rhizomaybor/garden-assets/leaf.svg');
    await expect.poll(() => leaf.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.reload();
    await rss.hover();
    await page.waitForLoadState('networkidle');
    expect(prefetches).toEqual([]);
    const feed = await page.request.get(new URL('/rhizomaybor/feed.xml', page.url()).href);
    expect(feed.ok()).toBe(true);
    expect(await feed.text()).toContain('<rss ');
    await expect.poll(() => leaf.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    await page.goto('http://127.0.0.1:4175/rhizomaybor/editor/');
    await expect(page.getByTestId('open-export')).toBeVisible();
    await expect(page.getByTestId('site-preview')).toBeVisible();
    for (const weight of [400, 600]) {
      const font = page.locator('link[rel="preload"][as="font"][href*="inter-latin-' + weight + '-normal"]');
      await expect(font).toHaveCount(1);
      const href = await font.getAttribute('href');
      expect(href).toMatch(/^\/rhizomaybor\/_next\/static\/media\/.+\.woff2$/);
      expect((await page.request.get(new URL(href!, page.url()).href)).ok()).toBe(true);
    }
    const scriptSources = await page.locator('script[src]').evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).getAttribute('src') ?? ''));
    expect(scriptSources.length).toBeGreaterThan(0);
    expect(scriptSources.every((source) => source.startsWith('/rhizomaybor/'))).toBe(true);
    await checkEditorImages(page, '/rhizomaybor', new URL(page.url()).origin);
    await page.screenshot({ path: testInfo.outputPath('pages-editor.png'), fullPage: true });
  } finally {
    await page.close();
    server.kill();
  }
});
