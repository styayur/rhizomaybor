import Turndown from 'turndown';
import type { Page, SiteProject } from './schema';
import { createComponent } from './registry';
import { renderSections, renderHtmlShell } from './render-site';
import { assertValidProject } from './validation';
import type { HtmlSanitizer } from './content';

export type PortableFormat = 'markdown' | 'html';
export function importProse(source: string, format: PortableFormat) {
  const node = createComponent('richText');
  node.props.format.value = format;
  node.props.body.value = source;
  return node;
}

// Use the publication renderer for linked instances, cards and visibility.
// Keep Markdown free of editor metadata or opaque project payloads.
export function exportProse(
  project: SiteProject,
  page: Page,
  format: PortableFormat,
  sanitize: HtmlSanitizer,
) {
  assertValidProject(project, { forExport: 'website' });
  if (!project.pages.includes(page) || page.status !== 'published')
    throw Error('Publish this page before exporting its public content.');
  const warnings = new Set([
    'Includes published sections only. Reimport creates a single rich-text block without layout or library links.',
  ]);
  const images = new Map(
    project.assets.filter((a) => a.status === 'published' && a.dataBase64).map((a) => [a.path, a]),
  );
  function image(src: string) {
    if (/^data:image\/(?:png|gif|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(src)) return src;
    let key: string;
    try {
      key = decodeURIComponent(src.split(/[?#]/)[0]);
    } catch {
      return '';
    }
    const path = /^\/?(?:garden-assets|assets)\/(.+)$/.exec(key);
    const asset = path && images.get(path[1]);
    if (asset && /^image\/(?:png|jpeg|webp|gif|svg\+xml)$/.test(asset.mediaType))
      return 'data:' + asset.mediaType + ';base64,' + asset.dataBase64;
    if (/^(?:[a-z][\w+.-]*:|\/\/)|\\|(^|\/)\.\.(\/|$)/i.test(key)) {
      warnings.add('Unsafe or remote media omitted.');
      return '';
    }
    warnings.add('Copy local media alongside the exported file and check relative links.');
    return src;
  }
  // Clean untrusted fields at the renderer boundary. Cleaning the generated
  // wrappers a second time strips their trusted responsive style bindings.
  const body = renderSections(project, page, {
    publicOnly: true,
    sanitize: (html) => sanitize(html, image),
    resolveImage: image,
  });
  if (format === 'html') {
    const html = renderHtmlShell(project, page, '<main>' + body + '</main>').replace(
      /<script src="[^"]*" defer><\/script>/,
      '',
    );
    return { text: html, warnings: [...warnings] };
  }
  warnings.add(
    'Markdown flattens grids, typography, formulas and tables. Check media support in your reader.',
  );
  const converter = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  const escapeText = converter.escape.bind(converter);
  converter.escape = (text) => escapeText(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  converter.addRule('cell', { filter: ['th', 'td'], replacement: (content) => content + ' | ' });
  converter.addRule('row', { filter: 'tr', replacement: (content) => '\n| ' + content.trim() + '\n' });
  converter.addRule('picture', {
    filter: 'img',
    replacement: (_, node) => {
      const alt = (node.getAttribute('alt') ?? '').replace(/[\[\]\\]/g, '\\$&');
      const src = node.getAttribute('src');
      return src ? '![' + alt + '](<' + src.replace(/[<>\n\r]/g, encodeURIComponent) + '>)' : alt;
    },
  });
  return { text: converter.turndown(body) + '\n', warnings: [...warnings] };
}
