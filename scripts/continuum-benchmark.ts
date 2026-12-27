import { strict as assert } from 'node:assert';
import { cpus,release } from 'node:os';
import { createEditorState, editorReducer, isDirty, updateComponentProperty } from '../lib/project/editor-state';
import { projectSection,sectionProjector } from '../lib/project/expression';
import { tidebook } from '../lib/project/tidebook';
import { assertValidProject } from '../lib/project/validation';
import { serializeProject, importProjectJson } from '../lib/project/project-io';

const initial = tidebook(), page = initial.pages[0];
page.sections = Array.from({length:112},()=>tidebook().pages[0].sections[0]);
assertValidProject(initial);
const text=serializeProject(initial);
const samples:{mode:string;tick:number;ms:number}[]=[];
const memory:{mode:string;tick:number;bytes:number}[]=[];
const imports:number[]=[];
for(let i=0;i<10;i++) {
  const start=performance.now();
  assert.equal(importProjectJson(text).project.pages[0].sections.length,112);
  imports.push(performance.now()-start);
}
const modes = ['full','incremental'] as const;
const runners=modes.map(mode=>{
  const project = mode==='full' ? projectSection : sectionProjector();
  let state = createEditorState(initial);
  return (tick:number)=>{
    const section = page.sections[Math.floor(tick/12)%page.sections.length];
    const label = 'River '+tick;
    const start=performance.now();
    state=editorReducer(state,{
      type:mode==='full' ? 'update-project' : 'inline',
      label,group:'session-'+Math.floor(tick/12),
      updater:p=>updateComponentProperty(p,page.id,section.id,section.components[0].id,'title',label),
    });
    const result=state.project.pages[0].sections.map(project);
    const dirty=isDirty(state);
    samples.push({mode,tick,ms:performance.now()-start});
    assert.ok(dirty);
    if(tick%30===0 && global.gc) {
      global.gc();
      memory.push({mode,tick,bytes:process.memoryUsage().heapUsed});
    }
    return result.map(s=>s.components[1].props.title.value);
  };
});
for(let i=0;i<120;i++){
  const order = i%2 ? [1,0] : [0,1];
  assert.deepEqual(runners[order[0]](i),runners[order[1]](i));
}
const summary=modes.map(mode=>{
  const times=samples.filter(s=>s.mode===mode).map(s=>s.ms).sort((a,b)=>a-b);
  const q=(p:number)=>times[Math.ceil(p*times.length)-1];
  return {mode,p50:q(.5),p95:q(.95),p99:q(.99)};
});
console.log(JSON.stringify({node:process.version,platform:process.platform,release:release(),cpu:cpus()[0].model,
  blocks:112*9,bytes:Buffer.byteLength(text),summary,samples,imports,memory},null,2));
