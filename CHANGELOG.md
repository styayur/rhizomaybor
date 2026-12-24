# Changelog

All notable changes are documented here. The project follows Semantic Versioning while it is pre-1.0.

## Unreleased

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
