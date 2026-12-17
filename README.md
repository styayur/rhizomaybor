# Rhizomaybor

Edit a personal site or digital garden visually. Write with Muya, arrange components and export a standalone static website. The browser and desktop editors share one project format and require no account or backend.

[User guide](docs/user-guide.md) · [Download 0.5.2](https://github.com/styayur/rhizomaybor/releases/tag/v0.5.2) · [简体中文](README.zh-CN.md)

![Rhizomaybor visual editor](docs/assets/editor.png)

## Edit locally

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

Use `npm run export:project` for an editable 7z backup that can contain private material. For publication use `npm run export:website` and inspect the archive.

## Privacy and publication boundaries

The public website build:

1. accepts only `published/` content from the legacy content contract;
2. requires frontmatter status to agree with the directory;
3. excludes draft and private project records;
4. removes admin and API routes from the public static build;
5. audits the generated artifact for private canaries, secrets, local paths, source maps and forbidden routes.

Do not put secrets in `NEXT_PUBLIC_*` variables. They are compiled into client-visible output.

GitHub Pages cannot write arbitrary changes back to a repository. Rhizomaybor therefore uses explicit local import/export and never pretends the static editor has repository write access.

## Documentation

- [Architecture](docs/architecture.md)
- [Project schema](docs/project-schema.md)
- [User guide](docs/user-guide.md)
- [Migration guide](docs/migration.md)
- [Desktop guide](docs/desktop.md)
- [Export format](docs/export-format.md)
- [MarkText and Muya integration](docs/marktext-integration.md)
- [Legacy content schema](docs/content-schema.md)
- [Security model](docs/security-model.md)
- [Third-party notices](docs/third-party-notices.md)
- [Test report](docs/test-report.md)

## Known limitations

- The standalone website generator does not execute MDX components.
- The visual component set is intentionally smaller than arbitrary HTML/CSS.
- Unsupported HTML structures use source editing rather than promising perfect visual fidelity.
- The online editor cannot save directly into a Git repository.
- Desktop installers are currently unsigned unless a code-signing environment is supplied.
- The GitHub Pages deployment requires the repository Pages environment to permit Actions deployments.
- A release candidate is appropriate if desktop packaging or any required external deployment check remains unverified.

## License

Rhizomaybor is licensed under the Mozilla Public License 2.0. User-provided content and assets are not automatically relicensed by being edited or exported with Rhizomaybor. Third-party components retain their own licenses; see [docs/third-party-notices.md](docs/third-party-notices.md).

