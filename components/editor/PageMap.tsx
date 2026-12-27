import { useEffect, useMemo, useRef, useState } from 'react';
import { sectionProjector, textPorts } from '@/lib/project/expression';
import type { EditorSelection } from '@/lib/project/editor-types';
import type { Component, Page, SiteProject } from '@/lib/project/schema';
import { resolveNode, walk } from '@/lib/project/tree';

const projectSection = sectionProjector();

function caption(block:Component) {
  const ports = textPorts(block);
  const port = ports.find(p=>p.key==='title') ?? ports[0];
  return String((port && block.props[port.key].value) || block.label || block.type).slice(0,100);
}

type Props = {
  page:Page;
  project:SiteProject;
  selection:EditorSelection;
  focus:(target:EditorSelection,edit:boolean)=>void;
  close:()=>void;
};

export default function PageMap({page,project,selection,focus,close}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id,zoom] = useState<string>();
  const summaries = useMemo(()=>page.sections.map(section=>{
    const projected = projectSection(section);
    const items = Array.from(walk(projected.components));
    return {
      section,
      items,
      title:items.length ? caption(resolveNode(project,items[0].node)) : 'Empty section',
      links:items.reduce((n,{node})=>n+Object.keys(node.bindings ?? {}).length,0),
    };
  }),[page,project]);
  const current = summaries.find(s=>s.section.id===id);
  const sources = new Map(current?.items.map(({node})=>[node.id,node]));
  useEffect(()=>{
    const d=dialog.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  useEffect(()=>{
    const d=dialog.current!;
    const active = d.querySelector<HTMLElement>('[aria-current="true"]');
    (active ?? d.querySelector<HTMLElement>('[data-map-entry]'))?.focus();
  },[id]);
  return <dialog ref={dialog} onCancel={close} aria-label="Page map"
    className="ed-popover m-auto max-h-[86dvh] w-[min(960px,94vw)] overflow-auto text-ink backdrop:bg-black/30">
    <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-surface p-4">
      <button className="ed-btn min-w-0 truncate" onClick={()=>zoom(undefined)}>{current && '← '}{page.title}</button>
      {current && <span className="truncate text-xs text-muted"> / {current.section.label || current.title}</span>}
      <button className="ed-btn ml-auto" onClick={close} aria-label="Close map">×</button>
    </div>
    <div className="p-5">
      <p className="mb-4 text-xs text-muted">{current ? 'Select a block to return to the canvas, or follow a connection to its source.' : 'Zoom into a section to see its blocks and connections.'}</p>
      {!current ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {summaries.map(({section,items,title,links},index)=>
          <button key={section.id} data-map-entry aria-current={'sectionId' in selection && section.id===selection.sectionId}
            onClick={()=>zoom(section.id)}
            className="flex min-h-36 flex-col gap-2 rounded-lg border border-line p-4 text-left hover:bg-accent-soft/50 aria-current:border-accent">
            <span className="text-xs text-muted">{String(index+1).padStart(2,'0')}　{section.label || section.type} · {section.status}</span>
            <strong className="line-clamp-2 break-words font-display text-xl">{title}</strong>
            <span aria-hidden="true" className="mt-auto flex h-5 items-end gap-1">
              {items.slice(0,24).map(({node,depth})=><span key={node.id} className="w-2 rounded-sm"
                style={{height:20-depth*2,background:node.bindings ? 'var(--accent)' : 'currentColor',opacity:node.bindings ? 1 : 0.28}}/>)}
            </span>
            <span className="text-xs text-muted">{items.length} blocks · {links} connections</span>
          </button>)}
      </div> : <div>
        <button onClick={()=>focus({kind:'section',pageId:page.id,sectionId:current.section.id},true)} className="ed-btn">Edit section</button>
        {current.items.map(({node,depth})=>{
          const block=resolveNode(project,node);
          const target = (componentId:string):EditorSelection=>({kind:'component',componentId,pageId:page.id,sectionId:current.section.id});
          return <div key={node.id} className="flex flex-wrap items-center gap-x-2 border-b border-line py-2" style={{paddingInlineStart:depth*12}}>
            <button data-map-entry className="min-w-0 flex-1 rounded p-2 text-left hover:bg-accent-soft/50 aria-current:bg-accent-soft"
              aria-current={selection.kind==='component' && selection.componentId===node.id}
              onClick={()=>focus(target(node.id),false)}>
              <span className="ed-label">{node.type}{node.blocks && ' · '+node.blocks.length}</span>
              <span className="block truncate">{caption(block)}</span>
            </button>
            <button className="ed-btn" onClick={()=>focus(target(node.id),true)}>Edit</button>
            {Object.entries(node.bindings ?? {}).map(([key,edge])=>
              <button key={key} className="w-full truncate px-2 text-left text-xs text-accent" onClick={()=>focus(target(edge.id),true)}>
                ↖ {key} · {edge.transform} · {String(sources.get(edge.id)?.props[edge.key]?.value ?? '').slice(0,100)}
              </button>)}
          </div>;
        })}
      </div>}
    </div>
  </dialog>;
}
