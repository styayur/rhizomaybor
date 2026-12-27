import { z } from 'zod';
import { markdownToHtml } from './content';
import { componentSchema, type Component, type SiteProject } from './schema';
import { COMPONENT_BY_TYPE, createComponent, generateId } from './registry';
import { copyNode, resolveNode, walk } from './tree';

export type Definition = NonNullable<SiteProject['sharedComponents']>[number];
export const fragmentSchema = z
  .object({
    format: z.literal('rhizomaybor.fragment'),
    version: z.literal(1),
    name: z.string().trim().min(1).max(100),
    category: z.string().trim().max(48).default(''),
    root: componentSchema,
  })
  .strict();
export type Fragment = z.infer<typeof fragmentSchema>;

export function snapshot(project: SiteProject, roots: Component[], allocate = generateId): Component {
  if (!roots.length) throw Error('Choose one or more blocks.');
  function materialize(raw: Component): Component {
    const node = { ...resolveNode(project, raw) };
    delete node.sharedId;
    if (node.blocks) node.blocks = node.blocks.map(materialize);
    return node;
  }
  const copies = roots.map(materialize);
  return copyNode(
    copies.length === 1 ? copies[0] : { ...createComponent('container', allocate), blocks: copies },
    allocate,
  );
}

// Never allow a file to bind to a matching ID in the receiving project.
export function portable(input: unknown): Fragment {
  const fragment = fragmentSchema.parse(input);
  const ids = new Set<string>();
  for (const { node } of walk([fragment.root])) {
    if (!COMPONENT_BY_TYPE.has(node.type) || node.sharedId || node.bindings || ids.has(node.id)) {
      throw Error('A portable fragment needs known, independent blocks with unique IDs.');
    }
    ids.add(node.id);
    if (node.props.assetId?.value || node.props.documentId?.value) {
      throw Error('This fragment depends on a project asset or document. Transfer the project instead.');
    }
    // A published page resolves these paths against its own asset table.
    // Do not let a portable text fragment implicitly pick a namesake there.
    const src = node.props.src?.value;
    for (const [key, prop] of Object.entries(node.props)) {
      const value = typeof prop.value === 'string' ? prop.value : JSON.stringify(prop.value) ?? '';
      if (!/assets|%|&#/i.test(value)) continue;
      // Resolve reference-style Markdown images and leave escaped examples
      // and fenced code alone. Never mount imported markup to check URLs.
      const rendered = key === 'body' && node.props.format?.value === 'markdown'
        ? markdownToHtml(value) : value;
      for (const match of rendered.matchAll(/<img\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) {
        const url = match[1].replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, hex, dec) =>
          String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)));
        if (/^\/?(?:garden-assets|assets)\//i.test(decodeURIComponent(url))) {
          throw Error('This fragment uses a project media path. Transfer the project instead.');
        }
      }
    }
    if (typeof src === 'string' && src && !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src)) {
      let decoded = src;
      for (let i = 0; i < 3; i++) decoded = decodeURIComponent(decoded);
      if (/^(?:garden-assets|assets)\//i.test(decoded)) throw Error('This fragment uses a project media path.');
      if (/^[\\/]|[\\:]|(^|\/)\.\.(\/|$)|%[0-9a-f]{2}/i.test(decoded)) throw Error('Unsafe image path.');
    }
  }
  return fragment;
}
function checkedBytes(text: string) {
  if (new TextEncoder().encode(text).length > 4 * 1024 * 1024)
    throw Error('Fragment exceeds the 4 MiB limit.');
  return text;
}

export function fragmentFile({ root, name, category }: Definition) {
  return checkedBytes(
    JSON.stringify(portable({ format: 'rhizomaybor.fragment', version: 1, root, name, category }), null, 2),
  );
}
export function readFragment(text: string) {
  return portable(JSON.parse(checkedBytes(text)));
}
