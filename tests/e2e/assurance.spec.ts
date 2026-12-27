import demo from '../../examples/project/rhizomaybor.project.json';
import { test, expect } from '@playwright/test';

test('preview handles input in the first frame with rendered content', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('load', event => {
      const frame = event.target;
      if (!(frame instanceof HTMLIFrameElement) || frame.dataset.testid !== 'site-preview') return;
      const doc = frame.contentDocument;
      if (doc?.URL !== 'about:srcdoc') return;
      // A locator click waits for stability and would miss this race.
      requestAnimationFrame(() => doc.querySelector('h1')?.click());
    }, true);
  });
  await page.goto('/editor/');
  const preview = page.frameLocator('[data-testid=site-preview]');
  await expect(preview.locator('.component-hero.rhizomaybor-editor-active h1')).toBeVisible();
  await expect(page.getByTestId('save-project')).toHaveText('Saved');
});

test('canvas controls leave the entire preview reachable', async ({ page }) => {
  await page.goto('/editor/');
  const preview = page.getByTestId('site-preview');
  const dock = page.locator('.ed-dock');
  await page.frameLocator('[data-testid=site-preview]').locator('h1').first().waitFor();
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect(dock).toBeInViewport({ ratio: 1 });
    const box = (await preview.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await dock.boundingBox())!.y);
    expect(await preview.evaluate(frame => {
      const rect = frame.getBoundingClientRect();
      return document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 20) === frame;
    })).toBe(true);
  }
  await page.getByTestId('device-mobile').click();
  await expect(page.getByTestId('preview-shell')).toHaveAttribute('data-device', 'mobile');
});

test('selection handles track the active block without creating edits', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/editor/');
  const frame = page.frameLocator('[data-testid=site-preview]');
  const drag = page.getByRole('button', { name: 'Drag component' });
  await frame.locator('h1').first().waitFor();
  await expect(drag).toBeHidden();
  const checkPosition = async () => {
    await expect(drag).toBeVisible();
    await expect.poll(async () => {
      const block = await frame.locator('.rhizomaybor-editor-active').boundingBox();
      const handle = await drag.boundingBox();
      if (!block || !handle) return Infinity;
      const y = Math.max(52, Math.min(790, block.y + block.height / 2 - 30));
      return Math.abs(handle.y - y);
    }).toBeLessThan(2);
  };
  await frame.locator('h1').first().click();
  await checkPosition();
  await frame.locator('.collection h2').first().click();
  await checkPosition();
  await frame.locator('.collection h2').first().evaluate(el => el.scrollIntoView({ block: 'start' }));
  await checkPosition();
  await frame.locator('nav .brand').first().click();
  await expect(drag).toBeHidden();
  await expect(page.getByRole('button', { name: 'Resize width' })).toBeHidden();
  await frame.locator('h1').first().click();
  await checkPosition();
  await expect(page.getByTestId('save-project')).toHaveText('Saved');
  await expect(page.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeDisabled();
});

test('invalid titles cannot rotate a good desktop save or its backup', async ({ page }) => {
  const writes: string[] = [];
  await page.exposeFunction('captureWrite', (text: string) => {
    writes.push(text);
  });
  await page.addInitScript(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        async invoke(command: string, args: { projectJson: string }) {
          if (command === 'plugin:dialog|open') return 'C:/fictional';
          if (command !== 'save_project') throw new Error('Unexpected IPC: ' + command);
          await (window as unknown as { captureWrite(text: string): Promise<void> }).captureWrite(
            args.projectJson,
          );
          return 'C:/fictional/.rhizomaybor/project.json';
        },
      },
    });
  });
  await page.goto('/editor/');
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Page title').fill('');
  for (const action of ['Save', 'Save to another folder', 'Build', 'Ctrl+S']) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (action === 'Ctrl+S') await page.keyboard.press('Control+s');
      else {
        await page.getByTestId('project-menu').click();
        await page.getByRole('menuitem', { name: action, exact: true }).click();
      }
      await expect(page.locator('.editor-scope').getByRole('alert')).toContainText('pages.0.title');
      await expect(page.getByTestId('save-project')).toContainText('Unsaved');
      await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
      expect(writes).toEqual([]);
    }
  }
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Page title').fill('Restored title');
  await page.getByTestId('save-project').click();
  await expect(page.getByText(/Saved project to/)).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0]).pages[0].title).toBe('Restored title');
});

test('content dialog contains keyboard focus and Escape restores a usable target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/editor/');
  await page.getByTestId('left-expand').click();
  await page.getByTestId('left-content-tab').click();
  await page.getByTestId('document-doc-post-building-a-garden').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.getByTestId('content-mode-source').click();
  await dialog.locator('button').first().focus();
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
});

test('cancelling a same-ID import keeps the committed recovery copy', async ({ page }) => {
  await page.goto('/editor/');
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Page title').fill('Protected notes');
  await expect(page.getByTestId('save-project')).toContainText('autosaved');
  const prompt = page.waitForEvent('dialog');
  const selected = page.getByTestId('project-file-input').setInputFiles({
    name:'other.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demo)),
  });
  await (await prompt).dismiss();
  await selected;
  await expect(page.getByLabel('Page title')).toHaveValue('Protected notes');
  await page.reload();
  await page.getByRole('button',{name:'Restore'}).click();
  await page.getByTestId('inspector-expand').click();
  await expect(page.getByLabel('Page title')).toHaveValue('Protected notes');
});

test('a delayed save cannot rebind the folder after a newer Save As', async ({ page }) => {
  const folders: string[] = [];
  let finish!: () => void;
  const hold = new Promise<void>(resolve => { finish = resolve; });
  await page.exposeFunction('writeFolder', async (root: string) => {
    folders.push(root);
    if (folders.length === 1) await hold;
    return root;
  });
  await page.addInitScript(() => {
    let picker = 0;
    Object.assign(window, {__TAURI_INTERNALS__: {
      async invoke(command: string, {root}: {root:string}) {
        if(command==='plugin:dialog|open') return ++picker===1?'C:/A':'C:/B';
        if(command==='save_project') return (window as unknown as {writeFolder:(path:string)=>Promise<string>}).writeFolder(root);
        throw Error(command);
      }
    }});
  });
  await page.goto('/editor/');
  await page.getByTestId('save-project').click();
  await expect.poll(()=>folders.length).toBe(1);
  await page.getByTestId('inspector-expand').click();
  await page.getByLabel('Page title').fill('Later edit');
  await page.getByTestId('project-menu').click();
  await page.getByRole('menuitem',{name:'Save to another folder'}).click();
  await expect(page.getByText('Saved project to C:/B')).toBeVisible();
  finish();
  await expect(page.getByText(/current folder was kept/)).toBeVisible();
  await expect(page.getByTestId('save-project')).toHaveText('Saved');
  await page.getByTestId('save-project').click();
  await expect.poll(()=>folders).toEqual(['C:/A','C:/B','C:/B']);
});

test('single-character shortcuts can be disabled independently of menu access', async ({page}) => {
  await page.goto('/editor/');
  const guide = page.getByTestId('editor-info');
  const close = page.getByRole('button', { name: 'Close guide' });
  const keys = page.getByRole('checkbox', { name: /single-character shortcuts/ });
  await guide.click();
  await keys.uncheck();
  await close.click();
  await page.reload();
  await page.frameLocator('iframe').locator('h1').first().waitFor();
  await page.keyboard.press('?');
  await expect(close).toHaveCount(0);
  await guide.click();
  await expect(keys).not.toBeChecked();
  await keys.check();
  await close.click();
  await page.keyboard.press('?');
  await expect(close).toBeVisible();
});
