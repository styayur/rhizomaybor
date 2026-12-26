import demo from '../../examples/project/rhizomaybor.project.json';
import { test, expect } from '@playwright/test';

test('autosave exposes recovery after reload', async ({ page }) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('[data-testid="site-preview"]');
  await expect(frame.locator('h1').first()).toBeVisible();
  await frame.locator('h1').first().click();
  await page.getByTestId('inspector-expand').click();
  const title = `Recovered title ${Date.now()}`;
  await page.getByLabel('Title').fill(title);
  await expect(page.getByText(/autosaved/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(page.getByText(/Recovered unsaved edits/)).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(frame.locator('h1').first()).toHaveText(title);
});

test('two editors cannot silently replace a newer recovery', async ({ page, context }) => {
  const other = await context.newPage();
  for (const editor of [page, other]) {
    await editor.goto('/editor/');
    await editor.frameLocator('[data-testid="site-preview"]').locator('h1').first().click();
    await editor.getByTestId('inspector-expand').click();
  }
  await page.getByLabel('Title').fill('First revision');
  await page.getByLabel('Title').fill('Latest revision');
  await expect(page.getByText(/autosaved/)).toBeVisible();
  await other.getByLabel('Title').fill('Stale writer');
  await expect(other.getByText(/Recovery changed in another tab/)).toBeVisible();
  await other.close();
  await page.reload();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.frameLocator('[data-testid="site-preview"]').locator('h1').first()).toHaveText('Latest revision');
});

test('legacy copy survives migration and explicit discard is durable', async ({ page }) => {
  const project = { ...demo, id: 'independent', name: 'Independent garden' };
  const raw = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), baselineFingerprint: '', project });
  await page.addInitScript(value => {
    if (window.top === window) localStorage.setItem('rhizomaybor.recovery.v1', value);
  }, raw);
  await page.goto('/editor/');
  await expect(page.getByText(/Recovery copy of Independent/)).toBeVisible();
  await page.frameLocator('[data-testid="site-preview"]').locator('h1').first().click();
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Title').fill('Separate draft');
  await expect(page.getByText(/autosaved/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/2 pending/)).toBeVisible();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByText(/Recovery copy of Independent/)).toBeVisible();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByText(/Recovered unsaved/)).toHaveCount(0);
  await page.reload({ waitUntil: 'networkidle' });
  expect(await page.evaluate(() => localStorage.getItem('rhizomaybor.recovery.v1'))).toBe(raw);
  await expect(page.getByText(/Recovered unsaved/)).toHaveCount(0);
});

test('quota failure leaves the last verified recovery in place', async ({ page }) => {
  await page.goto('/editor/');
  const title = page.frameLocator('[data-testid="site-preview"]').locator('h1').first();
  await title.click();
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Title').fill('Verified draft');
  await expect(page.getByText(/autosaved/)).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await page.getByLabel('Title').fill('Uncommitted draft');
  await expect(page.getByText(/Storage full. Save a project file/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(title).toHaveText('Verified draft');
});
