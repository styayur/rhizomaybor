import { describe, expect, it } from 'vitest';
import { blankProject } from '../../lib/project/blank';
import { operate } from '../../lib/project/operations';
import { transact } from '../../lib/project/commands';
import { fromTemplate } from '../../lib/project/templates';
import { serializeProject, importProjectJson } from '../../lib/project/project-io';

const create = {
  version: 1, action: 'create', id: 'test-log', title: 'Rain gauge',
  status: 'published', createdAt: '2026-01-01T00:00:00Z',
} as const;
const project = blankProject(create);
const pageId = project.pages[0].id;
const parent = project.pages[0].sections[0].id;
const base = { version: 1, project };
const steps = [
  { op: 'insert', type: 'heading', parent, index: 0 },
  { op: 'set', id: '@0', key: 'title', value: '雨🌦' },
  { op: 'insert', type: 'note', parent, index: 1 },
  { op: 'bind', id: '@2', key: 'title',
    source: { id: '@0', key: 'title', transform: 'count', prefix: 'Length ', suffix: '' } },
  { op: 'group', ids: ['@0', '@2'] },
  { op: 'design', ids: ['@4'], at: 'base', patch: { display: 'grid', columns: 'lead', trackMin: '200px' } },
].map(command => ({ pageId, command }));

describe('Local operations protocol v1', () => {
  it('discovers executable actions, command shapes and the current input model', () => {
    const info = operate({ version: 1, action: 'describe' });
    if (!info.ok || info.action !== 'describe') throw Error(JSON.stringify(info));
    expect(info.commands).toEqual(expect.arrayContaining(['group', 'set', 'bind', 'design']));
    expect(info.actions).toContain('replay');
    expect(info.requestSchema).toHaveProperty('oneOf');
    expect(info.projectSchema).toHaveProperty('properties.pages');
    info.components.length = 0;
    const fresh = operate({ version: 1, action: 'describe' });
    if (!fresh.ok || fresh.action !== 'describe') throw Error('Cannot discover registry.');
    expect(fresh.components.length).toBeGreaterThan(0);
    expect(operate(create)).toEqual(operate(create));
    expect(operate({ ...base, action: 'import', project: { ...project, schemaVersion: '999.0.0' } })).toMatchObject({
      ok: false, error: { code: 'PROJECT' },
    });
    const legacy = { ...project, schemaVersion: '0.1.0', extension: { field: 1 } };
    expect(operate({ ...base, action: 'import', project: legacy })).toMatchObject({
      ok: true, migrations: ['0.1.0 -> 0.5.0'], project: { extension: legacy.extension },
    });
  });

  it('previews, applies and replays allocated IDs with the editor transaction engine', () => {
    const preview = operate({ ...base, action: 'preview', steps });
    const apply = operate({ ...base, action: 'apply', steps });
    if (!apply.ok || apply.action !== 'apply') throw Error(JSON.stringify(apply));
    expect(preview).toMatchObject({ ok: true, revision: apply.revision, events: apply.events, changes: apply.changes });
    expect(preview).not.toHaveProperty('project');
    expect(apply.changes[0].path).toBe('/pages/0/sections/0/components');
    let cursor = project;
    for (const { command, allocations } of apply.events) {
      const result = transact(cursor, pageId, command, allocations);
      if (!result.ok) throw Error(result.error);
      cursor = result.project;
    }
    expect(cursor).toEqual(apply.project);
    const replay = { ...base, action: 'replay', events: apply.events, revision: apply.baseRevision };
    expect(operate(replay)).toMatchObject({ ok: true, revision: apply.revision, project: cursor });
    const damaged = structuredClone(replay);
    damaged.events[0].allocations = [];
    expect(operate(damaged)).toMatchObject({ ok: false, error: { code: 'STEP', path: 'events.0' } });
    expect(project.pages[0].sections[0].components).toHaveLength(0);
    const saved = importProjectJson(serializeProject(apply.project)).project;
    expect(operate({ ...base, project: saved, action: 'query', type: 'note' })).toMatchObject({
      revision: apply.revision,
      components: [{ ports: ['title'], props: { title: { value: 'Length 2' } }, bindings: { title: { id: apply.events[0].ids[0] } } }],
    });
    const undo = { ...base, action: 'restore', project: saved, revision: apply.revision, snapshot: project };
    expect(operate(undo)).toMatchObject({ ok: true, revision: apply.baseRevision, project });
    expect(operate({ ...undo, project, revision: apply.baseRevision, snapshot: saved })).toMatchObject({
      ok: true, revision: apply.revision,
    });
    expect(operate({ ...undo, project })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
  });

  it('bounds shared expansion before a single command materializes every copy', () => {
    const p = fromTemplate(0);
    const page = p.pages[0], section = page.sections[0];
    const root = section.components[0];
    root.props.description.value = 'x'.repeat(2 * 1024 * 1024);
    p.sharedComponents = [{ id: 'shared-hero', name: 'Cover', version: 1, root }];
    section.components = Array.from({ length: 17 }, (_, i) => ({
      id: 'cover-' + i, type: 'hero', version: root.version, sharedId: 'shared-hero', props: {}, settings: {},
    }));
    const command = { op: 'forget', definition: 'shared-hero' };
    const result = operate({ ...base, project: p, action: 'apply', steps: [{ pageId: page.id, command }] });
    expect(result).toMatchObject({ok: false, error: {code: 'STEP', message: expect.stringMatching(/expansion/) }});
    expect(p.sharedComponents).toHaveLength(1);
  });

  it('fails closed on unknown commands, invalid references, non-integer gaps and prototype keys', () => {
    for (const command of [
      { op: 'run', id: 'foo' },
      { op: 'set', id: '@0', key: '__proto__', value: {} },
      { op: 'set', id: '@0', key: 'constructor', value: true },
      { op: 'insert', type: 'note', index: 0.3, parent },
      { op: 'remove', id: '@0', unexpected: 1 },
      { op: 'design', ids: ['@0'], at: 'base', patch: { invalid: null } },
    ]) {
      expect(operate({ ...base, action: 'apply', steps: [{ pageId, command }] })).toMatchObject({
        ok: false, error: { code: 'REQUEST' },
      });
    }
    for (const command of [
      { op: 'remove', id: '@99' },
      { op: 'set', id: '@0', key: 'title', value: [] },
      { op: 'set', id: '@2', key: 'title', value: 'overwrite a bound output' },
      { op: 'set', id: '@0', key: 'level', value: 'invalid' },
    ]) {
      const rejected = operate({ ...base, action: 'apply', steps: [...steps, { pageId, command }] });
      expect(rejected).toMatchObject({ ok: false, error: { code: 'STEP', path: 'steps.6' } });
      expect(rejected).not.toHaveProperty('project');
    }
  });

  it('does not emit private sections, source snapshots or executable HTML in a public preview', () => {
    const p = fromTemplate(0);
    const [page] = p.pages;
    page.sections[0].components[0].props.description.value = '<script>alert("canary")</script><p>Welcome</p>';
    page.sections[1].status = 'private';
    const request = { ...base, action: 'export', format: 'html', project: p, pageId: page.id };
    const result = operate(request);
    if (!result.ok || result.action !== 'export') throw Error(JSON.stringify(result));
    expect(result.text).toContain('Welcome');
    expect(result.text).not.toMatch(/canary|<script|People &amp; water|Office hours/);
    expect(result).not.toHaveProperty('project');
    page.status = 'private';
    expect(operate(request)).toMatchObject({ ok: false, error: { code: 'EXPORT' } });
  });
});
