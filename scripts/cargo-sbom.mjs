import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const graph = JSON.parse(
  execFileSync(
    'cargo',
    [
      'metadata',
      '--manifest-path',
      'src-tauri/Cargo.toml',
      '--locked',
      '--filter-platform',
      'x86_64-pc-windows-msvc',
      '--format-version',
      '1',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  ),
);
const ref = new Map(graph.packages.map((p) => [p.id, 'pkg:cargo/' + p.name + '@' + p.version]));
const components = graph.packages.map((p) => ({
  type: p.id === graph.resolve.root ? 'application' : 'library',
  name: p.name,
  version: p.version,
  'bom-ref': ref.get(p.id),
  ...(p.source?.startsWith('registry+') ? { purl: ref.get(p.id) } : {}),
  ...(p.license ? { licenses: [{ expression: p.license.replaceAll('/', ' OR ') }] } : {}),
}));
const dependencies = graph.resolve.nodes.map((n) => ({
  ref: ref.get(n.id),
  dependsOn: n.dependencies.map((id) => ref.get(id)),
}));
if (new Set(ref.values()).size !== components.length || !dependencies.length)
  throw Error('Ambiguous Cargo graph');
fs.writeFileSync(
  process.argv[2],
  JSON.stringify(
    {
      bomFormat: 'CycloneDX',
      specVersion: '1.5',
      version: 1,
      components,
      dependencies,
    },
    null,
    2,
  ),
);
