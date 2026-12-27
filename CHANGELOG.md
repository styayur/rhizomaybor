# Changelog

All notable changes are documented here. The project follows Semantic Versioning while it is pre-1.0.

## Unreleased

## [0.15.0] - 2026-12-27

### Synthesis

- Connect local text fields, follow a source from the page map and reflow a section or container around its available width. Try the original *Last ferry* notebook or start from a blank page.
- Discover and replay validated multi-step edits using the [local JSON protocol](docs/operations.md). The independent *Mudflat hours* client creates an editable project.
- Reuse unchanged sections during inline input and retain the preview document for style-only changes. Keep native selection and grouped undo.
- Reads Schema 0.5.0 and legacy 0.1.0. Use this version for connections and adaptive grids. Preserve a backup before downgrading. Windows installers remain unsigned.
- Expression, Morphogenesis, Continuum, Operability and Fluidity are [development milestones](docs/synthesis.md) in this release.

## [0.9.0] - 2026-12-26

### Composability

- Select siblings, move them together or paste a copied subtree. Delete several blocks in one undo step.
- Save a selection in the project fragment library. Find, preview, classify and transfer independent fragments. Insert a copy or a linked instance.
- Export published page content to Markdown or HTML. Reimport as rich text. Keep JSON or project 7z for layout and references.
- Preserve unknown local components for recovery while blocking publication. Support Unicode asset paths. Continue reading Schema 0.5.0 and legacy 0.1.0. Turndown is now a direct dependency at the previously locked workspace version.

## [0.8.2] - 2026-12-26

### Assurance

- Stage desktop saves beside their targets, retain the previous version, and stop on conflicting edits. Use Save to another folder to keep a separate copy.
- Index the canvas selection by document and keep keyboard handlers stable. Constrain focus inside the content editor.
- Check recovery in the installed Windows application. Publish npm and Windows Cargo inventories, an Authenticode status record and GitHub attestations. Windows installers remain unsigned without a trusted release credential.

## [0.8.1] - 2026-12-26

### Expressivity

- Restore embedded garden images in standalone exports. A legacy Markdown path in the demo article pointed to a directory used only by the garden host. Open the original project and export again to rebuild older sites.
- Keep keyboard shortcuts available after closing the inspector while the preview reloads, including ungroup immediately after detaching a shared component.
- Check images on every HTML page of both browser-generated website archives. The editable document source and Schema 0.5.0 remain unchanged.

## [0.8.0] - 2026-12-26

### Expressivity

- Move, group and resize blocks on the canvas. Apply validated flow, flex or grid styles with tablet and phone overrides. Keyboard and touch alternatives remain in the action menu.
- Save a local component or group as a shared definition. Insert linked copies, override their properties and detach them. Six original bilingual starter projects include linked pages and sample documents.
- Render supported Markdown math with local KaTeX and static MathML. Preserve JSON, project 7z and website ZIP and 7z export. No new npm or Rust dependencies.
- Validate nested references and archive directories. Project imports are limited to 10,000 unencrypted entries and 256 MiB compressed and expanded. Media in generated pages is limited to same-origin or embedded resources. Keep local copies of remote images.
- Project and schema versions stay at 0.5.0. Use this version to publish layouts with containers, responsive styles or shared definitions. Older editors cannot resolve those extensions. Windows installers remain unsigned.
- [Guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [Source and licence review](docs/expressivity-review.md)

## [0.7.0] - 2026-12-26

### Immediacy

- The editor opens on a full-width canvas with contextual actions, inline HTML and text editing, grouped undo and touch and keyboard paths.
- Page search, nested structure, page management, component insertion, properties and the searchable guide open on demand. The project menu holds file and desktop operations.
- Image components support local replacement, width, crop and links. Public output omits editing controls, selection styles and unpublished linked documents and assets.
- Project and schema versions remain 0.5.0. Existing JSON, editable 7z, public ZIP and public 7z workflows remain available. Desktop installers remain unsigned.
- See [the interaction guide and browser evidence](docs/immediacy.md).

## [0.6.0] - 2026-12-25

### Added

- The editor now wears a dedicated "Lucidity" design scope: a paper-and-ink light palette extracted from the Pearlite727
  site, held in `.editor-scope` CSS custom properties so the visitor site theme, the preview iframe and exported archives
  keep their own identity. `docs/lucidity-spec.md` records the token set and the non-negotiable isolation rules.
- An editor theme toggle (moon/sun in the toolbar) persists to `rhizomaybor.editor.theme`; light is the default and the
  previous night palette remains available as `.editor-scope.is-dark`.
- A unified info entry (`i` in the toolbar, also `[`/`]`-adjacent via click) collects version and schema facts, saving and
  recovery behaviour, export-format semantics, shortcuts and publication limits. Security warnings, errors and unsaved
  state deliberately stay in the chrome and are never hidden inside it.
- `scripts/capture-editor.mjs` drives the static export through Playwright and writes the acceptance screenshot matrix
  (workspace, collapse, selection, Muya, source, preview, device switch, export, autosave, recovery, dark, info) at five
  viewports; `docs/assets/lucidity-baseline/` and `docs/assets/lucidity/` keep the v0.5.4 before and v0.6.0 after sets.

### Changed

- The workspace chrome is borderless: the toolbar, page tree, inspector tabs and dialogs read fills and one soft shadow
  instead of stacked hairlines and nested cards, giving the canvas the widest field at every breakpoint. Semantic
  boundaries — selection outlines, error toasts, recovery banners, privacy chips and focus rings — keep visible weight.
- The left panel collapses to floating "Pages"/"Inspector" chips; below 1024 px both panels slide in as drawers that no
  longer cover the toolbar, and the recovery banner anchors to the workspace row instead of the viewport top.
- The device switcher moved from a strip above the canvas to a floating pill at the bottom of the preview, with the
  resolved width (Fit width / 820 px / 390 px) beside it.
- Dialogs (export, content editor) share one shell: paper surface, 12 px radius, quiet backdrop, sentence-case labels and
  160 ms entry motion behind `prefers-reduced-motion`. Every v0.5.3/v0.5.4 capability is unchanged — intent split,
  progress with cancel, focus trap and restore, Escape, `aria-live` status and long-error scrolling.
- Muya keeps its behaviour and only inherits the scope palette; the content preview iframe renders in the light paper
  theme. Icon buttons gained accessible names and tooltips.
- Three end-to-end sentinels that matched the old header brand text now anchor on the Export button test id, including
  the GitHub Pages subpath check.

## [0.5.4] - 2026-12-25

### Added

- `scripts/previous-release.mjs` finds the newest published stable release below the version being built, downloads its installer and verifies it against the checksums published with that release.
- The same script accepts `--release <tag>` to verify one named published installer, and the Desktop workflow takes that tag as a dispatch input, so post-release acceptance installs the public asset rather than a freshly built bundle.
- Tests for previous-release resolution: numeric ordering, draft/prerelease exclusion, missing history, absent assets and checksum mismatch.
- Archive-plan tests that reject traversal segments in asset paths and aliased duplicates such as `./x.png` beside `x.png`.
- `CONTRIBUTING.md` documents the release procedure and the independent extractor the archive tests need.

### Changed

- The Release workflow waits for `verify` and `windows` on the tagged commit instead of failing a valid tag whose checks were still running, and still refuses a failed one.
- The Desktop workflow runs on every `main` push so a release always carries its own `windows` gate; pull requests keep the path filter.
- Archive paths are normalised before the duplicate guard, so a `.` segment can no longer hide an entry that overwrites another on extraction.
- The desktop export writes into the project directory the editor already remembers and asks for a folder only on the first write.
- `npm run verify:7z` names the missing extractor and its install command instead of a raw `ENOENT`, and no longer reports a ZIP round-trip as `7z`. The archive unit tests share one extractor helper that tells a missing tool apart from an unreadable archive.
- Project validation failures now name the offending paths in the thrown message.
- The `postcss-selector-parser` override is raised to the patched 6.1.6, which is also why Dependabot could not open the fix itself.

### Fixed

- Publishing from the desktop dialog no longer opens a folder picker on every export.
- `docs/desktop.md` described recovery as local-storage based; recovery copies live in IndexedDB.
- A public build interrupted before its restore step parked `app/admin` and `app/api` under `.build/`, and the next build deleted that copy, leaving the working tree with unexplained source deletions. The parked routes are now reclaimed, and a genuine conflict stops the build with instructions instead of overwriting either tree.
- `package-lock.json` still carried the 0.5.2 version that the 0.5.3 release shipped, so an installed
  copy reported the previous release. The Release workflow now compares that field against
  `package.json` and `src-tauri/Cargo.toml` before it publishes.

### Removed

- The hardcoded previous release tag and the baked-in previous installer hash left the Desktop workflow; both are derived from the published releases now.

## [0.5.3] - 2026-12-24

### Added

- Kept verified editor recovery copies per project in IndexedDB and retained the legacy source.
- Separated project records and reported stale or failed saves.
- Exercised installation and native editor recovery in the Windows Desktop job.
- Added a standard ZIP publish option beside the website 7z, built from the same export plan.
- Added prominent online-editor, desktop-download and example-site entries at the top of both READMEs.
- Added a Chinese input-method and CJK Markdown fidelity regression for the visual editor.
- Added release-workflow checks that extract the website ZIP independently and diff it against the website 7z.
- Added unsigned-installer guidance covering SmartScreen, Mark-of-the-Web and checksum verification.

### Changed

- Split the export dialog into Save Project and Publish Website intents with per-intent warnings.
- Moved WASM, manifest and schema prose behind an expandable technical-details disclosure.
- Relabelled the header action from "Export .7z" to "Export" and stated which records a preview withholds.
- Documented the export intents in the user guide and both READMEs, including the shared publication boundary.

### Fixed

- Verified a prepared revision again after an interrupted migration.
- Surfaced the unconfirmed edit window and requested an early flush on pagehide.
- Cancelled exports now report that nothing was written instead of leaving the dialog silent.
- The export dialog traps Tab focus, closes on Escape and restores focus to the triggering control.
- Long export errors scroll inside the dialog instead of overflowing small windows.
- Default export output moved from `release-samples` to the ignored `release-output`, so following the README no longer overwrites published evidence.
- Pinned the documented Cloudflare `npx wrangler` calls to major version 4 after removing the unused dependency.

### Removed

- Deleted the unused `wrangler` devDependency and the stale `@types/katex` types, which KaTeX 0.19.1 ships itself.
- Deleted `site.config.example.ts`, a byte-identical duplicate of `site.config.ts` with no references.

## [0.5.2] - 2026-12-15

### Changed

- Prepared the visual editor renderer for DOMPurify 3.5.1.
- Pinned the Rust toolchain used by the desktop build.

### Release

- Synchronized npm and Windows desktop package versions at 0.5.2.

## [0.5.1] - 2026-12-03

### Security

- Reject executable JavaScript frontmatter across application and migration entry points.
- Bound Muya parsing work and sanitize HTML rendering, ruby content and DOM-derived text.
- Enforce published-content path containment and reject symbolic-link paths.
- Encode article slugs and escape preview selectors.
- Include the reviewed Muya dependency fixes, ws 8.23.0 resolution and GTK3-compatible GLib source backport.

### Fixed

- Preserve Muya typing, source and saved-project round trips.
- Resolve editor images against application and document URLs.
- Include the independently qualified KaTeX 0.19.1 integration.

### Release

- Synchronize npm and Windows desktop package versions at 0.5.1.
- Generate release checksum filenames from the new release tag.

## [0.5.0] - 2026-11-06

### Added

- Renamed the project and repository identity to Rhizomaybor.
- Added a versioned shared `SiteProject` model with explicit schema migration.
- Added the static `/editor/` visual editing experience.
- Added click-to-edit component and navigation inspection.
- Added constrained drag-and-drop ordering for components, sections and cards.
- Added registry-driven component palettes, layout variants and bounded theme controls.
- Added MarkText-compatible Markdown/MDX visual editing through Muya.
- Added HTML-aware visual editing with source and isolated preview modes.
- Added HTML round-trip preservation checks and unsupported-structure reporting.
- Added autosave, recovery, dirty-state tracking, undo and redo.
- Added project import validation and change summaries.
- Added a standalone static website generator driven by the shared project model.
- Added editable-project and publishable-website 7z archive modes.
- Added manifest generation with SHA-256 inventories.
- Added a Tauri 2 desktop shell with local directory save/load and static build output.
- Added unit, archive round-trip and Playwright browser workflows.
- Added GitHub Pages subpath deployment and testing.

### Changed

- Updated Next.js, React, Framer Motion, PostCSS, Wrangler, Node type definitions and GitHub Actions dependencies.
- Preserved the legacy Markdown/MDX content publication gate.
- Replaced the archived-engine documentation with active product, user, migration and release documentation.

### Security

- Added script-free sandboxed previews for rich content.
- Added browser and Node HTML sanitization policies.
- Added secret-shaped value detection to project export validation.
- Kept draft/private project records outside publishable website archives.

## [0.1.3] - 2026-10-01

### Changed

- Raised the minimum Node.js version to 22 to match the current Wrangler runtime requirement.
- Updated CI and Cloudflare deployment workflows to Node.js 22.
## [0.1.2] - 2026-10-01

### Changed

- Aligned package metadata and the documented private-content engine pin.

## [0.1.1] - 2026-10-01

### Changed

- Updated GitHub Actions runtimes to current major versions.

## [0.1.0] - 2026-10-01

### Added

- Clean public engine with generic demo identity.
- Content contract for published, draft and private entries.
- Publication validation and staging gate.
- Public static build that excludes admin and API routes.
- Artifact leak audit with secret, source-map, admin and private-fingerprint checks.
- Publication-boundary regression fixtures and tests.
- Cloudflare Pages Direct Upload deployment guidance.
- English and Simplified Chinese READMEs.
