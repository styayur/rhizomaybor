import { useEffect, useRef } from 'react';
import type { SiteProject } from '@/lib/project/schema';
import { templates, fromTemplate } from '@/lib/project/templates';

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
        Each starts a local project with two pages and fictional published examples.
      </p>
    </dialog>
  );
}
