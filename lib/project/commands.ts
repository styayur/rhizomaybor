import { snapshot } from './fragments';
import { createComponent, generateId } from './registry';
import { componentSchema, type Component, type SiteProject } from './schema';
import { assertValidProject } from './validation';
import { canMove, copyNode, parents, resolveNode, walk, type Place } from './tree';
import { breakpoints, validStyle, type Breakpoint, type StyleKey, type Style } from './design';

export type Destination = { parent: string; index: number };
export type EditCommand =
  | ({ op: 'move'; id: string } & Destination)
  | ({ op: 'insert'; type: string } & Destination)
  | ({ op: 'instance'; definition: string } & Destination)
  | { op: 'copy' | 'remove' | 'ungroup' | 'detach' | 'sync' | 'resetInstance'; id: string }
  | { op: 'group'; ids: string[] }
  | { op: 'deleteMany'; ids: string[] }
  | ({ op: 'paste'; roots: Component[] } & Destination)
  | ({ op: 'moveMany'; ids: string[] } & Destination)
  | { op: 'design'; ids: string[]; at: Breakpoint; patch: Partial<Record<StyleKey, string | null>> }
  | { op: 'define'; id: string; name: string }
  | { op: 'storeFragment'; roots: Component[]; name: string; category: string }
  | { op: 'labelFragment'; definition: string; name: string; category: string }
  | { op: 'forget'; definition: string }
  | { op: 'editDefinition'; definition: string; node: string; key: string; value: string };
export type EditResult =
  | { ok: true; project: SiteProject; event: { pageId: string; command: EditCommand; ids: string[] } }
  | { ok: false; project: SiteProject; error: string };

function detach(project: SiteProject, node: Component) {
  const copy = copyNode(resolveNode(project, node));
  copy.id = node.id;
  delete copy.sharedId;
  return copy;
}

function link(root: Component, sharedId: string, id = generateId(root.type)): Component {
  return { id, type: root.type, version: root.version, label: root.label, props: {}, settings: {}, sharedId };
}

// Index is a gap in the pre-edit parent, so moving down one is oldIndex + 2.
// Validate the entire candidate exactly once before admitting it to history.
export function transact(original: SiteProject, pageId: string, command: EditCommand): EditResult {
  try {
    const project = structuredClone(original);
    const page = project.pages.find((p) => p.id === pageId);
    if (!page) throw new Error('Page not found.');
    const all = parents(page);
    const indexById = new Map<string, Place>();
    for (const parent of all)
      parent.items.forEach((node, index) => indexById.set(node.id, { ...parent, index, node }));
    const ids: string[] = [];
    const find = (id: string) => {
      const place = indexById.get(id);
      if (!place) throw new Error('Selection no longer exists.');
      return place;
    };
    function selection(input: string[]) {
      const keys = new Set(input);
      const places = input.map(find);
      if (
        !input.length ||
        keys.size !== input.length ||
        places.some((place) => place.ancestors.some((id) => keys.has(id)))
      ) {
        throw new Error('Choose distinct blocks without their parents.');
      }
      return places;
    }
    const definition = (id: string) => {
      const entry = project.sharedComponents?.find((d) => d.id === id);
      if (!entry) throw new Error('Shared definition not found.');
      return entry;
    };
    if ('parent' in command) {
      const dest = all.find((p) => p.id === command.parent);
      let index = command.index;
      if (!dest || !Number.isInteger(index) || index < 0 || index > dest.items.length)
        throw new Error('Invalid insertion point.');
      if (command.op === 'paste' || command.op === 'moveMany') {
        let nodes: Component[];
        if (command.op === 'moveMany') {
          const selected = selection(command.ids);
          if (selected.some((p) => p.id !== selected[0].id || !canMove(project, p, dest))) {
            throw Error('Choose siblings and a compatible destination.');
          }
          selected.sort((a, b) => a.index - b.index);
          nodes = selected.map((p) => p.node);
          for (const p of selected.reverse()) {
            if (p.id === dest.id && p.index < index) index--;
            p.items.splice(p.index, 1);
          }
        } else {
          if (!command.roots.length || command.roots.length > dest.limit)
            throw Error('Invalid clipboard size.');
          nodes = command.roots.map((root) => copyNode(componentSchema.parse(root)));
        }
        if (dest.items.length + nodes.length > dest.limit) throw Error('Destination full.');
        dest.items.splice(index, 0, ...nodes);
        ids.push(...nodes.map((n) => n.id));
      } else {
        let node: Component;
        if (command.op === 'move') {
          const src = find(command.id);
          if (!canMove(project, src, dest))
            throw new Error('This move would violate the layout, depth or capacity limit.');
          if (src.id === dest.id && src.index < index) index--;
          if (src.id === dest.id && src.index === index) throw new Error('Already in this position.');
          [node] = src.items.splice(src.index, 1);
        } else if (command.op === 'instance') {
          node = link(definition(command.definition).root, command.definition);
        } else node = createComponent(command.type);
        dest.items.splice(index, 0, node);
        ids.push(node.id);
      }
    } else if (command.op === 'deleteMany') {
      const places = selection(command.ids).sort((a, b) => b.index - a.index);
      for (const p of places) p.items.splice(p.index, 1);
    } else if (command.op === 'group') {
      const places = command.ids.map(find).sort((a, b) => a.index - b.index);
      const first = places[0];
      if (!first || new Set(command.ids).size !== places.length || places.some((p) => p.id !== first.id))
        throw new Error('Choose siblings to group.');
      const node = createComponent('container');
      node.blocks = places.map((p) => p.node);
      for (const place of places.reverse()) place.items.splice(place.index, 1);
      first.items.splice(first.index, 0, node);
      ids.push(node.id);
    } else if (command.op === 'design') {
      if (!breakpoints.includes(command.at) || !command.ids.length)
        throw new Error('Choose a target and breakpoint.');
      for (const id of command.ids) {
        const node = page.sections.find((s) => s.id === id) ?? find(id).node;
        const design = node.design ?? {};
        const style: Style = { ...design[command.at] };
        for (const [key, value] of Object.entries(command.patch)) {
          const k = key as StyleKey;
          if (value === null) delete style[k];
          else if (validStyle(k, value)) style[k] = value;
          else throw new Error('Invalid style for ' + key + '.');
        }
        if (Object.keys(style).length) design[command.at] = style;
        else delete design[command.at];
        if (Object.keys(design).length) node.design = design;
        else delete node.design;
        ids.push(id);
      }
    } else if (command.op === 'storeFragment') {
      const root = snapshot(
        project,
        command.roots.map((node) => componentSchema.parse(node)),
      );
      const id = generateId('shared');
      (project.sharedComponents ??= []).push({
        id,
        root,
        name: command.name.trim(),
        category: command.category.trim(),
        version: 1,
      });
    } else if (command.op === 'labelFragment') {
      const source = definition(command.definition);
      source.name = command.name.trim();
      source.category = command.category.trim();
    } else if (command.op === 'forget') {
      definition(command.definition);
      for (const other of project.pages)
        for (const parent of parents(other)) {
          parent.items.forEach((node, i) => {
            if (node.sharedId === command.definition) parent.items[i] = detach(project, node);
          });
        }
      project.sharedComponents = project.sharedComponents!.filter((d) => d.id !== command.definition);
    } else if (command.op === 'editDefinition') {
      const root = definition(command.definition).root;
      const item = Array.from(walk([root])).find((p) => p.node.id === command.node)?.node;
      const prop = item?.props[command.key];
      if (!prop || !['text', 'link', 'rich-text'].includes(prop.type) || typeof command.value !== 'string')
        throw new Error('Not an editable shared field.');
      prop.value = command.value;
    } else {
      const { node, items, index } = find(command.id);
      if (command.op === 'remove') items.splice(index, 1);
      else if (command.op === 'copy') {
        const copy = copyNode(node);
        items.splice(index + 1, 0, copy);
        ids.push(copy.id);
      } else if (command.op === 'ungroup') {
        if (!node.blocks || node.sharedId) throw new Error('Select a local group.');
        items.splice(index, 1, ...node.blocks);
        ids.push(...node.blocks.map((n) => n.id));
      } else if (command.op === 'define') {
        if (Array.from(walk([node])).some((p) => p.node.sharedId))
          throw new Error('Detach nested instances before sharing.');
        const id = generateId('shared');
        (project.sharedComponents ??= []).push({
          id,
          name: command.name.trim(),
          version: 1,
          root: copyNode(node),
        });
        items[index] = link(node, id, node.id);
        ids.push(node.id);
      } else {
        if (!node.sharedId) throw new Error('Select a shared instance.');
        const entry = definition(node.sharedId);
        if (command.op === 'detach') items[index] = detach(project, node);
        else if (command.op === 'sync' || command.op === 'resetInstance') {
          if (command.op === 'sync') {
            const resolved = resolveNode(project, node);
            entry.root = {
              ...entry.root,
              props: resolved.props,
              design: resolved.design,
              settings: resolved.settings,
            };
          }
          items[index] = link(entry.root, node.sharedId, node.id);
        } else throw new Error('Unsupported command.');
        ids.push(node.id);
      }
    }
    assertValidProject(project);
    return { ok: true, project, event: { pageId, command, ids } };
  } catch (error) {
    return { ok: false, project: original, error: error instanceof Error ? error.message : String(error) };
  }
}
