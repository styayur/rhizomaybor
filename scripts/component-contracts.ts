/** Emit the input schemas and build-time capability inventory. */
import { z } from 'zod';
import fs from 'node:fs';
import { siteProjectSchema, SCHEMA_VERSION } from '../lib/project/schema';
import { fragmentSchema } from '../lib/project/fragments';
import { COMPONENT_REGISTRY } from '../lib/project/registry';

const dir = 'docs/contracts';
fs.mkdirSync(dir, { recursive: true });
function emit(name: string, value: unknown) {
  const file = dir + '/' + name + '.json';
  const bytes = JSON.stringify(value, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== bytes)
      throw Error('Stale contract ' + file);
  } else fs.writeFileSync(file, bytes);
}
const options = { reused: 'ref', io: 'input' } as const;
emit(
  'project-' + SCHEMA_VERSION,
  z.toJSONSchema(siteProjectSchema.extend({ schemaVersion: z.literal(SCHEMA_VERSION) }), options),
);
emit('fragment-1', z.toJSONSchema(fragmentSchema, options));
emit(
  'components',
  COMPONENT_REGISTRY.map(({ defaultProps, ...capability }) => capability),
);
