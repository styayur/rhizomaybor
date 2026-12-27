import { describe, expect, it } from 'vitest';
import { demoProject } from './fixtures';
import { createComponent, COMPONENT_REGISTRY } from '../../lib/project/registry';
import { validateProject } from '../../lib/project/validation';
import { transact, type EditCommand } from '../../lib/project/commands';
import {
  createEditorState,
  editorReducer,
  updateComponentProperty,
  createPage,
} from '../../lib/project/editor-state';
import { cascade, designCss, parseDeclarations } from '../../lib/project/design';
import { resolveNode, locate, walk } from '../../lib/project/tree';
import { fromTemplate, templates } from '../../lib/project/templates';
import { createExportPlan } from '../../lib/project/export';
import { createArchive, extractArchive, textFromExtracted } from '../../lib/project/archive';
import { importProjectJson, serializeProject } from '../../lib/project/project-io';
import { sanitizeServerHtml } from '../../lib/project/html-server';
import { loadMath, renderContentDocumentBody } from '../../lib/project/content';
import { buildStandaloneSite, renderHtmlShell, renderPage, renderPreviewShell } from '../../lib/project/render-site';
import type { SiteProject } from '../../lib/project/schema';

function edit(project: SiteProject, command: EditCommand) {
  const result = transact(project, project.pages[0].id, JSON.parse(JSON.stringify(command)));
  if (!result.ok) throw new Error(result.error);
  return result.project;
}
function fixture() {
  const p = demoProject();
  const section = p.pages[0].sections[2];
  const inner = createComponent('container');
  const a = createComponent('heading'),
    b = createComponent('note');
  section.components.push(inner, a, b);
  return { p, section, inner, a, b };
}
describe('Expressivity structural commands', () => {
  it('G02–03 keeps identities across sections, rejects cycles, overfill, wrong parents and layout violations', () => {
    const { p, section, inner, a } = fixture();
    const moved = edit(p, { op: 'move', parent: inner.id, id: a.id, index: 0 });
    expect(locate(moved.pages[0], a.id)?.node).toEqual(a);
    const across = edit(moved, { op: 'move', parent: p.pages[0].sections[0].id, id: a.id, index: 0 });
    expect(across.pages[0].sections[0].components[0]).toEqual(a);
    expect(locate(moved.pages[0], a.id)?.depth).toBe(1);
    const deep = edit(moved, { op: 'insert', type: 'container', parent: inner.id, index: 1 });
    const child = locate(deep.pages[0], inner.id)!.node.blocks![1];
    const snapshot = serializeProject(deep);
    for (const command of [
      { op: 'move', id: inner.id, parent: child.id, index: 0 },
      { op: 'move', id: a.id, parent: a.id, index: 0 },
      { op: 'insert', type: 'hero', parent: section.id, index: 0 },
      { op: 'move', id: a.id, parent: inner.id, index: 99 },
      { op: 'group', ids: [a.id, inner.id] },
      { op: 'design', at: 'base', ids: [a.id, 'missing'], patch: { color: 'accent' } },
    ] as EditCommand[]) {
      const result = transact(deep, p.pages[0].id, command);
      expect(result.ok).toBe(false);
      expect(result.project).toBe(deep);
      expect(serializeProject(deep)).toBe(snapshot);
    }
    inner.blocks = Array.from({ length: 48 }, () => createComponent('divider'));
    expect(transact(p, p.pages[0].id, { op: 'move', id: a.id, parent: inner.id, index: 0 }).ok).toBe(false);
    inner.blocks[3].id = a.id;
    expect(validateProject(p).valid).toBe(false);
  });
  it('G07–09, G13–14 groups siblings in reading order, deep copies and restores exact snapshots', () => {
    const { p, a, b } = fixture();
    const group = edit(p, { op: 'group', ids: [b.id, a.id] });
    const parent = locate(group.pages[0], a.id)!.id;
    const copy = edit(group, { op: 'copy', id: parent });
    const copied = createPage(copy, copy.pages[0]);
    expect(validateProject({ ...copy, pages: [...copy.pages, copied] }).valid).toBe(true);
    const ungroup = edit(group, { op: 'ungroup', id: parent });
    expect(ungroup).toEqual(p);
    let state = createEditorState(p);
    for (const project of [group, copy])
      state = editorReducer(state, { type: 'replace', project, label: 'edit' });
    const previous = state.project;
    state = editorReducer(editorReducer(state, { type: 'undo' }), { type: 'undo' });
    expect(state.project).toEqual(p);
    state = editorReducer(editorReducer(state, { type: 'redo' }), { type: 'redo' });
    expect(state.project).toEqual(previous);
    expect(state.project).not.toBe(previous);
  });
  it('G04–05, G11 validates CSS, applies batches and selectively restores inherited declarations', () => {
    const { p, a, b } = fixture();
    const ids = [a.id, b.id];
    const base = edit(p, {
      op: 'design',
      ids,
      at: 'base',
      patch: parseDeclarations('display: grid; gap: 1rem; grid-template-columns: 3; color: accent'),
    });
    const tablet = edit(base, { op: 'design', ids, at: 'tablet', patch: { columns: '2' } });
    const mobile = edit(tablet, { op: 'design', ids, at: 'mobile', patch: { columns: '1', gap: '0' } });
    const result = edit(mobile, { op: 'design', ids, at: 'mobile', patch: { columns: null } });
    for (const id of ids) {
      const style = locate(result.pages[0], id)!.node.design;
      expect(cascade(style, 'mobile')).toMatchObject({ columns: '2', color: 'accent', gap: '0' });
      expect(designCss(id, style)).toContain('color:var(--accent)');
    }
    expect(cascade(a.design, 'mobile')).toEqual({});
  });
  it.each([
    'red;position:fixed',
    'url(https://example.org)',
    '</style><script>',
    'var(--bad)',
    'expression(alert(1))',
    'url(//remote)',
    'inherit',
    '20px!important',
    '__proto__',
  ])('G22 rejects %s in editor, importer and renderer', (bad) => {
    const { p, a } = fixture();
    expect(() => parseDeclarations('background-color:' + bad)).toThrow();
    expect(
      transact(p, p.pages[0].id, { op: 'design', ids: [a.id], at: 'base', patch: { color: bad } }).ok,
    ).toBe(false);
    a.design = { base: { color: bad } };
    expect(() => importProjectJson(JSON.stringify(p))).toThrow();
    expect(designCss(a.id, a.design)).toBe('');
  });
  it('G10 resolves, updates, overrides, detaches, and safely removes a definition across pages', async () => {
    const { p, a, section } = fixture();
    const shared = edit(p, { op: 'define', id: a.id, name: 'Banner' });
    const def = shared.sharedComponents![0];
    let next = edit(shared, { op: 'instance', definition: def.id, parent: section.id, index: 0 });
    const instance = next.pages[0].sections[2].components[0].id;
    next = updateComponentProperty(next, next.pages[0].id, section.id, instance, 'title', 'Local');
    next = edit(next, {
      op: 'editDefinition',
      definition: def.id,
      node: def.root.id,
      key: 'title',
      value: 'New heading',
    });
    const get = (id: string) => resolveNode(next, locate(next.pages[0], id)!.node).props.title.value;
    expect(get(a.id)).toBe('New heading');
    expect(get(instance)).toBe('Local');
    const html = (await buildStandaloneSite(next, sanitizeServerHtml)).files[0].content;
    expect(html).toContain('Local');
    expect(html).toContain('New heading');
    next = edit(next, { op: 'sync', id: instance });
    expect(get(a.id)).toBe('Local');
    next.pages.push(createPage(next, next.pages[0]));
    next = edit(next, { op: 'detach', id: a.id });
    next = edit(next, { op: 'forget', definition: def.id });
    expect(JSON.stringify(next)).not.toContain('sharedId');
    expect(get(instance)).toBe('Local');
    expect(validateProject(next).valid).toBe(true);
    def.root.sharedId = def.id;
    expect(validateProject(shared).valid).toBe(false);
    expect(() => importProjectJson(serializeProject(shared))).toThrow();
  });
  it('G16–18 round-trips unknown fields and shared nested blocks through JSON and genuine 7z', async () => {
    const { p, a, b } = fixture();
    a.futureMetadata = { related: ['urn:sample'] };
    expect(importProjectJson(serializeProject(p)).project).toEqual(p);
    const group = edit(p, { op: 'group', ids: [a.id, b.id] });
    const model = edit(group, { op: 'define', name: 'Two notes', id: locate(group.pages[0], a.id)!.id });
    const archive = await createArchive((await createExportPlan(model, 'project', sanitizeServerHtml)).files);
    expect(Array.from(archive.slice(0, 6))).toEqual([55, 122, 188, 175, 39, 28]);
    const text = textFromExtracted(await extractArchive(archive), 'rhizomaybor.project.json')!;
    expect(importProjectJson(text).project).toEqual(model);
    await expect(extractArchive(archive.slice(0, 14))).rejects.toThrow();
    await expect(createArchive([{ path: '/outside', content: 'x' }])).rejects.toThrow();
  });
  it('G21 hides unpublished nested assets and documents, unused definitions and private page navigation', async () => {
    const { p, inner } = fixture();
    const image = createComponent('image'),
      rich = createComponent('richText');
    p.assets.push({
      id: 'asset-hidden',
      mediaType: 'image/png',
      name: 'hidden',
      path: 'hidden.png',
      status: 'private',
      size: 4,
      dataBase64: 'YWJjZA==',
    });
    image.props.assetId.value = 'asset-hidden';
    image.props.caption.value = 'NO_PUBLIC_COPY';
    const doc = {
      ...p.contentDocuments[0],
      id: 'doc-hidden',
      status: 'draft' as const,
      slug: 'hidden',
      body: 'NO_PUBLIC_COPY',
    };
    p.contentDocuments.push(doc);
    rich.props.documentId.value = doc.id;
    inner.blocks = [image, rich];
    p.pages[1].status = 'private';
    p.navigation.items[1].label = 'NO_PUBLIC_COPY';
    const shared = edit(p, { op: 'define', id: inner.id, name: 'NO_PUBLIC_COPY' });
    const html = (await buildStandaloneSite(shared, sanitizeServerHtml)).files.map((f) => f.content).join('');
    expect(html).not.toMatch(/NO_PUBLIC_COPY|YWJjZA==|data-editor-/);
  });
  it('G22 limits recursive input and rejects children on leaves', () => {
    const { p, inner, a } = fixture();
    a.blocks = [createComponent('note')];
    expect(validateProject(p).valid).toBe(false);
    delete a.blocks;
    let node = inner;
    for (let i = 0; i < 8; i++) {
      const child = createComponent('container');
      node.blocks = [child];
      node = child;
    }
    expect(validateProject(p).valid).toBe(false);
  });
});
it('all six templates have distinct, valid structures, linked pages, SEO and matching preview / static CSS', async () => {
  const signatures = new Set<string>();
  for (const index of templates.keys()) {
    const p = fromTemplate(index);
    expect(validateProject(p).errors).toEqual([]);
    expect(validateProject(p).warnings).toEqual([]);
    const page = p.pages[0];
    signatures.add(page.sections.flatMap((s) => Array.from(walk(s.components), (v) => v.node.type)).join());
    const result = await buildStandaloneSite(p, sanitizeServerHtml);
    const html = String(result.files[0].content);
    expect(html).toContain(page.description);
    expect(result.files.some((f) => f.path === 'index-of-notes/index.html')).toBe(true);
    const preview = renderHtmlShell(
      p,
      page,
      renderPage(p, page, { sanitize: sanitizeServerHtml, editable: true }),
      true,
    );
    const { shell, css } = renderPreviewShell(p, page);
    const body = renderPage(p, page, { sanitize: sanitizeServerHtml, editable: true });
    expect(shell.replace('<style></style>', () => '<style>' + css + '</style>')
      .replace('<body></body>', () => '<body>' + body + '</body>')).toBe(preview);
    expect(preview).toContain(html.split('<style>')[1].split('</style>')[0]);
    expect(html).not.toContain('data-editor-');
    if (index === 4) expect(html).toContain('<math');
  }
  expect(signatures.size).toBe(6);
  expect(COMPONENT_REGISTRY.every((d) => d.version && d.semantics && d.output === 'static-html')).toBe(true);
});
it('limits formula rendering to prose and leaves source untouched', async () => {
  const math = await loadMath();
  const body = 'Area $A=x^2$ and `$A=x^2$`';
  const html = renderContentDocumentBody({ format: 'markdown', body }, sanitizeServerHtml, math);
  expect(html).toContain('<math');
  expect(html).toContain('<code>$A=x^2$</code>');
  expect(
    renderContentDocumentBody(
      { format: 'markdown', body: '$\\href{javascript:alert(1)}{x}$' },
      sanitizeServerHtml,
      math,
    ),
  ).not.toContain('href="javascript:');
});

describe('standalone garden images', () => {
  it('binds legacy Markdown and HTML images to the local file without rewriting source or code', async () => {
    const project = demoProject();
    project.config.basePath = '/notebook/';
    const doc = project.contentDocuments.find(d => d.slug === 'building-a-garden')!;
    const original = doc.body;
    doc.body += '\n\n`/garden-assets/leaf.svg`\n\n<img src="/garden-assets/leaf.svg?v=2#mark" alt="Leaf">';
    const built = await buildStandaloneSite(project, sanitizeServerHtml);
    const article = String(built.files.find(f => f.path === 'writing/building-a-garden/index.html')!.content);
    expect(article).toContain('src="/notebook/assets/leaf.svg"');
    expect(article).toContain('src="/notebook/assets/leaf.svg?v=2#mark"');
    expect(article).toContain('<code>/garden-assets/leaf.svg</code>');
    expect(doc.body.startsWith(original)).toBe(true);
    expect(built.files.filter(f => f.path === 'assets/leaf.svg')).toHaveLength(1);
  });

  it.each(['private', 'draft'] as const)('withholds a %s asset in a legacy document', async status => {
    const project = demoProject();
    project.assets[0].status = status;
    const { files } = await buildStandaloneSite(project, sanitizeServerHtml);
    expect(files.some(f => f.path.endsWith('leaf.svg'))).toBe(false);
    expect(files.some(f => String(f.content).includes('leaf.svg'))).toBe(false);
  });
});
