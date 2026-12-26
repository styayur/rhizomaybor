# Architecture

Rhizomaybor has one persisted project model and three consumers:

```text
                SiteProject JSON
                       │
       ┌───────────────┼────────────────┐
       │               │                │
 Online editor    Desktop shell    Static generator
  /editor/         Tauri 2          build-project
       │               │                │
       └───────────────┴────────────────┘
                       │
                 Export manifest
                       │
               genuine 7z archives
```

The rendered DOM is a projection of the model. Clicking the preview produces model events; it does not write arbitrary DOM mutations into persistence.

## Core layers

### 1. Project schema

`lib/project/schema.ts` defines versioned Zod schemas for the shared model. The current schema and project version are `0.5.0`.

Unknown fields are retained through open object schemas. This prevents a newer project from losing information merely because an older editor does not understand it.

### 2. Migration and validation

`lib/project/migrations.ts` performs explicit version migration and records every applied step. Unsupported future versions fail closed.

`lib/project/validation.ts` checks:

- duplicate IDs and page paths;
- supported section layouts and component placement;
- property types and numeric limits;
- missing assets and linked documents;
- internal links;
- publication constraints;
- suspicious credential-shaped values.

### 3. Editor state

`lib/project/editor-state.ts` contains immutable operations for:

- component property changes;
- component/section/card ordering;
- section and page configuration;
- theme and navigation changes;
- content-document updates;
- undo, redo and saved baselines.

The Immediacy shell resolves commands from the current project, selection and registry. Menu items, toolbar buttons, structure rows and keyboard shortcuts use those commands. The current field and card index are transient selection data. Page and component copies receive new structural IDs. Image width, crop and link use optional component settings. No project migration is needed.

The React reducer owns the current `SiteProject`, history, baseline and dirty comparison. The editor keeps [recovery copies](STORAGE.md) in IndexedDB, keyed by project ID and guarded by revisions.

### 4. Rendering

`lib/project/render-site.ts` is a pure HTML renderer shared by:

- editor preview;
- standalone website generation;
- publishable archive generation.

During inline edits the frame keeps its current document. Native composition and selection stay in the browser. Each committed input updates a typed model field and shares one history group until editing ends. Only HTML that survives the existing sanitizer can be edited inline. Source-sensitive content stays in the advanced editor. The editable shell alone adds selection CSS and drag targets.

The preview runs inside an iframe with `sandbox="allow-same-origin"`. Parent-side event delegation attaches selection and drag-and-drop behavior without enabling scripts inside the frame.

### 5. Export

`lib/project/export.ts` creates two validated output modes:

- `project`: complete editable source and publication state;
- `website`: only approved public output.

Both plans include `export-manifest.json` with schema version, project version, file inventory, byte sizes and SHA-256 checksums.

`lib/project/archive.ts` creates real 7z containers. The browser loads the 7-Zip 24.09 UMD/WASM runtime from local static assets; Node commands use the same package.

## Online editor

The online editor is a static Next.js client route. It may use browser file APIs and browser storage, but it has no server-side write path and no embedded repository credentials.

GitHub Pages serves the application beneath `/rhizomaybor`. `next.config.mjs` applies `basePath` and `assetPrefix`; the Playwright subpath test verifies real asset loading and editor startup.

## Desktop shell

The desktop application is a Tauri 2 shell around the same static application. It uses WebView2 on Windows and adds Rust commands for constrained local filesystem writes:

- save the project into `.rhizomaybor/project.json` and `rhizomaybor.project.json`;
- load an existing project file;
- write generated site or export files beneath a selected root;
- reject absolute paths and parent traversal.

No separate desktop editor implementation exists.

## Publication boundary

For legacy Markdown/MDX content:

1. only `published/` enters staging;
2. frontmatter must agree with the directory;
3. admin and API route directories are excluded from the public build;
4. `artifact-audit` rejects canaries, secrets, source maps and forbidden routes.

For project-model websites:

1. only published pages are rendered;
2. only published sections enter a page;
3. only published content documents are emitted as standalone documents;
4. only published assets with embedded data are written;
5. excluded draft/private records are recorded in the export manifest.

## Failure behavior

- Invalid import: rejected before replacing the current project.
- Unsupported schema: rejected.
- Unknown component: blocking validation error.
- Unsupported layout placement: rejected by the editor and validator.
- Future incompatible component: retained as source data but blocks website export until supported.
- Archive failure: no success message; the generated bytes are surfaced only after the WASM call returns.
