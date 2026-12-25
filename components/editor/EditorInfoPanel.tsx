'use client';

import { useEffect, useRef } from 'react';
import pkg from '@/package.json';
import type { SiteProject } from '@/lib/project/schema';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line/60 px-4 pb-3.5 pt-3 first:border-t-0">
      <h3 className="mb-1 text-[12px] font-semibold text-ink">{title}</h3>
      <div className="space-y-1 text-[12px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export function EditorInfoPanel({ project, onClose }: { project: SiteProject; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="About this editor"
      className="ed-popover ed-enter absolute right-3 top-12 z-[85] max-h-[calc(100dvh-64px)] w-[min(380px,calc(100vw-24px))] overflow-auto overscroll-contain"
    >
      <Section title={`Rhizomaybor v${pkg.version}`}>
        <p>
          Project format: schema {project.schemaVersion}, manifest v1.0.0. Your work is a portable
          <span className="font-mono text-[11px]"> .rhizomaybor </span>
          project — pages, content documents, assets and theme live in one file plan.
        </p>
      </Section>
      <Section title="Saving and recovery">
        <p>
          Edits are kept in this browser automatically; after an interrupted session the editor offers to
          restore them. Save writes the project file itself — to your selected folder in the desktop app, or
          as a JSON download in the browser.
        </p>
      </Section>
      <Section title="Export formats">
        <p>
          Save Project (.7z) round-trips everything, including drafts and private notes. Publish Website
          (ZIP or 7z) carries only Published records, built from the same file plan with content scripts
          sanitized. Both containers come from the bundled 7-Zip WASM build.
        </p>
      </Section>
      <Section title="Shortcuts">
        <p>Ctrl+Z undo · Ctrl+Shift+Z or Ctrl+Y redo · Ctrl+S save</p>
        <p>[ toggle navigation · ] toggle inspector · Esc close panels</p>
      </Section>
      <Section title="Good to know">
        <p>
          The preview shows draft and private records while you edit; the website export publishes only
          “Published” ones. Custom HTML structures are preserved and safest to change in source mode.
        </p>
        <div className="ed-links flex flex-wrap gap-x-4 pt-1">
          <a className="text-accent underline-offset-4 hover:underline" href="https://github.com/styayur/rhizomaybor" target="_blank" rel="noreferrer">Project home</a>
          <a className="text-accent underline-offset-4 hover:underline" href="https://github.com/styayur/rhizomaybor/blob/main/docs/user-guide.md" target="_blank" rel="noreferrer">User guide</a>
          <a className="text-accent underline-offset-4 hover:underline" href="https://github.com/styayur/rhizomaybor/issues" target="_blank" rel="noreferrer">Report an issue</a>
        </div>
      </Section>
    </div>
  );
}
