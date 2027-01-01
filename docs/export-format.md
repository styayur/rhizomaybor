# Export Format

Rhizomaybor exports one of two intents: a **project** archive for continuing to
edit, or a **website** archive for deployment. The project archive is 7z. The
website archive is offered as a standard ZIP, or as 7z when a smaller file
matters more than opening it with built-in tools.

Both containers are written by the same bundled 7-Zip WASM build from the same
export plan, so the website ZIP and the website 7z carry identical files,
identical bytes and the same manifest. Choosing a container never changes which
content is published.

## Common requirements

- real container format, detected from the file signature;
- `export-manifest.json` at the archive root;
- manifest version `1.0.0`;
- project version;
- schema version;
- archive mode;
- creation timestamp;
- build information;
- file inventory;
- byte sizes;
- SHA-256 checksums;
- excluded publication records where applicable.

## Editable project archive

Root files include:

```text
rhizomaybor.project.json
README.txt
assets/...
export-manifest.json
```

All publication statuses and original source formats remain in the project JSON. This is the archive to import into Rhizomaybor later.

This archive is not intended for direct public deployment.

## Publishable website archive

Root files include:

```text
index.html
404.html
.nojekyll
writing/.../index.html
projects/.../index.html
library/.../index.html
about/index.html
assets/site.css
assets/site.js
assets/... (published embedded assets)
export-manifest.json
```

Only published pages, sections, documents and assets are emitted. Draft and private records appear only as manifest `excluded` entries.

## Verification

The test suite:

1. creates the project archive and both website containers;
2. checks each file signature (`37 7A BC AF 27 1C` or `50 4B 03 04`);
3. extracts with an independently installed archive tool;
4. verifies the manifest exists;
5. verifies every manifest inventory path exists and its byte size matches;
6. verifies the website ZIP and website 7z extract to the same paths with byte-identical content, apart from the manifest `createdAt` stamp of each run;
7. checks that `index.html` exists for website mode;
8. rebuilds a website from an extracted editable project;
9. checks draft/private canaries are absent from website exports.

Manual verification:

The commands below use `release-output/` as a scratch directory. Export removes matching archives and checksums for the same mode and format there. Keep backups elsewhere. To change the destination, pass `-- --output PATH` to an export script and adjust the paths below. Replace `<archive>` with the generated base name. Verification requires a separate 7-Zip installation.

```bash
npm run export:project
npm run verify:7z -- release-output/<archive>.7z project
npm run export:website
npm run verify:7z -- release-output/<archive>.7z website
npm run export:website -- --format zip
npm run verify:7z -- release-output/<archive>.zip website
```

## Why a ZIP is never a renamed 7z

The two containers are distinguished by their leading bytes, and the tests assert
the signature of the container named in the file extension:

```text
7z    37 7A BC AF 27 1C
ZIP   50 4B 03 04
```

A ZIP is offered only as an explicit publish option and is never accepted as a
substitute for the 7z project archive, which is the round-trip editable format.

## Published page exports in 0.9.0

Use the project menu for the current published page. Both page formats omit unpublished sections and unpublished linked sources. The output is a single document. Check link targets and copy relative media if needed.

|Round trip|Expected fidelity|
|---|---|
|Editable project JSON or project 7z|Preserves the model, including source fields and template links.|
|Markdown|Headings, prose and common emphasis remain readable. Tables, formulas, grids and responsive layout can lose structure.|
|HTML|Retains supported generated CSS and ordinary content. No editor handlers or site JavaScript. Reader styles and missing media can change appearance.|
|Reimport Markdown or HTML|Appends one rich-text component after confirmation. It cannot reconstruct grouping, overrides, instance IDs or unpublished content.|

Keep untrusted source separate from the public site. Resolve unsupported component types in a copy before export. The [project contract](project-schema.md) describes the publication checks.
