// @vitest-environment jsdom
/// <reference path="../../vendor/muya-core/src/types/global.d.ts" />
/// <reference path="../../vendor/muya-core/src/types/index.d.ts" />
import { describe, expect, it, vi } from 'vitest';
import Content from '../../vendor/muya-core/src/block/base/content';
import { escapeInBlockHtml } from '../../vendor/muya-core/src/utils';
import { getAttributes } from '../../vendor/muya-core/src/inlineRenderer/utils';
import { tokenizer } from '../../vendor/muya-core/src/inlineRenderer/lexer';
import htmlRuby from '../../vendor/muya-core/src/inlineRenderer/renderer/htmlRuby';
import { h, patch } from '../../vendor/muya-core/src/utils/snabbdom';
import { MarkdownToState } from '../../vendor/muya-core/src/state/markdownToState';
import ExportMarkdown from '../../vendor/muya-core/src/state/stateToMarkdown';
import { renderToStaticHTML } from '../../vendor/muya-core/src/state/renderToStaticHTML';

// Run the audited vendor fixtures in the application's maintained jsdom environment.
import '../../vendor/muya-core/src/block/base/__tests__/formatUnlink.spec';
import '../../vendor/muya-core/src/inlineRenderer/__tests__/commonmarkExamples.spec';
import '../../vendor/muya-core/src/state/__tests__/renderToStaticHTML.spec';

const options = {
  footnote: false,
  math: false,
  isGitlabCompatibilityEnabled: false,
  trimUnnecessaryCodeBlockEmptyLines: true,
  frontMatter: false,
};

describe('Muya content security boundaries', () => {
  it('renders DOM-derived content as literal text', () => {
    const domNode = document.createElement('div');
    const text = '<img src=x onerror="globalThis.executed=true"><svg onload=alert(1)>&"';
    Content.prototype.update.call({ text, domNode } as unknown as Content);
    expect(domNode.textContent).toBe(text);
    expect(domNode.querySelector('img, svg')).toBeNull();
    expect(domNode.firstElementChild?.className).toBe('mu-syntax-text');
  });

  it('extracts safe attributes and removes executable attributes and URL schemes', () => {
    expect(getAttributes('<img src="https://example.com/a.png" alt="A &amp; B" width="20" onerror="alert(1)">')).toMatchObject({
      src: 'https://example.com/a.png', alt: 'A & B', width: '20',
    });
    const attributes = getAttributes('<a href="javascript:alert(1)" onclick="alert(1)" title="safe">link</a>');
    expect(attributes).toEqual({ title: 'safe' });
  });

  it('sanitizes the raw ruby preview before it becomes live DOM', () => {
    const raw = '<ruby onmouseover="alert(1)">漢<rt>kan</rt><img src=x onerror="alert(1)"></ruby>';
    const token = tokenizer(raw).find((item) => item.type === 'html_tag')!;
    const renderer = { getClassName: () => 'visible', highlight: vi.fn(() => []) };
    const nodes = htmlRuby.call(renderer as never, { h, token, block: {}, cursor: null } as never);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const rendered = patch(host, h('div', nodes));
    const element = rendered.elm as HTMLElement;
    expect(element.querySelector('ruby rt')?.textContent).toBe('kan');
    expect(element.querySelector('[onmouseover], [onerror]')).toBeNull();
    element.remove();
  });

  it.each(['script', 'SCRIPT', 'ScRiPt'])('strips %s tags while retaining the explicit raw export option', (tag) => {
    const raw = `<${tag}>alert(1)</${tag}>`;
    expect(renderToStaticHTML(raw)).not.toMatch(/<script\b/i);
    expect(renderToStaticHTML(raw, { sanitize: false })).toContain(raw);
  });

  it('escapes block delimiters with bounded scans, retaining block contents', () => {
    expect(escapeInBlockHtml('<style>a & b</style><script>x < y</script><title>T</title>')).toBe(
      '&lt;style&gt;a & b&lt;/style&gt;&lt;script&gt;x < y&lt;/script&gt;&lt;title&gt;T&lt;/title&gt;',
    );
    expect(escapeInBlockHtml('<style><script>x</script>')).toBe('<style>&lt;script&gt;x&lt;/script&gt;');
    const unmatched = '<style>a<script>b<title>c'.repeat(20_000);
    expect(escapeInBlockHtml(unmatched)).toBe(unmatched);
  });

  it('retains internal newlines while trimming code block edges', () => {
    const body = `a${'\n'.repeat(30_000)}b`;
    const states = new MarkdownToState(options).generate(`\`\`\`text\n\n${body}\n\n\`\`\``);
    expect(states).toMatchObject([{ name: 'code-block', text: body }]);
    expect(new MarkdownToState(options).generate('---\n\n')).toMatchObject([{ name: 'thematic-break', text: '---' }]);
    expect(new MarkdownToState(options).generate('[id]: https://example.com\n\n')).toMatchObject([
      { name: 'paragraph', text: '[id]: https://example.com' },
    ]);
  });

  it('handles repeated unmatched footnote openers and preserves normal footnotes', () => {
    const raw = '<div class="footnote-block" data-identifier="">a'.repeat(12_000);
    expect(renderToStaticHTML(raw, { footnote: true, sanitize: false })).toContain(raw);
    const html = renderToStaticHTML('A[^note].\n\n[^note]: a note\n', { footnote: true });
    expect(html).toContain('footnote-ref');
    expect(html).toContain('footnote-backref');
    expect(html).toContain('a note');
  });

  it.each([String.raw`a\|b`, String.raw`a\\\|b`, String.raw`a\\b`])(
    'retains existing table backslashes and escaped pipes through a round trip',
    (cell) => {
      const converter = new MarkdownToState(options);
      const first = converter.generate(`| value |\n| --- |\n| ${cell} |\n`);
      expect(first).toMatchObject([{
        name: 'table',
        children: [
          { name: 'table.row', children: [{ name: 'table.cell', text: 'value' }] },
          { name: 'table.row', children: [{ name: 'table.cell', text: cell }] },
        ],
      }]);
      const markdown = new ExportMarkdown().generate(first);
      expect(converter.generate(markdown)).toEqual(first);
    },
  );
});
