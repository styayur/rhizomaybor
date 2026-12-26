import { marked, Marked } from 'marked';
import type { SiteProject } from './schema';
import { walk } from './tree';
import type { ContentDocument } from './schema';

marked.use({
  gfm: true,
  breaks: false,
});

export type ImageResolver = (src: string) => string;
export type HtmlSanitizer = (html: string, resolveImage?: ImageResolver) => string;

export function markdownToHtml(markdown: string): string {
  return marked.parse(markdown, { async: false }) as string;
}

export type FormulaRenderer = (typeof import('katex'))['default'];

export function usesMath(project: SiteProject) {
  const check = (node: SiteProject['pages'][number]['sections'][number]['components'][number]) =>
    node.type === 'richText' &&
    typeof node.props.body?.value === 'string' &&
    node.props.body.value.includes('$');
  if (project.contentDocuments.some((d) => d.format !== 'html' && d.body.includes('$'))) return true;
  for (const page of project.pages)
    for (const section of page.sections) {
      for (const { node } of walk(section.components)) if (check(node)) return true;
    }
  for (const d of project.sharedComponents ?? [])
    for (const { node } of walk([d.root])) if (check(node)) return true;
  return false;
}

export async function loadMath(): Promise<FormulaRenderer> {
  return (await import('katex')).default;
}

// Sanitise user Markdown first. Only our bounded math renderer can then produce
// MathML. Code spans/fences are tokens of their own and never enter this renderer.
function renderMarkdown(source: string, sanitize: HtmlSanitizer, katex?: FormulaRenderer) {
  if (!katex || !source.includes('$')) return sanitize(markdownToHtml(source));
  const formulas: string[] = [];
  const parser = new Marked({
    gfm: true,
    extensions: [
      {
        name: 'rzFormula',
        level: 'inline',
        start: (src) => src.indexOf('$'),
        tokenizer(src) {
          const match = /^(\$\$?)([^$\n]{1,1024}?)\1/.exec(src);
          if (!match || !match[2].trim() || formulas.length >= 256) return;
          return { type: 'rzFormula', raw: match[0], text: match[2], display: match[1].length === 2 };
        },
        renderer(token) {
          if (formulas.length >= 256) return '&#36;';
          try {
            const math = katex.renderToString(token.text, {
              output: 'mathml',
              displayMode: token.display,
              trust: false,
              strict: 'error',
              throwOnError: true,
              maxExpand: 300,
              maxSize: 10,
            });
            return '<span data-rz-formula="' + (formulas.push(math) - 1) + '"></span>';
          } catch {
            return token.raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
          }
        },
      },
    ],
  });
  const html = sanitize(parser.parse(source, { async: false }) as string);
  return html.replace(
    /<span data-rz-formula="(\d{1,3})"><\/span>/g,
    (original, n) => formulas[Number(n)] ?? original,
  );
}

export function renderContentDocumentBody(
  document: Pick<ContentDocument, 'format' | 'body'>,
  sanitize: HtmlSanitizer,
  math?: FormulaRenderer,
) {
  if (document.format === 'html') return sanitize(document.body);
  return renderMarkdown(document.body, sanitize, math);
}

export function renderRichValue(
  value: unknown,
  format: string,
  sanitize: HtmlSanitizer,
  math?: FormulaRenderer,
) {
  const source = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
  return format === 'markdown' ? renderMarkdown(source, sanitize, math) : sanitize(source);
}

export function contentToPlainText(document: Pick<ContentDocument, 'format' | 'body'>) {
  if (document.format !== 'html') return document.body.replace(/[`*_>#\[\]()]/g, '').trim();
  return document.body
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function contentWordCount(document: Pick<ContentDocument, 'format' | 'body'>) {
  const text = contentToPlainText(document);
  return text ? text.split(/\s+/u).filter(Boolean).length : 0;
}

export function contentReadingMinutes(document: Pick<ContentDocument, 'format' | 'body'>) {
  return Math.max(1, Math.ceil(contentWordCount(document) / 220));
}

export function hasMdxComponents(body: string) {
  return /<[A-Z][A-Za-z0-9]*(?:\s|>|\/)/.test(body);
}
