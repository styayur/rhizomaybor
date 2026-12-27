'use client';

import { useSyncExternalStore } from 'react';
import { EditorShell } from './EditorShell';

// Keep the shell in the editor route's initial chunks so the browser can fetch
// them in parallel. Browser-only rendering still waits for hydration.
const subscribe = () => () => {};
const client = () => true;
const server = () => false;

export function EditorClient() {
  const hydrated = useSyncExternalStore(subscribe, client, server);
  if (hydrated) return <EditorShell />;
  return (
    <div className="editor-scope grid h-dvh place-items-center bg-bg text-center text-ink">
      <div>
        <p className="font-display text-2xl">Opening Rhizomaybor…</p>
        <p className="mt-1.5 text-[13px] text-muted">Loading the visual editor</p>
      </div>
    </div>
  );
}
