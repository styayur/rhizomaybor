# Migration Guide

## From Digital Garden Engine content

The migration script uses the legacy content layout. Run it from the engine root with a **new output path outside the checkout**. It overwrites an existing output file. Without `--output`, it replaces the tracked example project.

Try the example first. The following commands read published documents from `examples/content`, then validate the generated project.

```bash
npm run project:migrate -- --source examples/content --output ../rhizomaybor-local/public.json
npm run project:validate -- --project ../rhizomaybor-local/public.json
```

For your own site, replace `examples/content` with the directory containing `published/`. With `--include-unpublished`, the script also reads `drafts/posts`, `private/posts` and `private/projects`. Keep this second file private. Back up the entire original site separately.

```bash
npm run project:migrate -- --source examples/content --include-unpublished --output ../rhizomaybor-local/private.json
```

The generated project contains:

- pages derived from the existing site structure;
- content documents from Markdown and MDX files;
- format metadata;
- an HTML About document that demonstrates round-trip preservation;
- the current theme and navigation as editable model records;
- the sample asset `published/assets/leaf.svg`, if present.

Copy other assets separately and verify references before publishing.

## Legacy directory contract

Published content remains under:

```text
content/
├── published/
├── drafts/
└── private/
```

Only `published/` enters the public build, and frontmatter status must agree with the directory.

The existing content contract is documented in [content-schema.md](content-schema.md).

## Schema migration

Projects declare `schemaVersion`. The current migration path is:

```text
0.1.0 → 0.5.0
```

Unsupported newer schema versions fail closed. Migration preserves unknown fields through open objects and records applied steps in `migrations`.

## Moving from `digital-garden-engine`

The repository is now `rhizomaybor`.

- package name: `rhizomaybor`
- project schema: `0.5.0` (the application has its own version)
- editor route: `/editor/`
- project file: `rhizomaybor.project.json`
- desktop project copy: `.rhizomaybor/project.json`
- legacy content commands: unchanged where documented

Update old clone URLs:

```bash
git remote set-url origin https://github.com/styayur/rhizomaybor.git
```

## Preserve user changes

When migrating an existing site:

1. work on a branch;
2. back up content and configuration;
3. run the legacy content validation and publication tests;
4. run migration into a separate output file;
5. inspect generated page and document IDs;
6. validate the project;
7. export an editable project archive;
8. extract it with an independent 7z tool;
9. rebuild the static site;
10. compare navigation, assets and publication boundaries.
