import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  checksumsAssetName,
  installerAssetName,
  parseReleaseTable,
  parseVersion,
  resolvePreviousRelease,
  resolvePublishedRelease,
  selectPreviousRelease,
  sha256FromChecksums,
} from '../scripts/previous-release.mjs';

const release = (tagName, { draft = false, prerelease = false, assets } = {}) => ({
  tag_name: tagName, draft, prerelease,
  assets: assets ?? (parseVersion(tagName) ? [installerAssetName(tagName), checksumsAssetName(tagName)] : []),
});

test('chooses the newest stable release below the target by numeric version', () => {
  // Newest-first ordering is what the API returns, but the decision must not rely on it.
  const releases = [
    release('v0.6.0'),
    release('v0.5.3'),
    release('v0.10.0'),
    release('v0.9.0'),
    release('v0.5.2'),
    release('v0.5.4-rc.1', { prerelease: true }),
    release('v0.5.1', { draft: true }),
    release('v0.1.3'),
  ];
  assert.equal(selectPreviousRelease(releases, '0.10.1').tag_name, 'v0.10.0');
  assert.equal(selectPreviousRelease(releases, 'v0.5.4').tag_name, 'v0.5.3');
  // A release candidate may never qualify against its own stable tag.
  assert.equal(selectPreviousRelease(releases, '0.5.4-rc.2').tag_name, 'v0.5.3');
  assert.equal(selectPreviousRelease([...releases].reverse(), '0.5.4').tag_name, 'v0.5.3');
});

test('refuses to invent a fallback when no stable release is below the target', () => {
  const releases = [release('v0.5.3'), release('v0.5.4'), release('v0.6.0'), release('nightly')];
  assert.equal(selectPreviousRelease(releases, '0.5.1'), null);
  assert.equal(selectPreviousRelease([], '0.5.4'), null);
  assert.throws(() => selectPreviousRelease(releases, 'not-a-version'), /numberable/);
});

test('names assets from either a tag or a bare package version', () => {
  assert.equal(installerAssetName('v0.5.3'), 'Rhizomaybor_0.5.3_x64-setup.exe');
  assert.equal(installerAssetName('0.5.3'), 'Rhizomaybor_0.5.3_x64-setup.exe');
  assert.equal(checksumsAssetName('v0.5.10'), 'rhizomaybor-0.5.10-sha256sums.txt');
  assert.equal(parseVersion('v0.5.3-rc.1').join('.'), '0.5.3');
  assert.equal(parseVersion('latest'), null);
});

test('reads the checksum table for one asset and reports its absence', () => {
  const sums = [
    `${'a'.repeat(64)}  extra.txt`,
    `${'3'.repeat(64)} *Rhizomaybor_0.5.3_x64-setup.exe`,
    '',
  ].join('\n');
  assert.equal(sha256FromChecksums(sums, 'Rhizomaybor_0.5.3_x64-setup.exe'), `${'3'.repeat(64)}`);
  assert.equal(sha256FromChecksums(sums, 'Rhizomaybor_0.5.2_x64-setup.exe'), null);
});

test('parses the release table without losing additional assets', () => {
  const rows = parseReleaseTable('v0.5.3\tfalse\tfalse\ta.exe,b.txt\r\nv0.5.2\tfalse\ttrue\tc.exe\r\n');
  assert.deepEqual(rows.map((entry) => entry.tag_name), ['v0.5.3', 'v0.5.2']);
  assert.deepEqual(rows[0].assets, ['a.exe', 'b.txt']);
  assert.equal(rows[1].prerelease, true);
  assert.equal(rows[1].draft, false);
});

function fakeGh({ releases, assets }) {
  return (command, args) => {
    assert.equal(command, 'gh');
    if (args[0] === 'api') return releases;
    assert.equal(args[0], 'release');
    const pattern = args[args.indexOf('--pattern') + 1];
    const directory = args[args.indexOf('--dir') + 1];
    const body = assets[pattern];
    if (body === undefined) throw new Error(`gh: no assets found matching '${pattern}'`);
    fs.writeFileSync(path.join(directory, pattern), body);
    return '';
  };
}

test('verifies the downloaded installer against the published checksum file', (t) => {
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-previous-'));
  t.after(() => fs.rmSync(staging, { recursive: true, force: true }));
  const installer = installerAssetName('0.5.3');
  const checksums = checksumsAssetName('0.5.3');
  const payload = Buffer.from('fake-but-real-bytes');
  const sha256 = createHash('sha256').update(payload).digest('hex');
  const table = `v0.5.3\tfalse\tfalse\t${installer},${checksums}\nv0.5.2\tfalse\tfalse\t${installerAssetName('0.5.2')},${checksumsAssetName('0.5.2')}\n`;
  const common = { repo: 'styayur/rhizomaybor', target: '0.5.4', downloadDirectory: staging, environment: {} };

  const resolved = resolvePreviousRelease({
    ...common,
    gh: fakeGh({ releases: table, assets: { [installer]: payload, [checksums]: `${sha256}  ${installer}\n` } }),
  });
  assert.equal(resolved.tag, 'v0.5.3');
  assert.equal(resolved.sha256, sha256);
  assert.equal(fs.readFileSync(resolved.installerPath).toString(), payload.toString());

  assert.throws(
    () => resolvePreviousRelease({
      ...common,
      gh: fakeGh({ releases: table, assets: { [installer]: payload, [checksums]: `${'f'.repeat(64)}  ${installer}\n` } }),
    }),
    /checksum mismatch/,
  );
  assert.throws(
    () => resolvePreviousRelease({ ...common, gh: fakeGh({ releases: table, assets: { [checksums]: `${sha256}  other-file\n` } }) }),
    /does not list/,
  );
  assert.throws(
    () => resolvePreviousRelease({
      ...common,
      gh: fakeGh({ releases: 'v0.4.0\tfalse\tfalse\t\n', assets: {} }),
    }),
    /Release v0\.4\.0 has no Rhizomaybor_0\.4\.0_x64-setup\.exe asset/,
  );
  assert.throws(
    () => resolvePreviousRelease({ ...common, target: '0.1.0', gh: fakeGh({ releases: table, assets: {} }) }),
    /No published stable release below 0\.1\.0/,
  );
});

test('qualifies an explicitly named public release for post-release acceptance', (t) => {
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-published-'));
  t.after(() => fs.rmSync(staging, { recursive: true, force: true }));
  const installer = installerAssetName('0.5.4');
  const checksums = checksumsAssetName('0.5.4');
  const payload = Buffer.from('published-installer-bytes');
  const sha256 = createHash('sha256').update(payload).digest('hex');
  const table = [
    `v0.5.4\tfalse\tfalse\t${installer},${checksums}`,
    'v0.5.3\tfalse\tfalse\tsums.txt',
    'v0.5.5\ttrue\tfalse\tanything',
    'v0.6.0\tfalse\ttrue\tanything',
  ].join('\n') + '\n';
  const gh = fakeGh({ releases: table, assets: { [installer]: payload, [checksums]: `${sha256}  ${installer}\n` } });
  const common = { repo: 'styayur/rhizomaybor', downloadDirectory: staging, environment: {}, gh };

  // A dispatched tag may arrive as v0.5.4 or 0.5.4; both name the same published release.
  for (const tag of ['v0.5.4', '0.5.4']) {
    const resolved = resolvePublishedRelease({ ...common, tag });
    assert.equal(resolved.tag, 'v0.5.4');
    assert.equal(resolved.sha256, sha256);
    assert.equal(fs.readFileSync(resolved.installerPath).toString(), payload.toString());
  }

  assert.throws(() => resolvePublishedRelease({ ...common, tag: 'v0.5.3' }), /has no Rhizomaybor_0\.5\.3_x64-setup\.exe asset/);
  assert.throws(() => resolvePublishedRelease({ ...common, tag: 'v0.5.5' }), /is not a published stable release/);
  assert.throws(() => resolvePublishedRelease({ ...common, tag: 'v0.6.0' }), /is not a published stable release/);
  assert.throws(() => resolvePublishedRelease({ ...common, tag: 'nightly' }), /not a stable release tag/);
  assert.throws(
    () => resolvePublishedRelease({ ...common, tag: 'v0.9.9', gh: fakeGh({ releases: table, assets: {} }) }),
    /Release v0\.9\.9 is not published/,
  );
});
