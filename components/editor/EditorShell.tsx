'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import demoRaw from '@/examples/project/rhizomaybor.project.json';
import { siteProjectSchema, type SiteProject } from '@/lib/project/schema';
import { transact, type EditCommand } from '@/lib/project/commands';
import { locate, parents, resolveNode } from '@/lib/project/tree';
import type { Breakpoint } from '@/lib/project/design';
import dynamic from 'next/dynamic';
import { findComponent, createPage, createEditorState, editorReducer, isDirty, projectFingerprint, moveSection, moveCard, updateComponentProperty, updateComponentSettings, updateSection, updatePage, updateTheme, updateContentDocument, removeSection, addContentDocument, type ThemePatch } from '@/lib/project/editor-state';
import { generateId, COMPONENT_BY_TYPE, createSection } from '@/lib/project/registry';
import { importProjectJson, serializeProject, downloadText } from '@/lib/project/project-io';
import { RecoverySession, recoveryCopies, type Snapshot } from '@/lib/project/recovery-db';
import { sanitizeBrowserHtml } from '@/lib/project/html-browser';
import { loadMath,usesMath } from '@/lib/project/content';
import { documentHref, renderHtmlShell, renderPage } from '@/lib/project/render-site';
import { analyzeHtml } from '@/lib/project/html-policy';
import { createExportPlan } from '@/lib/project/export';
import type { EditorSelection, PreviewDevice } from '@/lib/project/editor-types';
import { chooseDesktopDirectory, isDesktopRuntime, loadDesktopProject, resolveDesktopRoot, saveDesktopProject, writeDesktopFiles } from '@/lib/desktop';
import { ActionMenu, Inserter, type Action, type Position } from './Actions';
import { inlineField } from './inline';
import type { Point, CanvasHandle } from './PreviewFrame';
import type { Inspect } from './Inspector';
import { PreviewFrame } from './PreviewFrame';
import { ContentEditor } from './ContentEditor';
import { ExportDialog } from './ExportDialog';
import { EditorInfoPanel } from './EditorInfoPanel';
import { cn } from '@/lib/utils';

const Library = dynamic(() => import('./Library'));
const PageMap = dynamic(() => import('./PageMap'));
const StructurePanel = dynamic(() => import('./StructurePanel').then(m=>m.StructurePanel));
const TemplatePicker = dynamic(() => import('./TemplatePicker').then(m=>m.TemplatePicker));
const Inspector = dynamic(() => import('./Inspector').then(m=>m.Inspector));
const MovePanel = dynamic(() => import('./DesignTools').then(m=>m.MovePanel));
const DEMO_PROJECT = siteProjectSchema.parse(demoRaw);
const EDITOR_THEME_KEY = 'rhizomaybor.editor.theme';

type ContentTarget =
  | { kind: 'document'; documentId: string; title: string; format: 'markdown' | 'mdx' | 'html'; initialValue: string }
  | { kind: 'component'; pageId: string; sectionId: string; componentId: string; propertyKey: string; title: string; format: 'markdown' | 'mdx' | 'html'; initialValue: string };

function IconButton({ label, testId, pressed, onClick, disabled, children }: { label: string; testId?: string; pressed?: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className="ed-btn w-8 px-0"
    >
      {children}
    </button>
  );
}

export function EditorShell() {
  const [state, dispatch] = useReducer(editorReducer, DEMO_PROJECT, createEditorState);
  const [pageId, setPageId] = useState(DEMO_PROJECT.pages[0].id);
  const [at,setAt]=useState<Breakpoint>('base');
  const [clipboard,setClipboard] = useState<{session:number; owner:string; roots:import('@/lib/project/schema').Component[]}>();
  const [batch,setBatch]=useState<string[]>([]);
  const [selection, focusSelection] = useState<EditorSelection>({ kind: 'page', pageId });
  const setSelection=(target:EditorSelection)=>{
    focusSelection(target);
    setBatch(previous => previous.length ? [] : previous);
  };
  const [device, setDevice] = useState<PreviewDevice>('fit');
  const [panel, setPanel] = useState<{kind:'library'} | {kind:'map'} | {kind:'templates'} | {kind:'move'; id:string} | { kind: 'tree' } | { kind: 'inspect'; initial: Inspect } | { kind: 'insert'; position: Position } | null>(null);
  const [menu, setMenu] = useState<{ kind: 'context' | 'project'; point: Point } | null>(null);
  const [sourceMode, setSourceMode] = useState(false);
  const canvas = useRef<CanvasHandle>(null);
  const canvasRegion = useRef<HTMLElement>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);
  const [contentTarget, setContentTarget] = useState<ContentTarget | null>(null);
  const [session] = useState(() => new RecoverySession());
  const [copies, setCopies] = useState<Snapshot[] | null>(null);
  const recovery = copies?.[0];
  const recoveryError = useCallback((error: Error) => setToast({
    tone: 'error', message: error.name === 'QuotaExceededError' ? 'Storage full. Save a project file.' : 'Recovery unavailable. ' + error.message,
  }), []);
  const [showExport, setShowExport] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [singleKeys, setSingleKeys] = useState(true);
  useEffect(() => {
    try { setSingleKeys(localStorage.getItem('rhizomaybor.singleKeys') !== 'off'); } catch { /* optional preference */ }
  }, []);
  function changeSingleKeys(enabled: boolean) {
    setSingleKeys(enabled);
    try { localStorage.setItem('rhizomaybor.singleKeys', enabled ? 'on' : 'off'); } catch { /* session only */ }
  }
  const [editorTheme, setEditorTheme] = useState<'light' | 'dark'>(() => {
    try { return window.localStorage.getItem(EDITOR_THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
  });
  const [autosave, setAutosave] = useState<{ project: SiteProject; time: string } | null>(null);
  const [desktopRoot, setDesktopRoot] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const dirty = useMemo(()=>isDirty(state),[state]);
  const autosavedAt = autosave?.project === state.project ? autosave.time : null;
  const imageDocument = contentTarget?.kind === 'document'
    ? state.project.contentDocuments.find((document) => document.id === contentTarget.documentId)
    : undefined;
  const imageDocumentPath = imageDocument
    ? documentHref({ ...state.project, config: { ...state.project.config, basePath: '' } }, imageDocument)
    : state.project.pages.find((page) => page.id === pageId)?.slug ?? '/';

  useEffect(() => {
    let active = true;
    recoveryCopies().then(rows => {
      if (!active) return;
      const pending = rows.filter(row => {
        if (projectFingerprint(row.project) !== projectFingerprint(DEMO_PROJECT)) return true;
        session.accept(row);
        return false;
      });
      setCopies(pending);
    }).catch(recoveryError);

    return () => { active = false; };
  }, [session, recoveryError]);

  useEffect(() => {
    try { window.localStorage.setItem(EDITOR_THEME_KEY, editorTheme); } catch { /* preference is optional */ }
  }, [editorTheme]);

  useEffect(() => {
    if (!toast || toast.tone === 'error') return;
    const timeout = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!copies || copies.some(row => row.project.id === state.project.id)) return;
    if (!dirty) {
      void session.remove(state.project.id).catch(recoveryError);
      return;
    }
    let active = true;
    let started = false;
    const flush = () => {
      if (started) return;
      started = true;
      session.save(state.project, state.baseline).then(() => {
        if (active) setAutosave({ project: state.project, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      }).catch(recoveryError);
    };
    const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    const timeout = window.setTimeout(flush, 900);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', flush);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', flush);
    };
  }, [copies, dirty, session, recoveryError, state.baseline, state.project]);

  const notify = useCallback((message: string, tone: 'info' | 'error' = 'info') => setToast({ message, tone }), []);
  const replaceWithHistory = useCallback((project: SiteProject, label: string) => dispatch({ type: 'replace', project, label }), []);
  const sessionId = useRef(0);
  const writes = useRef({ next: 0, completed: 0 });
  const disk = useRef<{ root: string; id: string; text: string } | null>(null);
  const rememberRoot = useCallback((root: string) => {
    setDesktopRoot(root);
  }, []);

  const persist = useCallback(async (root: string, session: number, request: number) => {
    if (request < writes.current.completed) throw Error('A newer save has already completed.');
    if (session !== sessionId.current) throw Error('The active project changed. Choose a folder again.');
    const project = state.project;
    const last = disk.current;
    const expected = last?.root === root && last.id === project.id ? last.text : undefined;
    const path = await saveDesktopProject(root, project, expected);
    if (session !== sessionId.current) throw Error('The previous project was saved. The active project was not changed.');
    if (request < writes.current.completed) throw Error('A newer save is already active. The current folder was kept.');
    writes.current.completed = request;
    disk.current = { root, id: project.id, text: JSON.stringify(project, null, 2) };
    rememberRoot(root);
    dispatch({ type: 'markSaved', project });
    return path;
  }, [state.project, rememberRoot]);

  const save = useCallback(async (asCopy = false) => {
    try {
      if (isDesktopRuntime()) {
        const session = sessionId.current;
        const request = ++writes.current.next;
        const root = await resolveDesktopRoot(asCopy ? null : desktopRoot);
        if (!root) return;
        const saved = await persist(root, session, request);
        notify(`Saved project to ${saved}`);
      } else {
        const text = serializeProject(state.project);
        importProjectJson(text);
        downloadText(text, `${state.project.slug}.rhizomaybor.json`);
        dispatch({ type: 'markSaved', project: state.project });
        notify('Project JSON downloaded');
      }
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  }, [desktopRoot, notify, persist, state.project]);

  const hasEdits = useRef(dirty);
  useLayoutEffect(() => { hasEdits.current = dirty; }, [dirty]);
  const allowReplace = (session: number) => session === sessionId.current &&
    (!hasEdits.current || window.confirm('Replace unsaved edits? Save first to keep your changes.'));

  const importFile = async (file: File) => {
    try {
      const session = sessionId.current;
      if (/\.(?:md|markdown|html?)$/i.test(file.name)) {
        const {importProse}=await import('@/lib/project/portable');
        const source=await file.text();
        if(session!==sessionId.current)return;
        const active = activeEdit.current;
        if (active.page.id !== pageId) throw Error('The active page changed. Import again on the intended page.');
        const target=parents(active.page).find(p=>p.items.length<p.limit);
        if(!target)throw Error('Add a section before importing prose.');
        if(!window.confirm('Insert as one rich-text block at the end of '+target.label+'? Layout and linked instances cannot be restored.'))return;
        const block=importProse(source,/\.html?$/i.test(file.name)?'html':'markdown');
        active.apply({op:'paste',roots:[block],parent:target.id,index:target.items.length});
        return;
      }
      let text: string;
      if (/\.7z$/i.test(file.name)) {
        const { extractArchive, textFromExtracted } = await import('@/lib/project/archive');
        const extracted = await extractArchive(new Uint8Array(await file.arrayBuffer()));
        text = textFromExtracted(extracted, 'rhizomaybor.project.json') ?? '';
        if (!text) throw new Error('The 7z archive does not contain rhizomaybor.project.json.');
      } else {
        text = await file.text();
      }
      const imported = importProjectJson(text);
      if (!allowReplace(session)) return;
      sessionId.current++; disk.current = null;
      setDesktopRoot(null);
      const firstPage = imported.project.pages[0];
      dispatch({ type: 'replace', project: imported.project, markSaved: true, label: 'imported project' });
      setPageId(firstPage.id);
      setSelection(firstPage.sections[0] ? { kind: 'section', pageId: firstPage.id, sectionId: firstPage.sections[0].id } : { kind: 'page', pageId: firstPage.id });
      notify(`Imported ${imported.project.name}${imported.warnings.length ? ` with ${imported.warnings.length} review warning(s)` : ''}`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const openDesktop = async () => {
    try {
      const session = sessionId.current;
      const root = await chooseDesktopDirectory();
      if (!root) return;
      const text = await loadDesktopProject(root);
      const imported = importProjectJson(text);
      if (!allowReplace(session)) return;
      sessionId.current++;
      disk.current = { root, id: imported.project.id, text };
      rememberRoot(root);
      const firstPage = imported.project.pages[0];
      dispatch({ type: 'replace', project: imported.project, markSaved: true, label: 'opened desktop project' });
      setPageId(firstPage.id);
      setSelection(firstPage.sections[0] ? { kind: 'section', pageId: firstPage.id, sectionId: firstPage.sections[0].id } : { kind: 'page', pageId: firstPage.id });
      notify(`Opened ${imported.project.name}`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const addSectionToPage = (type: string) => {
    const page = state.project.pages.find((item) => item.id === pageId);
    if (!page) return;
    const section = createSection(type);
    replaceWithHistory({ ...state.project, pages: state.project.pages.map((item) => item.id === pageId ? { ...item, sections: [...item.sections, section] } : item) }, `added ${type} section`);
    setSelection({ kind: 'section', pageId, sectionId: section.id });
  };

  const importAssets = async (files: FileList | File[], target?: Extract<EditorSelection, { kind: 'component' }>) => {
    try {
      const owner=state.project.id;
      const opening=sessionId.current;
      const newAssets = await Promise.all(Array.from(files).map(async (file) => {
        const dataBase64=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(String(reader.result).split(',')[1]??'');
          reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(file);
        });
        const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
        return {
          id: generateId('asset'),
          path: generateId('asset') + '-' + safeName.slice(-220),
          name: file.name,
          mediaType: file.type || 'application/octet-stream',
          status: 'draft' as const,
          size: file.size,
          dataBase64,
        };
      }));
      if (opening !== sessionId.current) return;
      dispatch({ type: 'update-project', label: 'imported assets', updater: current => {
        if(current.id!==owner) return current;
        const next = { ...current, assets: [...current.assets, ...newAssets] };
        return target ? updateComponentProperty(next, target.pageId, target.sectionId, target.componentId, 'assetId', newAssets[0].id) : next;
      } });
      notify(`Imported ${newAssets.length} local asset(s) as drafts`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const openDocument = (documentId: string) => {
    const document = state.project.contentDocuments.find((item) => item.id === documentId);
    if (!document) return;
    setContentTarget({ kind: 'document', documentId, title: document.title, format: document.format, initialValue: document.body });
  };

  const addDocument = () => {
    const result = addContentDocument(state.project, 'Untitled document');
    replaceWithHistory(result.project, 'added content document');
    const doc = result.project.contentDocuments.at(-1)!;
    setContentTarget({ kind: 'document', documentId: doc.id, title: doc.title, initialValue: doc.body, format: doc.format });
  };

  const openComponentContent = (target: { kind: 'component'; sectionId: string; componentId: string } | { kind: 'document'; documentId: string }) => {
    if (target.kind === 'document') {
      openDocument(target.documentId);
      return;
    }
    const page = state.project.pages.find((item) => item.id === pageId);
    const section = page?.sections.find((item) => item.id === target.sectionId);
    const raw=section && findComponent(section,target.componentId);
    const component=raw && resolveNode(state.project,raw);
    if (!component) return;
    const linkedId = component.props.documentId?.value;
    if (typeof linkedId === 'string' && linkedId) {
      openDocument(linkedId);
      return;
    }
    const propertyKey = COMPONENT_BY_TYPE.get(component.type)?.properties.find(p => p.type === 'rich-text')?.key;
    if (!propertyKey) return;
    const format = component.type === 'richText' ? String(component.props.format?.value ?? 'html') as 'markdown' | 'mdx' | 'html' : 'html';
    setContentTarget({
      kind: 'component',
      pageId,
      sectionId: target.sectionId,
      componentId: component.id,
      propertyKey,
      title: component.label ?? COMPONENT_BY_TYPE.get(component.type)?.label ?? 'Content',
      format,
      initialValue: String(component.props[propertyKey]?.value ?? ''),
    });
  };

  const applyContent = (value: string) => {
    if (!contentTarget) return;
    if (contentTarget.kind === 'document') {
      dispatch({ type: 'update-project', label: 'edited content document', updater: (project) => updateContentDocument(project, contentTarget.documentId, { body: value, unsupportedHtml: analyzeHtml(value).unknownTags }) });
    } else {
      dispatch({ type: 'update-project', label: 'edited rich content', updater: (project) => updateComponentProperty(project, contentTarget.pageId, contentTarget.sectionId, contentTarget.componentId, contentTarget.propertyKey, value) });
    }
    setContentTarget(null);
    setSourceMode(false);
    notify('Content changes applied');
  };

  const openPage = (nextPageId: string) => {
    setPageId(nextPageId);
    setSelection({ kind: 'page', pageId: nextPageId });
  };

  const buildSite = async () => {
    if (!isDesktopRuntime()) {
      setShowExport(true);
      return;
    }
    try {
      const session = sessionId.current;
      const request = ++writes.current.next;
      const root = await resolveDesktopRoot(desktopRoot);
      if (!root) return;
      await persist(root, session, request);
      const plan = await createExportPlan(state.project, 'website', sanitizeBrowserHtml);
      const written = await writeDesktopFiles(root, plan.files.map((file) => ({ ...file, path: `dist/${file.path}` })));
      notify(`Built ${written.length} website files in the selected project directory`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const openStandalonePreview = async () => {
    const page = state.project.pages.find((item) => item.id === pageId) ?? state.project.pages[0];
    // The preview renders every publication state so drafts stay readable while editing;
    // website export is publicOnly, so say so rather than implying the two match.
    const withheld = state.project.assets.filter(a => a.status !== 'published').length
      + state.project.pages.flatMap(p => p.sections).filter(s => s.status !== 'published').length
      + state.project.pages.filter((item) => item.status !== 'published').length
      + state.project.contentDocuments.filter((item) => item.status !== 'published').length;
    const html = renderHtmlShell(state.project, page, renderPage(state.project, page, { sanitize: sanitizeBrowserHtml, publicOnly: false, editable: false, math:usesMath(state.project)?await loadMath():undefined }));
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    notify(withheld ? `Preview shows all ${withheld} draft/private record(s); website export publishes only "Published" ones.` : 'Preview matches the website export.');
  };

const project = state.project;
  const page = project.pages.find(p => p.id === pageId) ?? project.pages[0];
  const selected=useMemo(()=>selection.kind==='component'
    ? (batch.includes(selection.componentId)?batch:[selection.componentId])
    : selection.kind==='section'?[selection.sectionId]:[], [batch, selection]);
  function apply(command:EditCommand) {
    const result=transact(project,page.id,command);
    if (!result.ok) {notify(result.error,'error');return false;}
    replaceWithHistory(result.project,command.op);
    if (command.op==='design'||command.op==='editDefinition'||command.op==='forget'||command.op==='bind') return true;
    const nextPage=result.project.pages.find(p=>p.id===page.id)!;
    const id=result.event.ids[0];
    const place=id && locate(nextPage,id);
    if (place && result.event.ids.length > 1) {
      focusSelection({kind:'component',pageId:page.id,sectionId:place.section.id,componentId:id});
      setBatch(result.event.ids);
    } else if (place) setSelection({kind:'component',pageId:page.id,sectionId:place.section.id,componentId:id});
    else if(command.op==='remove'||command.op==='deleteMany'||command.op==='ungroup') setSelection({kind:'page',pageId:page.id});
    return true;
  }
  // File IO may finish after a newer edit. Only the currently committed tree
  // can supply an insertion point and an undo snapshot.
  const activeEdit = useRef({ project, page, apply });
  useLayoutEffect(() => {
    if (activeEdit.current.project.id !== project.id && ['undo','redo'].includes(state.lastAction)) {
      sessionId.current++;
      disk.current = null;
      setDesktopRoot(null);
    }
    activeEdit.current = { project, page, apply };
  });
  function toggle(target:Extract<EditorSelection,{kind:'component'}>) {
    const list=selection.kind==='component'?selected:[];
    const ids=list.includes(target.componentId)?list.filter(id=>id!==target.componentId):[...list,target.componentId];
    const id=ids.at(-1);
    const place=id && locate(page,id);
    if (!place) {setSelection({kind:'page',pageId:page.id});return}
    focusSelection({kind:'component',pageId:page.id,sectionId:place.section.id,componentId:place.node.id});
    setBatch(ids);
    setPanel(null);
  }
  const pageTarget = { kind: 'page', pageId: page.id } as const;
  const close = () => { setPanel(null); setMenu(null); };
  const inspect = (target: EditorSelection, tab: Inspect['tab'] = 'content', field?: string) => {
    if(target.kind==='component' && batch.includes(target.componentId)) focusSelection(target);else setSelection(target);
    setPanel({ kind: 'inspect', initial: { tab, field } });
  };
  const select = (target: EditorSelection) => {
    setMenu(null);
    setSelection(target);
    if (panel?.kind !== 'tree') setPanel(null);
  };

  useEffect(() => {
    // Undo, recovery and imports can invalidate a page or nested selection.
    if (page.id !== pageId) { setPageId(page.id); setSelection({ kind: 'page', pageId: page.id }); return; }
    if ('sectionId' in selection) {
      const section = page.sections.find(s => s.id === selection.sectionId);
      if (!section || (selection.kind === 'component' && !findComponent(section,selection.componentId))) {
        setSelection({ kind: 'page', pageId });
      }
    }
    if(batch.length && batch.some(id=>!locate(page,id)))setBatch([]);
  }, [page, pageId, selection,batch]);

  const insert = (target: EditorSelection, before = false) => {
    const targets=parents(page);
    const src=target.kind==='component'?locate(page,target.componentId):undefined;
    const id=src?.id??('sectionId' in target?target.sectionId:'');
    const dest=targets.find(p=>p.id===id && p.items.length<p.limit)??targets.find(p=>p.items.length<p.limit);
    if (!dest) {setPanel({kind:'tree'});notify('Add a section to make room for components.');return;}
    const index=src?.id===dest.id?src.index+Number(!before):dest.items.length;
    setPanel({kind:'insert',position:{sectionId:dest.id,index}});
  };

  function actions(target: EditorSelection) {
    const commands: Record<string, Action> = {};
    function add(id: string, label: string, run: () => void, danger = false) {
      commands[id] = { label, run, danger };
    }
    function newPage(copy: boolean) {
      const next = createPage(project, copy ? page : undefined);
      replaceWithHistory({ ...project, pages: [...project.pages, next] }, 'created page');
      setPageId(next.id);
      inspect({ kind: 'page', pageId: next.id });
    }
    async function savePage(format:'html'|'markdown'){
      try {
        const { exportProse }=await import('@/lib/project/portable');
        const { text, warnings }=exportProse(project,page,format,sanitizeBrowserHtml);
        if(window.confirm(warnings.join('\n')+'\nDownload '+format+'?')) {
          downloadText(text, project.slug+(format==='html'?'.html':'.md'),format==='html'?'text/html':'text/markdown');
        }
      } catch(e) { notify(String(e),'error'); }
    }
    add('markdown','Export page Markdown',()=>void savePage('markdown'));
    add('htmlPage','Export page HTML',()=>void savePage('html'));
    add('library','Fragment library',()=>setPanel({kind:'library'}));
    add('templates','New from template',()=>setPanel({kind:'templates'}));
    add('newPage', 'New page', () => newPage(false));
    add('copyPage', 'Duplicate page', () => newPage(true));
    if (project.pages.length > 1) add('deletePage', 'Delete page', () => {
      if (!window.confirm('Delete ' + page.title + '? Linked navigation entries will also be removed. Other links may need updating.')) return;
      const pages = project.pages.filter(p => p.id !== page.id);
      const items = project.navigation.items.filter(item => item.pageId !== page.id);
      replaceWithHistory({ ...project, pages, navigation: { ...project.navigation, items } }, 'deleted page');
      openPage(pages[0].id);
    }, true);
    add('undo', 'Undo', () => dispatch({ type: 'undo' }));
    add('redo', 'Redo', () => dispatch({ type: 'redo' }));
    add('save', 'Save', () => void save());
    add('import', 'Import', () => importInput.current?.click());
    if (isDesktopRuntime()) {
      add('saveAs', 'Save to another folder', () => void save(true));
      add('folder', 'Open folder', () => void openDesktop());
      add('build', 'Build', () => void buildSite());
    }
    add('info', 'Guide & version', () => { close(); setShowInfo(true); });
    add('export', 'Export', () => { close(); setShowExport(true); });
    add('preview', 'Preview', openStandalonePreview);
    add('tree', 'Page structure', () => setPanel({ kind: 'tree' }));
    add('map','Page map',()=>setPanel({kind:'map'}));
    add('page', 'Page settings', () => inspect(pageTarget));
    add('theme', 'Site theme', () => inspect(pageTarget, 'theme'));
    add('insert', 'Insert component', () => insert(target));
    add('properties', 'Properties', () => inspect(target.kind === 'document' ? pageTarget : target));
    const section = 'sectionId' in target ? page.sections.find(s => s.id === target.sectionId) : undefined;
    if (section) {
      add('layout', 'Layout & style', () => inspect(target, 'layout'));
      const si = page.sections.indexOf(section);
      const src=target.kind==='component'?locate(page,target.componentId):undefined;
      const c=src && resolveNode(project,src.node);
      const i=src?.index??si;
      const move=(to:number)=>{
        if (src) apply({op:'move',id:src.node.id,parent:src.id,index:to+Number(to>i)});
        else {replaceWithHistory(moveSection(project,pageId,i,to),'moved section');setSelection(target)}
      };
      if (i>0) add('up','Move up',()=>move(i-1));
      if (i+1<(src?.items??page.sections).length) add('down','Move down',()=>move(i+1));
      if (target.kind === 'section') add('delete', 'Delete section', () => {
        replaceWithHistory(removeSection(project, pageId, section.id), 'removed section');
        select(pageTarget);
      }, true);
      if (c && target.kind === 'component') {
        const field = inlineField(project, c, target);
        if (field) {
          add('edit', 'Edit in place', () => canvas.current?.edit(target));
          if (field.rich) add('format', 'Format & link', () => canvas.current?.edit(target, true));
        }
        if (COMPONENT_BY_TYPE.get(c.type)?.properties.some(p => p.type === 'rich-text')) {
          add('content', 'Edit content', () => openComponentContent(target));
          add('source', 'Edit source', () => { setSourceMode(true); openComponentContent(target); });
        }
        if (c.type === 'button' || c.type === 'hero') {
          add('link', 'Edit link', () => inspect(target, 'content', c.type === 'hero' ? 'ctaHref' : 'href'));
        }
        if (c.type === 'heading') {
          for (const level of ['2', '3', '4']) if (c.props.level.value !== level) {
            add('h' + level, 'Heading ' + level, () => changeProperty(section.id, c.id, 'level', level));
          }
        }
        if (c.type === 'image') {
          add('replace', 'Replace image', () => inspect(target, 'content', 'assetId'));
          add('size', 'Size & crop', () => inspect(target, 'content', 'size'));
          add('alt', 'Alt text', () => inspect(target, 'content', 'alt'));
          add('link', 'Image link', () => inspect(target, 'content', 'imageLink'));
          if (c.props.src.value || c.props.assetId.value) add('detach', 'Remove image', () => {
            dispatch({ type: 'update-project', label: 'detached image', updater: p =>
              updateComponentProperty(updateComponentProperty(p, pageId, section.id, c.id, 'assetId', ''), pageId, section.id, c.id, 'src', '') });
          });
        }
        if (src && src.items.length<src.limit) {
          add('before','Insert before',()=>insert(target,true));
          add('after','Insert after',()=>insert(target));
          add('copy','Duplicate',()=>apply({op:'copy',id:c.id}));
        }
        if (src?.node.blocks) {
          add('inside','Insert inside',()=>setPanel({kind:'insert',position:{sectionId:c.id,index:src.node.blocks!.length}}));
          add('ungroup','Ungroup',()=>apply({op:'ungroup',id:c.id}));
        }
        add('moveTo','Move to…',()=>setPanel({kind:'move',id:c.id}));
        add('group','Group selection',()=>apply({op:'group',ids:selected.includes(c.id)?selected:[c.id]}));
        const ids = selected.includes(c.id) ? selected : [c.id];
        add('delete', ids.length > 1 ? 'Delete ' + ids.length + ' components' : 'Delete component',
          () => apply({op:'deleteMany',ids}),true);
        add('stash','Copy blocks',()=>{
          const roots = ids.map(id => locate(page,id)!);
          if (roots.some(p=>p.id!==roots[0].id)) return notify('Select siblings to copy together.','error');
          setClipboard({session:sessionId.current, owner:project.id, roots:roots.sort((a,b)=>a.index-b.index).map(p=>p.node) });
          notify('Copied '+ids.length+' block(s). Select a destination and paste.');
        });
        if (clipboard && clipboard.owner===project.id && clipboard.session===sessionId.current && src) {
          add('paste','Paste after',()=>apply({op:'paste',roots:clipboard.roots,parent:src.id,index:src.index+1}));
        }
      }
    }
    return commands;
  }
  function changeProperty(sectionId: string, componentId: string, key: string, value: unknown) {
    dispatch({ type: 'update-project', label: 'updated ' + key, updater: p => updateComponentProperty(p, pageId, sectionId, componentId, key, value) });
  }
  // Tree traversal and action availability are only needed by menus and commands.
  const commands = menu ? actions(selection) : undefined;
  const run = (id: string, target = selection) => (target === selection && commands ? commands : actions(target))[id]?.run();
  const context = (target: EditorSelection, point: Point) => {
    setPanel(null);
    if(target.kind==='component' && batch.includes(target.componentId)) focusSelection(target);else setSelection(target);
    setMenu({ point, kind: 'context' });
  };
  const activate = (target: EditorSelection) => {
    if (target.kind === 'component' && target.field && locate(page,target.componentId)?.node.bindings?.[target.field]) {
      inspect(target);
      return;
    }
    const available = actions(target);
    (available.edit ?? available.replace ?? available.content ?? available.properties).run();
  };
  const menuIds = menu?.kind === 'project' ? ['save', 'saveAs', 'import', 'templates', 'library', 'markdown', 'htmlPage', 'folder', 'build', 'info']
    : selection.kind === 'component' ? ['edit','format','link','h2','h3','h4','content','source','replace','size','alt','detach','properties','layout','inside','before','after','copy','stash','paste','library','moveTo','up','down','group','ungroup','delete']
    : selection.kind === 'navigation' ? ['properties', 'tree', 'preview']
    : ['insert','tree','page','theme','preview', ...(selection.kind === 'section' ? ['properties','layout','up','down','delete'] : [])];

  const keydown = (event: KeyboardEvent) => {
    if (panel?.kind==='library'||panel?.kind==='map'||panel?.kind==='templates') return;
    if (event.defaultPrevented || event.isComposing || showExport || showInfo || contentTarget) return;
    if (event.key === 'Escape') {
      close();
      // The preview document can be between reloads after a property change.
      // Keep keyboard commands available on the stable canvas while it loads.
      canvasRegion.current?.focus({ preventScroll: true });
      return;
    }
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const field = (event.target as HTMLElement)?.closest?.('textarea,input,select,[contenteditable]');
    if (field && !(mod && key === 's')) return;
    if (event.shiftKey && key === 'f10') {
      event.preventDefault();
      context(selection, { x: innerWidth / 2, y: innerHeight / 2 });
      return;
    }
    if (menu) return;
    if (mod && !event.shiftKey && selection.kind==='component' && (key==='c'||key==='v')) {
      const name = key==='c'?'stash':'paste';
      if (actions(selection)[name] && !window.getSelection()?.toString()) {event.preventDefault();run(name);}
      return;
    }
    if (mod && key==='g' && selection.kind==='component') {event.preventDefault();run(event.shiftKey?'ungroup':'group');return;}
    if (event.altKey && key==='m' && selection.kind==='component') {event.preventDefault();run('moveTo');return;}
    if (!mod && !singleKeys) return;
    const id = mod ? ({ s: 'save', z: event.shiftKey ? 'redo' : 'undo', y: 'redo' }[key])
      : ({ '[': 'tree', ']': 'properties', '/': 'insert', '?': 'info' }[key]);
    if (id && !event.altKey) {
      event.preventDefault();
      if ((id === 'tree' && panel?.kind === 'tree') || (id === 'properties' && panel?.kind === 'inspect')) close();
      else run(id);
    }
  };
  const currentKey = useRef(keydown);
  useLayoutEffect(() => { currentKey.current = keydown; });
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => currentKey.current(event);
    const dismiss = (e: PointerEvent) => {
      if (!(e.target as Element).closest('[role=menu], [data-testid=project-menu]')) setMenu(null);
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', dismiss);
    return () => { window.removeEventListener('keydown', handleKey); window.removeEventListener('pointerdown', dismiss); };
  }, []);

  // Selection and recovery updates do not change the header. Its buttons
  // still need to dispatch against the latest committed editor state.
  const commandsRef = useRef({ run, close, importFile });
  useLayoutEffect(() => { commandsRef.current = { run, close, importFile }; });
  const header = useMemo(() => (
      <header className="flex shrink-0 flex-wrap items-center gap-1 bg-surface px-2 py-1.5 md:px-4">
        <button data-testid="project-menu" aria-haspopup="menu" className="ed-btn min-w-0 max-w-[48vw] font-semibold text-ink md:max-w-[25vw]"
          onClick={e => { const rect = e.currentTarget.getBoundingClientRect(); setPanel(null); setMenu(menu ? null : { kind: 'project', point: { x: rect.left, y: rect.bottom + 4 } }); }}>
          <span className="truncate">{project.name}</span>⌄
        </button>
        <button data-testid="save-project" title="Save (Ctrl+S)" aria-label={dirty ? (autosavedAt ? "Unsaved · autosaved " + autosavedAt + " · Save" : "Unsaved · Save") : "Saved · Save"} onClick={() => commandsRef.current.run('save')} className="ed-btn px-1 text-xs">
          <span className={cn('h-1.5 w-1.5 rounded-full', dirty ? 'bg-amber-500' : 'bg-emerald-600/70')} />
          {dirty ? (autosavedAt ? 'Unsaved · autosaved ' + autosavedAt : 'Unsaved') : 'Saved'}
        </button>
        <button data-testid="left-expand" className="ed-btn ml-auto min-w-0 max-w-[38vw] md:max-w-[18vw]" aria-expanded={panel?.kind === 'tree'}
          onClick={() => panel?.kind === 'tree' ? commandsRef.current.close() : commandsRef.current.run('tree')}>
          <span className="truncate">{page.title || page.slug}</span>⌄
        </button>
        <button className="ed-btn" title="Page map" aria-label="Page map" aria-haspopup="dialog" onClick={() => commandsRef.current.run('map')}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true"><path d="M1.5 2h5v7h-5zM9.5 2h5v3h-5zM1.5 12h5v2h-5zM9.5 8h5v6h-5z"/></svg>
        </button>
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton label="Undo (Ctrl+Z)" onClick={() => commandsRef.current.run('undo')} disabled={state.past.length === 0}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6.5 3.5 3 6.75 6.5 10" /><path d="M3 6.75h6.75a3.25 3.25 0 0 1 0 6.5H7.25" /></svg>
          </IconButton>
          <IconButton label="Redo (Ctrl+Shift+Z)" onClick={() => commandsRef.current.run('redo')} disabled={state.future.length === 0}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9.5 3.5 13 6.75 9.5 10" /><path d="M13 6.75H6.25a3.25 3.25 0 0 0 0 6.5h2.5" /></svg>
          </IconButton>
          <span className="mx-1.5 h-5 w-px bg-line/70" aria-hidden="true" />
          <button className="ed-btn" onClick={() => commandsRef.current.run('preview')}>Preview</button>
          <button type="button" data-testid="open-export" className="ed-btn-primary ml-1" onClick={() => commandsRef.current.run('export')}>Export</button>
          <span className="mx-1.5 h-5 w-px bg-line/70" aria-hidden="true" />
          <IconButton label={editorTheme === 'light' ? 'Switch to dark appearance' : 'Switch to light appearance'} testId="editor-theme" onClick={() => setEditorTheme((theme) => (theme === 'light' ? 'dark' : 'light'))}>
            {editorTheme === 'light'
              ? <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M13.25 9.5A5.75 5.75 0 0 1 6.5 2.75 5.75 5.75 0 1 0 13.25 9.5Z" /></svg>
              : <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.7M8 12.8v1.7M1.5 8h1.7M12.8 8h1.7M3.4 3.4l1.2 1.2M11.4 11.4l1.2 1.2M12.6 3.4l-1.2 1.2M4.6 11.4l-1.2 1.2" /></svg>}
          </IconButton>
          <IconButton label="About this editor" testId="editor-info" pressed={showInfo} onClick={() => showInfo ? setShowInfo(false) : commandsRef.current.run('info')}>
            <span className="grid h-[17px] w-[17px] place-items-center rounded-full border border-current font-display text-[11px] leading-none" aria-hidden="true">i</span>
          </IconButton>
        </div>
        <input ref={importInput} type="file" data-testid="project-file-input" hidden accept=".json,.7z,.md,.markdown,.html,.htm,application/json,application/x-7z-compressed" onChange={event => { const file = event.target.files?.[0]; event.target.value=''; if (file) void commandsRef.current.importFile(file); }} />
      </header>
  ), [project.name, menu, dirty, autosavedAt, panel?.kind, page.title, page.slug,
    state.past.length, state.future.length, editorTheme, showInfo]);

  return (
    <div className={cn('editor-scope relative flex h-screen flex-col overflow-hidden bg-bg text-ink', editorTheme === 'dark' && 'is-dark')} style={{ height: '100dvh' }}>
      {header}

      <div className="relative flex min-h-0 flex-1">
{menu && commands && <ActionMenu items={menuIds.map(id => commands[id]).filter(Boolean)} point={menu.point} close={() => setMenu(null)} />}
        {panel?.kind === 'tree' && <StructurePanel project={project} pageId={page.id} selection={selection} onPage={openPage}
          onSelect={target => { setSelection(target); canvas.current?.reveal(target); }} run={run}
          onAddSection={addSectionToPage} onOpenDocument={openDocument} onAddDocument={addDocument}
          onImportAssets={files => void importAssets(files)} onAsset={(id, status) => replaceWithHistory({
            ...project, assets: project.assets.map(a => a.id === id ? { ...a, status } : a),
          }, 'changed asset visibility')} onCollapse={close} />}
        {panel?.kind==='map' && <PageMap page={page} project={project} selection={selection} close={close}
          focus={(target,edit) => {
            if (edit) inspect(target); else { close(); setSelection(target); }
            canvas.current?.reveal(target);
          }}/>}
        {panel?.kind==='library' && <Library project={project} page={page} selected={selection.kind==='component'?selected:[]} apply={apply} close={close} />}
        {panel?.kind==='templates' && <TemplatePicker close={close} choose={next=>{
          if(dirty&&!window.confirm('Start a new project? Undo can restore your previous project.'))return;
          sessionId.current++; disk.current = null;
          setDesktopRoot(null);
          replaceWithHistory(next,'created from template');
          openPage(next.pages[0].id);
          close();
        }}/>}
        {panel?.kind==='move' && <MovePanel project={project} page={page} id={panel.id} apply={apply} close={close}/>}
        {panel?.kind === 'insert' && <Inserter project={project} page={page} position={panel.position} close={close}
          add={(type,at)=>{
            const target={parent:at.sectionId,index:at.index};
            if (apply(type.startsWith('shared:')?{op:'instance',definition:type.slice(7),...target}:{op:'insert',type,...target}))close();
          }} />}
        <main ref={canvasRegion} tabIndex={-1} aria-label="Editor canvas" className="min-w-0 flex-1">
          <PreviewFrame handle={canvas} project={project} pageId={page.id} device={device} onDevice={setDevice} selected={selected} toggle={toggle} apply={apply} at={at}
            selection={selection} onSelect={select} onContext={context} onKey={keydown} onActivate={activate} onSource={openComponentContent}
            onInput={(group, updater) => dispatch({ type: 'inline', group, updater, label: 'edited in place' })}
            onInsert={insert} onInspect={() => run('properties')}
            onReorderSection={(from, to) => replaceWithHistory(moveSection(project, page.id, from, to), 'reordered sections')}
            onReorderCard={(id, component, from, to) => replaceWithHistory(moveCard(project, page.id, id, component, from, to), 'reordered cards')}
            onMessage={notify} />
        </main>
        {panel?.kind === 'inspect' && <Inspector apply={apply} ids={selected} at={at} setAt={setAt} key={selection.kind + panel.initial.tab} initial={panel.initial}
          project={project} baseline={state.baseline} selection={selection} onSelect={setSelection} onComponentProperty={changeProperty}
          onImage={file => { if (selection.kind === 'component' && file.type.startsWith('image/')) void importAssets([file], selection); }}
          onComponentSettings={(sectionId, componentId, patch) => dispatch({ type: 'update-project', label: 'updated component settings', updater: (project) => updateComponentSettings(project, pageId, sectionId, componentId, patch) })} onSection={(sectionId, patch) => dispatch({ type: 'update-project', label: 'updated section', updater: (project) => updateSection(project, pageId, sectionId, patch) })} onPage={(id, patch) => dispatch({ type: 'update-project', label: 'updated page', updater: (project) => updatePage(project, id, patch) })} onNavigation={(id, patch) => dispatch({ type: 'update-project', label: 'updated navigation', updater: (project) => ({ ...project, navigation: { ...project.navigation, items: project.navigation.items.map((item) => item.id === id ? { ...item, ...patch } : item) } }) })} onTheme={(patch: ThemePatch) => dispatch({ type: 'update-project', label: 'updated theme', updater: (project) => updateTheme(project, patch) })} onDeleteComponent={() => run('delete')} onDeleteSection={() => run('delete')} onOpenContent={openComponentContent} onCollapse={close} />}
        {recovery && <div className="ed-enter absolute inset-x-4 top-3 z-[80] mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line border-l-4 border-l-amber-500 bg-surface px-4 py-3 shadow-[0_9px_32px_rgba(37,59,50,0.15)]"><div className="min-w-0 flex-1 basis-64"><p className="text-sm text-ink">Recovered unsaved edits from {new Date(recovery.savedAt).toLocaleString()}</p><p className="mt-0.5 text-[11px] leading-relaxed text-muted">Recovery copy of {recovery.project.name} ({recovery.project.id}). Restore replaces the current view. {copies?.length} pending.</p></div><button type="button" className="ed-btn-primary" onClick={() => { if (dirty && !window.confirm('Replace current edits with the recovery copy?')) return; session.accept(recovery); sessionId.current++; disk.current = null; setDesktopRoot(null); dispatch({ type: 'replace', project: recovery.project, label: 'recovered autosave' }); setPageId(recovery.project.pages[0].id); setSelection({ kind: 'page', pageId: recovery.project.pages[0].id }); setCopies(rows => rows?.slice(1) ?? null); }}>Restore</button><button type="button" className="ed-btn border border-line/70" onClick={() => { void session.remove(recovery.project.id, recovery.revision).then(() => setCopies(rows => rows?.filter(row => row.revision !== recovery.revision) ?? null)).catch(recoveryError); }}>Discard</button></div>}
      </div>

      {contentTarget && <ContentEditor source={sourceMode} title={contentTarget.title} format={contentTarget.format} initialValue={contentTarget.initialValue} imageDocumentPath={imageDocumentPath} onApply={applyContent} onClose={() => { setContentTarget(null); setSourceMode(false); }} />}
      {showExport && <ExportDialog project={state.project} desktopRoot={desktopRoot} onRememberRoot={rememberRoot} onClose={() => setShowExport(false)} onExported={notify} />}
      {showInfo && <EditorInfoPanel singleKeys={singleKeys} onSingleKeys={changeSingleKeys} project={state.project} onClose={() => setShowInfo(false)} />}
      {toast && <div className={cn('ed-enter fixed bottom-20 left-1/2 z-[120] max-w-[min(92vw,560px)] -translate-x-1/2 rounded-lg px-4 py-2 text-xs leading-relaxed shadow-lg', toast.tone === 'error' ? 'border border-danger/40 bg-surface text-danger' : 'bg-[#263d37] text-white')} role={toast.tone === 'error' ? 'alert' : 'status'}>{toast.message} {toast.tone === 'error' && <button aria-label="Dismiss" onClick={() => setToast(null)}>×</button>}</div>}
    </div>
  );
}
