# Contributing

Thank you for improving Rhizomaybor.

## Before opening a pull request

1. Use fictional example content. Never include private notes, credentials or personal data.
2. Keep changes small and explain the publication-boundary impact.
3. Run:

```bash
npm ci
npm run typecheck
npm test
npm run build:example
```

## Publication boundary

Changes to content validation, staging, static export, admin exclusion or artifact auditing need tests. The canary fixtures must remain fictional and must never be weakened.

## Archive tools for the test suite

The archive tests extract the shipped `.7z` and `.zip` files with an independent tool, so they need one installed locally:

| Platform | Command |
| --- | --- |
| Windows | `winget install 7zip.7zip` |
| Debian / Ubuntu | `sudo apt-get install -y p7zip-full 7zip` |
| macOS | `brew install p7zip` |

Without it those tests stop with an explicit "no independent extractor" message instead of reporting an application failure. An existing copy elsewhere works too: put its folder on `PATH`. CI installs the tool before running them.

## Releasing

No workflow stores a previous version number. The Desktop job resolves the newest published stable
release below the version it is building with `scripts/previous-release.mjs`, downloads that release's
`Rhizomaybor_<version>_x64-setup.exe`, checks it against the published
`rhizomaybor-<version>-sha256sums.txt`, and only then qualifies the upgrade.

1. Open a pull request that sets the same version in `package.json`, `src-tauri/tauri.conf.json` and
   `src-tauri/Cargo.toml`, refreshes `package-lock.json` (`npm install --package-lock-only`, which also
   carries the version into the lockfile), and adds a `CHANGELOG.md` section. The Release workflow refuses
   a tag whose versions disagree anywhere in that set.
2. Merge it. `verify` is the required status check; `windows` runs on every `main` push, so the commit
   you tag already carries both gates.
3. Tag the merge commit and push only that tag:

   ```bash
   git tag -a vX.Y.Z -m "vX.Y.Z"
   git push origin vX.Y.Z
   ```

4. The Release workflow waits for `verify` and `windows` on that exact commit, then builds the web
   artifacts (project `.7z`, website `.zip`, website `.7z`, manifests, checksums), the Windows
   installer, and publishes the GitHub Release with combined SHA-256 sums, marked as Latest.
5. Confirm Pages deployed the same commit, re-download the published assets into an empty directory,
   and verify them against `rhizomaybor-<version>-sha256sums.txt` before treating the release as done.
6. Dispatch the Desktop workflow on the new tag with `release_tag` set to that tag. The job then installs
   the published installer over the previous release, launches it in an isolated WebView2 profile, and
   uninstalls and reinstalls it, so the acceptance runs against the bytes the Release actually ships:

   ```bash
   gh workflow run desktop.yml --ref vX.Y.Z -f release_tag=vX.Y.Z
   ```

Before merge, qualify a frozen SHA in a clean checkout. Keep author tests, CI reruns, independent agent findings and human approvals separate. Record failures and the subsequent commit. Verify the downloaded Windows artifact hash against the runner log and run the paired [performance check](docs/assurance.md). Re-qualify a changed SHA. Check CodeQL, Desktop and CI before promoting a release.

Tags and releases are immutable: never overwrite or delete an existing one. If a release fails, fix
forward and cut the next version.

## Pull requests

Describe the problem, the change and the commands you ran. Include screenshots for visible changes. Security reports belong in GitHub private vulnerability reporting, not a public pull request.
