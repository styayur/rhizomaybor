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
    await page.getByTestId('project-file-input').setInputFiles({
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

test('deferred prose import preserves a later edit and closing the library cancels pending reads', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      if (this.name.startsWith('queued'))
        await new Promise<void>((resolve) => {
          document.documentElement.dataset.reading = this.name;
          window.addEventListener('release-read', () => resolve(), { once: true });
        });
      return read.call(this);
    };
  });
  await page.goto('/editor/');
  const input = page.getByTestId('project-file-input');
  const release = () => page.evaluate(() => window.dispatchEvent(new Event('release-read')));
  const save = async () => {
    const receipt = page.waitForEvent('download');
    await page.getByTestId('save-project').click();
    return JSON.parse(fs.readFileSync(await (await receipt).path(), 'utf8'));
  };
  const prose = page.frameLocator('iframe').locator('.component-richText');
  await page.frameLocator('iframe').locator('h1').first().waitFor();
  const before = await prose.count();
  await input.setInputFiles({
    name: 'queued.md',
    mimeType: 'text/plain',
    buffer: Buffer.from('Late arrival'),
  });
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'queued.md');
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Page title').fill('Keep this title');
  page.once('dialog', (d) => d.accept());
  await release();
  await expect(prose).toHaveCount(before + 1);
  const next = await save();
  expect(next.pages[0].title).toBe('Keep this title');
  await page.keyboard.press('Escape');
  await page.getByTestId('project-menu').click();
  await page.getByRole('menuitem', { name: 'Fragment library' }).click();
  await page
    .getByTestId('fragment-file')
    .setInputFiles({
      name: 'queued.json',
      mimeType: 'application/json',
      buffer: fs.readFileSync('examples/field-journal.fragment.json'),
    });
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'queued.json');
  await page.keyboard.press('Escape');
  next.name = 'Other Garden';
  next.id = 'project-other';
  await input.setInputFiles({
    name: 'other.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(next)),
  });
  await expect(page.getByTestId('project-menu')).toContainText(next.name);
  await release();
  expect(await save()).toEqual(next);
});

test('a template clipboard cannot cross an undo into another project', async ({ page }) => {
  await page.goto('/editor/');
  const frame = page.frameLocator('iframe');
  await frame.locator('h1').first().waitFor();
  await page.getByTestId('project-menu').click();
  await page.getByRole('menuitem', { name: 'New from template' }).click();
  await page.getByRole('button', { name: /Documentation/ }).click();
  await frame.locator('math').first().waitFor();
  await frame.locator('.component-richText').first().click();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+z');
  const callout = frame.locator('.component-callout').first();
  await callout.click();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menuitem', { name: 'Group selection' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Paste after' })).toHaveCount(0);
});
