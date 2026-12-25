'use client';

import dynamic from 'next/dynamic';

export const EditorClient = dynamic(
  () => import('./EditorShell').then((module) => module.EditorShell),
  {
    ssr: false,
    loading: () => (
      <div className="editor-scope grid h-dvh place-items-center bg-bg text-center text-ink">
        <div>
          <p className="font-display text-2xl">Opening Rhizomaybor…</p>
          <p className="mt-1.5 text-[13px] text-muted">Loading the visual editor</p>
        </div>
      </div>
    ),
  },
);
