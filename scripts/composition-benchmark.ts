// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fromTemplate } from '../lib/project/templates';
import { createComponent, createSection, generateId } from '../lib/project/registry';
import { transact, type EditCommand } from '../lib/project/commands';
import { readFragment } from '../lib/project/fragments';
import { importProjectJson, serializeProject } from '../lib/project/project-io';

const file = process.argv[2] ?? '.build/ropb/composition.json';
const samples: { op: string; size: number; ms: number; heapUsed: number }[] = [];
let completed = false;
try {
  const source = readFragment(fs.readFileSync('examples/field-journal.fragment.json', 'utf8'));
  let project = fromTemplate(0);
  const page = project.pages[0];
  page.sections = Array.from({ length: 50 }, () => ({
    ...createSection(),
    components: Array.from({ length: 20 }, () => createComponent('heading')),
  }));
  const section = page.sections[0];
  const ids = section.components.map((c) => c.id);
  function run(command: EditCommand, size = 1000) {
    const start = performance.now();
    const result = transact(project, page.id, command);
    samples.push({
      op: command.op,
      size,
      ms: performance.now() - start,
      heapUsed: process.memoryUsage().heapUsed,
    });
    if (!result.ok) throw Error(result.error);
    project = result.project;
    return result.event.ids;
  }
  for (let n = 0; n < 30; n++) {
    const [id] = run({ op: 'group', ids });
    assert.deepEqual(run({ op: 'ungroup', id }), ids);
    run({ op: 'design', ids, at: 'base', patch: { padding: n % 2 ? '8px' : '4px' } });
  }
  let [tip] = run({ op: 'group', ids });
  for (let i = 1; i < 7; i++) [tip] = run({ op: 'group', ids: [tip] });
  assert.equal(transact(project, page.id, { op: 'group', ids: [tip] }).ok, false);
  run({ op: 'storeFragment', name: source.name, category: source.category, roots: [source.root] });
  for (const size of [10, 100, 500]) {
    const entries = project.sharedComponents!;
    while (entries.length < size)
      entries.push({
        id: generateId('shared'),
        name: 'Observation ' + entries.length,
        version: 1,
        root: createComponent('quote'),
      });
    const definition = entries.at(-1)!.id;
    for (let i = 0; i < 10; i++) {
      const [id] = run({ op: 'instance', definition, parent: section.id, index: 0 }, size);
      run({ op: 'deleteMany', ids: [id] }, size);
    }
    const text = serializeProject(project);
    assert.deepEqual(JSON.parse(serializeProject(importProjectJson(text).project)), JSON.parse(text));
  }
  completed = true;
} finally {
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        sha:
          process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
        node: process.version,
        platform: process.platform,
        completed,
        samples,
      },
      null,
      2,
    ),
  );
}
