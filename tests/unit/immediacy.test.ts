import { expect, it } from 'vitest';
import { demoProject } from './fixtures';
import { addComponent, createEditorState, createPage, editorReducer, hasRoom } from '../../lib/project/editor-state';
import { createComponent } from '../../lib/project/registry';
import { validateProject } from '../../lib/project/validation';
import { buildStandaloneSite } from '../../lib/project/render-site';
import { sanitizeServerHtml } from '../../lib/project/html-server';

it('clones page records with independent IDs and enforces section limits', () => {
  const project = demoProject();
  const source = project.pages[0];
  const copy = createPage(project, source);
  project.pages.push(copy);
  expect(validateProject(project).errors).toEqual([]);
  expect(copy.status).toBe('draft');
  const section = copy.sections[0];
  expect(section.components[0].props.title.id).not.toEqual(source.sections[0].components[0].props.title.id);
  for (let i = 0; i < 7; i++) section.components.push(createComponent('button'));
  expect(hasRoom(section)).toBe(false);
  expect(addComponent(project, copy.id, section.id, 'button').project).toBe(project);
});

it('groups inline inputs and keeps edits made during an asynchronous save', () => {
  let state = createEditorState(demoProject());
  const first = state.project;
  for (const name of ['one', 'two']) {
    state = editorReducer(state, { type: 'update-project', group: 'inline', label: 'input', updater: p => ({ ...p, name }) });
  }
  expect(state.past).toEqual([first]);
  state = editorReducer(state, { type: 'markSaved', project: first });
  expect(state.project.name).toBe('two');
  expect(state.baseline).toEqual(first);
  expect(editorReducer(state, { type: 'undo' }).project).toEqual(first);
});

it('excludes unpublished references, unsafe image links and all editor affordances from public files', async () => {
  const project = demoProject();
  const image = createComponent('image');
  image.props.assetId.value = 'asset-test';
  image.settings = { imageWidth: 60, imageCrop: 'square', imageLink: 'javascript:alert(1)' };
  project.assets.push({ id: 'asset-test', path: 'test.png', name: 'Test', mediaType: 'image/png', status: 'draft', size: 4, dataBase64: 'YWJjZA==' });
  const linked = createComponent('richText');
  const doc = { ...project.contentDocuments[0], id: 'doc-hidden', slug: 'hidden', status: 'private' as const, body: 'WITHHELD_CONTENT' };
  project.contentDocuments.push(doc);
  linked.props.documentId.value = doc.id;
  const section = project.pages[0].sections[0];
  section.layout = 'stack';
  section.components.push(image, linked);
  const publicFiles = async () => (await buildStandaloneSite(project, sanitizeServerHtml)).files.map(f => f.content).join('');
  expect(await publicFiles()).not.toMatch(/YWJjZA==|WITHHELD_CONTENT|data-editor-|rhizomaybor-editor-active|data-card-index/);
  project.assets.at(-1)!.status = 'published';
  const html = await publicFiles();
  expect(html).toContain('width:60%;aspect-ratio:1;object-fit:cover');
  expect(html).not.toContain('javascript:alert(1)');
});
