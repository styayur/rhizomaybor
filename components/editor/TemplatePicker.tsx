import { useEffect, useRef } from 'react';
import type { SiteProject } from '@/lib/project/schema';
import { templates, fromTemplate } from '@/lib/project/templates';
import { blankProject } from '@/lib/project/blank';
import { generateId } from '@/lib/project/registry';
import { tidebook } from '@/lib/project/tidebook';

export function TemplatePicker({ choose, close }: { choose: (p: SiteProject) => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="template-title"
      className="ed-popover m-auto max-h-[90dvh] w-[min(680px,94vw)] overflow-auto p-5 text-ink backdrop:bg-black/30"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="template-title" className="font-display text-xl">
          New from template
        </h2>
        <button className="ed-btn" aria-label="Close templates" onClick={close}>
          ×
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button className="rounded-lg border border-line bg-accent-soft/40 p-4 text-left hover:bg-accent-soft" onClick={() => choose(tidebook())}>
          <span className="block border-l-4 border-[#ab452a] pl-2 text-xs">Connected notebook</span>
          <strong className="my-2 block font-display text-lg">Last ferry · 末班渡船</strong>
          <span className="text-xs text-muted">Rename Slack water to change two captions. Resize to reflow five observations.</span>
        </button>
        <button className="rounded-lg border border-line p-4 text-left hover:bg-accent-soft/60" onClick={() => choose(blankProject({
          id:generateId('site'),title:'Untitled site',status:'published',createdAt:new Date().toISOString(),
        }))}>
          <span className="block border-l-4 border-line pl-2 text-xs">Blank page</span>
          <strong className="my-2 block font-display text-lg">Start from scratch</strong>
          <span className="text-xs text-muted">One empty section. Use + to insert the first block.</span>
        </button>
        {templates.map(([name, title, summary, color], i) => (
          <button
            key={name}
            onClick={() => choose(fromTemplate(i))}
            className="rounded-lg border border-line p-4 text-left hover:bg-accent-soft/60"
          >
            <span className="block border-l-4 pl-2 text-xs font-medium" style={{ borderColor: color }}>
              {name}
            </span>
            <strong className="my-2 block font-display text-lg">{title}</strong>
            <span className="text-xs text-muted">{summary}</span>
          </button>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Starts a local project. Published sections are included when you export a website.
      </p>
    </dialog>
  );
}
