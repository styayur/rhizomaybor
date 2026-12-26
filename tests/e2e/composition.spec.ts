import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test('save a composition, insert a linked and local copy, transfer the template and detach safely', async ({
  page,
}) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('iframe');
  const open = async (name: string) => {
    await page.getByTestId('project-menu').click();
    await page.getByRole('menuitem', { name, exact: true }).click();
  };
  const library = () => open('Fragment library');
  const dialog = page.getByRole('dialog', { name: 'Fragment library' });
  await frame.locator('.component-callout').first().click();
  await library();
  await dialog.getByLabel('Fragment name').fill('Field notes');
  await dialog.getByLabel('Fragment category').fill('冬季');
  await dialog.getByRole('button', { name: /Save selection/ }).click();
  await dialog.getByLabel('Search fragments').fill('冬季');
  await expect(dialog.getByRole('heading', { name: 'Field notes' })).toBeVisible();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export fragment' }).click();
  const file = await (await pending).path();
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).category).toBe('冬季');
  await dialog.getByRole('button', { name: 'Insert linked' }).click();
  await expect(frame.locator('.component-callout')).toHaveCount(2);
  await library();
  await dialog.getByRole('button', { name: 'Insert copy' }).click();
  await expect(frame.locator('.component-callout')).toHaveCount(3);
  await library();
  page.once('dialog', (d) => d.accept());
  await dialog.getByRole('button', { name: 'Delete source' }).click();
  await expect(dialog.getByRole('heading', { name: 'Field notes' })).toHaveCount(0);
  await dialog.getByTestId('fragment-file').setInputFiles(file);
  await expect(dialog.getByRole('heading', { name: 'Field notes' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(frame.locator('.component-callout')).toHaveCount(3);
  for (const format of ['Markdown', 'HTML']) {
    const receipt = page.waitForEvent('download');
    page.once('dialog', (d) => d.accept());
    await open('Export page ' + format);
    const download = await receipt;
    expect(download.suggestedFilename()).toMatch(format === 'Markdown' ? /\.md$/ : /\.html$/);
    const text = fs.readFileSync(await download.path(), 'utf8');
    expect(text).toContain('A digital garden that stays yours');
    expect(text).not.toMatch(/data-editor-|<script/);
    page.once('dialog', (d) => d.accept());
    const before = await frame.locator('.component-richText').count();
    await page
      .getByTestId('project-file-input')
      .setInputFiles({
        name: download.suggestedFilename(),
        mimeType: 'text/plain',
        buffer: Buffer.from(text),
      });
    await expect(frame.locator('.component-richText')).toHaveCount(before + 1);
    await page.keyboard.press('Control+z');
    await expect(frame.locator('.component-richText')).toHaveCount(before);
  }
});

test('copy a subtree and undo batch deletion', async ({ page }) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('iframe');
  const notes = frame.locator('.component-callout');
  await notes.first().click();
  await page.keyboard.press('Control+g');
  const groups = frame.locator('.component-container');
  await expect(groups).toHaveCount(1);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(groups).toHaveCount(2);
  await expect(groups.locator('.component-callout')).toHaveCount(2);
  await notes.first().click();
  await notes.last().click({ modifiers: ['Shift'] });
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Delete 2 components' }).click();
  await expect(notes).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(notes).toHaveCount(2);
});
