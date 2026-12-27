import { blankProject } from './blank';
import { createComponent, createSection, generateId } from './registry';
import type { Component } from './schema';

function block(type:string, props:Record<string,string>) {
  const node = createComponent(type);
  for (const [key,value] of Object.entries(props)) node.props[key].value = value;
  return node;
}

function entry(label:string, ...components:Component[]) {
  return {...createSection(), status:'published' as const, label, components};
}

// One notebook per crossing. The tide name on the cover is the single
// editable field behind the running heads and the colophon.
export function tidebook() {
  const project = blankProject({
    id:generateId('tidebook'), title:'Last ferry · 末班渡船',
    status:'published', createdAt:new Date().toISOString(),
  });
  project.theme.colors = {
    background:'#f6f2e7', surface:'#ede9dc', text:'#123e43',
    muted:'#4c6263', accent:'#ab452a', border:'#c9cfbf',
  };
  project.theme.contentWidth = 'wide';
  project.theme.spacing = 'compact';
  project.config.footer = 'From the south bank  ·  31° N  /  08 October';
  const cover = block('hero',{
    title:'Slack water', eyebrow:'TIDE TABLES     /     潮汐手记     +     08 OCT',
    description:'<p>Between the last ebb and the first pull upriver, the ferry crosses a river standing still.</p>',
    ctaHref:'', ctaLabel:'',
  });
  const track = block('container',{});
  track.design = {base:{display:'grid',columns:'alternate',trackMin:'220px',gap:'18px'}};
  const sightings = [
    ['18:04','The bell','岸边','The ticket seller rings a bicycle bell. Five passengers leave the shade of the plane tree.'],
    ['18:09','Clear of the wall','离岸','The painted depth marks slide under my elbow. A wet line of green remains above them.'],
    ['18:12','The turn','回流','A paper cup spins next to the hull. For one minute its shadow points east.'],
    ['18:16','Halfway','江心','Neither bank looks nearer. The engine falls quiet and I hear someone peeling a pear.'],
    ['18:21','First light','灯火','A kitchen window opens on the far side. The ferry brings its reflection all the way back to us.'],
  ];
  track.blocks = sightings.map(([time,title,place,body],i) => {
    const node = block('note',{title:time+'   /   '+place,body:'<p><strong>'+title+'</strong></p><p>'+body+'</p>'});
    node.design = {base:{background:i===2?'#e1e8da':'surface',padding:'18px',radius:'8px'}};
    return node;
  });
  const head = block('heading',{title:'Soundings',level:'3'});
  head.bindings = {title:{id:cover.id,key:'title',transform:'uppercase',prefix:'01    /    ',suffix:'    ·    SOUNDINGS'}};
  const end = block('quote',{
    text:'<p>When I step ashore, the river has changed its mind.</p>',attribution:'Ferry log',
  });
  end.bindings = {attribution:{id:cover.id,key:'title',transform:'mirror',prefix:'Ferry log   /   ',suffix:'    ·    18:27'}};
  const page = project.pages[0];
  page.description = 'A dusk crossing in five observations. An illustrated notebook in words.';
  page.sections = [
    entry('Crossing · 横渡',cover,head,track,end),
    entry('After dark · 入夜',block('heading',{title:'The return ticket',description:'<p>In the morning I find the other half in my coat. There is no time printed on it, just a purple stamp where the water once was.</p>'})),
    entry('Field method · 记录法',block('note',{title:'For the next crossing',body:'<p>Choose a seat facing the wake. Mark each change of sound before looking at the clock. Leave the final line for the opposite shore.</p>'})),
  ];
  return project;
}
