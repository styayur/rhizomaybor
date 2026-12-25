'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import demoRaw from '@/examples/project/rhizomaybor.project.json';
import { siteProjectSchema, type SiteProject } from '@/lib/project/schema';
import { createEditorState, editorReducer, isDirty, projectFingerprint, moveComponent, moveSection, moveCard, updateComponentProperty, updateComponentSettings, updateSection, updatePage, updateTheme, updateContentDocument, removeComponent, removeSection, addComponent, addContentDocument, type ThemePatch } from '@/lib/project/editor-state';
import { generateId, COMPONENT_BY_TYPE, createSection } from '@/lib/project/registry';
import { importProjectJson, serializeProject, downloadText } from '@/lib/project/project-io';
import { RecoverySession, recoveryCopies, type Snapshot } from '@/lib/project/recovery-db';
import { sanitizeBrowserHtml } from '@/lib/project/html-browser';
import { documentHref, renderHtmlShell, renderPage } from '@/lib/project/render-site';
import { analyzeHtml } from '@/lib/project/html-policy';
import { createExportPlan } from '@/lib/project/export';
import type { EditorSelection, PreviewDevice } from '@/lib/project/editor-types';
import { chooseDesktopDirectory, isDesktopRuntime, loadDesktopProject, resolveDesktopRoot, saveDesktopProject, writeDesktopFiles } from '@/lib/desktop';
import { LeftPanel } from './LeftPanel';
import { Inspector } from './Inspector';
import { PreviewFrame } from './PreviewFrame';
import { ContentEditor } from './ContentEditor';
import { ExportDialog } from './ExportDialog';
import { EditorInfoPanel } from './EditorInfoPanel';
import { cn } from '@/lib/utils';

const DEMO_PROJECT = siteProjectSchema.parse(demoRaw);
const DESKTOP_ROOT_KEY = 'rhizomaybor.desktopRoot';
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
  const [selection, setSelection] = useState<EditorSelection>({ kind: 'component', pageId: DEMO_PROJECT.pages[0].id, sectionId: DEMO_PROJECT.pages[0].sections[0].id, componentId: DEMO_PROJECT.pages[0].sections[0].components[0].id });
  const [device, setDevice] = useState<PreviewDevice>('desktop');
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
  const [editorTheme, setEditorTheme] = useState<'light' | 'dark'>(() => {
    try { return window.localStorage.getItem(EDITOR_THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
  });
  const [leftOpen, setLeftOpen] = useState(true);
  const [inspectorPinned, setInspectorPinned] = useState(false);
  const [inspectorDismissed, setInspectorDismissed] = useState(false);
  const [autosave, setAutosave] = useState<{ project: SiteProject; time: string } | null>(null);
  const [desktopRoot, setDesktopRoot] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const dirty = isDirty(state);
  const inspectorVisible = (selection.kind !== 'none' && !inspectorDismissed) || inspectorPinned;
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
    try { setDesktopRoot(localStorage.getItem(DESKTOP_ROOT_KEY)); } catch { /* optional directory hint */ }
    return () => { active = false; };
  }, [session, recoveryError]);

  useEffect(() => {
    try { window.localStorage.setItem(EDITOR_THEME_KEY, editorTheme); } catch { /* preference is optional */ }
  }, [editorTheme]);

  useEffect(() => { setInspectorDismissed(false); }, [selection]);

  useEffect(() => {
    if (!toast) return;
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
  const rememberRoot = useCallback((root: string) => {
    localStorage.setItem(DESKTOP_ROOT_KEY, root);
    setDesktopRoot(root);
  }, []);

  const save = useCallback(async () => {
    try {
      if (isDesktopRuntime()) {
        const root = await resolveDesktopRoot(desktopRoot);
        if (!root) return;
        if (root !== desktopRoot) rememberRoot(root);
        const saved = await saveDesktopProject(root, state.project);
        dispatch({ type: 'markSaved', project: state.project });
        notify(`Saved project to ${saved}`);
      } else {
        downloadText(serializeProject(state.project), `${state.project.slug}.rhizomaybor.json`);
        dispatch({ type: 'markSaved', project: state.project });
        notify('Project JSON downloaded');
      }
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  }, [desktopRoot, notify, rememberRoot, state.project]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod) {
        if (event.key.toLowerCase() === 'z') {
          event.preventDefault();
          dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
        } else if (event.key.toLowerCase() === 'y') {
          event.preventDefault();
          dispatch({ type: 'redo' });
        } else if (event.key.toLowerCase() === 's') {
          event.preventDefault();
          void save();
        }
        return;
      }
      if (event.altKey || event.key === ']' || event.key === '[') {
        const field = (event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"], .marktext-editor');
        if (field) return;
      }
      if (event.key === '[') setLeftOpen((open) => !open);
      if (event.key === ']') {
        if (inspectorVisible) { setInspectorDismissed(true); setInspectorPinned(false); }
        else { setInspectorPinned(true); setInspectorDismissed(false); }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [save, inspectorVisible]);

  const importFile = async (file: File) => {
    try {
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
      const root = await chooseDesktopDirectory();
      if (!root) return;
      const text = await loadDesktopProject(root);
      rememberRoot(root);
      const imported = importProjectJson(text);
      const firstPage = imported.project.pages[0];
      dispatch({ type: 'replace', project: imported.project, markSaved: true, label: 'opened desktop project' });
      setPageId(firstPage.id);
      setSelection(firstPage.sections[0] ? { kind: 'section', pageId: firstPage.id, sectionId: firstPage.sections[0].id } : { kind: 'page', pageId: firstPage.id });
      notify(`Opened ${imported.project.name}`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const addComponentToSection = (sectionId: string, type: string) => {
    const page = state.project.pages.find((item) => item.id === pageId);
    const section = page?.sections.find((item) => item.id === sectionId);
    const definition = COMPONENT_BY_TYPE.get(type);
    if (!section || !definition?.allowedLayouts.includes(section.layout)) {
      notify('That component is not allowed in the current layout.', 'error');
      return;
    }
    const result = addComponent(state.project, pageId, sectionId, type);
    if (!result.componentId) return;
    replaceWithHistory(result.project, `added ${type}`);
    setSelection({ kind: 'component', pageId, sectionId, componentId: result.componentId });
  };

  const addSectionToPage = (type: string) => {
    const page = state.project.pages.find((item) => item.id === pageId);
    if (!page) return;
    const section = createSection(type);
    replaceWithHistory({ ...state.project, pages: state.project.pages.map((item) => item.id === pageId ? { ...item, sections: [...item.sections, section] } : item) }, `added ${type} section`);
    setSelection({ kind: 'section', pageId, sectionId: section.id });
  };

  const importAssets = async (files: FileList) => {
    try {
      const newAssets = await Promise.all(Array.from(files).map(async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
        const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
        return {
          id: generateId('asset'),
          path: safeName,
          name: file.name,
          mediaType: file.type || 'application/octet-stream',
          status: 'draft' as const,
          size: file.size,
          dataBase64: btoa(binary),
        };
      }));
      replaceWithHistory({ ...state.project, assets: [...state.project.assets, ...newAssets] }, `imported ${newAssets.length} asset(s)`);
      notify(`Imported ${newAssets.length} local asset(s) as drafts`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const openDocument = (documentId: string) => {
    const document = state.project.contentDocuments.find((item) => item.id === documentId);
    if (!document) return;
    setSelection({ kind: 'document', documentId });
    setContentTarget({ kind: 'document', documentId, title: document.title, format: document.format, initialValue: document.body });
  };

  const addDocument = () => {
    const result = addContentDocument(state.project, 'Untitled document');
    replaceWithHistory(result.project, 'added content document');
    openDocument(result.documentId);
  };

  const openComponentContent = (target: { kind: 'component'; sectionId: string; componentId: string } | { kind: 'document'; documentId: string }) => {
    if (target.kind === 'document') {
      openDocument(target.documentId);
      return;
    }
    const page = state.project.pages.find((item) => item.id === pageId);
    const section = page?.sections.find((item) => item.id === target.sectionId);
    const component = section?.components.find((item) => item.id === target.componentId);
    if (!component) return;
    const linkedId = component.props.documentId?.value;
    if (typeof linkedId === 'string' && linkedId) {
      openDocument(linkedId);
      return;
    }
    const propertyKey = component.type === 'hero' ? 'description' : 'body';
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
    notify('Content changes applied');
  };

  const openPage = (nextPageId: string) => {
    setPageId(nextPageId);
    const page = state.project.pages.find((item) => item.id === nextPageId);
    if (page?.sections[0]) setSelection({ kind: 'section', pageId: nextPageId, sectionId: page.sections[0].id });
  };

  const buildSite = async () => {
    if (!isDesktopRuntime()) {
      setShowExport(true);
      return;
    }
    try {
      const root = await resolveDesktopRoot(desktopRoot);
      if (!root) return;
      if (root !== desktopRoot) rememberRoot(root);
      await saveDesktopProject(root, state.project);
      const plan = await createExportPlan(state.project, 'website', sanitizeBrowserHtml);
      const written = await writeDesktopFiles(root, plan.files.map((file) => ({ ...file, path: `dist/${file.path}` })));
      notify(`Built ${written.length} website files in the selected project directory`);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : String(caught), 'error');
    }
  };

  const openStandalonePreview = () => {
    const page = state.project.pages.find((item) => item.id === pageId) ?? state.project.pages[0];
    // The preview renders every publication state so drafts stay readable while editing;
    // website export is publicOnly, so say so rather than implying the two match.
    const withheld = state.project.pages.filter((item) => item.status !== 'published').length
      + state.project.contentDocuments.filter((item) => item.status !== 'published').length;
    const html = renderHtmlShell(state.project, page, renderPage(state.project, page, { sanitize: sanitizeBrowserHtml, publicOnly: false, editable: false }));
    const blob = new Blob([html], { type: 'text/html' });
    window.open(URL.createObjectURL(blob), '_blank', 'noopener,noreferrer');
    notify(withheld ? `Preview shows all ${withheld} draft/private record(s); website export publishes only "Published" ones.` : 'Preview matches the website export.');
  };

  return (
    <div className={cn('editor-scope relative flex h-screen flex-col overflow-hidden bg-bg text-ink', editorTheme === 'dark' && 'is-dark')} style={{ height: '100dvh' }}>
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-1 border-b border-line/70 bg-surface px-3 py-1">
        <IconButton label={leftOpen ? 'Hide navigation' : 'Show navigation'} pressed={leftOpen} onClick={() => setLeftOpen((open) => !open)}>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" /><path d="M6.25 2.75v10.5" /></svg>
        </IconButton>
        <span className="ml-1 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-accent-soft font-display text-base text-accent" aria-hidden="true">R</span>
        <div className="ml-1 flex min-w-0 items-baseline gap-2">
          <p className="truncate text-sm font-semibold text-ink" title={state.project.name}>{state.project.name}</p>
          <p className="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted md:flex">
            <span className={cn('h-1.5 w-1.5 rounded-full', dirty ? 'bg-amber-500' : 'bg-emerald-600/70')} aria-hidden="true" />
            <span>{dirty ? 'Unsaved changes' : 'Saved'}{autosavedAt ? ` · autosaved ${autosavedAt}` : ''}</span>
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-0.5">
          <IconButton label="Undo (Ctrl+Z)" onClick={() => dispatch({ type: 'undo' })} disabled={state.past.length === 0}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6.5 3.5 3 6.75 6.5 10" /><path d="M3 6.75h6.75a3.25 3.25 0 0 1 0 6.5H7.25" /></svg>
          </IconButton>
          <IconButton label="Redo (Ctrl+Shift+Z)" onClick={() => dispatch({ type: 'redo' })} disabled={state.future.length === 0}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9.5 3.5 13 6.75 9.5 10" /><path d="M13 6.75H6.25a3.25 3.25 0 0 0 0 6.5h2.5" /></svg>
          </IconButton>
          <span className="mx-1.5 h-5 w-px bg-line/70" aria-hidden="true" />
          <button type="button" className="ed-btn" onClick={() => isDesktopRuntime() ? void openDesktop() : importInput.current?.click()}>{isDesktopRuntime() ? 'Open folder' : 'Import'}</button>
          <button type="button" data-testid="save-project" className={cn('ed-btn', dirty && 'font-medium text-ink')} onClick={() => void save()}>Save</button>
          <button type="button" className="ed-btn" onClick={openStandalonePreview}>Preview</button>
          {isDesktopRuntime() && <button type="button" className="ed-btn" onClick={() => void buildSite()}>Build</button>}
          <button type="button" data-testid="open-export" className="ed-btn-primary ml-1" onClick={() => setShowExport(true)}>Export</button>
          <span className="mx-1.5 h-5 w-px bg-line/70" aria-hidden="true" />
          <IconButton label={editorTheme === 'light' ? 'Switch to dark appearance' : 'Switch to light appearance'} testId="editor-theme" onClick={() => setEditorTheme((theme) => (theme === 'light' ? 'dark' : 'light'))}>
            {editorTheme === 'light'
              ? <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M13.25 9.5A5.75 5.75 0 0 1 6.5 2.75 5.75 5.75 0 1 0 13.25 9.5Z" /></svg>
              : <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.7M8 12.8v1.7M1.5 8h1.7M12.8 8h1.7M3.4 3.4l1.2 1.2M11.4 11.4l1.2 1.2M12.6 3.4l-1.2 1.2M4.6 11.4l-1.2 1.2" /></svg>}
          </IconButton>
          <IconButton label="About this editor" testId="editor-info" pressed={showInfo} onClick={() => setShowInfo((open) => !open)}>
            <span className="grid h-[17px] w-[17px] place-items-center rounded-full border border-current font-display text-[11px] leading-none" aria-hidden="true">i</span>
          </IconButton>
        </div>
        <input ref={importInput} type="file" data-testid="project-file-input" hidden accept=".json,.7z,application/json,application/x-7z-compressed" onChange={(event) => event.target.files?.[0] && void importFile(event.target.files[0])} />
      </header>

      <div className="relative flex min-h-0 flex-1">
        {leftOpen && <>
          <div className="absolute inset-0 z-30 bg-[#293c35]/30 lg:hidden" onClick={() => setLeftOpen(false)} aria-hidden="true" />
          <LeftPanel project={state.project} pageId={pageId} selection={selection} onPage={openPage} onSelect={setSelection} onAddComponent={addComponentToSection} onAddSection={addSectionToPage} onOpenDocument={openDocument} onAddDocument={addDocument} onImportAssets={(files) => void importAssets(files)} onMessage={notify} onCollapse={() => setLeftOpen(false)} />
        </>}
        {!leftOpen && <button type="button" data-testid="left-expand" onClick={() => setLeftOpen(true)} className="ed-btn absolute left-3 top-3 z-20 border border-line/70 bg-surface shadow-sm">Pages</button>}
        <main className="min-w-0 flex-1"><PreviewFrame project={state.project} pageId={pageId} device={device} onDevice={setDevice} selection={selection} onSelect={setSelection} onReorderComponent={(sectionId, fromIndex, toIndex) => replaceWithHistory(moveComponent(state.project, pageId, sectionId, fromIndex, toIndex), 'reordered components')} onReorderSection={(fromIndex, toIndex) => replaceWithHistory(moveSection(state.project, pageId, fromIndex, toIndex), 'reordered sections')} onReorderCard={(sectionId, componentId, fromIndex, toIndex) => replaceWithHistory(moveCard(state.project, pageId, sectionId, componentId, fromIndex, toIndex), 'reordered cards')} onMessage={notify} /></main>
        {inspectorVisible
          ? <Inspector project={state.project} baseline={state.baseline} selection={selection} onSelect={setSelection} onComponentProperty={(sectionId, componentId, key, value) => dispatch({ type: 'update-project', label: `updated ${key}`, updater: (project) => updateComponentProperty(project, pageId, sectionId, componentId, key, value) })} onComponentSettings={(sectionId, componentId, patch) => dispatch({ type: 'update-project', label: 'updated component settings', updater: (project) => updateComponentSettings(project, pageId, sectionId, componentId, patch) })} onSection={(sectionId, patch) => dispatch({ type: 'update-project', label: 'updated section', updater: (project) => updateSection(project, pageId, sectionId, patch) })} onPage={(id, patch) => dispatch({ type: 'update-project', label: 'updated page', updater: (project) => updatePage(project, id, patch) })} onNavigation={(id, patch) => dispatch({ type: 'update-project', label: 'updated navigation', updater: (project) => ({ ...project, navigation: { ...project.navigation, items: project.navigation.items.map((item) => item.id === id ? { ...item, ...patch } : item) } }) })} onTheme={(patch: ThemePatch) => dispatch({ type: 'update-project', label: 'updated theme', updater: (project) => updateTheme(project, patch) })} onDeleteComponent={(sectionId, componentId) => { replaceWithHistory(removeComponent(state.project, pageId, sectionId, componentId), 'removed component'); setSelection({ kind: 'section', pageId, sectionId }); }} onDeleteSection={(sectionId) => { replaceWithHistory(removeSection(state.project, pageId, sectionId), 'removed section'); setSelection({ kind: 'page', pageId }); }} onOpenContent={openComponentContent} onCollapse={() => { setInspectorDismissed(true); setInspectorPinned(false); }} />
          : <button type="button" data-testid="inspector-expand" onClick={() => { setInspectorPinned(true); setInspectorDismissed(false); }} className="ed-btn absolute right-3 top-3 z-20 border border-line/70 bg-surface shadow-sm">Inspector</button>}
        {recovery && <div className="ed-enter absolute inset-x-4 top-3 z-[80] mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line border-l-4 border-l-amber-500 bg-surface px-4 py-3 shadow-[0_9px_32px_rgba(37,59,50,0.15)]"><div className="min-w-0 flex-1 basis-64"><p className="text-sm text-ink">Recovered unsaved edits from {new Date(recovery.savedAt).toLocaleString()}</p><p className="mt-0.5 text-[11px] leading-relaxed text-muted">Recovery copy of {recovery.project.name} ({recovery.project.id}). Restore replaces the current view. {copies?.length} pending.</p></div><button type="button" className="ed-btn-primary" onClick={() => { if (dirty && !window.confirm('Replace current edits with the recovery copy?')) return; session.accept(recovery); setDesktopRoot(null); dispatch({ type: 'replace', project: recovery.project, label: 'recovered autosave' }); setPageId(recovery.project.pages[0].id); setSelection({ kind: 'page', pageId: recovery.project.pages[0].id }); setCopies(rows => rows?.slice(1) ?? null); }}>Restore</button><button type="button" className="ed-btn border border-line/70" onClick={() => { void session.remove(recovery.project.id, recovery.revision).then(() => setCopies(rows => rows?.filter(row => row.revision !== recovery.revision) ?? null)).catch(recoveryError); }}>Discard</button></div>}
      </div>

      {contentTarget && <ContentEditor title={contentTarget.title} format={contentTarget.format} initialValue={contentTarget.initialValue} imageDocumentPath={imageDocumentPath} onApply={applyContent} onClose={() => setContentTarget(null)} />}
      {showExport && <ExportDialog project={state.project} desktopRoot={desktopRoot} onRememberRoot={rememberRoot} onClose={() => setShowExport(false)} onExported={notify} />}
      {showInfo && <EditorInfoPanel project={state.project} onClose={() => setShowInfo(false)} />}
      {toast && <div className={cn('ed-enter fixed bottom-5 left-1/2 z-[120] max-w-[min(92vw,560px)] -translate-x-1/2 rounded-lg px-4 py-2 text-xs leading-relaxed shadow-lg', toast.tone === 'error' ? 'border border-danger/40 bg-surface text-danger' : 'bg-[#263d37] text-white')}>{toast.message}</div>}
    </div>
  );
}
