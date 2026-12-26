import { useRef } from 'react';
import { hitTest } from './inline';
import type { EditorSelection } from '@/lib/project/editor-types';
import type { Point } from './PreviewFrame';

// Some engines also suppress parent-owned listeners on a scriptless document.
// Keep the sandbox intact and use the preview only for layout and hit testing.
export function acceptsParentListeners(doc: Document) {
  let called = false;
  const probe = () => {
    called = true;
  };
  doc.addEventListener('rz-listener-probe', probe);
  doc.dispatchEvent(new Event('rz-listener-probe'));
  doc.removeEventListener('rz-listener-probe', probe);
  return called;
}

export function FrameSurface({
  doc,
  pageId,
  select,
  context,
  activate,
  scroll,
}: {
  doc: Document;
  pageId: string;
  select: (target: EditorSelection, shift: boolean) => void;
  context: (target: EditorSelection, point: Point) => void;
  activate: (target: EditorSelection) => void;
  scroll: () => void;
}) {
  const touch = useRef<{ x: number; y: number; timer: number; held: boolean } | null>(null);
  function at(x: number, y: number) {
    const box = doc.defaultView!.frameElement!.getBoundingClientRect();
    const node = doc.elementFromPoint(x - box.left, y - box.top) ?? doc.body;
    return hitTest(node as HTMLElement, pageId);
  }
  const stop = () => {
    if (touch.current) clearTimeout(touch.current.timer);
  };
  return (
    <div
      className="absolute inset-0 touch-none"
      role="region"
      tabIndex={0}
      aria-label="Website canvas"
      onWheel={(e) => {
        doc.defaultView?.scrollBy(e.deltaX, e.deltaY);
        scroll();
      }}
      onKeyDown={(e) => {
        const delta = { PageDown: 500, PageUp: -500, ArrowUp: -60, ArrowDown: 60 }[e.key];
        if (delta) {
          e.preventDefault();
          doc.defaultView?.scrollBy(0, delta);
          scroll();
        }
      }}
      onPointerDown={(e) => {
        stop();
        touch.current = null;
        if (e.pointerType !== 'touch') return;
        const { clientX: x, clientY: y } = e;
        touch.current = {
          x,
          y,
          held: false,
          timer: window.setTimeout(() => {
            if (touch.current) {
              touch.current.held = true;
              context(at(x, y), { x, y });
            }
          }, 520),
        };
      }}
      onPointerMove={(e) => {
        const start = touch.current;
        if (!start || e.pointerType !== 'touch' || !e.buttons) return;
        if (Math.abs(e.clientY - start.y) > 3) {
          stop();
          start.held = true;
        }
        doc.defaultView?.scrollBy(0, start.y - e.clientY);
        start.y = e.clientY;
        scroll();
      }}
      onPointerCancel={stop}
      onPointerUp={stop}
      onClick={(e) => {
        if (touch.current?.held) return;
        const hit = at(e.clientX, e.clientY);
        select(hit, e.shiftKey);
      }}
      onDoubleClick={(e) => activate(at(e.clientX, e.clientY))}
      onContextMenu={(e) => {
        e.stopPropagation();
        e.preventDefault();
        context(at(e.clientX, e.clientY), { x: e.clientX, y: e.clientY });
      }}
    />
  );
}
