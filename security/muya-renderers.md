# Muya renderer source rebuild

The npm `@muyajs/core` 0.2.0 distribution embeds Mermaid 11.15.0 chunks and two
KaTeX 0.16.47 copies. Changing its dependency resolution alone leaves those
implementations in the application. The editor accepts imported Markdown/MDX,
so diagram and math rendering are real runtime paths.

The local MIT workspace rebuilds the exact upstream v0.2.0 source at
`dfcdb8b757ff41c6e83950e86597daa86a8fc0b7`, preserving licenses and declaration
bytes. `muya-provenance.json` inventories the payload. The build verifies its
hashes and leaves JavaScript dependencies external in the ESM and CJS builds.
The application and editor pin KaTeX 0.19.1. The lockfile also records a
separate copy of KaTeX 0.18.2 under Mermaid 11.16.1.
No original registry renderer chunks are copied. Two source imports use the
new KaTeX `contrib/mhchem` export, ensuring chemistry registers on the same ESM
or CJS renderer instance. The Prism loader and web image changes are described below;
for subsequent editor changes, see the [CodeQL review](codeql-js-review-2026-12-03.md)
and the source inventory.
The pinned syntax parser rejects two valid declaration forms: inline type-import
queries and anonymous default signatures with object return types. Thirty-five
declaration files use equivalent named type imports or a named local default
declaration. Original hashes and reversible alias evidence are recorded; no
callable parameter/return type or runtime source changes for this compatibility
normalization. The existing syntax gate remains enabled.
The workspace also shares the application's Marked 18 renderer, aligning the
`marked-highlight` peer type/runtime with its declared supported `<19` range;
strict checks and Markdown browser roundtrips validate this compatibility.
Fonts remain separate binary files using Vite's native no-inline asset query,
instead of increasing CSS by megabytes of base64. The artifact secret scan is
unchanged and continues checking all output.

The upstream Prism loader computed a dynamic path into a sibling node_modules
directory, which does not survive npm workspace hoisting or bundling. A literal
Vite glob resolves the installed Prism package at build time. Components load
sequentially in Prism's documented dependency order, including C before C++.
The editor inherits the application's scoped text/background palette. Browser
checks require highlighted C++, readable contrast, and no uncaught page errors
alongside the renderer and source roundtrip checks.

Inline and reference images share a context-aware web resolver instead of the
upstream desktop-only conversion of every non-HTTP filename into `file://`.
The host supplies its deployed app root and the current document's canonical
published URL. Root-relative paths stay under the app root; document-relative
paths use that document URL, with normalized traversal constrained to the app.
Already-prefixed app URLs are not prefixed twice. Explicit HTTP(S) image origins
and base64 image data retain their identity; credentials, ambiguous network
paths, unsafe schemes and OS drive/UNC/file paths do not become loadable URLs.
No arbitrary filesystem capability is introduced in either the web or Tauri
host. Original Markdown URLs remain source data, including unsupported disk
paths. The MIT local helper, declaration, interface additions and renderer
call-site changes are inventoried with before/after source identities. Decoded
intrinsic dimensions are retained for first and cached SVG renders, avoiding
the zero-size layout of viewBox-only images inside inline wrappers.

`npm ci` rebuilds this workspace automatically. Product type checking remains
strict; upstream source is checked separately with its own unchanged strict
tsconfig. Unit tests exercise math/chemistry and inherited-trust restrictions.
Browser tests exercise the actual Muya editor, source preservation, valid
diagram/math rendering and three upstream malicious diagram inputs under
bounded test timeouts.

The five Mermaid advisories are fixed in 11.16.1: XY-chart range and radar tick
DoS, architecture prototype pollution, configuration API prototype pollution,
and CSS sibling escape. Muya already uses `securityLevel: strict`, controlled
configuration literals and `mermaid.run()` with a dedicated preview container;
these limit the configuration/CSS paths but do not prevent the chart DoS or
architecture bugs. KaTeX's read-side pollution gadget requires existing
pollution; patched own-property checks remove the inherited-trust behavior.

The application pins `postcss-selector-parser` 6.x to 6.1.6.
Its actual consumers are Tailwind/typography during trusted-source builds,
with no imported user selector parsing in the editor runtime. Existing CSS,
publication-boundary, editor, archive and native packaging checks remain
enabled. No advisories are dismissed and no audit policy is weakened.

Sources: upstream [Muya tag](https://github.com/marktext/muya/tree/dfcdb8b757ff41c6e83950e86597daa86a8fc0b7),
[Mermaid 11.16.1](https://github.com/mermaid-js/mermaid/releases/tag/mermaid%4011.16.1),
[KaTeX advisory](https://github.com/KaTeX/KaTeX/security/advisories/GHSA-238p-pmpm-9mq7),
[selector-parser advisory](https://github.com/advisories/GHSA-rj75-hqrm-r3gf).
