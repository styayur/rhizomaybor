# Local operations protocol v1

Use Node 22 with the dependencies installed from the repository root. The editor and this local interface share [transactions](../lib/project/commands.ts), [project validation](project-schema.md) and [page export](export-format.md). No GUI, server or provider account is needed.

```sh
node --import tsx scripts/operate.ts describe
node examples/automation/estuary.mjs > estuary.project.json
npm run project:validate -- --project estuary.project.json
```

Choose a fresh destination for the example. The shell redirects stdout and can truncate an existing file. Open the resulting JSON in the editor. Rename the heading in **Mudflat hours**. Its companion's title follows the reading time. Resize the page to see the observations regroup.

[The independent client](../examples/automation/estuary.mjs) imports only Node built-ins. It discovers supported actions, previews a design, applies it and tries editing a computed title. It follows the reported dependency to correct the source, reopens the project and verifies the public HTML. The receipt goes to stderr. The editable project goes to stdout.

## Calling the runtime

Pipe a single UTF-8 JSON object to `node --import tsx scripts/operate.ts`. Read one JSON result from stdout. Exit 0 means `{ok:true,version:1,action,...}`. Exit 1 returns `{ok:false,version:1,error:{code,path,message}}`. The CLI accepts at most 32 MiB per request including all snapshots. The runtime limits component query rows, project growth in a batch and shared root expansion during page export or removal of a definition to 32 MiB each. Filter large queries by page or component. The CLI takes no filesystem paths from a request. The caller controls save locations, backup policy, subprocess timeout and memory limits.

For a TypeScript client in Node use the [programmatic API](../lib/project/operations.ts).

```ts
import { operate, type OperationRequest, type OperationResponse } from './lib/project/operations';

const request: OperationRequest = {
  version: 1, action: 'create', id: 'tide-notes', title: 'Mudflat hours',
  createdAt: '2026-10-14T06:15:00Z', status: 'published',
};
const created: OperationResponse = operate(request);
if (created.ok && created.action === 'create') {
  const { project, revision } = created;
  const [page] = project.pages;
  const commands = [
    { op: 'insert', type: 'heading', parent: page.sections[0].id, index: 0 },
    { op: 'set', id: '@0', key: 'title', value: '06:15 · 盐沼' },
  ];
  const steps = commands.map(command => ({ pageId: page.id, command }));
  const result = operate({ version: 1, action: 'preview', project, revision, steps });
  if (!result.ok) throw Error(result.error.path + ' ' + result.error.message);
}
```

Every request includes `version: 1` and `action`. Supply the complete editable `project` object except when creating or discovering. Send a saved JSON document as the value of `project`. Keep the project returned by import for subsequent operations. This normalizes defaults and legacy migration timestamps once.

| Action | Additional input | Success payload |
| --- | --- | --- |
| describe | None | Actions, commands, request and current project JSON Schemas, component properties, section rules and style choices |
| create | Stable id, title, ISO createdAt and explicit status | New project, revision, migrations and warnings. Status applies to the home page and empty content section too. |
| import | None | Validated project, revision, migrations and warnings including opaque component warnings |
| query | Optional pageId, component id and type filters | Revision, page and section inventory, component positions, resolved props, settings, design, bindable text field keys in ports, bindings, sharedId and project definitions |
| validate | Optional forExport set to project or website | Revision, migrations and validation warnings. Errors fail the call. |
| preview | steps and optional revision | baseRevision, resulting revision, events and changes. Nothing is saved. |
| apply | Same as preview | Same report plus the complete replacement project |
| replay | Original base revision in revision and the returned events | Validated result, revisions, events and changes using recorded identity allocations |
| restore | Current revision and snapshot of the same project | Validated replacement project, revision and changes |
| export | Published pageId and format set to html or markdown | Revision, format, sanitized public page text and warnings. HTML includes layout for a local preview. |

## Editing, history and recovery

A batch holds 1–128 steps, each `{pageId,command}`. Discover the exact available commands and arguments from `describe.requestSchema`. Use `query` to find IDs. Destination indices are zero-based gaps before removal. An ID such as `@2` refers to the first selected ID returned by step 2, counting from zero. References work in command id, ids, parent and source.id. Missing selections fail. References never expand inside text. A group can receive several sibling IDs in one step.

```json
{
  "op": "bind", "id": "@3", "key": "title",
  "source": { "id": "@0", "key": "title", "transform": "mirror", "prefix": "Sound map / ", "suffix": "" }
}
```

Only link supported local text fields in one section. Query resolves computed values and identifies the source. Change its source or send bind with source set to null before editing a bound output. Use design with a breakpoint and a patch. A null style clears that override. The [design vocabulary](../lib/project/design.ts) validates numeric ranges as well as named choices.

Use the same normalized base, ordered steps and runtime version for preview and apply. Identical edits allocate the same IDs. Each step passes through the editor's transaction validator. One failure discards the entire batch. Events record concrete commands and allocated IDs. Changes use JSON Pointer paths with before and after values. A reordered or resized list appears as one change. These paths are for review only.

Keep the original project locally for undo. Pass the latest project and revision to restore with the original as snapshot. Restore the resulting state with the edited snapshot to redo. Alternatively replay the events against the original project with its original revision. Store a branch as a base snapshot plus the events you want to retain. Revisions are SHA-256 digests of normalized JSON with sorted object keys. They check the document supplied in the request. A caller writing to disk must still check for concurrent edits before replacing a file.

| Error code | Recovery |
| --- | --- |
| REQUEST | Correct the indicated field against the schema. Remove extra keys. |
| PROJECT | Repair a separate copy using the migration or validation diagnostic. |
| STEP | Locate the zero-based failed step, query the unchanged base, fix the command and retry the whole batch. |
| CONFLICT | Reopen the current project, check its identity and preview against its current revision. |
| EXPORT | Check publication status and resolve unsupported content before exporting. |

Project snapshots, queries, changes, events and diagnostics may contain private material. Protect them like the original project. Publish only reviewed public output. For complete site assets, use [the standalone builder](../README.md#build-a-standalone-website). For editable 7z files, use the editor's guarded import and save a JSON copy.

The protocol uses [Zod JSON Schema generation](https://zod.dev/json-schema) for shape discovery. [JSON Patch](https://www.rfc-editor.org/info/rfc6902/) informed the ordered, abort-on-error design. Editing addresses stable component IDs to preserve the editor's validation rules and identity semantics through moves.
