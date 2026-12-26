// SPDX-License-Identifier: MPL-2.0
// Disposable runner only. The installer, application and IPC handlers are unmodified.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';

const [app, root, phase] = process.argv.slice(2);
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.equal(process.platform, 'win32');
assert.ok(path.resolve(root).startsWith(path.resolve(process.env.RUNNER_TEMP) + path.sep));
assert.equal(path.dirname(app), path.join(root, 'app'));
const profile = path.join(root, 'installed');
const folder = path.join(root, 'interruption');
const saved = path.join(folder, '.rhizomaybor', 'project.json');
const project = fs.readFileSync('examples/project/rhizomaybor.project.json', 'utf8');
const title = 'Winter notes · 冬季';
const results = { requests: [], checks: [] };
const check = (name) => {
  results.checks.push(name);
  console.log('Installed WebView2:', name);
};

async function session(run) {
  const reserve = net.createServer().listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise((resolve) => reserve.close(resolve));
  const user = path.join(root,'user');
  const local = path.join(user,'AppData','Local');
  const roaming = path.join(user,'AppData','Roaming');
  for(const dir of [profile,local,roaming])fs.mkdirSync(dir,{recursive:true});
  const child = spawn(app, [], {
    windowsHide: true,
    env: {
      ...process.env,
      USERPROFILE:user,
      LOCALAPPDATA:local,
      APPDATA:roaming,
      WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        '--remote-debugging-address=127.0.0.1 --remote-debugging-port=' + port,
    },
  });
  const exited = once(child, 'exit');
  let browser;
  try {
    for (let n = 0; n < 150 && child.exitCode === null; n++) {
      try {
        browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 2000 });
        break;
      } catch (error) {
        if (n === 149) console.error(error);
        await sleep(200);
      }
    }
    if(!browser) {
      console.error('Host exit',child.exitCode,'profile entries',fs.readdirSync(profile).length);
      console.error(execFileSync('powershell.exe',['-NoProfile','-Command',
        'Get-CimInstance Win32_Process -Filter "ParentProcessId='+child.pid+'" | ForEach-Object { $_.Name; [regex]::Matches($_.CommandLine, "--remote-debugging-port=\\d+|--user-data-dir=[^ ]+").Value }'
      ],{windowsHide:true,encoding:'utf8'}));
    }
    assert.ok(browser, 'WebView2 CDP endpoint unavailable');
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] ?? (await ctx.waitForEvent('page'));
    page.setDefaultTimeout(20000);
    await page.waitForURL(/^https?:\/\/tauri\.localhost\//);
    page.on('request', (r) => {
      const url = new URL(r.url());
      if (
        ['http:', 'https:'].includes(url.protocol) &&
        !['tauri.localhost', 'ipc.localhost'].includes(url.hostname)
      )
        results.requests.push(url.origin);
    });
    await page.goto(new URL('/editor/index.html', page.url()).href);
    const heading = page.frameLocator('iframe').locator('h1').first();
    await heading.waitFor();
    const invoke = (command, args) =>
      page.evaluate(([command, args]) => window.__TAURI_INTERNALS__.invoke(command, args), [command, args]);
    await run({ page, heading, invoke, ctx, child });
  } finally {
    if (child.exitCode === null) child.kill();
    await exited;
    await browser?.close().catch(() => {});
    await sleep(2500);
  }
}

try {
  await session(async ({ page, heading, invoke, ctx }) => {
    if (phase === 'upgrade-seed') {
      await heading.click();
      await page.getByTestId('inspector-expand').click();
      await page.getByLabel('Title', { exact: true }).first().fill('Before upgrade');
      await page
        .getByText(/autosaved/)
        .first()
        .waitFor();
      check('prior installed version committed an edit');
      return;
    }
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await page.frameLocator('iframe').locator('h1').filter({ hasText: 'Before upgrade' }).waitFor();
    check('prior installed edit survived upgrade and reinstall');
    await invoke('save_project', { root: folder, projectJson: project });
    await assert.rejects(
      invoke('save_project', { root: folder, projectJson: '{}', expected: 'stale' }),
      /changed/,
    );
    const mirror = path.join(folder, 'rhizomaybor.project.json');
    fs.writeFileSync(mirror, '{"truncated":');
    await assert.rejects(invoke('load_project', { root: folder }), /disagree/);
    await assert.rejects(
      invoke('save_project', { root: folder, projectJson: '{}', expected: project }),
      /disagree/,
    );
    assert.equal(fs.readFileSync(saved, 'utf8'), project);
    fs.writeFileSync(mirror, project);
    check('external edit and truncated mirror protected');
    for (const target of [saved, mirror]) {
      fs.chmodSync(target, 0o444);
      try {
        await assert.rejects(
          invoke('save_project', { root: folder, projectJson: '{}', expected: project }),
          /Save failed/,
        );
        assert.equal(fs.readFileSync(saved, 'utf8'), project);
      } finally {
        fs.chmodSync(target, 0o666);
      }
      assert.equal(await invoke('load_project', { root: folder }), project);
    }
    await assert.rejects(
      invoke('write_project_files', { root: folder, files: [{ path: 'dist/a', dataBase64: '?' }] }),
      /Invalid base64/,
    );
    await page
      .getByTestId('project-file-input')
      .setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{') });
    await page
      .getByRole('alert')
      .filter({ hasText: /not valid JSON/ })
      .waitFor();
    check('read-only save, invalid export and corrupt import rejected');
    const limited = path.join(root, 'limited', 'project');
    await invoke('save_project', { root: limited, projectJson: project });
    await assert.rejects(
      invoke('save_project', {
        root: limited,
        projectJson: project + ' '.repeat(8 * 1024 * 1024),
        expected: project,
      }),
      /os error 112/,
    );
    assert.equal(await invoke('load_project', { root: limited }), project);
    check('disk full on disposable volume preserved saved project');
    await ctx.setOffline(true);
    await heading.click();
    await page.getByTestId('inspector-expand').click();
    await page.getByLabel('Title', { exact: true }).first().fill(title);
    await page
      .getByText(/autosaved/)
      .first()
      .waitFor();
    check('offline edit committed before unexpected exit');
  });
  if (phase !== 'upgrade-seed') {
    await session(async ({ page, child }) => {
      await page.getByRole('button', { name: 'Restore', exact: true }).click();
      await page.frameLocator('iframe').locator('h1').filter({ hasText: title }).waitFor();
      check('restored after process kill');
      const watcher = fs.watch(path.dirname(saved));
      try {
        const interrupted = new Promise((resolve, reject) => {
          watcher.on('change', (_, name) => {
            if (name?.endsWith('.tmp') && child.kill()) resolve();
          });
          // Keep CDP's event loop free to observe staging. Build the large,
          // valid payload in the real WebView, not in the watcher process.
          void page.evaluate(([root, expected]) =>
            window.__TAURI_INTERNALS__.invoke('save_project', {
              root, expected, projectJson: expected + ' '.repeat(32 * 1024 * 1024),
            }), [folder, project],
          ).then(() => reject(Error('Missed interruption window')), reject);
        });
        await interrupted;
      } finally {
        watcher.close();
      }
    });
    assert.equal(fs.readFileSync(saved, 'utf8'), project);
    assert.ok(
      fs.readdirSync(path.dirname(saved)).some((f) => f.endsWith('.tmp')),
      'No evidence of interruption before rename',
    );
    await session(async ({ invoke }) => {
      assert.equal(await invoke('load_project', { root: folder }), project);
      check('interrupted write retained previous project on restart');
    });
  }
  assert.deepEqual(results.requests, []);
} finally {
  console.log(JSON.stringify(results));
}
