import { preload } from 'react-dom';
import type { Metadata } from 'next';
import { EditorClient } from '@/components/editor/EditorClient';

export const metadata: Metadata = {
  title: 'Visual editor',
  description: 'Edit a Rhizomaybor project visually, then export a portable website.',
  robots: { index: false, follow: false },
};

export default function EditorPage() {
  // Resolve the same local font assets as the CSS, before the hydrated toolbar
  // first requests semibold text and changes the line metrics.
  const regular = new URL('@fontsource/inter/files/inter-latin-400-normal.woff2', import.meta.url);
  const semibold = new URL('@fontsource/inter/files/inter-latin-600-normal.woff2', import.meta.url);
  for (const font of [regular, semibold]) {
    preload(font.pathname, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  return <EditorClient />;
}
