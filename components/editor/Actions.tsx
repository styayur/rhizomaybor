import { useLayoutEffect, useRef, useState } from 'react';
import { COMPONENT_REGISTRY } from '@/lib/project/registry';
import { parents, accepts } from '@/lib/project/tree';
import type { Page, SiteProject } from '@/lib/project/schema';
import type { Point } from './PreviewFrame';

export type Action = { label: string; run: () => void; danger?: boolean };
export function ActionMenu({ items, point, close }: { items: Action[]; point: Point; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    const place = () => {
      node.style.left = Math.max(6, Math.min(innerWidth - node.offsetWidth - 6, point.x)) + 'px';
      node.style.top = Math.max(6, Math.min(innerHeight - node.offsetHeight - 6, point.y)) + 'px';
    };
    place();
    node.querySelector('button')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [point]);
  return <div ref={ref} className="ed-popover fixed z-[90] max-h-[calc(100dvh-12px)] w-[min(230px,96vw)] overflow-auto overscroll-contain"
    role="menu" aria-label="Actions" onKeyDown={e => {
      const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
      const index = buttons.indexOf(e.target as HTMLButtonElement);
      const n = buttons.length;
      const next = { ArrowDown: (index + 1) % n, ArrowUp: (index + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (next !== undefined) { e.preventDefault(); buttons[next].focus(); }
      if (e.key === 'Tab') close();
    }}>
    {items.map((item, i) => <button key={item.label} tabIndex={i ? -1 : 0} role="menuitem"
      className={'ed-popover-item ' + (item.danger ? 'text-danger' : '')}
      onClick={() => { close(); item.run(); }}>{item.label}</button>)}
  </div>;
}

export type Position = { sectionId: string; index: number };
export function Inserter({ page, position, close, add, project }: {
  page: Page; project: SiteProject; position: Position; close: () => void; add: (type: string, position: Position) => void;
}) {
  const [query, search] = useState('');
  const [category, filter] = useState('');
  const [at, setAt] = useState(position);
  const targets=parents(page);
  const section = targets.find(s => s.id === at.sectionId);
  const library=(project.sharedComponents??[]).map(d=>({type:'shared:'+d.id,label:d.name,description:'Shared '+d.root.type,category:'shared',root:d.root.type}));
  const choices = [...COMPONENT_REGISTRY.map(c=>({...c,root:c.type})),...library].filter(c => section && section.items.length<section.limit && accepts(section,c.root)
    && (!category || c.category === category) && (c.label + ' ' + c.description).toLowerCase().includes(query.toLowerCase()));
  return <div role="dialog" aria-label="Insert component" className="ed-popover absolute bottom-20 left-1/2 z-40 flex max-h-[calc(100%-6rem)] w-[min(420px,96vw)] -translate-x-1/2 flex-col gap-2 p-3">
    <div className="flex items-center gap-1">
      <input className="ed-input" type="search" autoFocus aria-label="Find component" placeholder="Find a component" value={query}
        onChange={e => search(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && choices.length) add(choices[0].type, at); }} />
      <button className="ed-btn" aria-label="Close inserter" onClick={close}>×</button>
    </div>
    <div className="flex gap-1">
      <select className="ed-input min-w-0" aria-label="Insert into section" value={at.sectionId} onChange={e => {
        const s = targets.find(item => item.id === e.target.value)!;
        setAt({ sectionId: s.id, index: s.items.length });
      }}>{targets.map(s => <option key={s.id} disabled={s.items.length>=s.limit} value={s.id}>{s.label}</option>)}</select>
      <select className="ed-input min-w-0" aria-label="Position" value={at.index} onChange={e => setAt({ ...at, index: Number(e.target.value) })}>
        {section?.items.map((c, i) => <option key={c.id} value={i}>Before {i+1}. {c.label || c.type}</option>)}
        <option value={section?.items.length}>At end</option>
      </select>
    </div>
    <select className="ed-input capitalize" aria-label="Category" value={category} onChange={e => filter(e.target.value)}>
      <option value="">All categories</option>{!!library.length&&<option value="shared">Shared</option>}
      {Array.from(new Set(COMPONENT_REGISTRY.map(c => c.category))).map(c => <option key={c} value={c}>{c}</option>)}
    </select>
    <div className="overflow-auto">{choices.map(c => <button key={c.type} className="ed-popover-item" data-testid={'add-' + c.type} onClick={() => add(c.type, at)}>
      <strong className="block font-medium">{c.label}</strong><span className="text-xs text-muted">{c.description}</span>
    </button>)}{!choices.length && <p className="p-3 text-sm">No matching components for this layout.</p>}</div>
  </div>;
}
