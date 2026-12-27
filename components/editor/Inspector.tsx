'use client';

import { findComponent } from '@/lib/project/editor-state';
import { Connections } from './Connections';
import { resolveNode } from '@/lib/project/tree';
import { DesignTools, SharedTools, type ApplyEdit } from './DesignTools';
import type { Breakpoint } from '@/lib/project/design';
import { useEffect, useMemo, useState } from 'react';
import type { Component, Page, Section, SiteProject } from '@/lib/project/schema';
import type { EditorSelection } from '@/lib/project/editor-types';
import type { ThemePatch } from '@/lib/project/editor-state';
import { COMPONENT_BY_TYPE, SECTION_BY_TYPE, componentPropertyString } from '@/lib/project/registry';
import { diffProjects, summarizeDiff } from '@/lib/project/autosave';
import { analyzeHtml } from '@/lib/project/html-policy';
import { normalizePath, validateProject } from '@/lib/project/validation';
import { pageSchema } from '@/lib/project/schema';
import { cn } from '@/lib/utils';

export type Inspect = { tab: 'content' | 'layout' | 'theme'; field?: string };
type Props = {
  initial: Inspect;
  apply:ApplyEdit;
  ids:string[];
  at:Breakpoint;
  setAt:(value:Breakpoint)=>void;
  project: SiteProject;
  baseline: SiteProject;
  selection: EditorSelection;
  onSelect: (selection: EditorSelection) => void;
  onComponentProperty: (sectionId: string, componentId: string, key: string, value: unknown) => void;
  onComponentSettings: (sectionId: string, componentId: string, patch: Partial<Component>) => void;
  onSection: (sectionId: string, patch: Partial<Section>) => void;
  onPage: (pageId: string, patch: Partial<Page>) => void;
  onNavigation: (id: string, patch: { label?: string; href?: string; status?: 'published' | 'draft' | 'private' }) => void;
  onTheme: (patch: ThemePatch) => void;
  onDeleteComponent: (sectionId: string, componentId: string) => void;
  onDeleteSection: (sectionId: string) => void;
  onOpenContent: (target: { kind: 'component'; sectionId: string; componentId: string } | { kind: 'document'; documentId: string }) => void;
  onCollapse: () => void;
  onImage: (file: File) => void;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="ed-label">{label}</span>{children}</label>;
}

export function Inspector(props: Props) {
  const { project, baseline, selection, onSelect, onComponentProperty, onComponentSettings, onSection, onPage, onNavigation, onTheme, onDeleteComponent, onDeleteSection, onOpenContent, onCollapse } = props;
  const [tab, setTab] = useState<'content' | 'layout' | 'theme'>(props.initial.tab);
  useEffect(() => {
    if (props.initial.field) document.querySelector<HTMLElement>('[data-field="' + CSS.escape(props.initial.field) + '"]')?.focus();
  }, [props.initial]);
  const page = 'pageId' in selection ? project.pages.find((item) => item.id === selection.pageId) : undefined;
  const section = page && 'sectionId' in selection ? page.sections.find((item) => item.id === selection.sectionId) : undefined;
  const raw = section && 'componentId' in selection ? findComponent(section,selection.componentId) : undefined;
  const component=raw && resolveNode(project,raw);
  const nav = selection.kind === 'navigation' ? project.navigation.items.find((item) => item.id === selection.navigationItemId) : undefined;
  const definition = component ? COMPONENT_BY_TYPE.get(component.type) : undefined;
  const sectionDefinition = section ? SECTION_BY_TYPE.get(section.type) : undefined;
  const changes = useMemo(() => diffProjects(baseline, project), [baseline, project]);
  const summary = summarizeDiff(changes);
  const issue = useMemo(() => validateProject(project).errors[0], [project]);
  const updateProp = (key: string, value: unknown) => {
    if (section && component) onComponentProperty(section.id, component.id, key, value);
  };

  return (
    <aside aria-label="Properties" className="ed-drawer right-2">
      <div className="flex items-start gap-2 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-[17px] text-ink">{component ? definition?.label ?? 'Component' : section ? sectionDefinition?.label ?? 'Section' : nav ? 'Navigation link' : page ? 'Page settings' : 'Project'}</h2>
        </div>
        <button type="button" data-testid="inspector-collapse" onClick={onCollapse} title="Hide inspector (])" aria-label="Hide inspector" className="ed-btn w-8 shrink-0 px-0">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6.25 3.75 10.5 8l-4.25 4.25" /></svg>
        </button>
      </div>
      <div className="flex items-center gap-1 px-3 pb-2">
        {(['content', 'layout', 'theme'] as const).filter(item => item !== 'layout' || section).map((item) => <button key={item} type="button" data-testid={`inspector-${item}`} onClick={() => setTab(item)} aria-pressed={tab === item} className="ed-btn capitalize">{item}</button>)}
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-4 pb-4">
        {tab === 'content' && <>
          {component && definition && <div className="space-y-4">
            {raw && <SharedTools node={raw} project={project} apply={props.apply}/>}
            {raw && section && page && <Connections key={raw.id} node={raw} section={section} apply={props.apply}
              follow={(componentId, field) => onSelect({kind:'component', pageId:page.id, sectionId:section.id, componentId, field})} />}
            <div className="flex items-center justify-between"><button type="button" onClick={() => onDeleteComponent(section!.id, component.id)} className="text-[12px] text-danger/80 hover:text-danger">Remove</button></div>
{component.type === 'image' && (() => {
              const settings = component.settings;
              const set = (patch: Record<string, unknown>) => onComponentSettings(section!.id, component.id, { settings: { ...settings, ...patch } });
              return <>
                <Field label="Replace from device"><input type="file" className="w-full text-xs" accept="image/*" onChange={e => { if (e.target.files?.[0]) props.onImage(e.target.files[0]); }} /></Field>
                <Field label="Width (%)"><input data-field="size" className="ed-input" type="range" min="10" max="100" value={Number(settings.imageWidth ?? 100)} onChange={e => set({ imageWidth: Number(e.target.value) })} /></Field>
                <Field label="Crop"><select className="ed-input" value={String(settings.imageCrop ?? 'natural')} onChange={e => set({ imageCrop: e.target.value })}>
                  <option value="natural">Natural</option><option value="square">Square</option><option value="wide">16 ∶ 9</option>
                </select></Field>
                <Field label="Focal point (%)"><input className="ed-input" type="range" min="0" max="100" value={Number(settings.focalY??50)} onChange={e=>set({focalY:Number(e.target.value)})}/></Field>
                <Field label="Image link"><input data-field="imageLink" className="ed-input" value={String(settings.imageLink ?? '')} onChange={e => set({ imageLink: e.target.value })} /></Field>
              </>;
            })()}
            {definition.properties.map((property) => {
              if (component.bindings?.[property.key]) return null;
              const value = component.props[property.key]?.value;
              if (component.type === 'richText' && componentPropertyString(component, 'documentId') && ['format','body'].includes(property.key)) return null;
              if (property.type === 'card-list') {
                const cards = Array.isArray(value) ? value : [];
                const setCards = (next: unknown[]) => updateProp(property.key, next);
                return <div key={property.key} className="space-y-2">
                  <div className="flex items-center justify-between"><span className="ed-label mb-0">{property.label}</span><button type="button" onClick={() => setCards([...cards, { id: `card-${Date.now()}`, title: 'New card', body: 'Card description', href: '/' }])} className="rounded-md px-2 py-0.5 text-[12px] text-accent hover:bg-accent-soft/55">Add card</button></div>
                  {cards.map((raw, index) => {
                    const card = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
                    const patch = (change: Record<string, unknown>) => setCards(cards.map((item, i) => i === index ? { ...(item as object), ...change } : item));
                    return <div key={String(card.id ?? index)} className="space-y-2 rounded-lg bg-code/60 p-2.5">
                      <div className="flex items-center gap-1"><span className="font-mono text-[11px] text-faint">card {index + 1}</span><button type="button" className="ml-auto px-1 text-muted hover:text-ink" onClick={() => { const next = [...cards]; if (index > 0) [next[index - 1], next[index]] = [next[index], next[index - 1]]; setCards(next); }}>↑</button><button type="button" className="px-1 text-muted hover:text-ink" onClick={() => { const next = [...cards]; if (index < next.length - 1) [next[index + 1], next[index]] = [next[index + 1], next[index]]; setCards(next); }}>↓</button><button type="button" className="px-1 text-danger/80 hover:text-danger" onClick={() => setCards(cards.filter((_, i) => i !== index))}>×</button></div>
                      <input className={cn('ed-input', 'bg-surface')} value={String(card.title ?? '')} onChange={(event) => patch({ title: event.target.value })} placeholder="Card title" />
                      <textarea className={cn('ed-input min-h-16 resize-y bg-surface')} value={String(card.body ?? '')} onChange={(event) => patch({ body: event.target.value })} placeholder="Card body HTML" />
                      <input className={cn('ed-input', 'bg-surface')} value={String(card.href ?? '')} onChange={(event) => patch({ href: event.target.value })} placeholder="/link/" />
                    </div>;
                  })}
                </div>;
              }
              if (property.type === 'select') return <Field key={property.key} label={property.label}><select data-field={property.key} className="ed-input" value={String(value ?? '')} onChange={(event) => updateProp(property.key, event.target.value)}>{property.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>;
              if (property.type === 'number') return <Field key={property.key} label={property.label}><input type="number" className="ed-input" min={property.min} max={property.max} step={property.step} value={Number(value ?? property.min ?? 0)} onChange={(event) => updateProp(property.key, Number(event.target.value))} /></Field>;
              if (property.type === 'image') return <Field key={property.key} label={property.label}><select data-field={property.key} className="ed-input" value={String(value ?? '')} onChange={(event) => updateProp(property.key, event.target.value)}><option value="">No asset</option>{project.assets.filter(asset => asset.mediaType.startsWith("image/")).map((asset) => <option key={asset.id} value={asset.id}>{asset.name} ({asset.status})</option>)}</select></Field>;
              if (property.type === 'rich-text' || property.type === 'html') return null;
              return <Field key={property.key} label={property.label}><input data-field={property.key} className="ed-input" value={String(value ?? '')} placeholder={property.placeholder} onChange={(event) => updateProp(property.key, event.target.value)} /></Field>;
            })}
            {definition.properties.some(p => p.type === 'rich-text') && <div className="border-t border-line/60 pt-3"><button type="button" data-testid="open-content-editor" onClick={() => onOpenContent({ kind: 'component', sectionId: section!.id, componentId: component.id })} className="ed-btn-primary mt-2 w-full">{component.type === 'richText' && componentPropertyString(component, 'documentId') ? 'Edit linked document' : 'Edit rich content'}</button></div>}
            {component.type === 'html' && <p className="text-[11px] leading-relaxed text-muted">HTML analysis: {analyzeHtml(componentPropertyString(component, 'body')).unknownTags.length} preserved unknown tag(s).</p>}
          </div>}

          {section && !component && <div className="space-y-4"><Field label="Section label"><input className="ed-input" value={section.label ?? ''} onChange={(event) => onSection(section.id, { label: event.target.value })} /></Field><Field label="Publication"><select className="ed-input" value={section.status} onChange={(event) => onSection(section.id, { status: event.target.value as Section['status'] })}><option value="published">Published</option><option value="draft">Draft</option><option value="private">Private</option></select></Field><button type="button" onClick={() => onDeleteSection(section.id)} className="ed-btn text-danger/80 hover:bg-danger/10 hover:text-danger">Remove section</button></div>}

          {nav && <div className="space-y-4"><Field label="Label"><input className="ed-input" data-testid="nav-label" value={nav.label} onChange={(event) => onNavigation(nav.id, { label: event.target.value })} /></Field><Field label="Link"><input className="ed-input" value={nav.href} onChange={(event) => onNavigation(nav.id, { href: event.target.value })} /></Field><Field label="Publication"><select className="ed-input" value={nav.status} onChange={(event) => onNavigation(nav.id, { status: event.target.value as 'published' | 'draft' | 'private' })}><option value="published">Published</option><option value="draft">Draft</option><option value="private">Private</option></select></Field></div>}

          {page && !section && <div className="space-y-4"><Field label="Page title"><input className="ed-input" maxLength={200} required value={page.title} onChange={(event) => onPage(page.id, { title: event.target.value })} /></Field><PagePath key={page.id} page={page} project={project} apply={slug => onPage(page.id, { slug })} /><Field label="Description"><textarea className="ed-input min-h-24 resize-y" value={page.description} onChange={(event) => onPage(page.id, { description: event.target.value })} /></Field><Field label="Publication"><select className="ed-input" value={page.status} onChange={(event) => onPage(page.id, { status: event.target.value as Page['status'] })}><option value="published">Published</option><option value="draft">Draft</option><option value="private">Private</option></select></Field></div>}

          {selection.kind === 'none' && <p className="pt-2 text-[13px] leading-relaxed text-muted">Click a title, paragraph, card, image, button or navigation label in the preview.</p>}
        </>}

        {tab === 'layout' && <div className="space-y-4">
          {section && <DesignTools target={raw??section} ids={props.ids} at={props.at} setAt={props.setAt} project={project} apply={props.apply}/>}
          <button type="button" onClick={() => { onSelect({ kind: 'page', pageId: page?.id ?? project.pages[0].id }); setTab('content'); }} className="block w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent-soft/55"><span className="ed-label mb-0.5 block">Page</span><span className="block text-[13px] text-ink">{page?.title ?? project.pages[0].title}</span></button>{section && sectionDefinition && <><Field label="Section layout"><select className="ed-input" data-testid="section-layout" value={section.layout} onChange={(event) => onSection(section.id, { layout: event.target.value })}>{sectionDefinition.layouts.filter(layout => section.components.every(c => COMPONENT_BY_TYPE.get(c.type)?.allowedLayouts.includes(layout))).map((layout) => <option key={layout} value={layout}>{layout}</option>)}</select></Field><Field label="Layout variant"><select className="ed-input" value={section.variant ?? sectionDefinition.variants[0]} onChange={(event) => onSection(section.id, { variant: event.target.value })}>{sectionDefinition.variants.map((variant) => <option key={variant} value={variant}>{variant}</option>)}</select></Field></>}{component && <Field label="Component label"><input className="ed-input" value={component.label ?? ''} onChange={(event) => onComponentSettings(section!.id, component.id, { label: event.target.value })} /></Field>}</div>}

        {tab === 'theme' && <div className="space-y-4"><Field label="Theme name"><input className="ed-input" value={project.theme.name} onChange={(event) => onTheme({ name: event.target.value })} /></Field><div className="grid grid-cols-2 gap-2">{Object.entries(project.theme.colors).map(([key, value]) => <Field key={key} label={key}><div className="flex gap-2"><input type="color" value={String(value)} onChange={(event) => onTheme({ colors: { [key]: event.target.value } })} className="h-9 w-9 shrink-0 cursor-pointer rounded border border-line bg-panel p-0.5" /><input className="ed-input min-w-0 font-mono text-[11px]" value={String(value)} onChange={(event) => /^#[0-9a-fA-F]{6}$/.test(event.target.value) && onTheme({ colors: { [key]: event.target.value } })} /></div></Field>)}</div><div className="grid grid-cols-2 gap-2"><Field label="Heading"><select className="ed-input" value={project.theme.typography.heading} onChange={(event) => onTheme({ typography: { heading: event.target.value as 'serif' | 'sans' | 'mono' } })}><option value="serif">Serif</option><option value="sans">Sans</option><option value="mono">Mono</option></select></Field><Field label="Body"><select className="ed-input" value={project.theme.typography.body} onChange={(event) => onTheme({ typography: { body: event.target.value as 'serif' | 'sans' | 'mono' } })}><option value="serif">Serif</option><option value="sans">Sans</option><option value="mono">Mono</option></select></Field></div><Field label="Type scale"><select className="ed-input" value={project.theme.typography.scale} onChange={(event) => onTheme({ typography: { scale: event.target.value as 'compact' | 'balanced' | 'expressive' } })}><option value="compact">Compact</option><option value="balanced">Balanced</option><option value="expressive">Expressive</option></select></Field><Field label="Spacing"><select className="ed-input" value={project.theme.spacing} onChange={(event) => onTheme({ spacing: event.target.value as 'compact' | 'cozy' | 'spacious' })}><option value="compact">Compact</option><option value="cozy">Cozy</option><option value="spacious">Spacious</option></select></Field><Field label="Corner radius"><select className="ed-input" value={project.theme.radius} onChange={(event) => onTheme({ radius: event.target.value as 'none' | 'soft' | 'round' })}><option value="none">None</option><option value="soft">Soft</option><option value="round">Round</option></select></Field></div>}
      </div>

      {issue && <p role="alert" className="px-4 py-2 text-xs text-danger">{issue.path} · {issue.message}</p>}
      {!!changes.length && <p className="px-4 py-2 text-xs text-muted" title={changes[0].path}>{summary.added + summary.removed + summary.changed} pending changes</p>}
    </aside>
  );
}

function PagePath({ page, project, apply }: { page: Page; project: SiteProject; apply: (slug: string) => void }) {
  const [value, set] = useState(page.slug);
  useEffect(() => set(page.slug), [page.slug]);
  const invalid = !pageSchema.shape.slug.safeParse(value).success ||
    project.pages.some(p => p.id !== page.id && normalizePath(p.slug) === normalizePath(value));
  return <Field label="Page path">
    <input className="ed-input" value={value} aria-invalid={invalid}
      onChange={e => set(e.target.value)} onBlur={() => { if (!invalid && value !== page.slug) apply(value); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    {invalid && <span className="text-xs text-danger">Use a unique path with lowercase letters, numbers, hyphens and slashes.</span>}
  </Field>;
}
