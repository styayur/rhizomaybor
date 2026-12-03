import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFrontmatter } from '../lib/frontmatter.mjs';

test('frontmatter retains YAML dates, JSON, aliases, CRLF and plain Markdown', () => {
  const yaml = parseFrontmatter('---\ntitle: Example\ndate: 2026-12-03\ntags: [one, two]\n---\n# Body');
  assert.equal(yaml.data.title, 'Example');
  assert.equal(yaml.data.date.toISOString(), '2026-12-03T00:00:00.000Z');
  assert.deepEqual(yaml.data.tags, ['one', 'two']);
  assert.equal(yaml.content, '# Body');
  assert.deepEqual(parseFrontmatter('---json\n{"title":"JSON"}\n---\nBody').data, { title: 'JSON' });
  assert.deepEqual(parseFrontmatter('---yml\r\ntitle: CRLF\r\n---\r\nBody').data, { title: 'CRLF' });
  assert.equal(parseFrontmatter('# Plain Markdown').content, '# Plain Markdown');
});

test('all JavaScript language aliases reject side effects on every parse', () => {
  const marker = '__rhizomayborFrontmatterExecuted';
  for (const language of ['javascript', 'js', 'JavaScript', 'JS']) {
    const source = `---${language}\n(globalThis.${marker} = true, {title: "executed"})\n---\nBody`;
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.throws(() => parseFrontmatter(source), /JavaScript frontmatter is not supported/);
      assert.equal(globalThis[marker], undefined);
    }
  }
});

test('malformed YAML and executable YAML tags fail closed', () => {
  assert.throws(() => parseFrontmatter('---\ntitle: [\n---\nBody'));
  assert.throws(() => parseFrontmatter('---\ntitle: !!js/function "function () { return 1; }"\n---\nBody'));
});
