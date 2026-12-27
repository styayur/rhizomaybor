import { expect, it } from 'vitest';
import { designCss, designSchema, parseDeclarations, validStyle } from '../../lib/project/design';
import { rowSpans, rhythms } from '../../lib/project/rhythm';
import { transact } from '../../lib/project/commands';
import { createComponent } from '../../lib/project/registry';
import { importProjectJson, serializeProject } from '../../lib/project/project-io';
import { renderPreviewShell, renderHtmlShell } from '../../lib/project/render-site';
import { demoProject } from './fixtures';

it('packs every supported sibling count into full rows in source order', () => {
  for (const mode of rhythms) {
    for (let columns = 1; columns <= 4; columns++) {
      for (let n = 1; n <= 48; n++) {
        const rows = rowSpans(n, columns, mode);
        expect(rows.flat()).toHaveLength(n);
        for (const row of rows) {
          expect(row.reduce((sum, x) => sum + x, 0)).toBe(12);
          expect(row.every((span) => Number.isInteger(span) && span >= 12 / columns)).toBe(true);
        }
      }
    }
  }
  expect(rowSpans(7, 3, 'balance')).toEqual([[4, 4, 4], [6, 6], [6, 6]]);
  expect(rowSpans(6, 4, 'lead')).toEqual([[6, 3, 3], [4, 4, 4]]);
  expect(rowSpans(6, 4, 'alternate')).toEqual([[6, 3, 3], [3, 3, 6]]);
  expect(rowSpans(5, 2, 'lead')).toEqual([[12], [6, 6], [6, 6]]);
});

it('bounds track widths and revalidates every input to the stylesheet generator', () => {
  expect(validStyle('trackMin', '120px')).toBe(true);
  expect(validStyle('trackMin', '640px')).toBe(true);
  for (const trackMin of ['119px', '641px', '30vw', '12.5px', '200px;display:none', '220px</style>']) {
    expect(designSchema.safeParse({ base: { trackMin } }).success).toBe(false);
    expect(() => parseDeclarations('--rz-track-min:' + trackMin)).toThrow();
    const base = { columns: 'alternate', display: 'grid', gap: '20px}</style>', trackMin };
    expect(designCss('safe', { base }, 3)).not.toMatch(/<\/style>|display:none|641px|119px/);
  }
  const valid = parseDeclarations('display:grid;grid-template-columns:lead;--rz-track-min:140px');
  expect(designCss('bad]', { base: valid }, 3)).toBe('');
  expect(designCss('abc', { base: valid }, 3)).toContain('280px');
  expect(designCss('abc', { base: { ...valid, columns: '2' } }, 3)).not.toContain('container');
});

it('uses the same design command and row rules after reopen in the preview and published site', () => {
  const source = demoProject();
  const page = source.pages[0];
  const section = page.sections[2];
  const group = createComponent('container');
  group.blocks = Array.from({ length: 5 }, () => createComponent('note'));
  section.components.push(group);
  const edit = transact(source, page.id, {
    op: 'design',
    ids: [group.id, section.id],
    at: 'base',
    patch: { display: 'grid', columns: 'alternate', gap: '16px', trackMin: '220px' },
  });
  if (!edit.ok) throw Error(edit.error);
  expect(group.design?.base?.display).toBe('flex');
  const reopened = importProjectJson(serializeProject(edit.project)).project;
  const expected = designCss(group.id, { base: { display: 'grid', direction: 'column',
    columns: 'alternate', gap: '16px', trackMin: '220px' } }, 5);
  expect(expected).toContain('@container');
  expect(renderPreviewShell(reopened, reopened.pages[0]).css).toContain(expected);
  expect(renderHtmlShell(reopened, reopened.pages[0], '')).toContain(expected);
  reopened.pages[0].sections[2].status = 'private';
  expect(renderHtmlShell(reopened, reopened.pages[0], '')).not.toContain(group.id);
});
