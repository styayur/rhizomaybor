import { COMPONENT_BY_TYPE } from './registry';
import type { Component, Section } from './schema';
import { walk } from './tree';

// A visible text port is intentionally narrower than a property of type text.
// No document/asset identifiers, HTML, URLs, shared roots or hidden media.
export function textPorts(node: Component) {
  if (node.sharedId) return [];
  return (COMPONENT_BY_TYPE.get(node.type)?.properties ?? []).filter(
    p => p.type === 'text' && ['title','eyebrow','label','attribution'].includes(p.key)
      && typeof node.props[p.key]?.value === 'string',
  );
}

function bounded(text: string) {
  if (text.length <= 4096) return text;
  return text.slice(0,4095).replace(/[\uD800-\uDBFF]$/, '') + '…';
}

// Evaluate only the dependency closure of affected fields. Each port has at
// most one input. Restricting edges to a section isolates publication states.
export function projectSection(section: Section): Section {
  let connected = false;
  for (const {node} of walk(section.components)) if (node.bindings) { connected = true; break; }
  if (!connected) return section;
  const nodes = new Map<string,Component>();
  for (const {node} of walk(section.components)) nodes.set(node.id,node);
  const visiting = new Set<string>();
  type Output = {value:string; depth:number; count?:number};
  const memo = new Map<string, Output>();
  function read(id: string, key: string): Output {
    const token = id + '.' + key;
    const known = memo.get(token);
    if (known) return known;
    const node = nodes.get(id);
    if (!node || !textPorts(node).some(p => p.key === key))
      throw Error('Missing local text field ' + token + '. Keep both fields in the same section or unlink first.');
    if (visiting.has(token)) throw Error('Circular connection at ' + token + '.');
    const edge = node.bindings?.[key];
    let value = node.props[key].value as string;
    let depth = 0;
    if (edge) {
      if (visiting.size >= 32) throw Error('Connections may be at most 32 steps deep.');
      visiting.add(token);
      const input = read(edge.id,edge.key);
      visiting.delete(token);
      depth = input.depth + 1;
      if (depth > 32) throw Error('Connections may be at most 32 steps deep.');
      let result = bounded(input.value);
      if (edge.transform === 'count') {
        if (input.count === undefined) {
          input.count = 0;
          for (const _ of input.value) input.count++;
        }
        result = String(input.count);
      } else if (edge.transform === 'uppercase') result = result.toUpperCase();
      value = bounded(edge.prefix + result + edge.suffix);
    }
    const entry = { value, depth };
    memo.set(token, entry);
    return entry;
  }
  function project(node:Component):Component {
    if (node.bindings) {
      const props = {...node.props};
      for (const key of Object.keys(node.bindings)) {
        const {value} = read(node.id, key);
        props[key] = {...props[key], value};
      }
      node = {...node,props};
    }
    return node.blocks ? {...node, blocks:node.blocks.map(project)} : node;
  }
  return {...section,components:section.components.map(project)};
}

// Cache only inside immutable editor sessions. Import and export deliberately
// re-evaluate caller-owned objects to avoid accepting stale projections.
export function sectionProjector() {
  const cache = new WeakMap<Section,Section>();
  return (section:Section) => {
    const known = cache.get(section);
    if (known) return known;
    const projected = projectSection(section);
    cache.set(section,projected);
    return projected;
  };
}
