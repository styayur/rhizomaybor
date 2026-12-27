'use client';

import { useCallback, useImperativeHandle, useLayoutEffect, useState, useMemo, useRef } from 'react';
import { flushSync } from 'react-dom';
import type { SiteProject } from '@/lib/project/schema';
import { renderPreviewShell, renderPage } from '@/lib/project/render-site';
import { sanitizeBrowserHtml } from '@/lib/project/html-browser';
import type { EditorSelection, PreviewDevice } from '@/lib/project/editor-types';
import { usesMath,loadMath,type FormulaRenderer } from '@/lib/project/content';
import { canMove, locate, parents, resolveNode } from '@/lib/project/tree';
import type { Breakpoint } from '@/lib/project/design';
import { acceptsParentListeners,FrameSurface } from './FrameSurface';
import { Handles } from './Handles';
import type { ApplyEdit } from './DesignTools';
import { generateId } from '@/lib/project/registry';
import { isSafeUrl } from '@/lib/project/html-policy';
import { componentIndex, componentSelector, sectionSelector, cardSelector, hitTest, selectedNode, inlineField, syncExpressions, type ComponentTarget } from './inline';

type PreviewFrameProps = {
  project: SiteProject;
  handle: React.Ref<CanvasHandle>;
  onInput: (group: string, update: (project: SiteProject) => SiteProject) => void;
  onContext: (target: EditorSelection, point: Point) => void;
  onActivate: (target: EditorSelection) => void;
  onSource:(target:ComponentTarget)=>void;
  onInsert: (target: EditorSelection) => void;
  onKey: (event: KeyboardEvent) => void;
  onInspect: () => void;
  pageId: string;
  device: PreviewDevice;
  onDevice: (device: PreviewDevice) => void;
  selection: EditorSelection;
  onSelect: (selection: EditorSelection) => void;
  selected:string[];
  toggle:(target:ComponentTarget)=>void;
  apply:ApplyEdit;
  at:Breakpoint;
  onReorderSection: (fromIndex: number, toIndex: number) => void;
  onReorderCard: (sectionId: string, componentId: string, fromIndex: number, toIndex: number) => void;
  onMessage: (message: string, tone?: 'info' | 'error') => void;
};

export type CanvasHandle = { edit: (target: ComponentTarget, format?: boolean) => void; reveal: (target: EditorSelection) => void };
export type Point = { x: number; y: number };

export function PreviewFrame(props: PreviewFrameProps) {
  const { project, pageId, device, onDevice, selection } = props;
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Document>();
  const surface=useMemo(()=>!!doc && !acceptsParentListeners(doc),[doc]);
  const [overlay,setOverlay]=useState<{initial:string;style:React.CSSProperties;save:(value:string)=>void}>();
  const [frozen, setFrozen] = useState<SiteProject>();
  const [bar, setBar] = useState<Point>();
  const [gap, setGap] = useState<(Point & { target: EditorSelection })>();
  const editing = useRef<HTMLElement | null>(null);
  const scroll = useRef({ pageId, y: 0 });
  const dragRef = useRef<
    | { kind: 'component'; id:string; allowed:Set<string> }
    | { kind: 'section'; fromIndex: number }
    | { kind: 'card'; sectionId: string; componentId: string; fromIndex: number }
    | null
  >(null);

  const marker=useRef<HTMLElement|null>(null);
  const clear=useCallback(()=>{marker.current?.removeAttribute('data-place');marker.current=null},[]);
  const cancelMove=useCallback(()=>{clear();dragRef.current=null},[clear]);
  const beginMove=useCallback((id:string)=>{
    const {project,pageId}=latest.current;
    const page=project.pages.find(p=>p.id===pageId)!;
    const src=locate(page,id);
    if (!src) return;
    const allowed=new Set(parents(page).filter(p=>canMove(project,src,p)).map(p=>p.id));
    dragRef.current={kind:'component',id,allowed};
    setGap(undefined);
  },[]);
  const pointMove=useCallback((el:HTMLElement|null,x:number,y:number,commit=false)=>{
    const drag=dragRef.current;
    if (drag?.kind!=='component') return false;
    const node=el?.closest<HTMLElement>(componentSelector);
    const section=el?.closest<HTMLElement>(sectionSelector);
    const bounds=node?.getBoundingClientRect();
    const inner=node?.dataset.componentType==='container' && bounds && y>bounds.top+bounds.height*.2 && y<bounds.bottom-bounds.height*.2;
    const parent=inner?node:node?.parentElement?.closest<HTMLElement>(componentSelector)??section;
    const target=inner?node:node??section;
    const id=parent?.dataset.editorId;
    if (!target || !id || !drag.allowed.has(id) || drag.id===node?.dataset.editorId) {
      clear();return false;
    }
    const body=parent===section?section!.querySelector<HTMLElement>(':scope > .section-inner')!:parent!;
    const style=body.ownerDocument.defaultView!.getComputedStyle(body);
    const horizontal=style.display==='grid'||(style.display==='flex' && style.flexDirection.startsWith('row'));
    let after=!!bounds && (horizontal?x>bounds.left+bounds.width/2:y>bounds.top+bounds.height/2);
    if (style.display==='flex' && style.flexDirection.endsWith('reverse')) after=!after;
    const place=inner||!node?'inside':after?'after':'before';
    if (!commit) {
      if (marker.current!==target) clear();
      marker.current=target;
      if (target.dataset.place!==place) target.dataset.place=place;
    }else{
      const index=inner||!node?body.children.length:Array.from(body.children).indexOf(node)+Number(after);
      const {selected,apply}=latest.current;
      if(selected.length>1 && selected.includes(drag.id)) apply({op:'moveMany',ids:selected,parent:id,index});
      else apply({op:'move',id:drag.id,parent:id,index});
    }
    return true;
  },[clear]);
  function handlePoint(x:number,y:number,commit:boolean){
    const rect=frameRef.current!.getBoundingClientRect();
    x-=rect.left;y-=rect.top;
    pointMove(doc?.elementFromPoint(x,y) as HTMLElement|null,x,y,commit);
    if(commit)cancelMove();
  }

  // Freeze only the projection. Each input still reaches history and recovery.
  const visible = frozen ?? project;
  useLayoutEffect(() => {
    if (!doc || !frozen || frozen.id !== project.id) return;
    const page = project.pages.find(p => p.id === pageId);
    if (page) syncExpressions(doc, page);
  }, [doc, frozen, project, pageId]);

  const [math,setMath]=useState<FormulaRenderer>();
  const needMath=useMemo(()=>!math && usesMath(visible),[visible,math]);
  useLayoutEffect(()=>{
    if(needMath)void loadMath().then(renderer=>setMath(()=>renderer)).catch(()=>latest.current.onMessage('Formula renderer unavailable. Source preserved.','error'));
  },[needMath]);
  const { shell, css, body } = useMemo(() => {
    const page = visible.pages.find(p => p.id === pageId) ?? visible.pages[0];
    const body = renderPage(visible, page, {
      sanitize: sanitizeBrowserHtml, publicOnly: false, editable: true, math,
    });
    return { ...renderPreviewShell(visible, page), body };
  }, [visible, pageId, math]);

  // Changing a rule (e.g. dragging a width handle) needn't navigate the frame.
  // The load handler must also see style changes made while navigation is pending.
  const rules = useRef(css);
  const sheet = useRef<HTMLStyleElement | null>(null);
  useLayoutEffect(() => {
    rules.current = css;
    if (sheet.current && sheet.current.ownerDocument === frameRef.current?.contentDocument) {
      sheet.current.textContent = css;
    }
  }, [css]);

  useLayoutEffect(() => {
    const frame = frameRef.current!;
    const populate = () => {
      const next = frame.contentDocument;
      // Only populate our own scriptless document, after its CSP is active.
      // The markup comes from the same sanitized renderer as the full page.
      if (!next || next.URL !== 'about:srcdoc' || frame.sandbox.value !== 'allow-same-origin') return;
      sheet.current = next.head.querySelector('style')!;
      sheet.current.textContent = rules.current;
      next.body.innerHTML = body;
      // Bind the scriptless frame's input listeners in this load event.
      // Otherwise its first visible frame can accept a click before React
      // commits the document and runs the listener layout effect.
      flushSync(() => setDoc(next));
    };
    frame.addEventListener('load', populate);
    frame.srcdoc = shell;
    return () => {
      frame.removeEventListener('load', populate);
      sheet.current = null;
    };
  }, [shell, body]);

  const selectionBar = useCallback((force = false) => {
    const el = editing.current;
    const range = el?.ownerDocument.getSelection();
    if (!el || el.contentEditable !== 'true' || !range?.rangeCount || (!force && range.isCollapsed)) {
      setBar(undefined);
      return;
    }
    const rect = range.getRangeAt(0).getBoundingClientRect();
    const frame = frameRef.current!.getBoundingClientRect();
    setBar({ x: Math.max(6, Math.min(innerWidth - 292, frame.left + rect.left - 40)),
      y: Math.max(6, Math.min(innerHeight - 52, frame.top + rect.top - 50)) });
  }, []);

  const edit = useCallback((target: ComponentTarget, format = false) => {
    const { project, onSelect, onInput } = latest.current;
    const page=project.pages.find(p=>p.id===target.pageId);
    const raw=page && locate(page,target.componentId)?.node;
    const component=raw && resolveNode(project,raw);
    const field = component && inlineField(project, component, target);
    const el = doc && field && selectedNode(doc, target)?.querySelector<HTMLElement>(field.selector);
    if (!field || !el || !doc || editing.current === el) return;
    onSelect(target);
    if(surface){
      if(field.rich)return latest.current.onSource(target);
      const group=generateId('edit');
      const r=el.getBoundingClientRect(),style=doc.defaultView!.getComputedStyle(el);
      setFrozen(project);
      setOverlay({initial:el.innerText,
        style:{left:r.left,top:r.top,width:r.width,height:Math.max(40,r.height),color:style.color,
          background:doc.defaultView!.getComputedStyle(doc.body).backgroundColor,
          fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight},
        save:value=>onInput(group,current=>field.update(current,value.replace(/[\r\n]+/g,' ')))});
      return;
    }
    setFrozen(project);
    setGap(undefined);
    editing.current = el;
    const group = generateId('edit');
    let composing = false;
    const read = () => field.rich ? sanitizeBrowserHtml(el.innerHTML) : el.innerText.replace(/[\r\n]+/g, ' ');
    let previous = read();
    function save() {
      if (composing) return;
      const next = read();
      if (next === previous) return;
      previous = next;
      onInput(group, current => field!.update(current, next));
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const draggable:HTMLElement[]=[];
    for(let parent:HTMLElement|null=el;parent;parent=parent.parentElement) if(parent.draggable)draggable.push(parent);
    draggable.forEach(node => node!.draggable = false);
    el.contentEditable = field.rich ? 'true' : 'plaintext-only';
    el.addEventListener('input', save, options);
    el.addEventListener('compositionstart', () => { composing = true; }, options);
    el.addEventListener('compositionend', () => { composing = false; save(); }, options);
    el.addEventListener('paste', event => {
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') ?? '';
      doc.execCommand('insertText', false, field.rich ? text : text.replace(/[\r\n]+/g, ' '));
    }, options);
    el.addEventListener('drop', event => event.preventDefault(), options);
    el.addEventListener('keydown', event => {
      if (composing || event.isComposing) return;
      if (event.key === 'Escape' || (event.key === 'Enter' && (!field.rich || event.ctrlKey || event.metaKey))) {
        event.preventDefault();
        event.stopPropagation();
        el.blur();
      }
    }, options);
    el.addEventListener('blur', () => {
      composing = false;
      save();
      controller.abort();
      el.removeAttribute('contenteditable');
      draggable.forEach(node => node!.draggable = true);
      editing.current = null;
      setBar(undefined);
      setFrozen(undefined);
    }, options);
    el.focus({ preventScroll: true });
    const sel = doc.getSelection();
    if (format || !el.contains(sel?.anchorNode ?? null)) sel?.selectAllChildren(el);
    if (format) selectionBar(true);
  }, [doc, selectionBar,surface]);

  useImperativeHandle(props.handle, () => ({ edit, reveal(target) {
    if (doc) selectedNode(doc, target)?.scrollIntoView({ block: 'nearest' });
  } }), [doc, edit]);

  const outlined = useRef(new Set<Element>());
  useLayoutEffect(() => {
    if (!doc) return;
    const active = new Set<Element>();
    const target = selectedNode(doc, selection);
    if (target) active.add(target);
    if (selection.kind === 'component' && props.selected.length > 1) {
      const index = componentIndex(doc);
      for (const id of props.selected) {
        const node = index.get(id);
        if (node) active.add(node);
      }
    }
    // Shift-clicking one sibling should only invalidate changed outlines.
    for (const el of outlined.current) {
      if (!active.has(el)) el.classList.remove('rhizomaybor-editor-active');
    }
    for (const el of active) {
      if (!outlined.current.has(el)) el.classList.add('rhizomaybor-editor-active');
    }
    outlined.current = active;
  }, [doc, selection, props.selected]);

  useLayoutEffect(() => {
    if (!doc) return;
    const win = doc.defaultView!;
    const point = (event: MouseEvent | PointerEvent) => {
      const rect = frameRef.current!.getBoundingClientRect();
      return { x: rect.left + event.clientX, y: rect.top + event.clientY };
    };
    const onSelect = (target: EditorSelection) => latest.current.onSelect(target);
    const onReorderCard: PreviewFrameProps['onReorderCard'] = (...args) => latest.current.onReorderCard(...args);
    const onReorderSection: PreviewFrameProps['onReorderSection'] = (...args) => latest.current.onReorderSection(...args);
    const onMessage: PreviewFrameProps['onMessage'] = (...args) => latest.current.onMessage(...args);
    let timer = 0;
    let held = false;
    let hoverFrame = 0;
    const cancel = () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(hoverFrame);
    };
    const context = (event: MouseEvent) => {
      if (editing.current?.contains(event.target as Node)) return;
      event.preventDefault();
      cancel();
      setGap(undefined);
      latest.current.onContext(hitTest(event.target as HTMLElement, pageId), point(event));
    };
    const press = (event: PointerEvent) => {
      cancel();
      held = false;
      if (event.pointerType === 'touch' && !editing.current) {
        timer = window.setTimeout(() => { held = true; context(event); }, 520);
      }
    };
    const hover = (event: PointerEvent) => {
      cancel();
      if (event.buttons || event.pointerType === 'touch') return;
      // Inspect geometry only once per frame, never on the path to pointerdown.
      hoverFrame = window.requestAnimationFrame(() => {
        if (editing.current || dragRef.current) return;
        const target = event.target as HTMLElement;
        const component = target.closest<HTMLElement>(componentSelector);
        const rect = component?.getBoundingClientRect();
        if (!rect || Math.abs(rect.bottom - event.clientY) > 20) return setGap(undefined);
        const frame = frameRef.current!.getBoundingClientRect();
        setGap({ target: hitTest(component!, pageId), x: frame.left + rect.width / 2 + rect.left, y: frame.top + rect.bottom });
      });
    };
    const click = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('a')) event.preventDefault();
      if (held || editing.current?.contains(target)) return;
      const hit = hitTest(target, pageId);
      if(event.shiftKey && hit.kind==='component')return latest.current.toggle(hit);
      // Sandbox events do not have React discrete priority. A shortcut in the
      // same input turn must see the committed selection, not just its outline.
      flushSync(() => onSelect(hit));
      if (event.detail === 2) latest.current.onActivate(hit);
    };
    const key = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (editing.current?.contentEditable === 'true' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        format('createLink');
        return;
      }
      if (editing.current && !((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's')) return;
      latest.current.onKey(event);
    };
    const track = () => {
      cancel();
      scroll.current = { pageId, y: win.scrollY };
      setGap(undefined);
      selectionBar();
    };
    const showBar = () => selectionBar();
    const controller = new AbortController();
    const options = { signal: controller.signal };
    win.scrollTo(0, scroll.current.pageId === pageId ? scroll.current.y : 0);
    const current=latest.current.selection;
    const active=selectedNode(doc,current);
    if (current.kind==='component'&&active){
      const box=active.getBoundingClientRect();
      if (box.top>win.innerHeight-80 || box.bottom<0) active.scrollIntoView({block:'center'});
    }
    win.addEventListener('scroll', track, options);
    win.addEventListener('resize', track, options);
    doc.addEventListener('pointerdown', press, options);
    doc.addEventListener('pointermove', hover, options);
    doc.addEventListener('pointercancel', cancel, options);
    doc.addEventListener('pointerup', cancel, options);
    doc.addEventListener('contextmenu', context, options);
    doc.addEventListener('keydown', key, options);
    doc.addEventListener('selectionchange', showBar, options);
    const dragstart = (event: DragEvent) => {
      if (editing.current) { event.preventDefault();return; }
      const target = event.target as HTMLElement;
      const card = target.closest<HTMLElement>(cardSelector);
      if (card) {
        const component = card.closest<HTMLElement>(componentSelector);
        const section = card.closest<HTMLElement>(sectionSelector);
        if (component?.dataset.editorId && section?.dataset.editorId) {
          dragRef.current = {
            kind: 'card',
            sectionId: section.dataset.editorId,
            componentId: component.dataset.editorId,
            fromIndex: Number(card.dataset.cardIndex),
          };
          event.dataTransfer?.setData('text/plain', 'rhizomaybor-card');
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
          return;
        }
      }
      const component = target.closest<HTMLElement>(componentSelector);
      if (component) {
        const section = component.closest<HTMLElement>(sectionSelector);
        const sectionInner = component.parentElement;
        if (component.dataset.editorId && section?.dataset.editorId && sectionInner) {
          beginMove(component.dataset.editorId);
          event.dataTransfer?.setData('text/plain', 'rhizomaybor-component');
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
          return;
        }
      }
      const section = target.closest<HTMLElement>(sectionSelector);
      if (section?.dataset.editorId) {
        const parent = section.parentElement;
        if (parent) {
          dragRef.current = { kind: 'section', fromIndex: Array.from(parent.children).indexOf(section) };
          event.dataTransfer?.setData('text/plain', 'rhizomaybor-section');
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        }
      }
    };

    const dragover = (event: DragEvent) => {
      if (!dragRef.current) return;
      if (dragRef.current.kind==='component'&&!pointMove(event.target as HTMLElement,event.clientX,event.clientY)){
        if(event.dataTransfer)event.dataTransfer.dropEffect='none';
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    };

    const drop = (event: DragEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      event.preventDefault();
      const target = event.target as HTMLElement;

      if (drag.kind === 'card') {
        const card = target.closest<HTMLElement>(cardSelector);
        const section = target.closest<HTMLElement>(sectionSelector);
        const component = target.closest<HTMLElement>(componentSelector);
        if (card && section?.dataset.editorId && component?.dataset.editorId === drag.componentId) {
          onReorderCard(drag.sectionId, drag.componentId, drag.fromIndex, Number(card.dataset.cardIndex));
        }
      } else if (drag.kind === 'component') {
        if(!pointMove(target,event.clientX,event.clientY,true))onMessage('Choose a compatible section or container.','error');
      } else {
        const targetSection = target.closest<HTMLElement>(sectionSelector);
        if (targetSection?.parentElement) {
          const toIndex = Array.from(targetSection.parentElement.children).indexOf(targetSection);
          if (toIndex >= 0) onReorderSection(drag.fromIndex, toIndex);
        }
      }
      cancelMove();
    };
    const dragend = cancelMove;
    doc.addEventListener('dragleave',event=>{if(!event.relatedTarget)clear()},options);

    doc.addEventListener('click', click, options);
    doc.addEventListener('dragstart', dragstart, options);
    doc.addEventListener('dragover', dragover, options);
    doc.addEventListener('drop', drop, options);
    doc.addEventListener('dragend', dragend, options);
    return () => { cancelMove();cancel(); controller.abort(); };
  }, [doc, pageId, selectionBar,beginMove,clear,cancelMove,pointMove]);

  function format(command: string, arg?: string) {
    if (!doc || !editing.current) return;
    if (command === 'createLink') {
      const href = window.prompt('Link URL');
      if (!href) return;
      if (!isSafeUrl(href)) return props.onMessage('Unsupported link protocol.', 'error');
      arg = href;
    }
    doc.execCommand(command, false, arg);
    selectionBar();
  }

  const dock = useMemo(() => (
    <div className="ed-popover ed-dock z-10 mb-2 flex shrink-0 items-center self-center">
      {(['desktop', 'tablet', 'mobile', 'fit'] as const).map(item =>
        <button key={item} data-testid={'device-' + item} onClick={() => onDevice(item)}
          aria-pressed={device === item} className="ed-btn">{item === 'fit' ? 'Fit width' : item[0].toUpperCase() + item.slice(1)}</button>)}
      <span className="mx-1 h-4 w-px bg-line" />
      <button className="ed-btn" title="Insert (/)" aria-label="Insert" data-testid="insert" onClick={() => latest.current.onInsert(latest.current.selection)}>＋</button>
      <button className="ed-btn" title="Properties (])" aria-label="Properties" data-testid="inspector-expand" onClick={() => latest.current.onInspect()}>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" stroke="currentColor" fill="none" strokeWidth="1.4"><path d="M1 5h4m3 0h7M1 11h8m3 0h3"/><circle cx="6" cy="5" r="2"/><circle cx="10" cy="11" r="2"/></svg>
      </button>
      <button className="ed-btn" aria-label="More actions" title="More actions (Shift+F10)" onClick={e => latest.current.onContext(latest.current.selection, { x: e.clientX, y: e.clientY })}>•••</button>
    </div>
  ), [device, onDevice]);

  const widths = { desktop: 1440, tablet: 820, mobile: 390, fit: '100%' };
  // Give the dock its own row so it cannot intercept input in the preview.
  // Wide device previews scroll independently of the controls.
  return <div className="flex h-full flex-col bg-bg"
    onContextMenu={event => {
      event.preventDefault();
      props.onContext({ kind: 'page', pageId }, { x: event.clientX, y: event.clientY });
    }}>
    <div className="relative min-h-0 flex-1 overflow-auto p-2 md:p-3">
    <div data-testid="preview-shell" data-device={device} className="relative mx-auto h-full overflow-hidden rounded-md bg-white"
      style={{ width: widths[device] }}>
      <iframe ref={frameRef} title="Rhizomaybor visual website preview" data-testid="site-preview"
        sandbox="allow-same-origin"
        className="block h-full w-full border-0" />
      {surface && doc && <FrameSurface doc={doc} pageId={pageId} activate={props.onActivate} context={props.onContext}
        select={(hit,shift)=>shift && hit.kind==='component'?props.toggle(hit):props.onSelect(hit)}
        scroll={()=>{scroll.current={pageId,y:doc.defaultView?.scrollY??0};window.dispatchEvent(new Event('scroll'))}}/>}
      {overlay && <textarea autoFocus aria-label="Edit text in place" defaultValue={overlay.initial} style={overlay.style}
        className="absolute resize-none outline outline-2 outline-accent"
        onChange={e=>{if(!(e.nativeEvent as InputEvent).isComposing)overlay.save(e.target.value)}}
        onCompositionEnd={e=>overlay.save(e.currentTarget.value)}
        onKeyDown={e=>{if(!e.nativeEvent.isComposing&&['Enter','Escape'].includes(e.key)){
          e.stopPropagation();e.preventDefault();e.currentTarget.blur();
        }}}
        onBlur={e=>{overlay.save(e.currentTarget.value);setOverlay(undefined);setFrozen(undefined)}}/>}
    </div>
    </div>
    {doc && !frozen && <Handles
      doc={doc} css={css} target={selection.kind==='component' && selection.card==null ? selection : undefined} apply={props.apply} at={props.at} cancel={cancelMove}
      begin={beginMove}
      over={(x,y)=>handlePoint(x,y,false)} drop={(x,y)=>handlePoint(x,y,true)}/>}
    {gap && <button className="ed-btn-primary fixed z-20 -translate-x-1/2 -translate-y-1/2 rounded-full"
      aria-label="Insert here" style={{ left: gap.x, top: gap.y }} onClick={() => { props.onInsert(gap.target); setGap(undefined); }}>+</button>}
    {bar && <div role="toolbar" aria-label="Text formatting" className="ed-popover fixed z-30 flex"
      style={{ left: bar.x, top: bar.y }} onMouseDown={e => e.preventDefault()}>
      {[
        ['bold', 'B', 'Bold'], ['italic', 'I', 'Italic'], ['formatBlock', 'H2', 'Heading', 'h2'], ['formatBlock','H3','Subheading','h3'],
        ['formatBlock', 'P', 'Paragraph', 'p'], ['createLink', 'Link', 'Add link'], ['unlink', '×', 'Remove link'],
      ].map(([cmd, label, title, arg]) => <button key={title} className="ed-btn" title={title} aria-label={title} onClick={() => format(cmd, arg)}>{label}</button>)}
    </div>}
    {dock}
  </div>;
}
