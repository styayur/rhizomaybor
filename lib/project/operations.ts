import { createHash } from 'node:crypto';
import { z } from 'zod';
import { blankProject } from './blank';
import { transact, type EditCommand, type EditEvent } from './commands';
import { choices } from './design';
import { projectSection, textPorts } from './expression';
import { sanitizeServerHtml } from './html-server';
import { migrateProject } from './migrations';
import { commandSchema, operationSchema, type OperationRequest } from './operation-schema';
import { exportProse } from './portable';
import { COMPONENT_REGISTRY, SECTION_REGISTRY } from './registry';
import { SCHEMA_VERSION, siteProjectSchema, type SiteProject } from './schema';
import { parents, resolveNode, walk } from './tree';
import { assertValidProject } from './validation';

export { operationSchema, type OperationRequest };

function capabilities() {
  const options = { reused: 'ref', io: 'input' } as const;
  return structuredClone({
    actions: operationSchema.options.flatMap(({shape: {action}}) => 'options' in action ? action.options : [action.value]),
    commands: commandSchema.options.flatMap(({shape: {op}}) => 'options' in op ? op.options : [op.value]),
    requestSchema: z.toJSONSchema(operationSchema, options),
    projectSchema: z.toJSONSchema(siteProjectSchema.extend({ schemaVersion: z.literal(SCHEMA_VERSION) }), options),
    components: COMPONENT_REGISTRY,
    sections: SECTION_REGISTRY,
    styles: choices,
  });
}

// Input size alone cannot bound a batch of subtree copies or detaching every
// instance of one large shared definition. Charge expansion before materializing it.
const expansionLimit = 32 * 1024 * 1024;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

function checkInstances(project: SiteProject, definition?: string) {
  if (!project.sharedComponents?.length) return;
  const sizes = new Map(project.sharedComponents
    .filter(d => !definition || d.id === definition)
    .map(d => [d.id, bytes(d.root)]));
  let total = 0;
  for (const page of project.pages) for (const section of page.sections) {
    for (const {node} of walk(section.components)) {
      if (node.sharedId) total += sizes.get(node.sharedId) ?? 0;
      if (total > expansionLimit) throw Error('Shared instance expansion exceeds 32 MiB.');
    }
  }
}

// Object key order is immaterial. Lists keep their document order, including child positions.
function digest(value: unknown) {
  const json = JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item);
  return createHash('sha256').update(json).digest('hex');
}

// Display-only JSON Pointers. Show an ordered list as one change if its membership changes.
type Change = { path: string; before?: unknown; after?: unknown };
function diff(before: unknown, after: unknown, path = '', changes: Change[] = []) {
  if (before === after) return changes;
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length &&
      before.every((v, i) => v?.id === after[i]?.id)) {
    before.forEach((v, i) => diff(v, after[i], path + '/' + i, changes));
  } else if (before && after && typeof before === 'object' && typeof after === 'object' &&
      !Array.isArray(before) && !Array.isArray(after)) {
    const a = before as Record<string, unknown>, b = after as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      diff(Object.hasOwn(a, key) ? a[key] : undefined, Object.hasOwn(b, key) ? b[key] : undefined,
        path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'), changes);
    }
  } else changes.push({ path, before, after });
  return changes;
}

function query(project: SiteProject, filter: Extract<OperationRequest, { action: 'query' }>) {
  let remaining = expansionLimit;
  const pages = project.pages.filter(page => !filter.pageId || page.id === filter.pageId);
  const components = pages.flatMap(page =>
    parents({ ...page, sections: page.sections.map(projectSection) }).flatMap(parent =>
      parent.items.flatMap((node, index) => {
        if ((filter.id && node.id !== filter.id) || (filter.type && node.type !== filter.type)) return [];
        const { id, type, props, settings, sharedId, bindings, design } = resolveNode(project, node);
        const row = {
          pageId: page.id, sectionId: parent.section.id, parent: parent.id, index,
          id, type, props, settings, sharedId, bindings, design, ports: textPorts(node).map(p => p.key),
        };
        remaining -= bytes(row);
        if (remaining < 0) throw Error('Query exceeds 32 MiB. Filter by pageId, type or id.');
        return [row];
      })));
  return {
    pages: pages.map(({id, status, title, sections}) => ({
      id, status, title,
      sections: sections.map(({id, status, layout, design, components}) => ({
        id, status, layout, design, count: components.length,
      })),
    })),
    components,
    definitions: project.sharedComponents ?? [],
  };
}

function resolveReferences(input: EditCommand, previous: EditEvent[]) {
  function resolve(id: string) {
    if (!id.startsWith('@')) return id;
    const first = previous[Number(id.slice(1))]?.ids[0];
    if (!first) throw Error('No previous selection for ' + id);
    return first;
  }
  const command = { ...input };
  if ('id' in command) command.id = resolve(command.id);
  if ('ids' in command) command.ids = command.ids.map(resolve);
  if ('parent' in command) command.parent = resolve(command.parent);
  if (command.op === 'bind' && command.source) {
    command.source = { ...command.source, id: resolve(command.source.id) };
  }
  return command;
}

type Diagnostic = {
  code: 'REQUEST' | 'PROJECT' | 'CONFLICT' | 'STEP' | 'EXPORT';
  path: string;
  message: string;
};

function rejected(code: Diagnostic['code'], path: string, reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason);
  return { ok: false, version: 1, error: { code, path, message } } as const;
}
function success<Action extends string, Body extends object>(action: Action, body: Body) {
  return { ok: true, version: 1, action, ...body } as const;
}

/** Pure, local Node API over JSON values. The caller owns every snapshot and all file I/O. */
export function operate(input: unknown) {
  try {
    const parsed = operationSchema.safeParse(structuredClone(input));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return rejected('REQUEST', issue.path.join('.') || 'request', issue.message);
    }
    const request = parsed.data;
    if (request.action === 'describe') return success(request.action, capabilities());

    const { project, steps: migrations } = request.action === 'create'
      ? { project: blankProject(request), steps: [] } : migrateProject(request.project);
    const { warnings } = assertValidProject(project, request.action === 'validate'
      ? { forExport: request.forExport } : {});
    const revision = digest(project);
    if ('revision' in request && request.revision && request.revision !== revision) {
      return rejected('CONFLICT', 'revision', 'Project changed. Query the latest document and preview again.');
    }

    switch (request.action) {
      case 'create':
      case 'import':
        return success(request.action, { project, revision, migrations, warnings });
      case 'validate':
        return success(request.action, { revision, migrations, warnings });
      case 'query':
        return success(request.action, { revision, ...query(project, request) });
      case 'export': {
        const page = project.pages.find(p => p.id === request.pageId);
        if (!page) return rejected('EXPORT', 'pageId', 'Page not found.');
        try {
          checkInstances({ ...project, pages: [{ ...page, sections: page.sections.filter(s => s.status === 'published') }] });
          return success(request.action, { revision, format: request.format,
            ...exportProse(project, page, request.format, sanitizeServerHtml) });
        } catch (error) {
          return rejected('EXPORT', 'project', error);
        }
      }
      case 'restore': {
        const snapshot = migrateProject(request.snapshot).project;
        assertValidProject(snapshot);
        if (snapshot.id !== project.id) return rejected('CONFLICT', 'snapshot.id', 'Different project.');
        return success(request.action, {
          project: snapshot, revision: digest(snapshot), changes: diff(project, snapshot),
        });
      }
    }

    const events: EditEvent[] = [];
    let candidate = project;
    const budget = bytes(project) + expansionLimit;
    const steps = request.action === 'replay' ? request.events : request.steps;
    for (const [i, step] of steps.entries()) {
      try {
        const command = resolveReferences(step.command, events);
        const seed = digest([revision, i, step.pageId, command]);
        let n = 0;
        const allocate = () => 'op-' + seed.slice(0, 24) + '-' + n++;
        const replay = request.action === 'replay' ? request.events[i] : undefined;
        if (command.op === 'forget') checkInstances(candidate, command.definition);
        const result = transact(candidate, step.pageId, command, replay?.allocations, allocate);
        if (!result.ok) throw Error(result.error);
        if (replay && digest(result.event) !== digest(replay)) throw Error('Replay selection mismatch.');
        if (bytes(result.project) > budget) throw Error('Batch expansion exceeds 32 MiB.');
        candidate = result.project;
        events.push(result.event);
      } catch (error) {
        return rejected('STEP', (request.action === 'replay' ? 'events.' : 'steps.') + i, error);
      }
    }
    const report = { baseRevision: revision, revision: digest(candidate), events, changes: diff(project, candidate) };
    return request.action === 'preview'
      ? success(request.action, report)
      : success(request.action, { ...report, project: candidate });
  } catch (error) {
    return rejected('PROJECT', 'project', error);
  }
}

export type OperationResponse = ReturnType<typeof operate>;
