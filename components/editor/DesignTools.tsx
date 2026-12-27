import { useState } from 'react';
import type { Component, Page, Section, SiteProject } from '@/lib/project/schema';
import type { EditCommand } from '@/lib/project/commands';
import { canMove, locate, parents, walk } from '@/lib/project/tree';
import { isRhythm, rhythms, rowSpans } from '@/lib/project/rhythm';
import {
  breakpoints,
  cascade,
  choices,
  combineDesign,
  keys,
  parseDeclarations,
  validStyle,
  type Breakpoint,
  type StyleKey,
} from '@/lib/project/design';

export type ApplyEdit = (command: EditCommand) => boolean;
let styleClipboard: string | undefined;
const groups: [string, StyleKey[]][] = [
  ['Flow & alignment', ['display', 'direction', 'wrap', 'columns', 'trackMin', 'rows', 'align', 'justify', 'gap']],
  [
    'Size & spacing',
    ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight', 'padding', 'margin', 'overflow'],
  ],
  [
    'Type & colour',
    ['font', 'fontSize', 'weight', 'lineHeight', 'letterSpacing', 'textAlign', 'color', 'background'],
  ],
  ['Edges & depth', ['borderStyle', 'borderColor', 'borderWidth', 'radius', 'shadow']],
];
const label = (key: string) =>
  key === 'trackMin' ? 'Min column' :
  key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase());
const hint = (key: StyleKey) =>
  key === 'trackMin' ? '220px' :
  ['color', 'background', 'borderColor'].includes(key)
    ? '#335544'
    : key === 'lineHeight'
      ? '1.5'
      : ['rows', 'columns'].includes(key)
        ? '1–12'
        : key === 'width'
          ? '80%'
          : '16px';

export function DesignTools({
  target,
  ids,
  apply,
  at,
  setAt,
  project,
}: {
  target: Component | Section;
  ids: string[];
  apply: ApplyEdit;
  at: Breakpoint;
  setAt: (bp: Breakpoint) => void;
  project: SiteProject;
}) {
  const [error, setError] = useState('');
  const [css, setCss] = useState('');
  const [copied, setCopied] = useState<string | undefined>(() => styleClipboard);
  const shared = project.sharedComponents?.find((d) => d.id === target.sharedId);
  const own = target.design?.[at] ?? {};
  const current = cascade(combineDesign(shared?.root.design, target.design), at);
  const canArrange = ids.length === 1 && (target.type === 'container' || Array.isArray(target.components));
  const rhythm = current.display === 'grid' && isRhythm(current.columns) ? current.columns : null;
  const change = (key: StyleKey, value: string) => {
    if (value && !validStyle(key, value)) {
      setError(key === 'trackMin' ? 'Use 120px to 640px, in whole pixels.' : 'Invalid ' + key + '. Try ' + hint(key) + '.');
      return false;
    }
    setError('');
    return apply({ op: 'design', at, ids, patch: { [key]: value || null } });
  };
  return (
    <div className="space-y-2 text-xs">
      <div className="ed-label">
        Styles · {ids.length > 1 ? ids.length + ' selected' : target.label || target.type}
      </div>
      <div className="flex gap-1" role="group" aria-label="Style breakpoint">
        {breakpoints.map((bp) => (
          <button
            key={bp}
            className="ed-btn flex-1 capitalize"
            onClick={() => setAt(bp)}
            aria-pressed={at === bp}
          >
            {bp}
          </button>
        ))}
      </div>
      <p className="text-muted">
        {at === 'base'
          ? 'All widths · desktop defaults'
          : at === 'tablet'
            ? 'Up to 960 px · inherits base'
            : 'Up to 540 px · inherits tablet'}
        . Preview size is independent.
      </p>
      {canArrange && (
        <div role="group" aria-label="Adaptive rows">
          <span className="ed-label">Adaptive rows</span>
          <div className="grid grid-cols-3 gap-1">
            {rhythms.map((columns) => (
              <button
                key={columns}
                className="ed-btn h-14 flex-col px-1 capitalize"
                aria-pressed={columns === rhythm}
                onClick={() => {
                  setError('');
                  apply({ op: 'design', ids, at, patch: { display: 'grid', columns } });
                }}
              >
                <span className="grid w-12 grid-cols-12 gap-px" aria-hidden="true">
                  {rowSpans(6, 4, columns).flat().map((span, i) => (
                    <span key={i} style={{ gridColumn: 'span ' + span }} className="h-1.5 rounded-sm bg-current opacity-60" />
                  ))}
                </span>
                {label(columns)}
              </button>
            ))}
          </div>
          {rhythm && (
            <p className="mt-1 text-muted">
              {rhythm === 'lead' ? 'Give the first block more room.'
                : rhythm === 'alternate' ? 'Alternate wide blocks between row edges.'
                : 'Share each row evenly.'}
              {' '}Rows fit the available width. Set Columns to a number to return to a fixed grid.
            </p>
          )}
        </div>
      )}
      {groups.map(([title, fields], i) => (
        <details key={title} open={i === 0} className="border-t border-line py-1">
          <summary className="cursor-pointer py-2 font-medium">{title}</summary>
          {fields
            .filter((k) => {
              const display = current.display;
              if (k === 'wrap' || k === 'direction') return display === 'flex';
              if (k === 'columns' || k === 'rows') return display === 'grid';
              if (k === 'trackMin') return !!rhythm && canArrange;
              return true;
            })
            .map((k) => {
              const value = own[k] ?? '';
              const fallback = current[k] ?? (rhythm && k === 'gap' ? '16px' : undefined);
              const options = k === 'columns' && !canArrange ? ['auto-fit'] : choices[k];
              const select =
                options.length > 0 &&
                ![
                  'borderColor',
                  'color',
                  'background',
                  'width',
                  'height',
                  'maxWidth',
                  'maxHeight',
                  'minWidth',
                  'minHeight',
                  'columns',
                ].includes(k);
              return (
                <div key={k} className="mb-1 grid grid-cols-[1fr_1.2fr_28px] items-center gap-1">
                  <span>
                    {label(k)}
                    <small className="block text-muted">
                      {value ? (at === 'base' ? 'Base' : 'Override') : fallback ? 'Inherited' : 'Default'}
                    </small>
                  </span>
                  {select ? (
                    <select
                      className="ed-input min-w-0"
                      aria-label={label(k)}
                      value={value}
                      onChange={(e) => change(k, e.target.value)}
                    >
                      <option value="">{fallback && !value ? fallback : 'Auto'}</option>
                      {options.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="min-w-0">
                      <input
                        key={at + target.id + value}
                        className="ed-input w-full"
                        aria-label={label(k)}
                        defaultValue={value}
                        list={'rz-' + k}
                        placeholder={fallback || hint(k)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const next = e.target.value.trim();
                          if (next !== value && !change(k, next)) e.target.value = value;
                        }}
                      />
                      <datalist id={'rz-' + k}>
                        {options.map((v) => (
                          <option key={v} value={v} />
                        ))}
                      </datalist>
                    </div>
                  )}
                  <button
                    className="ed-btn px-1"
                    disabled={!value && ids.length === 1}
                    aria-label={'Reset ' + k}
                    onClick={() => change(k, '')}
                  >
                    ↺
                  </button>
                </div>
              );
            })}
        </details>
      ))}
      <details>
        <summary className="cursor-pointer py-2">Advanced declarations</summary>
        <p className="text-muted">
          Use these properties and theme names only. Examples include gap, padding, color and border-radius.
        </p>
        <textarea
          className="ed-input mt-2 w-full"
          aria-label="Style declarations"
          placeholder="gap: 1rem; color: accent"
          value={css}
          onChange={(e) => setCss(e.target.value)}
        />
        <button
          className="ed-btn"
          onClick={() => {
            try {
              const patch = parseDeclarations(css);
              if (Object.keys(patch).length && apply({ op: 'design', at, ids, patch })) {
                setError('');
                setCss('');
              }
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Apply declarations
        </button>
      </details>
      <div className="flex flex-wrap gap-1">
        <button className="ed-btn" onClick={() => setCopied((styleClipboard = JSON.stringify(own)))}>
          Copy styles
        </button>
        <button
          className="ed-btn"
          disabled={!copied}
          onClick={() => apply({ op: 'design', at, ids, patch: JSON.parse(copied!) })}
        >
          Paste styles
        </button>
        <button
          className="ed-btn"
          onClick={() =>
            apply({ op: 'design', at, ids, patch: Object.fromEntries(keys.map((k) => [k, null])) })
          }
        >
          Reset {at}
        </button>
      </div>
      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function SharedTools({
  node,
  project,
  apply,
}: {
  node: Component;
  project: SiteProject;
  apply: ApplyEdit;
}) {
  const entry = project.sharedComponents?.find((d) => d.id === node.sharedId);
  const id = node.id;
  if (!entry)
    return (
      <button
        className="ed-btn"
        onClick={() => {
          const name = window.prompt('Name this shared component', node.label || node.type);
          if (name) apply({ op: 'define', id, name });
        }}
      >
        Save as shared
      </button>
    );
  return (
    <div className="space-y-2 border-b border-line pb-2 text-xs">
      <strong>Shared · {entry.name}</strong>
      <p>
        Edits here override this instance. Shared fields below affect every linked copy without an override.
      </p>
      <details>
        <summary className="cursor-pointer py-1">Edit shared fields</summary>
        {Array.from(walk([entry.root])).map(({ node: child }) =>
          Object.values(child.props)
            .filter((prop) => ['text', 'link', 'rich-text'].includes(prop.type))
            .map((prop) => (
              <label key={child.id + prop.key} className="block py-1">
                {child.label || child.type} · {prop.label || prop.key}
                <textarea
                  className="ed-input w-full"
                  key={String(prop.value)}
                  defaultValue={String(prop.value)}
                  onBlur={(e) => {
                    if (e.target.value !== prop.value)
                      apply({
                        op: 'editDefinition',
                        definition: entry.id,
                        node: child.id,
                        key: prop.key,
                        value: e.target.value,
                      });
                  }}
                />
              </label>
            )),
        )}
      </details>
      <div className="flex flex-wrap">
        <button className="ed-btn" onClick={() => { if (window.confirm('Update this source and all linked copies? Local overrides on other copies are kept.')) apply({ op: 'sync', id }); }}>
          Update all
        </button>
        <button className="ed-btn" onClick={() => apply({ op: 'resetInstance', id })}>
          Clear overrides
        </button>
        <button className="ed-btn" onClick={() => apply({ op: 'detach', id })}>
          Detach
        </button>
        <button
          className="ed-btn text-danger"
          onClick={() => {
            if (window.confirm('Remove this definition and detach every copy?'))
              apply({ op: 'forget', definition: entry.id });
          }}
        >
          Remove definition
        </button>
      </div>
    </div>
  );
}

export function MovePanel({
  page,
  project,
  id,
  apply,
  close,
}: {
  page: Page;
  project: SiteProject;
  id: string;
  apply: ApplyEdit;
  close: () => void;
}) {
  const src = locate(page, id);
  const [parent, choose] = useState(src?.id);
  const [index, position] = useState(src?.index ?? 0);
  const dests = parents(page);
  const dest = dests.find((p) => p.id === parent);
  if (!src || !dest) return null;
  return (
    <div
      role="dialog"
      aria-label="Move component"
      className="ed-popover absolute left-1/2 top-4 z-40 w-[min(360px,96vw)] -translate-x-1/2 space-y-3 p-4"
    >
      <label className="ed-label">
        Move into
        <select
          className="ed-input w-full"
          autoFocus
          value={parent}
          onChange={(e) => {
            choose(e.target.value);
            position(dests.find((p) => p.id === e.target.value)!.items.length);
          }}
        >
          {dests.map((p) => (
            <option key={p.id} value={p.id} disabled={!canMove(project, src, p)}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="ed-label">
        Position
        <select className="ed-input w-full" value={index} onChange={(e) => position(Number(e.target.value))}>
          {dest.items.map((n, i) => (
            <option key={n.id} value={i}>
              Before {i + 1}. {n.label || n.type}
            </option>
          ))}
          <option value={dest.items.length}>At end</option>
        </select>
      </label>
      <div className="flex justify-end gap-2">
        <button className="ed-btn" onClick={close}>
          Cancel
        </button>
        <button
          className="ed-btn-primary"
          disabled={dest.id === src.id && [src.index, src.index + 1].includes(index)}
          onClick={() => {
            if (apply({ op: 'move', id, parent: dest.id, index })) close();
          }}
        >
          Move
        </button>
      </div>
    </div>
  );
}
