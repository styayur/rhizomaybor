'use client';

import { useMemo, useRef, useState } from 'react';
import type { SiteProject } from '@/lib/project/schema';
import type { EditorSelection } from '@/lib/project/editor-types';
import { COMPONENT_REGISTRY, SECTION_REGISTRY } from '@/lib/project/registry';
import { cn } from '@/lib/utils';

type Props = {
  project: SiteProject;
  pageId: string;
  selection: EditorSelection;
  onPage: (pageId: string) => void;
  onSelect: (selection: EditorSelection) => void;
  onAddComponent: (sectionId: string, type: string) => void;
  onAddSection: (type: string) => void;
  onOpenDocument: (documentId: string) => void;
  onAddDocument: () => void;
  onImportAssets: (files: FileList) => void;
  onMessage: (message: string) => void;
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

export function LeftPanel({ project, pageId, selection, onPage, onSelect, onAddComponent, onAddSection, onOpenDocument, onAddDocument, onImportAssets, onMessage, onCollapse }: Props) {
  const [tab, setTab] = useState<'pages' | 'content'>('pages');
  const [contentQuery, setContentQuery] = useState('');
  const assetInput = useRef<HTMLInputElement>(null);
  const page = project.pages.find((candidate) => candidate.id === pageId) ?? project.pages[0];
  const selectedSectionId = 'sectionId' in selection ? selection.sectionId : page.sections[0]?.id;
  const selectedSection = page.sections.find((section) => section.id === selectedSectionId);
  const availableComponents = useMemo(
    () => COMPONENT_REGISTRY.filter((definition) => !selectedSection || definition.allowedLayouts.includes(selectedSection.layout)),
    [selectedSection],
  );
  const documents = project.contentDocuments.filter((document) => {
    const query = contentQuery.trim().toLowerCase();
    return !query || document.title.toLowerCase().includes(query) || document.slug.includes(query) || document.kind.includes(query);
  });

  return (
    <aside className="absolute inset-y-0 left-0 z-40 flex h-full w-[264px] shrink-0 flex-col overflow-hidden bg-surface shadow-[0_9px_32px_rgba(37,59,50,0.15)] lg:static lg:z-auto lg:shadow-none">
      <div className="flex items-center gap-1 px-2 pt-2">
        <button type="button" data-testid="left-pages-tab" onClick={() => setTab('pages')} aria-pressed={tab === 'pages'} className="ed-btn flex-1 justify-center">Pages &amp; layout</button>
        <button type="button" data-testid="left-content-tab" onClick={() => setTab('content')} aria-pressed={tab === 'content'} className="ed-btn flex-1 justify-center">Content</button>
        <button type="button" data-testid="left-collapse" onClick={onCollapse} title="Hide navigation ([)" aria-label="Hide navigation" className="ed-btn w-8 shrink-0 px-0">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9.75 3.75 5.5 8l4.25 4.25" /></svg>
        </button>
      </div>

      {tab === 'pages' && <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
        <GroupLabel>Pages<span className="ml-1 font-normal text-faint">{project.pages.length}</span></GroupLabel>
        <div className="space-y-0.5">
          {project.pages.map((item) => <button key={item.id} type="button" data-testid={`page-${item.id}`} onClick={() => onPage(item.id)} className={rowClass(item.id === pageId)}><StatusDot status={item.status} /><span className="truncate">{item.title}</span><span className="ml-auto max-w-24 shrink-0 truncate text-[11px] text-faint">{item.slug}</span></button>)}
        </div>

        <GroupLabel action={<button type="button" onClick={() => onAddSection('content')} className="text-[12px] text-accent hover:underline">+ Add</button>}>Sections</GroupLabel>
        <div className="space-y-0.5">
          {page.sections.map((section, index) => <button key={section.id} type="button" data-testid={`section-${index}`} onClick={() => onSelect({ kind: 'section', pageId, sectionId: section.id })} className={cn(rowClass(selection.kind === 'section' && selection.sectionId === section.id), 'pl-4')}><StatusDot status={section.status} /><span className="truncate">{index + 1}. {section.label ?? section.type}</span><span className="ml-auto text-[11px] tabular-nums text-faint">{section.components.length}</span></button>)}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-0.5 px-2">{SECTION_REGISTRY.map((definition) => <button key={definition.type} type="button" onClick={() => onAddSection(definition.type)} className="rounded-md px-2 py-1 text-[12px] text-muted transition-colors hover:bg-accent-soft/55 hover:text-ink">{definition.label}</button>)}</div>

        <GroupLabel action={<button type="button" onClick={() => selectedSection && onMessage(`Adding to ${selectedSection.label ?? selectedSection.type} (${selectedSection.layout}).`)} className="text-[11px] text-faint hover:text-muted">registry</button>}>Component palette</GroupLabel>
        {!selectedSection ? <p className="px-2.5 text-[12px] text-muted">Select a section first.</p> : <div className="space-y-0.5">
          {availableComponents.map((definition) => <button key={definition.type} type="button" data-testid={`add-${definition.type}`} onClick={() => onAddComponent(selectedSection.id, definition.type)} className="block w-full rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-accent-soft/55"><span className="block text-[13px] text-ink">{definition.label}</span><span className="mt-0.5 block text-[11px] leading-relaxed text-faint">{definition.description}</span></button>)}
          {availableComponents.length === 0 && <p className="px-2.5 text-[12px] text-muted">No registered component supports this layout.</p>}
        </div>}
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
        <div className="space-y-0.5">{project.assets.slice(0, 8).map((asset) => <div key={asset.id} className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px]"><StatusDot status={asset.status} /><span className="truncate text-muted">{asset.name}</span><span className="ml-auto shrink-0 text-[11px] tabular-nums text-faint">{(asset.size / 1024).toFixed(1)}k</span></div>)}{project.assets.length === 0 && <p className="px-2.5 text-[11px] leading-relaxed text-faint">Import a local image to use it in visual components.</p>}</div>
      </div>}
    </aside>
  );
}
