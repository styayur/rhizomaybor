/**
 * External client for docs/operations.md. Run from the repository root.
 * stdout is the complete editable project, stderr is the verification receipt.
 */
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

function ask(action, fields = {}, expectedFailure = false) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/operate.ts'], {
    input: JSON.stringify({ version: 1, action, ...fields }), encoding: 'utf8',
  });
  if (result.error) throw result.error;
  const response = JSON.parse(result.stdout);
  assert.equal(response.ok, !expectedFailure, response.error?.message);
  assert.equal(result.status, expectedFailure ? 1 : 0);
  return response;
}

const info = ask('describe');
for (const op of ['insert', 'set', 'bind', 'group', 'design']) assert(info.commands.includes(op));
assert(info.styles.columns.includes('lead'));

const { project } = ask('create', {
  id: 'estuary-diary', title: 'Mudflat hours · 潮间时刻',
  status: 'published', createdAt: '2026-10-14T06:15:00Z',
});
const inventory = ask('query', { project });
const { id: pageId, sections } = inventory.pages[0];
const parent = sections[0].id;
const steps = [
  { op: 'insert', type: 'heading', parent, index: 0 },
  { op: 'set', id: '@0', key: 'title', value: '06:15 · 盐沼' },
  { op: 'set', id: '@0', key: 'description', value: '<p>With the tide out, a road of shells joins the two islands.</p>' },
  { op: 'insert', type: 'note', parent, index: 1 },
  { op: 'bind', id: '@3', key: 'title',
    source: { id: '@0', key: 'title', transform: 'mirror', prefix: 'Sound map / ', suffix: '' } },
  { op: 'set', id: '@3', key: 'body', value: '<p>East bank. Reed stems knock in pairs. A curlew calls across the channel.</p>' },
  { op: 'insert', type: 'quote', parent, index: 2 },
  { op: 'set', id: '@6', key: 'text', value: '<p>走到一半，路已经没入水中。</p>' },
  { op: 'group', ids: ['@0', '@3', '@6'] },
  { op: 'design', ids: ['@8'], at: 'base', patch: { display: 'grid', columns: 'lead', trackMin: '220px', gap: '20px' } },
].map(command => ({ pageId, command }));

const preview = ask('preview', { project, steps });
const first = ask('apply', { project, steps, revision: inventory.revision });
assert.equal(first.revision, preview.revision);
const { components: [note] } = ask('query', { project: first.project, type: 'note' });
assert.equal(note.props.title.value, 'Sound map / 06:15 · 盐沼');
function retitle(id) {
  return {
    project: first.project, revision: first.revision,
    steps: [{ pageId, command: { op: 'set', id, key: 'title', value: '06:42 · 盐沼' } }],
  };
}
// Correct a write to a computed field by following the declared source.
const blocked = ask('apply', retitle(note.id), true);
assert.equal(blocked.error.code, 'STEP');
const final = ask('apply', retitle(note.bindings.title.id));
const reopened = ask('import', { project: final.project });
assert.equal(reopened.revision, final.revision);
ask('validate', { project: reopened.project, forExport: 'website' });
const html = ask('export', { project: reopened.project, pageId, format: 'html' });
assert(html.text.includes('Sound map / 06:42 · 盐沼'));
console.error(JSON.stringify({ revision: reopened.revision, pageId, correction: blocked.error, verified: true }));
console.log(JSON.stringify(reopened.project, null, 2));
