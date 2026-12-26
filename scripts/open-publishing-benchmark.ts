/** ROPB v1. One step is a model operation, never a proxy for a human click. */
import assert from 'node:assert/strict';
import { fromTemplate } from '../lib/project/templates';
import { createPage, updateTheme } from '../lib/project/editor-state';
import { createComponent, createSection } from '../lib/project/registry';
import { transact, type EditCommand } from '../lib/project/commands';
import { createExportPlan } from '../lib/project/export';
import { buildStandaloneSite } from '../lib/project/render-site';
import { sanitizeServerHtml } from '../lib/project/html-server';
import { importProjectJson, serializeProject } from '../lib/project/project-io';
import { validateProject } from '../lib/project/validation';
import type { SiteProject } from '../lib/project/schema';
import { locate } from '../lib/project/tree';

async function benchmark() {
  const results: object[] = [];
  let steps = 0;
  async function task(name: string, run: () => unknown) {
    steps = 0;
    const start = performance.now();
    await run();
    results.push({ name, steps, ms: performance.now() - start, heapUsed: process.memoryUsage().heapUsed });
  }
  let p: SiteProject;
  const edit = (command: EditCommand) => {
    steps++;
    const result = transact(p, p.pages[0].id, command);
    if (!result.ok) throw new Error(result.error);
    p = result.project;
    return result.event.ids[0];
  };
  await task('Home', () => {
    p = fromTemplate(0);
    steps++;
    assert.equal(p.pages[0].slug, '/');
  });
  await task('Multiple pages', () => {
    const page = createPage(p);
    steps++;
    p.pages.push({ ...page, status: 'published' });
    steps++;
    assert.equal(p.pages.length, 3);
  });
  const dest = p!.pages[0].sections[1].id;
  let parent = '',
    child = '';
  await task('Two-column grid and mobile layout', async () => {
    parent = edit({ op: 'insert', type: 'container', parent: dest, index: 1 });
    edit({ op: 'design', ids: [parent], at: 'base', patch: { display: 'grid', columns: '2', gap: '18px' } });
    edit({ op: 'design', ids: [parent], at: 'mobile', patch: { columns: '1' } });
    child = edit({ op: 'insert', type: 'note', parent, index: 0 });
    edit({ op: 'insert', type: 'heading', parent, index: 1 });
    const html = String((await buildStandaloneSite(p, sanitizeServerHtml)).files[0].content);
    assert.match(html, /max-width:540px/);
    assert.match(html, /grid-template-columns:repeat\(2/);
  });
  await task('Share and insert', () => {
    edit({ op: 'define', id: child, name: 'Details' });
    edit({ op: 'instance', definition: p.sharedComponents![0].id, parent: dest, index: 0 });
    assert.ok(locate(p.pages[0], child)?.node.sharedId);
  });
  await task('Nested insert, move and remove', () => {
    const id = edit({ op: 'insert', type: 'quote', parent, index: 1 });
    edit({ op: 'move', id, parent: dest, index: 1 });
    edit({ op: 'remove', id });
    assert.equal(locate(p.pages[0], id), undefined);
  });
  await task('Markdown and mathematics', async () => {
    const id = edit({ op: 'insert', type: 'richText', parent, index: 0 });
    const props = locate(p.pages[0], id)!.node.props;
    props.format.value = 'markdown';
    steps++;
    props.body.value = '## Circle\n\nArea $A=\\pi r^2$';
    steps++;
    const html = String((await buildStandaloneSite(p, sanitizeServerHtml)).files[0].content);
    assert.match(html, /<math/);
    assert.match(html, /<h2>Circle/);
  });
  await task('Theme', () => {
    p = updateTheme(p, { colors: { accent: '#234567' } });
    steps++;
    assert.equal(p.theme.colors.accent, '#234567');
  });
  let bytes = 0;
  await task('Standalone site', async () => {
    const plan = await createExportPlan(p, 'website', sanitizeServerHtml);
    steps++;
    bytes = plan.manifest.files.reduce((total, file) => total + file.bytes, 0);
    assert.ok(plan.files.some((f) => f.path === 'assets/site.js'));
    assert.ok(plan.files.some((f) => f.path === 'index.html'));
    assert.ok(!plan.files.some((f) => String(f.content).includes('/_next/')));
  });
  await task('Save and reopen', () => {
    const text = serializeProject(p);
    steps++;
    const restored = importProjectJson(text);
    steps++;
    assert.deepEqual(JSON.parse(serializeProject(restored.project)), JSON.parse(text));
  });
  await task('Publication boundary', async () => {
    p.contentDocuments[0].status = 'private';
    p.contentDocuments[0].body = 'UNPUBLISHED_BODY';
    steps += 2;
    const plan = await createExportPlan(p, 'website', sanitizeServerHtml);
    steps++;
    assert.ok(!plan.files.some((f) => String(f.content).includes('UNPUBLISHED_BODY')));
  });
  const stress = fromTemplate(1);
  stress.pages[0].sections = Array.from({ length: 50 }, () => ({
    ...createSection(),
    status: 'published' as const,
    components: Array.from({ length: 20 }, () => createComponent('heading')),
  }));
  const start = performance.now();
  assert.equal(validateProject(stress).valid, true);
  const validateMs = performance.now() - start;
  const htmlStart = performance.now();
  const built = await buildStandaloneSite(stress, sanitizeServerHtml);
  const exportMs = performance.now() - htmlStart;
  assert.equal(String(built.files[0].content).split('class="component component-heading"').length - 1, 1000);
  const commandStart = performance.now();
  const blocked = transact(stress, stress.pages[0].id, {
    op: 'move',
    parent: 'absent',
    id: stress.pages[0].sections[0].components[0].id,
    index: 0,
  });
  assert.ok(!blocked.ok && blocked.project === stress);
  const recovered = transact(stress, stress.pages[0].id, {
    op: 'move',
    parent: stress.pages[0].sections[1].id,
    id: stress.pages[0].sections[0].components[0].id,
    index: 0,
  });
  assert.equal(recovered.ok, true);
  const recoveryAndMoveMs = performance.now() - commandStart;
  console.log(
    JSON.stringify(
      {
        benchmark: 'ROPB v1',
        environment: { node: process.version, os: process.platform },
        results,
        bytes,
        stress: {
          nodes: 1000,
          projectBytes: Buffer.byteLength(serializeProject(stress)),
          validateMs,
          exportMs,
          recoveryAndMoveMs,
          heapUsed: process.memoryUsage().heapUsed,
        },
      },
      null,
      2,
    ),
  );
}

void benchmark();
