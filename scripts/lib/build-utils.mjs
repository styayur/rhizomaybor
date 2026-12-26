import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';

import { REPO_ROOT } from './content-utils.mjs';

export const NEXT_BIN = path.join(REPO_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');

export function runNext(args, env) {
  const result = spawnSync(process.execPath, [NEXT_BIN, ...args], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new BuildCommandError(args.join(' '), result.status ?? 1);
}

export function runScript(script, args = [], env = {}) {
  const result = spawnSync(process.execPath, [path.join(REPO_ROOT, script), ...args], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new BuildCommandError(args.join(' '), result.status ?? 1);
}

export function installStagedAssets(assetsOutput) {
  const target = path.join(REPO_ROOT, 'public', 'garden-assets');
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
  if (!fs.existsSync(assetsOutput)) return false;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(assetsOutput, target, { recursive: true });
  return true;
}

export function removeStagedAssets() {
  fs.rmSync(path.join(REPO_ROOT, 'public', 'garden-assets'), { recursive: true, force: true });
}

export function excludePublicRoutes(rootDirectory = REPO_ROOT) {
  const moves = [
    ['app/admin', '.build/excluded-admin'],
    ['app/api', '.build/excluded-api'],
  ];
  const completed = [];
  for (const [source, destination] of moves) {
    const sourcePath = path.join(rootDirectory, source);
    const destinationPath = path.join(rootDirectory, destination);
    // A build killed before its restore leaves the routes parked here. Reclaim that copy instead of
    // deleting it, which is how an interrupted public build turned into apparent source deletions.
    if (fs.existsSync(destinationPath)) {
      if (!fs.existsSync(sourcePath)) {
        fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
        fs.renameSync(destinationPath, sourcePath);
      } else {
        throw new Error(
          `${destination} still holds routes parked by an interrupted build while ${source} exists. ` +
          'Compare the two trees and remove the parked copy before building again.',
        );
      }
    }
    if (fs.existsSync(sourcePath)) {
      fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
      fs.renameSync(sourcePath, destinationPath);
      completed.push([sourcePath, destinationPath]);
    }
  }
  return () => {
    for (const [sourcePath, destinationPath] of completed.reverse()) {
      fs.rmSync(sourcePath, { recursive: true, force: true });
      if (fs.existsSync(destinationPath)) fs.renameSync(destinationPath, sourcePath);
    }
  };
}

export function copyExport(source, destination) {
  const resolvedSource = path.resolve(REPO_ROOT, source);
  const resolvedDestination = path.resolve(REPO_ROOT, destination);
  if (resolvedSource === resolvedDestination) return;
  fs.rmSync(resolvedDestination, { recursive: true, force: true });
  fs.cpSync(resolvedSource, resolvedDestination, { recursive: true });
}

export class BuildCommandError extends Error {
  constructor(command, status) {
    super(`${command} failed with exit code ${status}`);
    this.name = 'BuildCommandError';
    this.status = status;
  }
}



// Windows exports can leave segment responses in subdirectories. The client
// requests dotted names on every OS. Keep the originals and audit both forms.
export function exposeSegmentFiles(root) {
  for (const relative of fs.readdirSync(root, { recursive: true })) {
    if (!relative.endsWith('.txt')) continue;
    const parts = relative.split(path.sep);
    const start = parts.findIndex((part) => part.startsWith('__next.'));
    if (start < 0 || start === parts.length - 1) continue;
    const source = path.join(root, relative);
    const alias = path.join(root, ...parts.slice(0, start), parts.slice(start).join('.'));
    if (fs.existsSync(alias)) {
      if (!fs.readFileSync(source).equals(fs.readFileSync(alias))) {
        throw Error('Conflicting static segment response for ' + relative);
      }
    } else fs.copyFileSync(source, alias, fs.constants.COPYFILE_EXCL);
  }
}
