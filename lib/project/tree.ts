import type { Component, Page, Section, SiteProject } from './schema';
import { COMPONENT_BY_TYPE, SECTION_BY_TYPE, generateId } from './registry';
import { combineDesign } from './design';

export const MAX_DEPTH = 8;
export const MAX_CHILDREN = 48;

export type Parent = {
  section: Section;
  id: string;
  items: Component[];
  depth: number;
  limit: number;
  label: string;
  ancestors: string[];
};
export type Place = Parent & { node: Component; index: number };

export function parents(page: Page): Parent[] {
  const result: Parent[] = [];
  function visit(p: Parent) {
    result.push(p);
    for (const [index, node] of p.items.entries()) {
      if (node.type === 'container' && node.blocks && !node.sharedId) {
        visit({
          section: p.section,
          id: node.id,
          items: node.blocks,
          depth: p.depth + 1,
          limit: MAX_CHILDREN,
          label: p.label + ' / ' + (index + 1) + ' ' + (node.label || 'Container'),
          ancestors: [...p.ancestors, node.id],
        });
      }
    }
  }
  page.sections.forEach((section, i) =>
    visit({
      section,
      id: section.id,
      items: section.components,
      depth: 0,
      limit: SECTION_BY_TYPE.get(section.type)?.maxComponents ?? 0,
      label: i + 1 + '. ' + (section.label || section.type),
      ancestors: [],
    }),
  );
  return result;
}

export function locate(page: Page, id: string): Place | undefined {
  for (const p of parents(page)) {
    const index = p.items.findIndex((n) => n.id === id);
    if (index >= 0) return { ...p, index, node: p.items[index] };
  }
}

export function* walk(items: Component[], depth = 0): Generator<{ node: Component; depth: number }> {
  for (const node of items) {
    yield { node, depth };
    if (node.blocks) yield* walk(node.blocks, depth + 1);
  }
}

export function resolveNode(project: SiteProject, node: Component): Component {
  if (!node.sharedId) return node;
  const root = project.sharedComponents?.find((d) => d.id === node.sharedId)?.root;
  if (!root || root.sharedId || root.type !== node.type) throw new Error('Invalid shared definition.');
  return {
    ...root,
    ...node,
    props: { ...root.props, ...node.props },
    settings: { ...root.settings, ...node.settings },
    blocks: root.blocks,
    design: combineDesign(root.design, node.design),
  };
}

export function accepts(p: Parent, type: string) {
  const entry = COMPONENT_BY_TYPE.get(type);
  return (
    !!entry &&
    (p.depth > 0 ? entry.containers.includes('container') : entry.allowedLayouts.includes(p.section.layout))
  );
}

export function canMove(project: SiteProject, source: Place, dest: Parent) {
  if (!accepts(dest, source.node.type) || dest.ancestors.includes(source.node.id)) return false;
  if (dest.items.length >= dest.limit && source.id !== dest.id) return false;
  for (const { node, depth } of walk([source.node])) {
    if (dest.depth + depth >= MAX_DEPTH) return false;
    if (node.sharedId) {
      for (const child of walk(resolveNode(project, node).blocks ?? [])) {
        if (dest.depth + depth + 1 + child.depth >= MAX_DEPTH) return false;
      }
    }
  }
  return true;
}

export function copyNode(source: Component, allocate = generateId): Component {
  return copyNodes([source], allocate)[0];
}

export function copyNodes(sources: Component[], allocate = generateId): Component[] {
  const copy = structuredClone(sources);
  const ids = new Map<string,string>();
  for (const { node } of walk(copy)) {
    const previous = node.id;
    node.id = allocate(node.type);
    ids.set(previous,node.id);
    for (const prop of Object.values(node.props)) prop.id = allocate('prop');
    const cards = node.props.items?.value;
    if (node.type === 'cardGrid' && Array.isArray(cards)) {
      for (const card of cards) if (card && typeof card === 'object') card.id = allocate('card');
    }
  }
  for (const {node} of walk(copy)) {
    for (const edge of Object.values(node.bindings ?? {})) edge.id = ids.get(edge.id) ?? edge.id;
  }
  return copy;
}
