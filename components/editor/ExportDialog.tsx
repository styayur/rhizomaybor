'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { SiteProject } from '@/lib/project/schema';
import type { ArchiveFormat, ArchiveMode, ExportStage } from '@/lib/project/export';
import { exportProjectArchive } from '@/lib/project/export';
import { sanitizeBrowserHtml } from '@/lib/project/html-browser';
import { validateProject } from '@/lib/project/validation';
import { downloadBytes } from '@/lib/project/project-io';
import { chooseDesktopDirectory, isDesktopRuntime, resolveDesktopRoot, saveDesktopArchive } from '@/lib/desktop';
import { cn } from '@/lib/utils';

const MIME: Record<ArchiveFormat, string> = { '7z': 'application/x-7z-compressed', zip: 'application/zip' };
const STAGE_LABEL: Record<ExportStage, string> = { checking: 'Checking content', packing: 'Packing files', writing: 'Writing archive' };

class ExportCancelled extends Error {}

type Status = { tone: 'idle' | 'busy' | 'done' | 'error'; text: string } | null;

export function ExportDialog({ project, desktopRoot, onRememberRoot, onClose, onExported }: { project: SiteProject; desktopRoot: string | null; onRememberRoot: (root: string) => void; onClose: () => void; onExported: (message: string) => void }) {
  const [busy, setBusy] = useState<{ mode: ArchiveMode; format: ArchiveFormat } | null>(null);
  const [stage, setStage] = useState<ExportStage>('checking');
  const [fileCount, setFileCount] = useState(0);
  const [status, setStatus] = useState<Status>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(false);
  const websiteValidation = useMemo(() => validateProject(project, { forExport: 'website' }), [project]);
  const projectValidation = useMemo(() => validateProject(project, { forExport: 'project' }), [project]);

  useEffect(() => {
    const restoreTo = document.activeElement;
    panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (busy) { cancelRef.current = true; return; }
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], summary, input:not([disabled])'))
        .filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (restoreTo instanceof HTMLElement) restoreTo.focus();
    };
  }, [busy, onClose]);

  const run = async (mode: ArchiveMode, format: ArchiveFormat) => {
    if (busy) return;
    const validation = mode === 'website' ? websiteValidation : projectValidation;
    if (!validation.valid) {
      setStatus({ tone: 'error', text: validation.errors.map((entry) => `${entry.path}: ${entry.message}`).join('\n') });
      return;
    }
    cancelRef.current = false;
    setBusy({ mode, format });
    setStage('checking');
    setFileCount(0);
    setStatus({ tone: 'busy', text: 'Checking content…' });
    try {
      const result = await exportProjectArchive(project, mode, sanitizeBrowserHtml, format, async (next, detail) => {
        if (cancelRef.current) throw new ExportCancelled();
        setStage(next);
        setFileCount(detail.files);
        setStatus({ tone: 'busy', text: detail.files ? `${STAGE_LABEL[next]} (${detail.files} files)…` : `${STAGE_LABEL[next]}…` });
      });
      if (cancelRef.current) throw new ExportCancelled();
      if (isDesktopRuntime()) {
        const root = await resolveDesktopRoot(desktopRoot, chooseDesktopDirectory);
        if (!root) { setStatus({ tone: 'idle', text: 'No folder chosen — nothing was written.' }); return; }
        if (root !== desktopRoot) onRememberRoot(root);
        const saved = await saveDesktopArchive(root, result.filename, result.bytes);
        setStatus({ tone: 'done', text: `Saved ${result.filename} to ${saved}` });
      } else {
        downloadBytes(result.bytes, result.filename, MIME[format]);
        setStatus({ tone: 'done', text: `Downloaded ${result.filename} (${(result.bytes.byteLength / 1024).toFixed(1)} KiB)` });
      }
      onExported(`Exported ${mode} archive: ${result.filename}`);
    } catch (caught) {
      if (caught instanceof ExportCancelled) setStatus({ tone: 'idle', text: 'Export cancelled. Nothing was downloaded.' });
      else setStatus({ tone: 'error', text: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      cancelRef.current = false;
      setBusy(null);
    }
  };

  const actionClass = 'ed-btn-primary w-full min-w-0 py-2.5 disabled:cursor-not-allowed';

  return (
    <div
      className="ed-backdrop fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <div ref={panelRef} className="ed-dialog ed-enter my-auto w-full max-w-2xl">
        <header className="flex items-start gap-3 px-6 pt-5">
          <div className="min-w-0">
            <h2 id="export-dialog-title" className="font-display text-2xl text-ink">Export</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">Save your work, or publish a standalone website.</p>
          </div>
          <button type="button" data-autofocus onClick={onClose} disabled={Boolean(busy)} aria-label="Close export dialog" className="ed-btn ml-auto shrink-0 disabled:opacity-45">Close</button>
        </header>

        <div className="mt-4 grid gap-y-5 border-t border-line/60 px-6 pt-4 sm:grid-cols-2 sm:gap-y-0 sm:divide-x sm:divide-line/60">
          <section className="min-w-0 sm:pr-6">
            <h3 className="font-display text-lg text-ink">Save Project</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">Full editable archive. Pick this to continue later or to back up everything.</p>
            <p className="mt-2.5 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-ink">Keeps drafts and private notes. Do not publish this file.</p>
            <button
              type="button"
              data-testid="export-project-7z"
              disabled={Boolean(busy)}
              onClick={() => void run('project', '7z')}
              className="ed-btn mt-3.5 w-full justify-center border border-line/70 py-2 text-sm disabled:cursor-not-allowed"
            >
              {busy?.mode === 'project' ? `${STAGE_LABEL[stage]}…` : 'Save project (.7z)'}
            </button>
            {projectValidation.errors.length > 0 && <p className="mt-2 text-[11px] leading-relaxed text-danger">{projectValidation.errors.length} blocking issue(s)</p>}
          </section>

          <section className="min-w-0 sm:pl-6">
            <h3 className="font-display text-lg text-ink">Publish Website</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">Deployable static site. Opens on any host, or directly on GitHub Pages.</p>
            <p className="mt-2.5 rounded-md bg-emerald-600/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-ink">Draft and private notes are excluded. Scripts in content are sanitized.</p>
            <button
              type="button"
              data-testid="export-website-zip"
              disabled={Boolean(busy)}
              onClick={() => void run('website', 'zip')}
              className={cn(actionClass, 'mt-3.5')}
            >
              {busy?.mode === 'website' && busy.format === 'zip' ? `${STAGE_LABEL[stage]}…` : 'Publish website (.zip)'}
            </button>
            <button
              type="button"
              data-testid="export-website-7z"
              disabled={Boolean(busy)}
              onClick={() => void run('website', '7z')}
              className="ed-btn mt-1.5 w-full justify-center py-1.5 text-[12px] disabled:cursor-not-allowed"
            >
              {busy?.mode === 'website' && busy.format === '7z' ? `${STAGE_LABEL[stage]}…` : 'Same site as .7z'}
            </button>
            {websiteValidation.errors.length > 0 && <p className="mt-2 text-[11px] leading-relaxed text-danger">{websiteValidation.errors.length} blocking issue(s)</p>}
          </section>
        </div>

        <div className="mt-4 px-6 pb-5" aria-live="polite" aria-atomic="true">
          {busy && (
            <div className="mb-3 flex items-center gap-3">
              <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-accent-soft" role="presentation">
                <div className="h-full w-2/5 animate-pulse rounded-full bg-accent/70" />
              </div>
              <button type="button" data-testid="export-cancel" onClick={() => { cancelRef.current = true; }} className="ed-btn shrink-0">Cancel</button>
            </div>
          )}
          {status && (
            <div
              {...(status.tone === 'error' ? { role: 'alert' } : {})}
              className={cn(
                'max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-[12px] leading-relaxed',
                status.tone === 'error' ? 'bg-danger/10 text-danger' : status.tone === 'done' ? 'bg-accent-soft/70 text-ink' : 'bg-code text-muted',
              )}
            >
              {status.text}
            </div>
          )}
        </div>

        <details className="border-t border-line/60 px-6 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[12px] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-line font-display text-[10px]">i</span>
            Technical details
          </summary>
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            Both containers are produced by the bundled 7-Zip WASM build from one shared file plan, so the website ZIP and the
            website 7z carry identical pages, the same <span className="font-mono">export-manifest.json</span> inventory and the same
            publication filter. Project archives stay 7z for round-trip editing. Manifest v1.0.0 · schema {project.schemaVersion}.
            Website archives can be extracted with any standard tool.
          </p>
        </details>
      </div>
    </div>
  );
}
