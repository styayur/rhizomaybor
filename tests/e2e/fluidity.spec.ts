import { expect, test } from '@playwright/test';

test('an immediate canvas shortcut operates on the newly selected block', async ({ page }) => {
  await page.goto('/editor/');
  await page.frameLocator('[data-testid=site-preview]').locator('h1').first().waitFor();
  await page.getByTestId('site-preview').evaluate(el => {
    const doc = (el as HTMLIFrameElement).contentDocument!;
    doc.querySelector('h1')!.click();
    doc.dispatchEvent(new KeyboardEvent('keydown', { key: ']', bubbles: true }));
  });
  await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
});

test('extending a selection leaves existing outlines alone', async ({ page }) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('[data-testid=site-preview]');
  await frame.locator('h1').first().click();
  const hero = frame.locator('.component-hero.rhizomaybor-editor-active').first();
  await hero.waitFor();
  const changes = await page.getByTestId('site-preview').evaluateHandle(el => {
    const doc = (el as HTMLIFrameElement).contentDocument!;
    let count = 0;
    const observer = new MutationObserver(records => count += records.length);
    observer.observe(doc.querySelector('.component-hero')!, { attributeFilter: ['class'] });
    return () => { observer.disconnect(); return count; };
  });
  await frame.locator('.collection h2').first().click({ modifiers: ['Shift'] });
  await expect(frame.locator('.rhizomaybor-editor-active')).toHaveCount(2);
  await expect(hero).toBeVisible();
  expect(await changes.evaluate(stop => stop())).toBe(0);
  await changes.dispose();
});

test('successive width adjustments keep the selected preview node, history and keyboard focus', async ({ page }) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('[data-testid=site-preview]');
  const active = frame.locator('.component-collection.rhizomaybor-editor-active').first();
  await frame.locator('.collection h2').first().click();
  const handle = page.getByRole('button', { name: 'Resize width' });
  const original = (await active.boundingBox())!.width;
  // The first style creates a data-rz attribute, so that edit also changes HTML.
  await handle.press('ArrowLeft');
  await expect.poll(async () => (await active.boundingBox())!.width).toBeLessThan(original - 1);
  const once = (await active.boundingBox())!.width;
  const node = await active.elementHandle();
  await handle.press('ArrowLeft');
  await expect.poll(async () => (await active.boundingBox())!.width).toBeLessThan(once - 1);
  await expect(handle).toBeFocused();
  await expect(page.getByRole('button', { name: 'Drag component' })).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await active.boundingBox())!.width).toBeCloseTo(once, 0);
  expect(await node!.evaluate(el => el.isConnected && el.classList.contains('rhizomaybor-editor-active'))).toBe(true);
  await frame.locator('h1').first().click();
  await expect(active).toHaveCount(0);
  await expect(frame.locator('.component-hero.rhizomaybor-editor-active')).toHaveCount(1);
});
