import { useState } from 'react';
import type { Binding, Component, Section } from '@/lib/project/schema';
import { projectSection, textPorts } from '@/lib/project/expression';
import { walk } from '@/lib/project/tree';
import type { ApplyEdit } from './DesignTools';

type Props = {
  node: Component;
  section: Section;
  apply: ApplyEdit;
  follow: (id:string, key:string) => void;
};

export function Connections({node,section,apply,follow}:Props) {
  const ports = textPorts(node);
  const [editing, edit] = useState<string>();
  if (!ports.length) return null;
  const projected = projectSection(section);
  const outputs = Array.from(walk(projected.components)).flatMap(({node:n}) =>
    textPorts(n).map(p => ({
      id:n.id, key:p.key, label:n.label || n.type, name:p.label, value:String(n.props[p.key].value),
    })));
  return <div className="space-y-2 text-xs">
    {ports.map(({key,label}) => {
      const link = node.bindings?.[key];
      const alternatives = outputs.filter(port => port.id !== node.id || port.key !== key);
      const source = alternatives.find(port => port.id === link?.id && port.key === link.key);
      if (!alternatives.length) return null;
      return <div key={key} className="space-y-1">
        {link && source && <div className="rounded-lg bg-accent-soft/50 p-2">
          <span className="ed-label">{label}</span>
          <p className="break-words text-sm">{outputs.find(p => p.id === node.id && p.key === key)?.value}</p>
          <button className="mt-1 text-left text-accent" onClick={() => follow(link.id,link.key)}>
            ↖ {source.label} · {source.value.slice(0,48)}
          </button>
        </div>}
        <button className="ed-btn text-accent" aria-expanded={editing===key}
          onClick={() => edit(editing===key ? undefined : key)}>
          {link ? 'Edit connection' : 'Connect ' + label.toLowerCase()}
        </button>
        {link && <button className="ed-btn" onClick={() => {
          if (apply({op:'bind',id:node.id,key,source:null})) edit(undefined);
        }}>Unlink</button>}
        {editing===key && <form className="space-y-2 rounded-lg border border-line p-2" onSubmit={e=>{
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const [id,src] = String(data.get('port')).split('.');
          if (apply({op:'bind',id:node.id,key,source:{
            id,key:src,transform:data.get('transform') as Binding['transform'],
            prefix:String(data.get('prefix')),suffix:String(data.get('suffix')),
          }})) edit(undefined);
        }}>
          <label className="block">Follow a field in this section
            <select className="ed-input" name="port" defaultValue={link && link.id+'.'+link.key}>
              {alternatives.map((p,i) => <option key={p.id+'.'+p.key} value={p.id+'.'+p.key}>
                {i+1} · {p.label} / {p.name} · {p.value.slice(0,48)}
              </option>)}
            </select>
          </label>
          <select className="ed-input" aria-label="Transformation" name="transform" defaultValue={link?.transform}>
            <option value="mirror">Same text</option>
            <option value="uppercase">Uppercase</option>
            <option value="count">Character count</option>
          </select>
          <div className="flex gap-1">
            <input name="prefix" maxLength={80} className="ed-input min-w-0" aria-label="Prefix" placeholder="Before" defaultValue={link?.prefix} />
            <input name="suffix" maxLength={80} className="ed-input min-w-0" aria-label="Suffix" placeholder="After" defaultValue={link?.suffix} />
          </div>
          <button type="submit" className="ed-btn-primary">Apply connection</button>
        </form>}
      </div>;
    })}
  </div>;
}
