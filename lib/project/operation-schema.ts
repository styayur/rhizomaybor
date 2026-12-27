import { z } from 'zod';
import { bindingSchema, componentSchema, publicationStatusSchema, siteProjectSchema } from './schema';
import { breakpoints, keys } from './design';
import type { EditCommand } from './commands';

const id = siteProjectSchema.shape.id;
const reference = z.union([id, z.string().regex(/^@[0-9]{1,3}$/).describe('First selection ID of an earlier step, zero based')]);
const destination = { parent: reference, index: z.int().nonnegative() };
const ids = z.array(reference).min(1).max(10000);
const roots = z.array(componentSchema).min(1).max(48);
const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/).refine(k => !['constructor', 'prototype'].includes(k));
const name = z.string().trim().min(1).max(100);
const category = z.string().trim().max(48);

export const commandSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('set'), id: reference, key, value: z.json() }),
  z.strictObject({
    op: z.literal('bind'), id: reference, key,
    source: bindingSchema.extend({ id: reference, key }).nullable(),
  }),
  z.strictObject({ op: z.literal('insert'), type: z.string().min(1).max(80), ...destination }),
  z.strictObject({ op: z.literal('instance'), definition: id, ...destination }),
  z.strictObject({ op: z.literal('move'), id: reference, ...destination }),
  z.strictObject({ op: z.literal('moveMany'), ids, ...destination }),
  z.strictObject({ op: z.literal('paste'), roots, ...destination }),
  z.strictObject({ op: z.enum(['copy', 'remove', 'ungroup', 'detach', 'sync', 'resetInstance']), id: reference }),
  z.strictObject({ op: z.enum(['group', 'deleteMany']), ids }),
  z.strictObject({
    op: z.literal('design'), ids, at: z.enum(breakpoints),
    patch: z.partialRecord(z.enum(keys), z.string().nullable()),
  }),
  z.strictObject({ op: z.literal('define'), id: reference, name }),
  z.strictObject({ op: z.literal('storeFragment'), roots, name, category }),
  z.strictObject({ op: z.literal('labelFragment'), definition: id, name, category }),
  z.strictObject({ op: z.literal('forget'), definition: id }),
  z.strictObject({ op: z.literal('editDefinition'), definition: id, node: id, key, value: z.string() }),
]) satisfies z.ZodType<EditCommand>;

const step = z.strictObject({ pageId: id, command: commandSchema });
const event = step.extend({ ids: z.array(id), allocations: z.array(id) });
const version = z.literal(1);
const project = z.record(z.string(), z.unknown()).describe('SiteProject JSON, see projectSchema or import a legacy project');
const revision = z.string().regex(/^[0-9a-f]{64}$/);
const base = { version, project };
export const operationSchema = z.discriminatedUnion('action', [
  z.strictObject({ version, action: z.literal('describe') }),
  z.strictObject({
    version, action: z.literal('create'), id, title: z.string().trim().min(1).max(120),
    createdAt: siteProjectSchema.shape.createdAt, status: publicationStatusSchema,
  }),
  z.strictObject({ ...base, action: z.literal('import') }),
  z.strictObject({ ...base, action: z.literal('validate'), forExport: z.enum(['project', 'website']).optional() }),
  z.strictObject({
    ...base, action: z.literal('query'), pageId: id.optional(), id: id.optional(),
    type: z.string().min(1).max(80).optional(),
  }),
  z.strictObject({
    ...base, action: z.enum(['preview', 'apply']), revision: revision.optional(),
    steps: z.array(step).min(1).max(128),
  }),
  z.strictObject({
    ...base, action: z.literal('replay'), revision, events: z.array(event).min(1).max(128),
  }),
  z.strictObject({ ...base, action: z.literal('restore'), revision, snapshot: project }),
  z.strictObject({ ...base, action: z.literal('export'), pageId: id, format: z.enum(['html', 'markdown']) }),
]);

export type OperationRequest = z.input<typeof operationSchema>;
