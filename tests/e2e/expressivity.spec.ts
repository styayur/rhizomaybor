import { expect, test, type Page } from '@playwright/test';

const frame = (page: Page) => page.frameLocator('[data-testid=site-preview]');
const menu = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true });
const open = async (page: Page) => {
  await page.goto('/editor/');
  await expect(frame(page).locator('h1')).toBeVisible();
};
const insert = async (page: Page, type: string) => {
  await page.getByTestId('insert').click();
  await page.getByTestId('add-' + type).click();
};
test('G02 G03 native drag, insertion mark, cancellation and keyboard reparent', async ({ page }) => {
  await open(page);
  const f = frame(page);
  const section = f.locator('main > .section').first();
  await insert(page, 'container');
  const container = section.locator('.component-container');
  const note = f.locator('.component-callout');
  await expect(container).toBeVisible();
  const id = await note.getAttribute('data-editor-id');
  await note.scrollIntoViewIfNeeded();
  await container.scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 1440, height: 2000 });
  await note.click();
  const rect = (await container.boundingBox())!;
  await page.getByRole('button', { name: 'Drag component' }).hover();
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 8 });
  await expect(container).toHaveAttribute('data-place', 'inside');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(container.locator('.component-callout')).toHaveCount(0);
  const from = (await note.boundingBox())!;
  // Playwright's injected drag interceptor cannot run in a scriptless iframe.
  // Drive Chromium's real mouse input without granting the frame script privileges.
  const cdp = await page.context().newCDPSession(page);
  const mouse = (
    type: 'mouseMoved' | 'mousePressed' | 'mouseReleased',
    x: number,
    y: number,
    buttons: number,
  ) => cdp.send('Input.dispatchMouseEvent', { type, x, y, buttons, button: 'left', clickCount: 1 });
  await mouse('mouseMoved', from.x + 24, from.y + 10, 0);
  await mouse('mousePressed', from.x + 24, from.y + 10, 1);
  await mouse('mouseMoved', from.x + 24, from.y - 5, 1);
  await mouse('mouseMoved', rect.x + 100, rect.y + 13, 1);
  await mouse('mouseMoved', rect.x + 100, rect.y + 22, 1);
  await expect(container).toHaveAttribute('data-place', 'inside');
  await mouse('mouseReleased', rect.x + 100, rect.y + 22, 0);
  await cdp.detach();
  await expect(container.locator('.component-callout')).toHaveAttribute('data-editor-id', id!);
  await note.click();
  await page.keyboard.press('Alt+m');
  await page.getByLabel('Move into').selectOption('section-home-note');
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(section.locator('.component-callout')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(container.locator('.component-callout')).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(container.locator('.component-callout')).toHaveCount(0);
});
test('G04 G05 G06 G08 size handle, snapping, breakpoint cascade and reset', async ({ page }) => {
  await open(page);
  await insert(page, 'container');
  const group = frame(page).locator('.component-container');
  await group.scrollIntoViewIfNeeded();
  const handle = page.getByRole('button', { name: 'Resize width' });
  const width = (await group.boundingBox())!.width;
  await handle.hover();
  const rect = (await handle.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 - width / 2, rect.y + rect.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.round(((await group.boundingBox())!.width / width) * 100)).toBe(50);
  await page.getByTestId('inspector-expand').click();
  await page.getByTestId('inspector-layout').click();
  const panel = page.getByRole('complementary', { name: 'Properties' });
  await panel.getByLabel('Display', { exact: true }).selectOption('grid');
  await panel.getByLabel('Columns', { exact: true }).fill('3');
  await panel.getByLabel('Columns', { exact: true }).press('Enter');
  await panel.getByRole('button', { name: /^mobile$/i }).click();
  await panel.getByLabel('Columns', { exact: true }).fill('1');
  await panel.getByLabel('Columns', { exact: true }).press('Enter');
  await page.getByTestId('device-mobile').click();
  await expect(group).toHaveCSS('display', 'grid');
  const columns = () => group.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  await expect.poll(columns).toBe(1);
  await panel.getByLabel('Reset columns').click();
  await expect.poll(columns).toBe(3);
  await expect(group).toHaveCSS('gap', '16px');
});
test('G07 G09 G10 multi-edit, group, shared field, insertion, detach and ungroup', async ({ page }) => {
  await open(page);
  const f = frame(page);
  await insert(page, 'heading');
  await insert(page, 'note');
  const heading = f.locator('.component-heading');
  await heading.click({ modifiers: ['Shift'] });
  await expect(f.locator('.rhizomaybor-editor-active')).toHaveCount(2);
  await heading.click({ button: 'right' });
  await menu(page, 'Layout & style').click();
  await page.getByLabel('Gap', { exact: true }).fill('22px');
  await page.getByLabel('Gap', { exact: true }).press('Enter');
  await expect(f.locator('.component-note')).toHaveCSS('gap', '22px');
  await expect(heading).toHaveCSS('gap', '22px');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+g');
  const group = f.locator('.component-container');
  await expect(group.locator('.component')).toHaveCount(2);
  await page.getByTestId('inspector-expand').click();
  page.once('dialog', (dialog) => dialog.accept('Reusable pair'));
  await page.getByRole('button', { name: 'Save as shared' }).click();
  await expect(page.getByText('Shared · Reusable pair')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('insert').click();
  await page.getByText('Reusable pair', { exact: true }).click();
  await expect(group).toHaveCount(2);
  await page.getByTestId('inspector-expand').click();
  await page.getByText('Edit shared fields').click();
  const title = page.getByRole('textbox', { name: 'Heading · Heading', exact: true });
  await title.fill('A living pair');
  await title.press('Tab');
  await expect(f.getByText('A living pair')).toHaveCount(2);
  await page.getByRole('button', { name: 'Detach', exact: true }).click();
  await page.keyboard.press('Escape');
  // No wait between commands: Detach replaces the preview document.
  await page.keyboard.press('Control+Shift+g');
  await expect(page.getByRole('main', { name: 'Editor canvas' })).toBeFocused();
  await expect(group).toHaveCount(1);
  await expect(f.getByText('A living pair')).toHaveCount(2);
});
test('G19 G20 original documentation template and math render in a scriptless preview', async ({ page }) => {
  await open(page);
  await page.getByTestId('project-menu').click();
  await menu(page, 'New from template').click();
  await page.getByRole('button', { name: /Documentation/ }).click();
  await expect(frame(page).locator('math').first()).toBeVisible();
  await expect(page.getByTestId('site-preview')).toHaveAttribute('sandbox', 'allow-same-origin');
});
test.describe('touch alternatives', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('G02 G27 move by touch without a drag', async ({ page }) => {
    await open(page);
    await insert(page, 'heading');
    await page.getByRole('button', { name: 'More actions' }).tap();
    await menu(page, 'Move to…').tap();
    await page.getByLabel('Move into').selectOption('section-home-note');
    await page.getByRole('button', { name: 'Move', exact: true }).tap();
    await expect(frame(page).locator('[data-editor-id="section-home-note"] .component-heading')).toHaveCount(1);
  });
});
