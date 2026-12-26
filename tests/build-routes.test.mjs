// The public build moves live source routes aside, so an interrupted run must never cost them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { excludePublicRoutes, exposeSegmentFiles } from '../scripts/lib/build-utils.mjs';

function scratch(routes) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-routes-'));
  for (const file of routes) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file);
  }
  return root;
}

const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');

test('parking the public routes returns them exactly where they were', () => {
  const root = scratch(['app/admin/page.tsx', 'app/api/admin/login/route.ts']);
  const restore = excludePublicRoutes(root);
  assert.equal(fs.existsSync(path.join(root, 'app/admin')), false);
  assert.equal(read(root, '.build/excluded-admin/page.tsx'), 'app/admin/page.tsx');
  restore();
  assert.equal(read(root, 'app/admin/page.tsx'), 'app/admin/page.tsx');
  assert.equal(read(root, 'app/api/admin/login/route.ts'), 'app/api/admin/login/route.ts');
  assert.equal(fs.existsSync(path.join(root, '.build/excluded-admin')), false);
});

test('a copy stranded by a killed build is reclaimed instead of deleted', () => {
  const root = scratch(['.build/excluded-admin/page.tsx']);
  const restore = excludePublicRoutes(root);
  // The stranded tree is pulled back into app/admin and then parked again by the same call, so the
  // copy survives the build instead of being overwritten by it.
  assert.equal(read(root, '.build/excluded-admin/page.tsx'), '.build/excluded-admin/page.tsx');
  restore();
  assert.equal(read(root, 'app/admin/page.tsx'), '.build/excluded-admin/page.tsx');
});

test('a stranded copy that conflicts with live routes stops the build with a fix', () => {
  const root = scratch(['app/admin/page.tsx', '.build/excluded-admin/other.tsx']);
  assert.throws(() => excludePublicRoutes(root), /parked by an interrupted build/);
  assert.equal(read(root, 'app/admin/page.tsx'), 'app/admin/page.tsx');
  assert.equal(read(root, '.build/excluded-admin/other.tsx'), '.build/excluded-admin/other.tsx');
});

test('static prefetch works with nested Windows output and never overwrites an unrelated response', () => {
  const route = 'writing/note/__next.writing/$d$slug/__PAGE__.txt';
  const request = 'writing/note/__next.writing.$d$slug.__PAGE__.txt';
  const root = scratch([route, 'writing/other/file.txt']);
  exposeSegmentFiles(root);
  exposeSegmentFiles(root);
  assert.equal(read(root, request), route);
  assert.equal(read(root, route), route);
  assert.equal(fs.existsSync(path.join(root, 'writing/other.file.txt')), false);
  fs.writeFileSync(path.join(root, request), 'another response');
  assert.throws(() => exposeSegmentFiles(root), /Conflicting static segment/);
  assert.equal(read(root, request), 'another response');
});
