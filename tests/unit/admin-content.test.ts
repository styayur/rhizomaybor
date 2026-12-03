import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTENT_KIND_KEYS,
  deleteContent,
  getKindDef,
  listContent,
  readContent,
  writeContent,
} from '../../lib/admin-content';

const source = '---\ntitle: Safe entry\ndate: 2026-12-03\n---\nBody';
let temporary: string;
let root: string;

beforeEach(() => {
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'rhizomaybor-admin-'));
  root = path.join(temporary, 'content');
  vi.stubEnv('DIGITAL_GARDEN_SOURCE_ROOT', root);
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(temporary, { recursive: true, force: true });
});

describe('admin content storage', () => {
  it.each(CONTENT_KIND_KEYS)('creates, reads, lists, overwrites and deletes %s', (kind) => {
    expect(writeContent(kind, 'safe-entry', source).ok).toBe(true);
    expect(readContent(kind, 'safe-entry')).toBe(source);
    expect(listContent(kind)).toEqual([{ slug: 'safe-entry', title: 'Safe entry', date: '2026-12-03' }]);
    expect(writeContent(kind, 'safe-entry', source.replace('Body', 'Updated')).ok).toBe(true);
    expect(readContent(kind, 'safe-entry')).toContain('Updated');
    expect(deleteContent(kind, 'safe-entry')).toBe(true);
    expect(readContent(kind, 'safe-entry')).toBeNull();
    expect(deleteContent(kind, 'safe-entry')).toBe(false);
  });

  it.each(['../outside', '..\\outside', '/outside', 'C:\\outside', '\\\\server\\share', '%2e%2e%2foutside', 'a/b', 'a\\b', '.', '..', 'safe\0entry'])(
    'rejects unsafe slug %j for every file operation',
    (slug) => {
      const outside = path.join(temporary, 'outside.mdx');
      fs.writeFileSync(outside, 'untouched');
      expect(writeContent('posts', slug, source).ok).toBe(false);
      expect(readContent('posts', slug)).toBeNull();
      expect(deleteContent('posts', slug)).toBe(false);
      expect(fs.readFileSync(outside, 'utf8')).toBe('untouched');
      expect(fs.existsSync(root)).toBe(false);
    },
  );

  it.each(['__proto__', 'constructor', 'toString', 'unknown'])('rejects inherited or unknown kind %s', (kind) => {
    expect(getKindDef(kind)).toBeNull();
  });

  it('rejects code-bearing and malformed frontmatter without overwriting saved content', () => {
    expect(writeContent('posts', 'safe-entry', source).ok).toBe(true);
    for (const input of [
      '---js\n(globalThis.__rhizomayborAdminExecuted = true, {})\n---\nBody',
      '---javascript\n(globalThis.__rhizomayborAdminExecuted = true, {})\n---\nBody',
      '---\ntitle: [\n---\nBody',
    ]) {
      expect(writeContent('posts', 'safe-entry', input).ok).toBe(false);
      expect(readContent('posts', 'safe-entry')).toBe(source);
      expect(globalThis).not.toHaveProperty('__rhizomayborAdminExecuted');
    }
  });

  it('lists pre-existing executable frontmatter without executing it', () => {
    const dir = path.join(root, 'published', 'posts');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'legacy.mdx'), '---js\n(globalThis.__rhizomayborAdminExecuted = true, {})\n---\nBody');
    expect(listContent('posts')).toEqual([{ slug: 'legacy', title: 'legacy' }]);
    expect(globalThis).not.toHaveProperty('__rhizomayborAdminExecuted');
  });

  it.each(['published', 'posts'])('rejects a linked %s directory for all operations', (linkedDirectory) => {
    const outside = path.join(temporary, 'outside');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'safe-entry.mdx'), 'untouched');
    const link = linkedDirectory === 'published' ? path.join(root, 'published') : path.join(root, 'published', 'posts');
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
    expect(writeContent('posts', 'safe-entry', source).ok).toBe(false);
    expect(readContent('posts', 'safe-entry')).toBeNull();
    expect(deleteContent('posts', 'safe-entry')).toBe(false);
    expect(listContent('posts')).toEqual([]);
    expect(fs.readFileSync(path.join(outside, 'safe-entry.mdx'), 'utf8')).toBe('untouched');
  });
});
