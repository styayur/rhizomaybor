// SPDX-License-Identifier: MPL-2.0
// Resolve the newest published stable release below the version being built and fetch its
// installer for upgrade qualification. The Desktop workflow must not depend on a hand-edited
// tag, on the moving "Latest" pointer, or on silently skipping the upgrade check when history
// is missing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs, REPO_ROOT } from './lib/content-utils.mjs';

const NUMBERED_TAG = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+.].*)?$/;
const STABLE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

export function parseVersion(value) {
  const match = NUMBERED_TAG.exec(String(value ?? '').trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw new Error(`Not a comparable version: ${a ? right : left}`);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1;
  }
  return 0;
}

export function installerAssetName(version) {
  const numbers = parseVersion(version);
  if (!numbers) throw new Error(`Cannot name an installer for ${version}`);
  return `Rhizomaybor_${numbers.join('.')}_x64-setup.exe`;
}

export function checksumsAssetName(version) {
  const numbers = parseVersion(version);
  if (!numbers) throw new Error(`Cannot name a checksum file for ${version}`);
  return `rhizomaybor-${numbers.join('.')}-sha256sums.txt`;
}

// Turn the `gh api ... --jq` TSV stream into release records. Only the fields the decision
// needs are carried, so a renamed or extra asset can never make a release invisible here.
export function parseReleaseTable(text) {
  return text.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const [tagName, draft, prerelease, assets] = line.split('\t');
    return {
      tag_name: tagName,
      draft: draft === 'true',
      prerelease: prerelease === 'true',
      assets: (assets ?? '').split(',').filter(Boolean),
    };
  });
}

export function selectPreviousRelease(releases, targetVersion) {
  if (!parseVersion(targetVersion)) throw new Error(`The target release version is not a numberable tag: ${targetVersion}`);
  let best = null;
  for (const release of releases) {
    if (!release || release.draft || release.prerelease) continue;
    if (!STABLE_TAG.test(String(release.tag_name ?? ''))) continue;
    if (compareVersions(release.tag_name, targetVersion) >= 0) continue;
    if (!best || compareVersions(release.tag_name, best.tag_name) > 0) best = release;
  }
  return best;
}

export function sha256FromChecksums(text, assetName) {
  for (const line of text.split(/\r?\n/)) {
    const match = /^([0-9a-fA-F]{64})[ \t]+\*?(.+)$/.exec(line.trim());
    if (match && match[2].trim() === assetName) return match[1].toLowerCase();
  }
  return null;
}

export function sha256OfFile(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, ...options });
  if (result.error) throw new Error(`${command} could not run: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${command} ${args[0] ?? ''} failed with exit ${result.status}: ${(result.stderr || result.stdout || '').trim()}`);
  }
  return result.stdout ?? '';
}

function exportLine(environment, text) {
  const file = environment.GITHUB_OUTPUT;
  if (!file) return;
  fs.appendFileSync(file, `${text}\n`);
}

function fetchReleases(repository, gh) {
  const table = gh('gh', [
    'api', `repos/${repository}/releases?per_page=100`, '--paginate',
    '--jq', '.[] | [.tag_name, (.draft | tostring), (.prerelease | tostring), ([.assets[].name] | join(","))] | @tsv',
  ]);
  return parseReleaseTable(table);
}

// Download one release's installer and prove it is the published bytes, not a cached or
// truncated copy: the checksums file of the same release is the only trusted source here.
function downloadVerifiedRelease({ release, repository, staging, gh }) {
  const version = parseVersion(release.tag_name).join('.');
  const installer = installerAssetName(version);
  const checksums = checksumsAssetName(version);
  if (!release.assets.includes(installer)) throw new Error(`Release ${release.tag_name} has no ${installer} asset.`);
  if (!release.assets.includes(checksums)) throw new Error(`Release ${release.tag_name} has no ${checksums} asset.`);

  fs.mkdirSync(staging, { recursive: true });
  gh('gh', ['release', 'download', release.tag_name, '-R', repository, '--pattern', checksums, '--dir', staging]);
  const sumsFile = path.join(staging, checksums);
  if (!fs.existsSync(sumsFile)) throw new Error(`${checksums} did not download from ${release.tag_name}.`);
  const expected = sha256FromChecksums(fs.readFileSync(sumsFile, 'utf8'), installer);
  if (!expected) throw new Error(`${checksums} does not list ${installer}.`);

  const dest = path.join(staging, installer);
  gh('gh', ['release', 'download', release.tag_name, '-R', repository, '--pattern', installer, '--dir', staging]);
  if (!fs.existsSync(dest)) throw new Error(`${installer} did not download from ${release.tag_name}.`);
  const actual = sha256OfFile(dest);
  if (actual !== expected) throw new Error(`${installer} checksum mismatch: published ${expected}, downloaded ${actual}.`);

  return { tag: release.tag_name, version, installer, installerPath: dest, checksumsPath: sumsFile, sha256: expected };
}

function stagingDirectory(downloadDirectory) {
  return downloadDirectory ?? fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-release-'));
}

export function resolvePreviousRelease({ repo, target, gh = run, environment = process.env, downloadDirectory } = {}) {
  const repository = repo || environment.GITHUB_REPOSITORY || 'styayur/rhizomaybor';
  const targetVersion = target ?? JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version;
  const previous = selectPreviousRelease(fetchReleases(repository, gh), targetVersion);
  if (!previous) {
    throw new Error(`No published stable release below ${targetVersion} in ${repository}. Upgrade qualification cannot be skipped.`);
  }
  return downloadVerifiedRelease({ release: previous, repository, staging: stagingDirectory(downloadDirectory), gh });
}

// Qualification after a release must install what the public Release actually ships, so the
// candidate can be named explicitly instead of only being rebuilt from source.
export function resolvePublishedRelease({ repo, tag, gh = run, environment = process.env, downloadDirectory } = {}) {
  const repository = repo || environment.GITHUB_REPOSITORY || 'styayur/rhizomaybor';
  const input = String(tag ?? '').trim();
  const wanted = STABLE_TAG.test(input) ? input : STABLE_TAG.test(`v${input}`) ? `v${input}` : '';
  if (!wanted) throw new Error(`${input || '(empty)'} is not a stable release tag like v0.5.4.`);
  const release = fetchReleases(repository, gh).find((entry) => entry.tag_name === wanted);
  if (!release) throw new Error(`Release ${wanted} is not published in ${repository}.`);
  if (release.draft || release.prerelease) throw new Error(`Release ${wanted} is not a published stable release.`);
  return downloadVerifiedRelease({ release, repository, staging: stagingDirectory(downloadDirectory), gh });
}

export function main(argv = process.argv.slice(2), environment = process.env) {
  const args = parseArgs(argv);
  const shared = {
    repo: typeof args.repo === 'string' ? args.repo : undefined,
    environment,
    downloadDirectory: typeof args.dest === 'string' ? path.resolve(REPO_ROOT, args.dest) : undefined,
  };
  const result = typeof args.release === 'string'
    ? resolvePublishedRelease({ ...shared, tag: args.release })
    : resolvePreviousRelease({ ...shared, target: typeof args.target === 'string' ? args.target : undefined });
  const prefix = typeof args.release === 'string' ? 'candidate' : 'previous';
  exportLine(environment, `${prefix}_tag=${result.tag}`);
  exportLine(environment, `${prefix}_version=${result.version}`);
  exportLine(environment, `${prefix}_sha256=${result.sha256}`);
  exportLine(environment, `${prefix}_installer=${result.installerPath}`);
  process.stdout.write(`${result.tag} (${result.version}) verified against ${checksumsAssetName(result.version)}\n${result.installerPath}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
