import { expect, it } from 'vitest';
import { createComponent, createSection } from '../../lib/project/registry';
import { fromTemplate } from '../../lib/project/templates';
import { transact } from '../../lib/project/commands';
import { fragmentFile, readFragment } from '../../lib/project/fragments';
import { exportProse, importProse } from '../../lib/project/portable';
import { sanitizeServerHtml } from '../../lib/project/html-server';
import { renderSections } from '../../lib/project/render-site';
import { importProjectJson, serializeProject } from '../../lib/project/project-io';
import { marked } from 'marked';

it('round trips a grouped source and safely unlinks its instances when removed', () => {
  const p = fromTemplate(0),
    page = p.pages[0],
    section = createSection();
  page.sections = [section];
  const roots = [createComponent('heading'), createComponent('quote')];
  const saved = transact(p, page.id, { op: 'storeFragment', roots, name: 'Journal', category: 'Field' });
  expect(saved.ok).toBe(true);
  const def = saved.project.sharedComponents![0];
  const value = readFragment(fragmentFile(def));
  expect(value.root).toEqual(def.root);
  expect(value.root.blocks).toHaveLength(2);
  const link = transact(saved.project, page.id, {
    op: 'instance',
    definition: def.id,
    parent: section.id,
    index: 0,
  });
  expect(link.ok).toBe(true);
  const remove = transact(link.project, page.id, { op: 'forget', definition: def.id });
  expect(remove.ok).toBe(true);
  const local = remove.project.pages[0].sections[0].components[0];
  expect(local.sharedId).toBeUndefined();
  expect(local.blocks?.map((x) => x.props.title?.value)).toEqual(roots.map((x) => x.props.title?.value));
  expect(importProjectJson(serializeProject(remove.project)).project).toEqual(remove.project);
});

it('refuses cross-project bindings, hidden shared references and traversal in external fragments', () => {
  const root = createComponent('image');
  const file = () => JSON.stringify({ format: 'rhizomaybor.fragment', version: 1, name: 'External', root });
  root.props.assetId.value = 'asset-demo';
  expect(() => readFragment(file())).toThrow(/asset/);
  root.props.assetId.value = '';
  for (const value of [
    '%252e%252e%252fx',
    '../x',
    'file:///secret',
    'https://example.org/a',
    '//example.org/a',
  ]) {
    root.props.src.value = value;
    expect(() => readFragment(file())).toThrow();
  }
  root.props.src.value = 'images/冬天.png';
  expect(readFragment(file()).root).toEqual(root);
  root.sharedId = 'external';
  expect(() => readFragment(file())).toThrow();
});

it('keeps readable nested prose, images and Unicode in both open formats without draft or script leakage', () => {
  const p = fromTemplate(0),
    page = p.pages[0],
    section = createSection(),
    group = createComponent('container');
  section.status = 'published';
  const title = createComponent('heading');
  title.props.title.value = '冬至 Solstice';
  const hidden = createSection();
  hidden.components = [importProse('PRIVATE_SENTINEL', 'markdown')];
  const prose = importProse(
    'A **bright** day\n\n![冬](images/雪.png)\n\n<script>alert(123)</script>',
    'markdown',
  );
  group.blocks = [title, prose];
  section.components = [group];
  page.sections = [section, hidden];
  for (const format of ['markdown', 'html'] as const) {
    const output = exportProse(p, page, format, sanitizeServerHtml);
    expect(output.warnings.length).toBeGreaterThan(0);
    expect(output.text).toContain('冬至 Solstice');
    const media = output.text.match(/images\/[^"<>\s)]+/g) ?? [];
    expect(media.map((src) => decodeURI(src))).toContain('images/雪.png');
    expect(output.text).not.toMatch(/PRIVATE_SENTINEL|alert\(123\)|<script|data-editor-/);
    if (format === 'markdown') expect(marked.parse(output.text)).toContain('<strong>bright</strong>');
    const next = { ...page, sections: [{ ...section, components: [importProse(output.text, format)] }] };
    const html = renderSections(p, next, { sanitize: sanitizeServerHtml, publicOnly: true });
    expect(html).toContain('冬至 Solstice');
    expect(html).toContain('bright');
  }
});

it('enforces UTF-8 limits symmetrically and rejects project media in rich content', () => {
  const root = importProse('园'.repeat(1_450_000), 'markdown');
  const entry = { id: 'shared-field', name: 'Field', root, version: 1 as const };
  expect(() => fragmentFile(entry)).toThrow(/4 MiB/);
  expect(() =>
    readFragment(JSON.stringify({ format: 'rhizomaybor.fragment', version: 1, name: entry.name, root })),
  ).toThrow(/4 MiB/);
  root.props.body.value = '![leaf](/garden-assets/leaf.svg)';
  expect(() => fragmentFile(entry)).toThrow(/media path/);
});

it('keeps generated style bindings, cleans untrusted markup and preserves literal angle brackets', () => {
  const p = fromTemplate(0);
  const page = p.pages[0];
  const section = createSection();
  section.status = 'published';
  const block = importProse(
    '<p data-rz="forged">Write &lt;article&gt; &amp; &amp;amp;.</p><script>alert(42)</script>',
    'html',
  );
  block.design = { base: { background: '#e1f1f3', padding: '25px' } };
  section.components = [block];
  page.sections = [section];
  const html = exportProse(p, page, 'html', sanitizeServerHtml).text;
  expect(html).toContain('data-rz="' + block.id + '"');
  expect(html).not.toMatch(/forged|alert\(42\)/);
  const text = exportProse(p, page, 'markdown', sanitizeServerHtml).text;
  expect(marked.parse(text)).toContain('Write &lt;article&gt; &amp; &amp;amp;.');
});

it('does not reinterpret relative files or prose as receiving-project assets', () => {
  const p = fromTemplate(0);
  const page = p.pages[0];
  const section = createSection();
  section.status = 'published';
  const root = importProse('A note on assets/ and the files here.\n\n![leaf](leaf.svg)', 'markdown');
  const entry = { id: 'shared-leaf', name: 'Leaf', root, version: 1 as const };
  expect(readFragment(fragmentFile(entry)).root).toEqual(root);
  section.components = [root];
  page.sections = [section];
  p.assets = [{ id: 'asset-leaf', name: 'leaf.svg', path: 'leaf.svg', mediaType: 'image/svg+xml', status: 'published', size: 6, dataBase64: 'PHN2Zy8+' }];
  const html = exportProse(p,page,'html',sanitizeServerHtml).text;
  expect(html).toContain('src="leaf.svg"');
  expect(html).not.toContain('PHN2Zy8+');
  root.props.body.value = '![leaf][fig]\n\n[fig]: /garden-assets/leaf.svg';
  expect(() => fragmentFile(entry)).toThrow(/media path/);
  root.props.body.value = '`![leaf](/garden-assets/leaf.svg)`';
  expect(readFragment(fragmentFile(entry)).root).toEqual(root);
  root.props.body.value = '<img src="/assets/leaf.svg">';
  expect(() => fragmentFile(entry)).toThrow(/media path/);
});
