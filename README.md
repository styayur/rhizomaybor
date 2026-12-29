# Rhizomaybor

Arrange components, write with Muya and export a personal website or digital garden. The browser and desktop editors use the same project format. You can start without an account.

## Try it

- **[Open the editor](https://styayur.github.io/rhizomaybor/editor/)**. The browser keeps autosaves on this device. Choose **Save Project** before clearing site data. The editable archive includes drafts and private notes. To share the site, review the published sections and choose **Publish Website**.
- **[Download for Windows](https://github.com/styayur/rhizomaybor/releases/latest)** — desktop installer with local project folders. See the [desktop guide](docs/desktop.md).
- **[Example website](https://styayur.github.io/rhizomaybor/)** — a sample garden built and published with Rhizomaybor. This is the *output*, not the editor.

[User guide](docs/user-guide.md) · [简体中文](README.zh-CN.md)

**v0.15.0 · Synthesis** — Try **New from template → Last ferry**. Edit one tide name, follow its captions in Page map and resize five observations into new rows. [Connected notebooks](docs/user-guide.md#connected-notebooks) · [Local operations API and CLI](docs/operations.md) · [Release changes](CHANGELOG.md#0150---2026-12-27)

Use v0.15.0 to reopen connected fields and adaptive layouts. Keep an editable backup before downgrading. Discover the local JSON protocol with `node --import tsx scripts/operate.ts describe` after installing dependencies.

![Rhizomaybor visual editor](docs/assets/expressivity.png)

## Run the editor locally

Use Node.js 22 and npm 10+. Open `/editor/` at the local address after startup.

```sh
npm ci
npm run dev
```

## Build a standalone website

```bash
npm run build:project -- --project examples/project/rhizomaybor.project.json --output out-project
node scripts/serve-static.mjs out-project 4174
```

Open `http://127.0.0.1:4174/`.

The generated site contains its own HTML, CSS and local runtime files. It does not require Rhizomaybor, Next.js or a server application in production.

MDX components are intentionally not executed in the standalone builder. Use the source editor to inspect or translate unsupported MDX into supported static HTML before website export.

The editor exports two intents: **Save Project** (a 7z archive that keeps drafts and private material and reopens in Rhizomaybor) and **Publish Website** (published content only, as a standard ZIP or as 7z). From the command line:

```bash
npm run export:project                                     # editable 7z, may contain private material
npm run export:website                                     # publishable website as 7z
npm run export:website -- --format zip                     # publishable website as ZIP
```

Inspect the archive before publishing. Import accepts unencrypted 7z projects up to 256 MiB compressed and expanded, with at most 10,000 entries and no links. Website media loads from local files or embedded data.

## Privacy and publication boundaries

The hosted editor stores projects in your browser and writes only to files you choose. It has no backend and no repository write access: GitHub Pages cannot push changes back, so Rhizomaybor uses explicit local import and export instead of pretending otherwise.

A website export includes only published pages, sections, documents and assets. Draft and private records are left out and listed under `excluded` in the manifest, so you can see what was withheld. Content scripts are sanitized.

The public static build of the legacy content contract additionally:

1. accepts only `published/` content;
2. requires frontmatter status to agree with the directory;
3. removes admin and API routes from the public output;
4. audits the generated artifact for private canaries, secrets, local paths, source maps and forbidden routes.

Do not put secrets in `NEXT_PUBLIC_*` variables. They are compiled into client-visible output.

## Documentation

Product: [User guide](docs/user-guide.md) · [Desktop guide](docs/desktop.md) · [Export format](docs/export-format.md)

Build and deploy: [Customisation](docs/customisation.md) · [Private content](docs/private-content.md) · [Cloudflare Pages](docs/deployment-cloudflare.md) · [Troubleshooting](docs/troubleshooting.md)

Reference: [Architecture](docs/architecture.md) · [Project schema](docs/project-schema.md) · [Migration guide](docs/migration.md) · [MarkText and Muya integration](docs/marktext-integration.md) · [Legacy content schema](docs/content-schema.md) · [Security model](docs/security-model.md) · [Third-party notices](docs/third-party-notices.md) · [v0.5.0 verification report](docs/test-report.md)

Release records: [Changelog](CHANGELOG.md) · [v0.5.0](docs/release-v0.5.0.md) · [v0.5.1](docs/release-v0.5.1.md)

## Known limitations

- The standalone website generator does not execute MDX components.
- The visual component set is intentionally smaller than arbitrary HTML/CSS; unsupported structures fall back to source editing.
- The online editor cannot save directly into a Git repository.
- Desktop installers are unsigned, so Windows shows a SmartScreen warning. See [docs/desktop.md](docs/desktop.md).
- GitHub Pages deployment requires the repository Pages environment to permit Actions deployments.

## License

Rhizomaybor is licensed under the Mozilla Public License 2.0. User-provided content and assets are not automatically relicensed by being edited or exported with Rhizomaybor. Third-party components retain their own licenses; see [docs/third-party-notices.md](docs/third-party-notices.md).

[Additional AGPL option for selected application files](APPLICATION-LICENSE.md)
