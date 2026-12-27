import { expect, test } from '@playwright/test';
import { designCss } from '../../lib/project/design';
import { rhythms, rowSpans } from '../../lib/project/rhythm';

test('adaptive rows follow the immediate parent and relinquish child spans under fixed overrides', async ({ page }) => {
  const base = { display: 'grid', columns: 'alternate', gap: '1rem', trackMin: '220px' };
  const parent = designCss('outer', {
    base, tablet: { display: 'flex' }, mobile: { display: 'grid', columns: '2' },
  }, 5);
  const nested = designCss('inner', { base: { ...base, gap: '0' } }, 3);
  await page.setContent(`<!doctype html><style>${parent}${nested}</style>
    <main data-rz="outer"><div class="component" data-rz="inner">${'<div class="component">Text</div>'.repeat(3)}</div>
    ${'<div class="component">New entry</div>'.repeat(4)}</main>`);
  const grid = page.locator('main');
  const spans = () => grid.locator(':scope > .component').evaluateAll((items) =>
    items.map((item) => getComputedStyle(item).gridColumnStart));
  await page.setViewportSize({ width: 1200, height: 900 });
  for (const [width, expected] of [
    [455, [12, 12, 12, 12, 12]],
    [456, [12, 6, 6, 6, 6]],
    [692, [8, 4, 4, 8, 12]],
    [928, [6, 3, 3, 4, 8]],
  ] as const) {
    await grid.evaluate((el, width) => { el.style.width = width + 'px'; }, width);
    expect(await spans()).toEqual(expected.map((n) => 'span ' + n));
  }
  // First card gets 456px here. Its own layout fits two columns rather than four.
  await expect(page.locator('[data-rz=inner] > div').nth(1)).toHaveCSS('grid-column-start', 'span 6');
  for (const [width, display] of [[960, 'flex'], [540, 'grid']] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect(grid).toHaveCSS('display', display);
    expect(await spans()).toEqual(Array(5).fill('auto'));
  }
});

test('the shortest equivalent CSS matches the row plan at every supported size', async ({ page }) => {
  const grids = rhythms.flatMap((columns) => Array.from({ length: 48 }, (_, i) => {
    const count = i + 1;
    const id = columns + count;
    const css = designCss(id, { base: { display: 'grid', columns, trackMin: '220px', gap: '16px' } }, count);
    return { id, css, count, columns };
  }));
  const html = grids.map(({ id, count }) =>
    `<article data-rz="${id}">${'<div class="component"></div>'.repeat(count)}</article>`);
  await page.setContent(`<!doctype html><style>${grids.map((g) => g.css).join('')}</style>${html.join('')}`);
  for (const [index, width] of [320, 456, 692, 928].entries()) {
    const actual = await page.evaluate((width) => {
      document.body.style.width = width + 'px';
      return Array.from(document.querySelectorAll('.component'), (el) => getComputedStyle(el).gridColumnStart);
    }, width);
    const expected = grids.flatMap((g) => rowSpans(g.count, index + 1, g.columns).flat().map((n) => 'span ' + n));
    expect(actual).toEqual(expected);
  }
});
