'use client';

import { useEffect, useRef, useState } from 'react';
import pkg from '@/package.json';
import type { SiteProject } from '@/lib/project/schema';
import { COMPONENT_REGISTRY } from '@/lib/project/registry';
import { validateProject } from '@/lib/project/validation';

const repo = 'https://github.com/styayur/rhizomaybor';

export function EditorInfoPanel({ project, onClose, singleKeys, onSingleKeys }: { project: SiteProject; onClose: () => void; singleKeys: boolean; onSingleKeys: (value: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, search] = useState('');
  const [category, choose] = useState('');
  const report = validateProject(project);
  const sections = [
    ['Quick start', 'Double-click the main title to write. Click outside to finish. Use Properties to save a shared component. Use ＋ to insert a block or linked instance, Preview to review and Export to save a project or publish a website.'],
    ['Canvas controls', 'Select a block, then use •••, right-click or touch and hold. Double-click supported HTML to write and select words to format them. Paste inserts plain text. Use Edit source for preserved HTML and Markdown. The sliders open properties. The moon or sun changes only editor appearance.'],
    ['Shortcuts', 'Ctrl or Cmd + S saves. Ctrl or Cmd + Z undoes. Shift + Ctrl or Cmd + Z and Ctrl or Cmd + Y redo. In a text field, use native undo. Ctrl or Cmd + B and I format rich text. Ctrl or Cmd + K links selected text. Enter finishes a title. Ctrl or Cmd + Enter finishes a paragraph.',
      '[ opens page structure. ] opens properties. / inserts. ? opens this guide. Shift + F10 opens actions. Use ↑ ↓ Home End to navigate, Enter or Space to choose, Esc to close or finish editing.'],
    ['Components', 'Open Fragment library from the project menu or a selection. Save siblings as a template. Insert a local copy or a linked instance. Use Properties to edit overrides or detach. Ctrl+C and Ctrl+V copy selected blocks within the project.', ...COMPONENT_REGISTRY.map(c => c.label + ' — ' + c.description)],
    ['Pages and layout', 'Open the current page name to search, create, duplicate or delete pages. Settings changes the title, path and publication status. New pages and sections start as drafts. Check links after changing paths.',
      'Select a section and choose Layout & style. Available components follow its layout and capacity. Drag across compatible sections or containers. Alt+M opens Move to. Shift-click siblings, then Ctrl or Cmd + G to group. Add Shift to ungroup. Drag the width handle or use its arrow keys. Layout offers Base, Tablet and Mobile overrides independent of preview width. Drag cards inside a grid. Choose Site theme to style the website.',
      'Choose New from template → Last ferry. Rename Slack water to update two captions. Select a heading and open Properties → Connect heading to follow a field in the same section. Unlink keeps its displayed text. Page map next to the page name shows connections and their sources. Under Layout, choose Adaptive rows on a container or section to reflow the last row.'],
    ['Saving and recovery', 'Open the project name for templates or to import JSON or an editable 7z archive. Save downloads JSON in the browser or writes to your chosen desktop folder. Content holds local documents and assets. Publish assets explicitly.',
      'Unsaved edits have a local IndexedDB recovery copy. After a restart choose Restore to resume or Discard to remove it. Save a file before clearing browser storage or switching projects.'],
    ['Export formats', 'Export published content as Markdown or HTML from the project menu. Import inserts one rich-text block. Save a project to retain layout and sharing.', 'Save Project creates a portable 7z with sources, drafts and private material. Keep it private. Publish Website creates a standalone ZIP or 7z containing published records only. Extract and serve its root. Preview includes non-public content. MDX components are not executed.'],
    ['Diagnostics', project.pages.length + ' pages · ' + project.contentDocuments.length + ' documents · ' + project.assets.length + ' assets',
      'Schema ' + project.schemaVersion + ' · ' + report.errors.length + ' errors · ' + report.warnings.length + ' warnings',
      ...[...report.errors, ...report.warnings].map(issue => issue.path + ' — ' + issue.message)],
    ['About', 'Rhizomaybor v' + pkg.version + ' · Synthesis · MPL-2.0', 'Repository, user guide, license and changelog'],
  ];
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const results = sections.filter(([title, ...body]) => (!category || category === title) &&
    [title, ...body].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <dialog ref={ref} className="ed-dialog m-auto w-[min(580px,96vw)] p-0" aria-label="Editor guide"
    onCancel={onClose} onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className="flex max-h-[80dvh] flex-col">
      <div className="flex items-center gap-2 px-4 pt-3">
        <h2 className="mr-auto font-display text-xl">Editor guide</h2>
        <button className="ed-btn" aria-label="Close guide" onClick={onClose}>×</button>
      </div>
      <div className="flex gap-2 p-4">
        <input autoFocus className="ed-input min-w-0" placeholder="Search guide" aria-label="Search guide" type="search" value={query}
          onChange={e => { choose(''); search(e.target.value); }} />
        <select className="ed-input min-w-0" aria-label="Guide category" value={category} onChange={e => { search(''); choose(e.target.value); }}>
          <option value="">All topics</option>{sections.map(([title]) => <option key={title}>{title}</option>)}
        </select>
      </div>
      <div key={query + category} className="space-y-4 overflow-auto overscroll-contain px-5 pb-6 text-[13px] leading-relaxed">
        {results.map(([title, ...body]) => <section key={title} className="space-y-1">
          <h3 className="font-semibold">{title}</h3>
          {body.map((line, i) => <p key={i} className="break-words text-muted">{line}</p>)}
          {title === 'Shortcuts' && <label className="flex min-h-8 items-center gap-2">
            <input type="checkbox" checked={singleKeys} onChange={e => onSingleKeys(e.target.checked)} />
            Enable single-character shortcuts ([ ] / ?)
          </label>}
          {title === 'About' && <div className="flex flex-wrap gap-4">
            {Object.entries({ Repository: '', Changelog: '/blob/main/CHANGELOG.md', License: '/blob/main/LICENSE', Guide: '/blob/main/docs/user-guide.md', Issues: '/issues' }).map(([label, path]) =>
              <a key={label} className="text-accent underline" href={repo + path} target="_blank" rel="noreferrer">{label}</a>)}
          </div>}
        </section>)}
        {!results.length && <p>No matching topics.</p>}
      </div>
    </div>
  </dialog>;
}
