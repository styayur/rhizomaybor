import { describe, expect, it } from 'vitest';
import { transact } from '../../lib/project/commands';
import { createComponent, createSection } from '../../lib/project/registry';
import { fromTemplate } from '../../lib/project/templates';
import { importProjectJson, serializeProject } from '../../lib/project/project-io';
import { validateProject } from '../../lib/project/validation';
import { walk } from '../../lib/project/tree';
import { createEditorState, editorReducer } from '../../lib/project/editor-state';

function fixture() {
  const p = fromTemplate(0),
    page = p.pages[0];
  const section = createSection();
  const a = createComponent('heading'),
    b = createComponent('quote'),
    group = createComponent('container');
  section.components = [a, b, group];
  page.sections = [section];
  return { p, page, section, a, b, group };
}

describe('Composition transactions', () => {
  it('moves multiple siblings in document order, copies a subtree and reverts the entire edit', () => {
    const { p, page, section, a, b, group } = fixture();
    const move = transact(p, page.id, { op: 'moveMany', ids: [b.id, a.id], parent: group.id, index: 0 });
    expect(move.ok).toBe(true);
    const roots = move.project.pages[0].sections[0].components;
    expect(roots[0].blocks?.map((c) => c.id)).toEqual([a.id, b.id]);
    const paste = transact(move.project, page.id, { op: 'paste', roots, parent: section.id, index: 1 });
    expect(paste.ok).toBe(true);
    const items = paste.project.pages[0].sections[0].components;
    expect(new Set([...walk(items)].map((x) => x.node.id)).size).toBe(6);
    expect(items[1].blocks![0].props.title.id).not.toEqual(a.props.title.id);
    const remove = transact(paste.project, page.id, { op: 'deleteMany', ids: [a.id, items[1].id] });
    expect(remove.ok).toBe(true);
    const state = editorReducer(createEditorState(paste.project), {
      type: 'replace',
      project: remove.project,
    });
    const undo = editorReducer(state, { type: 'undo' });
    expect(undo.project).toEqual(paste.project);
    expect(editorReducer(undo, { type: 'redo' }).project).toEqual(remove.project);
  });
  it('rejects overlapping, duplicate, dangling and cyclic operations without changing the source', () => {
    const { p, page, group, a, section } = fixture();
    const child = createComponent('divider');
    group.blocks = [child];
    for (const ids of [[group.id, child.id], [a.id, a.id], [a.id, 'missing'], []]) {
      const result = transact(p, page.id, { op: 'deleteMany', ids });
      expect(result.ok).toBe(false);
      expect(result.project).toBe(p);
    }
    const cyclic = transact(p, page.id, {
      op: 'moveMany',
      ids: [group.id, a.id],
      parent: group.id,
      index: 0,
    });
    expect(cyclic.ok).toBe(false);
    const loop = createComponent('container');
    loop.blocks = [loop];
    expect(transact(p, page.id, { op: 'paste', roots: [loop], parent: section.id, index: 0 }).ok).toBe(false);
  });
  it('retains opaque data for repair, blocks website publication and refuses dangling links', () => {
    const { p, a } = fixture();
    a.type = 'future-chart';
    a.settings.custom = { series: ['冬', 2] };
    const result = importProjectJson(serializeProject(p));
    expect(result.warnings.join()).toContain('future-chart');
    expect(result.project.pages[0].sections[0].components[0]).toEqual(a);
    expect(validateProject(result.project, { forExport: 'website' }).valid).toBe(false);
    a.sharedId = 'missing';
    expect(() => importProjectJson(serializeProject(p))).toThrow();
  });
});

it('replays the same operations with recorded identities, including nested copies and fragment definitions', () => {
  const { p, page, a, b } = fixture();
  let original = p;
  for (const command of [
    { op: 'group' as const, ids: [a.id, b.id] },
    { op: 'storeFragment' as const, name: 'Field', category: '', roots: [a, b] },
    { op: 'insert' as const, type: 'heading', parent: page.sections[0].id, index: 0 },
  ]) {
    const first = transact(original, page.id, command);
    if (!first.ok) throw Error(first.error);
    const event = JSON.parse(JSON.stringify(first.event));
    expect(transact(original, page.id, event.command, event.allocations)).toEqual(first);
    expect(transact(original, page.id, event.command, [])).toMatchObject({ ok: false, project: original });
    original = first.project;
  }
});
