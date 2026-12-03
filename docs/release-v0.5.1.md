# Rhizomaybor v0.5.1 Release Notes

This stable patch delivers the reviewed security fixes merged through PR #49 to users of the 0.5 release line. It supports the existing 0.5.0 project and schema formats.

## Security fixes

- Reject executable JavaScript frontmatter in content loading, project handling and migration.
- Use bounded Muya parsing for slugs, trailing newlines, footnotes and block HTML.
- Sanitize HTML and ruby rendering and use text-safe DOM operations.
- Enforce path containment and symbolic-link checks for published-content operations.
- Encode article slugs and escape preview selectors.
- Include the reviewed Muya runtime dependency updates, ws 8.23.0 development dependency resolution, and GTK3-compatible GLib iterator source backport.

The release also includes editor typing, saved-project round-trip and image-resolution fixes, together with the qualified KaTeX 0.19.1 integration.

## Artifacts

- Windows installer `Rhizomaybor_0.5.1_x64-setup.exe`
- Editable project archive `*-project-*.7z`
- Publishable website archive `*-website-*.7z`
- Combined checksums `rhizomaybor-0.5.1-sha256sums.txt`
- Project and website manifests with SHA-256 inventories

## Verification

The security baseline is commit `1b73e9e6ec2d3787e1a2e449251d670b6a0bc471`. Its CI passed 8 Node tests, 153 Vitest tests and 8 Playwright workflows, including independent archive extraction, publication boundaries and static artifact audits. Windows filesystem tests and installer packaging passed on the Windows runner. CodeQL completed successfully for JavaScript/TypeScript, Rust, Python and Actions.

- [Security PR #49](https://github.com/styayur/rhizomaybor/pull/49)
- [Baseline CI](https://github.com/styayur/rhizomaybor/actions/runs/47039484415)
- [Baseline Windows Desktop](https://github.com/styayur/rhizomaybor/actions/runs/47039492495)
- [Baseline CodeQL](https://github.com/styayur/rhizomaybor/actions/runs/47038765433)

Publication uses the normal release PR and required CI, followed by verification of the merged commit's CI, Windows packaging and GitHub Pages deployment. The tag-triggered Release workflow rebuilds and tests the release archives and Windows installer before publishing their checksums. The release workflow records the source SHA for the delivered artifacts.

## Known limitations

- The Windows installer is unsigned.
- Standalone website export supports the documented static content model and excludes MDX component execution.
- The browser editor saves through project downloads and local browser storage.
- Unsupported HTML can be edited in source mode.
- GLib 0.18.5 carries a verified source backport for the GTK3 dependency stack. Version-based advisory tools may continue to report that upstream version. See [glib-backport.md](../security/glib-backport.md).

Upgrade by installing the new Windows package or using the updated online editor. Existing projects remain compatible with the documented migration path.
