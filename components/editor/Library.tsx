'use client';

import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import type { Page, SiteProject } from '@/lib/project/schema';
import { parents, walk, accepts } from '@/lib/project/tree';
import { fragmentFile, readFragment } from '@/lib/project/fragments';
import { downloadText } from '@/lib/project/project-io';
import type { ApplyEdit } from './DesignTools';

export default function Library({
  project,
  page,
  selected,
  apply,
  close,
}: {
  project: SiteProject;
  page: Page;
  selected: string[];
  apply: ApplyEdit;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, search] = useState('');
  const [category, setCategory] = useState('');
  const [name, rename] = useState('');
  const [error, fail] = useState('');
  const [id, select] = useState('');
  const targets = useMemo(() => parents(page), [page]);
  const selection = new Set(selected);
  const siblings = targets.find((p) => p.items.some((n) => selection.has(n.id)));
  const roots = siblings?.items.filter((n) => selection.has(n.id)) ?? [];
  const [parent, choose] = useState(siblings?.id ?? targets[0]?.id);
  const dest = targets.find((p) => p.id === parent);
  const list = project.sharedComponents ?? [];
  const filtered = list.filter((item) =>
    (item.name + ' ' + (item.category ?? '') + ' ' + item.root.type)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const entry = filtered.find((d) => d.id === id) ?? filtered[0];
  const canInsert = entry && dest && dest.items.length < dest.limit && accepts(dest, entry.root.type);
  const position = { parent, index: dest?.items.length ?? 0 };
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => {
      node.close();
      document.querySelector<HTMLElement>('[data-testid=project-menu]')?.focus();
    };
  }, []);
  function run(command: Parameters<ApplyEdit>[0]) {
    if (apply(command)) {
      fail('');
      return true;
    }
    fail('Cannot apply this change. Check references, nesting and capacity.');
    return false;
  }
  const currentRun = useRef(run);
  useLayoutEffect(() => { currentRun.current = run; });
  async function load(file: File) {
    try {
      if (file.size > 4 * 1024 * 1024) throw Error('Fragment exceeds 4 MiB.');
      const value = readFragment(await file.text());
      if (!dialog.current?.open) return;
      if (currentRun.current({ op: 'storeFragment', name: value.name, category: value.category, roots: [value.root] }))
        search(value.name);
    } catch {
      fail(
        'Cannot import this fragment. Use an independent fragment v1 up to 4 MiB with no project references.',
      );
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Fragment library"
      onCancel={close}
      className="ed-dialog m-auto max-h-[92dvh] w-[min(640px,95vw)] overflow-auto p-5 text-sm"
    >
      <header className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-2xl">Fragment library</h2>
        <button className="ed-btn" aria-label="Close library" onClick={close}>
          ×
        </button>
      </header>
      {selected.length > 0 && (
        <form
          className="mb-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (roots.length !== selected.length) return fail('Choose blocks from one parent.');
            if (run({ op: 'storeFragment', name, category, roots })) {
              search(name);
              rename('');
              setCategory('');
              select('');
            }
          }}
        >
          <input
            className="ed-input min-w-0 flex-1"
            required
            maxLength={100}
            aria-label="Fragment name"
            placeholder="Fragment name"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <input
            className="ed-input w-32"
            maxLength={48}
            aria-label="Fragment category"
            placeholder="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <button className="ed-btn-primary" disabled={!name.trim()}>
            Save selection ({selected.length})
          </button>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="ed-input min-w-0 flex-1"
          type="search"
          aria-label="Search fragments"
          placeholder="Search by name, type or category"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="ed-btn"
          onClick={() => dialog.current?.querySelector<HTMLInputElement>('input[type=file]')?.click()}
        >
          Import fragment
        </button>
        <input
          type="file"
          hidden
          accept=".json"
          data-testid="fragment-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void load(file);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {!entry ? (
        <p className="py-6 text-muted">
          {list.length
            ? 'No matches.'
            : 'Select a block or several siblings, then open Fragment library to save them.'}
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-[2fr_3fr]">
          <div className="max-h-52 overflow-y-auto">
            {filtered.map((item) => (
              <button
                key={item.id}
                className="ed-popover-item break-words"
                aria-pressed={item.id === entry.id}
                onClick={() => select(item.id)}
              >
                <strong>{item.name}</strong>
                <span className="block text-xs text-muted">{item.category || item.root.type}</span>
              </button>
            ))}
          </div>
          <div className="min-w-0 space-y-3">
            <h3 className="break-words font-semibold">{entry.name}</h3>
            <ul aria-label="Fragment preview" className="max-h-36 overflow-auto border-l border-line text-xs">
              {[...walk([entry.root])].map(({ node, depth }) => (
                <li className="truncate py-1" key={node.id} style={{ paddingLeft: (depth + 1) * 10 }}>
                  {node.label || node.type} ·{' '}
                  {String(
                    node.props.title?.value ??
                      node.props.text?.value ??
                      node.props.body?.value ??
                      node.props.alt?.value ??
                      '',
                  )
                    .replace(/<[^>]*>/g, ' ')
                    .slice(0, 140)}
                </li>
              ))}
            </ul>
            <select
              className="ed-input w-full"
              aria-label="Fragment destination"
              value={parent}
              onChange={(e) => choose(e.target.value)}
            >
              {targets.map((t) => (
                <option
                  key={t.id}
                  value={t.id}
                  disabled={t.items.length >= t.limit || !accepts(t, entry.root.type)}
                >
                  {t.label}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button
                className="ed-btn-primary"
                disabled={!canInsert}
                onClick={() => run({ op: 'paste', roots: [entry.root], ...position }) && close()}
              >
                Insert copy
              </button>
              <button
                className="ed-btn"
                disabled={!canInsert}
                onClick={() => run({ op: 'instance', definition: entry.id, ...position }) && close()}
              >
                Insert linked
              </button>
            </div>
            <p className="text-xs text-muted">
              Linked copies follow shared edits. Override fields or detach in Properties.
            </p>
            <div className="flex flex-wrap gap-1">
              <button
                className="ed-btn"
                onClick={() => {
                  const name = window.prompt('Name', entry.name)?.trim();
                  if (!name) return;
                  const category = window.prompt('Category', entry.category ?? '');
                  if (category !== null && run({ op: 'labelFragment', definition: entry.id, name, category }))
                    search(name);
                }}
              >
                Rename or classify
              </button>
              <button
                className="ed-btn"
                onClick={() => {
                  const name = entry.name.slice(0, 94) + ' copy';
                  if (run({ op: 'storeFragment', name, category: entry.category ?? '', roots: [entry.root] }))
                    search(name);
                }}
              >
                Duplicate
              </button>
              <button
                className="ed-btn"
                onClick={() => {
                  try {
                    downloadText(fragmentFile(entry), 'fragment.json');
                  } catch (e) {
                    fail(String(e));
                  }
                }}
              >
                Export fragment
              </button>
              <button
                className="ed-btn text-danger"
                onClick={() => {
                  if (window.confirm('Delete the source and detach all linked copies?'))
                    run({ op: 'forget', definition: entry.id });
                }}
              >
                Delete source
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
