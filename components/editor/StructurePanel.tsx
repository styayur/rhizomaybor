'use client';

import { walk } from '@/lib/project/tree';
import { useRef, useState } from 'react';
import type { SiteProject } from '@/lib/project/schema';
import type { EditorSelection } from '@/lib/project/editor-types';
import { SECTION_REGISTRY } from '@/lib/project/registry';
import { cn } from '@/lib/utils';

type Props = {
  project: SiteProject;
  pageId: string;
  selection: EditorSelection;
  onPage: (pageId: string) => void;
  onSelect: (selection: EditorSelection) => void;
  run: (id: string, target?: EditorSelection) => void;
  onAddSection: (type: string) => void;
  onOpenDocument: (documentId: string) => void;
  onAddDocument: () => void;
  onImportAssets: (files: FileList) => void;
  onAsset: (id: string, status: 'published' | 'draft' | 'private') => void;
  onCollapse: () => void;
};

function StatusDot({ status }: { status: string }) {
  return <span className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full', status === 'published' ? 'bg-emerald-600/70' : status === 'private' ? 'bg-red-500/70' : 'bg-amber-500/80')} title={status} />;
}

function GroupLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-1.5 mt-5 flex items-center justify-between px-2.5 first:mt-1">
      <span className="text-[11px] font-semibold tracking-wide text-faint">{children}</span>
      {action}
    </div>
  );
}

const rowClass = (active: boolean) => cn(
  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors',
  active ? 'bg-accent-soft font-semibold text-ink' : 'text-muted hover:bg-accent-soft/55 hover:text-ink',
);

export function StructurePanel({ project, pageId, selection, onPage, onSelect, run, onAddSection, onOpenDocument, onAddDocument, onImportAssets, onAsset, onCollapse }: Props) {
  const [tab, setTab] = useState<'pages' | 'content'>('pages');
  const [contentQuery, setContentQuery] = useState('');
  const assetInput = useRef<HTMLInputElement>(null);
  const page = project.pages.find((candidate) => candidate.id === pageId) ?? project.pages[0];
  const [query, search] = useState('');
  const documents = project.contentDocuments.filter((document) => {
    const query = contentQuery.trim().toLowerCase();
    return !query || document.title.toLowerCase().includes(query) || document.slug.includes(query) || document.kind.includes(query);
  });

  return (
    <aside aria-label="Page structure" className="ed-drawer left-2">
      <div className="flex items-center gap-1 px-2 pt-2">
        <button type="button" data-testid="left-pages-tab" onClick={() => setTab('pages')} aria-pressed={tab === 'pages'} className="ed-btn flex-1 justify-center">Pages &amp; layout</button>
        <button type="button" data-testid="left-content-tab" onClick={() => setTab('content')} aria-pressed={tab === 'content'} className="ed-btn flex-1 justify-center">Content</button>
        <button type="button" data-testid="left-collapse" onClick={onCollapse} title="Hide navigation ([)" aria-label="Hide navigation" className="ed-btn w-8 shrink-0 px-0">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9.75 3.75 5.5 8l4.25 4.25" /></svg>
        </button>
      </div>

      {tab === 'pages' && <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
<div className="mt-2 flex gap-1">
          <input className="ed-input min-w-0" aria-label="Search pages" placeholder="Search pages" type="search" value={query} onChange={e => search(e.target.value)} />
          <button className="ed-btn" onClick={() => run('newPage')}>New</button>
        </div>
        {project.pages.filter(p => (p.title + ' ' + p.slug).toLowerCase().includes(query.toLowerCase())).map(item =>
          <button key={item.id} data-testid={'page-' + item.id} aria-current={item.id === pageId} onClick={() => onPage(item.id)} className={rowClass(item.id === pageId)}>
            <StatusDot status={item.status} /><span className="truncate">{item.title}</span><span className="ml-auto max-w-24 truncate text-xs">{item.slug}</span>
          </button>)}
        <div className="flex">
          <button className="ed-btn" onClick={() => run('page')}>Settings</button>
          <button className="ed-btn" onClick={() => run('copyPage')}>Duplicate</button>
          {project.pages.length > 1 && <button className="ed-btn text-danger" onClick={() => run('deletePage')}>Delete</button>}
        </div>
        <GroupLabel action={<button className="ed-btn" onClick={() => run('insert')}>＋ Insert</button>}>Page structure</GroupLabel>
        {page.sections.map((section, index) => {
          const sectionTarget = { kind: 'section', pageId, sectionId: section.id } as const;
          return <div key={section.id}>
            <div className="flex">
              <button data-testid={'section-' + index} aria-current={selection.kind === 'section' && selection.sectionId === section.id}
                onClick={() => onSelect(sectionTarget)} className={rowClass(selection.kind === 'section' && selection.sectionId === section.id)}>
                <StatusDot status={section.status} /><span className="truncate">{section.label ?? section.type}</span>
              </button>
              {index > 0 && <button className="ed-btn" aria-label="Move section up" onClick={() => run('up', sectionTarget)}>↑</button>}
              {index < page.sections.length - 1 && <button className="ed-btn" aria-label="Move section down" onClick={() => run('down', sectionTarget)}>↓</button>}
            </div>
            {Array.from(walk(section.components)).map(({node:component,depth}) => {
              const active = selection.kind === 'component' && selection.componentId === component.id;
              const target = { ...sectionTarget, kind: 'component', componentId: component.id } as const;
              const cards = component.props.items?.value;
              return <div style={{paddingLeft:16+depth*12}} key={component.id}>
                <button aria-current={active && selection.card == null} className={rowClass(active && selection.card == null)}
                  onClick={() => onSelect(target)}><span className="truncate">{component.sharedId?'◇ ':''}{project.sharedComponents?.find(d=>d.id===component.sharedId)?.name || component.label || component.type}</span></button>
                {component.type === 'cardGrid' && Array.isArray(cards) && cards.map((item, card) =>
                  <button key={card} aria-current={active && selection.card === card} className={rowClass(active && selection.card === card)}
                    onClick={() => onSelect({ ...target, card })}><span className="truncate pl-4">{String(item?.title ?? 'Card')}</span></button>)}
              </div>;
            })}
          </div>;
        })}
        <GroupLabel>Add section</GroupLabel>
        <div className="flex flex-wrap">{SECTION_REGISTRY.map(d => <button key={d.type} className="ed-btn" onClick={() => onAddSection(d.type)}>{d.label}</button>)}</div>
        <button className="ed-btn" onClick={() => run('theme')}>Site theme</button>
        <button className="ed-btn" onClick={() => run('properties')}>Properties</button>
      </div>}

      {tab === 'content' && <div className="flex min-h-0 flex-1 flex-col px-2 pb-3">
        <input value={contentQuery} onChange={(event) => setContentQuery(event.target.value)} placeholder="Search content…" className="ed-input mt-2 text-[13px]" />
        <GroupLabel action={<button type="button" onClick={onAddDocument} className="text-[12px] text-accent hover:underline">+ New</button>}>Documents</GroupLabel>
        <div className="min-h-0 flex-1 overflow-auto">
          {documents.map((document) => <button key={document.id} type="button" data-testid={`document-${document.id}`} onClick={() => onOpenDocument(document.id)} className={cn('mb-0.5 block w-full rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-accent-soft/55', selection.kind === 'document' && selection.documentId === document.id ? 'bg-accent-soft' : '')}><div className="flex items-center gap-2"><StatusDot status={document.status} /><span className="truncate text-[13px] text-ink">{document.title}</span><span className="ml-auto shrink-0 text-[11px] text-faint">{document.format}</span></div><div className="mt-0.5 flex items-center gap-2 text-[11px] text-faint"><span>{document.kind}</span><span className="truncate">{document.slug}</span></div></button>)}
          {documents.length === 0 && <p className="px-2.5 py-2 text-[12px] text-muted">No matching content documents.</p>}
        </div>
        <GroupLabel action={<button type="button" onClick={() => assetInput.current?.click()} className="text-[12px] text-accent hover:underline">Import</button>}>Assets</GroupLabel>
        <input ref={assetInput} type="file" multiple hidden accept="image/*,video/*,audio/*,font/*,.pdf,.svg" onChange={(event) => event.target.files && onImportAssets(event.target.files)} />
        <div className="max-h-48 overflow-auto">{project.assets.map((asset) => <div key={asset.id} className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px]"><select aria-label="Asset visibility" className="bg-surface" value={asset.status} onChange={e => onAsset(asset.id, e.target.value as typeof asset.status)}><option value="draft">Draft</option><option value="private">Private</option><option value="published">Published</option></select><span className="truncate text-muted">{asset.name}</span><span className="ml-auto shrink-0 text-[11px] tabular-nums text-faint">{(asset.size / 1024).toFixed(1)}k</span></div>)}{project.assets.length === 0 && <p className="px-2.5 text-[11px] leading-relaxed text-faint">Import a local image to use it in visual components.</p>}</div>
      </div>}
    </aside>
  );
}
