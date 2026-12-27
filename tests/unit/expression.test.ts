import { describe,expect,it } from 'vitest';
import { transact } from '../../lib/project/commands';
import { createPage, createEditorState, editorReducer, updateComponentProperty } from '../../lib/project/editor-state';
import { projectSection, sectionProjector } from '../../lib/project/expression';
import { importProjectJson,serializeProject } from '../../lib/project/project-io';
import { tidebook } from '../../lib/project/tidebook';
import { assertValidProject,validateProject } from '../../lib/project/validation';
import { renderSections } from '../../lib/project/render-site';
import { sanitizeServerHtml } from '../../lib/project/html-server';

describe('Connected fields',()=>{
  it('round trips a crossing and remaps a copied page without changing its source',()=>{
    const p = importProjectJson(serializeProject(tidebook())).project;
    const page = p.pages[0], section = page.sections[0];
    const copy = createPage(p,page);
    p.pages.push(copy);
    assertValidProject(p);
    const [title,head,,end] = copy.sections[0].components;
    expect(head.bindings?.title.id).toBe(title.id);
    expect(end.bindings?.attribution.id).not.toBe(section.components[0].id);
    const set = transact(p,copy.id,{op:'set',id:title.id,key:'title',value:'<fog>🌊'});
    if (!set.ok) throw Error(set.error);
    const next = set.project.pages[1].sections[0];
    expect(projectSection(next).components[1].props.title.value).toContain('<FOG>🌊');
    const bind = transact(set.project,copy.id,{op:'bind',id:end.id,key:'attribution',source:{
      id:head.id,key:'title',transform:'count',prefix:'Length ',suffix:'',
    }});
    if (!bind.ok) throw Error(bind.error);
    const unlink = transact(bind.project,copy.id,{op:'bind',id:end.id,key:'attribution',source:null});
    if (!unlink.ok) throw Error(unlink.error);
    const result = unlink.project.pages[1];
    expect(result.sections[0].components[3].props.attribution.value)
      .toBe('Length '+Array.from(String(projectSection(next).components[1].props.title.value)).length);
    expect(renderSections(unlink.project,result,{publicOnly:true,sanitize:sanitizeServerHtml})).toContain('&lt;FOG&gt;');
    expect(projectSection(section).components[1].props.title.value).toContain('SLACK WATER');
  });
  it('fails closed on cycles, cross-publication links, shared definitions and non-text fields',()=>{
    const p=tidebook(), page=p.pages[0], [section,other]=page.sections;
    const [cover,head]=section.components;
    other.status='private';
    const edge=head.bindings!.title;
    for (const source of [{...edge,id:head.id},{...edge,id:other.components[0].id},
      {...edge,key:'description'},{...edge,key:'ctaHref'}]) {
      const result=transact(p,page.id,{op:'bind',id:cover.id,key:'title',source});
      expect(result.ok).toBe(false);
      expect(result.project).toBe(p);
    }
    expect(transact(p,page.id,{op:'remove',id:cover.id}).ok).toBe(false);
    expect(transact(p,page.id,{op:'define',id:head.id,name:'Caption'}).ok).toBe(false);
    head.bindings!.title.id=other.components[0].id;
    expect(validateProject(p).valid).toBe(false);
    expect(()=>importProjectJson(JSON.stringify(p))).toThrow();
  });
  it('reuses immutable section projections while inline editing and undoing',()=>{
    const state=createEditorState(tidebook()), page=state.project.pages[0], section=page.sections[0];
    const project=sectionProjector(), initial=page.sections.map(project);
    const next=editorReducer(state,{type:'inline',group:'edit',label:'edit',updater:p=>
      updateComponentProperty(p,page.id,section.id,section.components[0].id,'title','Rise')});
    const changed=next.project.pages[0].sections.map(project);
    expect(changed[0].components[1].props.title.value).toContain('RISE');
    expect(changed[1]).toBe(initial[1]);
    expect(project(editorReducer(next,{type:'undo'}).project.pages[0].sections[0])).toBe(initial[0]);
  });
});
