import type { EditorSelection } from '../../lib/project/editor-types';
import type { Component, Page, Section, SiteProject } from '../../lib/project/schema';
import { sectionProjector } from '../../lib/project/expression';
import { walk } from '../../lib/project/tree';
import { analyzeHtml } from '../../lib/project/html-policy';
import { sanitizeBrowserHtml } from '../../lib/project/html-browser';
import { updateComponentProperty, updateContentDocument } from '../../lib/project/editor-state';

export type ComponentTarget = Extract<EditorSelection, { kind: 'component' }>;

// Only direct descendants of the renderer's own wrappers may identify model fields.
const fields: Record<string, Record<string, string>> = {
  hero: { title: 'h1', description: '.hero-description', eyebrow: '.eyebrow', ctaLabel: '.button' },
  heading: { title: ':is(h2,h3,h4)', description: '.heading-description' },
  richText: { body: '.prose' },
  quote: { text: 'blockquote > div', attribution: 'blockquote > cite' },
  note: { title:'aside > strong', body:'aside > div' },
  callout: { title: 'aside > strong', body: 'aside > div' },
  collection: { title: '.collection > h2' },
  button: { label: '.button' },
  image: { caption: 'figure > figcaption' },
  cardGrid: { title: 'h3', body: '.card-body' },
  html: { body: '.html-block' },
};

export const componentSelector = 'body > main > section[data-editor-kind="section"] > .section-inner [data-editor-kind="component"]';
export const sectionSelector = 'body > main > section[data-editor-kind="section"]';
export const navSelector = 'body > nav > .nav-links > [data-editor-kind="navigation"]';
export const cardSelector = componentSelector + ' > .card-grid > article[data-card-index]';

// Pointer selection already resolved its wrapper. Reuse it for the outline
// and handles without indexing every block on the first click in a document.
const lastHit = new WeakMap<Document, { selection: ComponentTarget; root: HTMLElement }>();

export function hitTest(target: HTMLElement, pageId: string): EditorSelection {
  const component = target.closest<HTMLElement>(componentSelector);
  const sectionId = target.closest<HTMLElement>(sectionSelector)?.dataset.editorId;
  if (component && sectionId) {
    const card = target.closest<HTMLElement>(cardSelector);
    const root = card ?? component;
    const field = Object.entries(fields[component.dataset.componentType!] ?? {}).find(([, selector]) =>
      root.querySelector(':scope > ' + selector)?.contains(target))?.[0];
    const selection: ComponentTarget = { kind: 'component', pageId, sectionId, componentId: component.dataset.editorId!,
      field, card: card ? Number(card.dataset.cardIndex) : undefined };
    lastHit.set(target.ownerDocument, { selection, root });
    return selection;
  }
  if (sectionId) return { kind: 'section', sectionId, pageId };
  const navigationItemId = target.closest<HTMLElement>(navSelector)?.dataset.editorId;
  return navigationItemId ? { kind: 'navigation', navigationItemId } : { kind: 'page', pageId };
}

// The preview replaces its Document on model edits. Keep the index bound
// to that document so a selection never has to rescan the entire page.
const componentIndexes = new WeakMap<Document, Map<string, HTMLElement>>();
export function componentIndex(doc: Document) {
  let index = componentIndexes.get(doc);
  if (!index) {
    index = new Map();
    for (const el of doc.querySelectorAll<HTMLElement>(componentSelector)) {
      index.set(el.dataset.editorId!, el);
    }
    componentIndexes.set(doc, index);
  }
  return index;
}

export function selectedNode(doc: Document, selection: EditorSelection) {
  if (selection.kind === 'component') {
    const hit = lastHit.get(doc);
    if (hit?.selection === selection && hit.root.isConnected && hit.root.ownerDocument === doc) {
      return hit.root;
    }
    const root = componentIndex(doc).get(selection.componentId);
    return selection.card == null ? root : root?.querySelector<HTMLElement>(':scope > .card-grid > [data-card-index="' + selection.card + '"]');
  }
  if (selection.kind === 'section') return doc.querySelector<HTMLElement>(sectionSelector + '[data-editor-id="' + CSS.escape(selection.sectionId) + '"]');
  if (selection.kind === 'navigation') return doc.querySelector<HTMLElement>(navSelector + '[data-editor-id="' + CSS.escape(selection.navigationItemId) + '"]');
}

const projectLive = sectionProjector();
const lastSections = new WeakMap<Document, Set<Section>>();

// Preserve the active native selection and composition. The first projection
// synchronizes this frame, subsequent keystrokes visit changed sections only.
export function syncExpressions(doc: Document, page: Page) {
  const previous = lastSections.get(doc);
  for (const section of page.sections) {
    if (previous?.has(section)) continue;
    const output = projectLive(section);
    if (output === section) continue;
    for (const {node} of walk(output.components)) {
      for (const key of Object.keys(node.bindings ?? {})) {
        const root = componentIndex(doc).get(node.id);
        const element = root?.querySelector(':scope > ' + fields[node.type][key]);
        const value = String(node.props[key].value);
        if (element && element.textContent !== value) element.textContent = value;
      }
    }
  }
  lastSections.set(doc,new Set(page.sections));
}

export function inlineField(project: SiteProject, component: Component, target: ComponentTarget) {
  const key = target.field;
  if (!key || !fields[component.type]?.[key] || component.bindings?.[key]) return;
  const linked = component.type === 'richText' && project.contentDocuments.find(d => d.id === component.props.documentId?.value);
  const items = component.props.items?.value;
  const card = target.card != null && Array.isArray(items) ? items[target.card] : undefined;
  const value = linked ? linked.body : card ? card[key] : component.props[key]?.value;
  if (typeof value !== 'string') return;
  const rich = ['body', 'description', 'text'].includes(key);
  if (rich) {
    const format = linked ? linked.format : component.props.format?.value ?? 'html';
    if (format !== 'html' || analyzeHtml(value).recommendation !== 'visual-safe') return;
    // Never replace preserved source with a filtered, lossy projection.
    const template = document.createElement('template');
    template.innerHTML = value;
    if (template.innerHTML !== sanitizeBrowserHtml(value)) return;
  }
  return {
    selector: ':scope > ' + fields[component.type][key], rich,
    update(current: SiteProject, next: string) {
      if (linked) return updateContentDocument(current, linked.id, { body: next });
      const data = card && Array.isArray(items) ? items.map((item, i) => i === target.card ? { ...item, [key]: next } : item) : next;
      return updateComponentProperty(current, target.pageId, target.sectionId, target.componentId, card ? 'items' : key, data);
    },
  };
}
