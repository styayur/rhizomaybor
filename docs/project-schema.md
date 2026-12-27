# Project Schema

Synthesis retains Schema 0.5.0. A local component may have `bindings` keyed by destination field name. Each entry contains a source `id`, source `key`, `transform` (mirror, uppercase or count), `prefix` and `suffix`. Consult the [generated input contract](contracts/project-0.5.0.json) and run [semantic validation](operations.md) to check references. Only exposed text ports within the same section qualify. Adaptive grids add three values to `columns` and optional `trackMin` in the existing breakpoint layers. See [compatibility and backup advice](user-guide.md#connected-notebooks).

Rhizomaybor v0.9.0 retains `schemaVersion: "0.5.0"`.

The canonical file is `rhizomaybor.project.json`. The desktop shell also stores a copy at `.rhizomaybor/project.json`.

## Top-level SiteProject

```ts
type SiteProject = {
  schemaVersion: string;
  projectVersion: string;
  id: string;
  slug: string;
  name: string;
  description: string;
  status: 'published' | 'draft' | 'private';
  createdAt: string;
  updatedAt: string;
  config: SiteConfig;
  theme: Theme;
  navigation: Navigation;
  pages: Page[];
  sharedComponents?: { id: string; version: 1; name: string; category?: string; root: Component }[];
  contentDocuments: ContentDocument[];
  assets: Asset[];
  contentRefs: ContentDocumentRef[];
  migrations: string[];
  metadata: Record<string, unknown>;
};
```

Objects use open schemas. Unknown fields survive validation and round-trip operations.

## Optional visual fields since Expressivity

Existing 0.5.0 records require no rewrite. Use a current editor for extended projects. Earlier renderers cannot interpret shared overrides or layout declarations. An older editor may reject unknown block types. Keep an editable backup.

- A local container holds an ordered `blocks: Component[]`. Up to 48 children and eight component levels are permitted. Existing section capacities remain in force. Each section or block may have `design` with base, tablet and mobile maps. See [the typed vocabulary](../lib/project/design.ts) for accepted values.
- The optional project array `sharedComponents` stores entries with id, name, version 1 and root. The root is an ordinary tree with no shared references. This prevents indirect and direct cycles. An instance uses its own stable id, matching type and sharedId. Props and settings override the root by key. Design overrides merge per breakpoint. Children resolve from the definition.
- Shared definitions are project source. The renderer expands an instance in its destination context. An unplaced definition never produces a page. The library has no separate publication status. Publishing an instance authorises its shared text. Private linked documents and assets remain withheld.
- Unknown data survives at open schema boundaries. The design grammar, definition version and supported component types are closed. Invalid extended data fails validation before import, recovery or export.

## IDs

Stable IDs:

- start with a lowercase letter;
- contain lowercase letters, numbers, `_` or `-`;
- are 3–96 characters long;
- are unique within their relevant inventory.

Adding or editing items preserves existing IDs. Moving an item never changes its ID.

## ComponentProperty

A property wraps a value explicitly:

```json
{
  "id": "prop-title",
  "key": "title",
  "type": "text",
  "value": "A place for ideas",
  "label": "Title",
  "preserveUnknown": true
}
```

Supported property types:

- `text`
- `rich-text`
- `html`
- `image`
- `link`
- `boolean`
- `number`
- `select`
- `color`
- `card-list`
- `json`

The wrapper prevents an editor from confusing content with layout or theme state and makes unsupported values preservable.

## Publication status

`published`, `draft` and `private` apply to projects, pages, sections, content documents and assets.

Website export emits only published data. Editable project export retains all statuses.

## ContentDocument

```ts
type ContentDocument = {
  id: string;
  kind: 'page' | 'post' | 'project' | 'library' | 'about' | 'custom';
  slug: string;
  title: string;
  description: string;
  date?: string;
  updatedAt?: string;
  tags: string[];
  status: PublicationStatus;
  format: 'markdown' | 'mdx' | 'html';
  body: string;
  sourceFormat?: 'markdown' | 'mdx' | 'html';
  unsupportedHtml: string[];
  metadata: Record<string, unknown>;
};
```

`format` and `sourceFormat` are explicit. HTML is not silently converted to Markdown. `unsupportedHtml` records structures that should remain available in source editing.

## Theme boundaries

Theme editing is intentionally bounded:

- colors must be six-digit hex values;
- heading/body families are `serif`, `sans` or `mono`;
- scale is `compact`, `balanced` or `expressive`;
- spacing is `compact`, `cozy` or `spacious`;
- radius is `none`, `soft` or `round`;
- content width is `narrow`, `regular` or `wide`.

## Validation

Run:

```bash
npm run project:validate -- --project examples/project/rhizomaybor.project.json
```

Validation is shared by import, editor export and the CLI generator. Encoding tests cover unknown-field retention and migration behavior.

## Composition and portable fragments

The [project input schema](contracts/project-0.5.0.json), [fragment input schema](contracts/fragment-1.json) and [component registry](contracts/components.json) are generated from the TypeScript definitions. Run `npx tsx scripts/component-contracts.ts --check` to detect drift. JSON Schema validates shape. Use `importProjectJson` and `validateProject` for migration, unique identities, references, layout, capacity, supported versions and publication checks. See [architecture](architecture.md) and [migration](migration.md).

A section owns an ordered list. Only local containers own child lists, with at most 48 children and eight levels including resolved definitions. A linked instance stores a matching type and a project-local sharedId. It inherits its source, with local root overrides. A definition cannot itself contain links. Removing a definition detaches all its instances in one transaction. Changing a source affects linked instances immediately. Keep an editable backup. Unknown local components retain their opaque properties for repair and block public export.

Try [Observation prompt](../examples/field-journal.fragment.json) in the project menu's Fragment library. A fragment v1 has one independent root and a 4 MiB UTF-8 limit including JSON formatting. Exporting a group resolves links. Project-specific media and document references require the complete project. Review all links and paths in external content before inserting it. On import, collections evaluate against the receiving project.

## Transaction and error contract

`transact(project, pageId, command)` validates a copy before returning a replacement. A destination index is a gap in the original child list. Sibling moves follow document order. Overlapping or missing IDs, invalid slots and over-depth results leave the input intact. The success event records the command, affected selection IDs and freshly allocated identities. To reproduce an operation on the same starting tree use `transact(project, event.pageId, event.command, event.allocations)`. Missing or unused allocations fail. Retain events privately since commands can include source content. The application history stores snapshots, independently of this in-memory replay contract.

|Boundary|Result|Recovery|
|---|---|---|
|Project load|JSON or migration exception, validation issues with path and severity|Keep the current project. Repair a copy or open a supported version.|
|Edit|Discriminated result with ok false, original project and error text|Correct selection, capacity or destination and retry.|
|Fragment|Syntax, schema, size or portability exception|Keep the project. Detach dependencies or transfer the complete project.|
|Prose export|Validated text with warnings, or a publication exception|Use editable JSON or 7z for structural fidelity. Review [export formats](export-format.md).|

Run `npx tsx scripts/composition-benchmark.ts measurements.json` to measure 30 cycles of grouping, ungrouping and bulk design on 1,000 blocks, the depth boundary and library sizes of 10, 100 and 500. These are model transactions including validation and cloning. UI latency and heap after collection are measured separately by [ROPB](assurance.md).
