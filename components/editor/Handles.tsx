import { useLayoutEffect, useRef, useState } from 'react';
import type { Breakpoint } from '@/lib/project/design';
import type { ApplyEdit } from './DesignTools';
import type { ComponentTarget } from './inline';
import { selectedNode } from './inline';

type Rect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  gap: string;
  parent: number;
};
export function Handles({
  doc,
  target,
  apply,
  at,
  begin,
  over,
  drop,
  cancel,
}: {
  doc: Document;
  target: ComponentTarget;
  apply: ApplyEdit;
  at: Breakpoint;
  begin: () => void;
  over: (x: number, y: number) => void;
  drop: (x: number, y: number) => void;
  cancel: () => void;
}) {
  const [box, setBox] = useState<Rect>();
  const [width, resize] = useState<number>();
  const drag = useRef<{ x: number; kind: 'resize' | 'move'; value?: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const el = selectedNode(doc, target);
    const win = doc.defaultView;
    if (!el || !win) return;
    const frame = win.frameElement as HTMLElement;
    let pending = 0;
    function measure() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      const r = el!.getBoundingClientRect(),
        f = frame.getBoundingClientRect();
      const style = win!.getComputedStyle(el!);
      const gap = style.gap === 'normal' ? style.marginTop : style.gap;
      setBox({
        top: f.top + r.top,
        bottom: f.top + r.bottom,
        left: f.left + r.left,
        right: f.left + r.right,
        width: r.width,
        parent: el!.parentElement!.clientWidth,
        gap,
      });
    }
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(measure);
    };
    // The initial resize notification already runs after layout and before paint.
    // Use that geometry directly, including any scroll queued for this frame.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(frame);
    win.addEventListener('scroll', schedule);
    window.addEventListener('scroll', schedule, true);
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        drag.current = undefined;
        resize(undefined);
        cancel();
      }
    }
    win.addEventListener('keydown', escape);
    window.addEventListener('keydown', escape);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(pending);
      win.removeEventListener('scroll', schedule);
      window.removeEventListener('scroll', schedule, true);
      win.removeEventListener('keydown', escape);
      window.removeEventListener('keydown', escape);
    };
  }, [doc, target, cancel]);
  if (
    !box ||
    !box.parent ||
    box.bottom < 65 ||
    box.top > innerHeight - 40 ||
    box.right < 20 ||
    box.left > innerWidth
  )
    return null;
  const x = Math.max(4, Math.min(innerWidth - 30, box.right + 4));
  const y = Math.max(52, Math.min(innerHeight - 110, (box.bottom + box.top) / 2 - 30));
  const setWidth = (value: number) =>
    apply({ op: 'design', at, ids: [target.componentId], patch: { width: value + '%' } });
  return (
    <>
      {width !== undefined && (
        <div
          className="pointer-events-none fixed z-10 border-r-2 border-dashed border-accent"
          style={{
            left: box.left,
            top: box.top,
            width: (box.parent * width) / 100,
            height: box.bottom - box.top,
          }}
        >
          <span className="ed-popover absolute right-0 top-0 px-2 text-xs">{width}%</span>
        </div>
      )}
      <div className="fixed left-0 top-0 z-10 flex flex-col gap-1" style={{ transform: `translate(${x}px, ${y}px)` }}>
        {(['move', 'resize'] as const).map((kind) => (
          <button
            className="ed-btn ed-popover h-7 w-7 touch-none select-none px-0"
            key={kind}
            draggable={false}
            style={{ touchAction: 'none', cursor: kind === 'move' ? 'grab' : 'ew-resize' }}
            aria-label={kind === 'move' ? 'Drag component' : 'Resize width'}
            title={kind === 'move' ? 'Drag or use Alt+M' : 'Drag or use arrow keys · ' + at}
            onKeyDown={(e) => {
              if (kind === 'resize' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                setWidth(
                  Math.max(
                    5,
                    Math.min(
                      100,
                      Math.round((100 * box.width) / box.parent) + (e.key === 'ArrowRight' ? 5 : -5),
                    ),
                  ),
                );
              }
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, kind };
              if (kind === 'move') begin();
            }}
            onPointerMove={(e) => {
              const start = drag.current;
              if (!start) return;
              if (start.kind === 'move') return over(e.clientX, e.clientY);
              const raw = Math.round(((box.width + e.clientX - start.x) * 100) / box.parent);
              start.value = Math.max(
                5,
                Math.min(100, [25, 33, 50, 67, 75, 100].find((snap) => Math.abs(raw - snap) <= 2) ?? raw),
              );
              resize(start.value);
            }}
            onLostPointerCapture={() => {
              if (drag.current) {
                drag.current = undefined;
                resize(undefined);
                cancel();
              }
            }}
            onPointerUp={(e) => {
              const start = drag.current;
              drag.current = undefined;
              resize(undefined);
              if (start?.kind === 'move') drop(e.clientX, e.clientY);
              else if (start?.value) setWidth(start.value);
            }}
          >
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
              stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              {kind === 'move' ? (
                <path strokeWidth="2.5" d="M6 3h0 M10 3h0 M6 8h0 M10 8h0 M6 13h0 M10 13h0" />
              ) : (
                <path strokeWidth="1.5" d="M2 8h12 M6 4 2 8l4 4 M10 4l4 4-4 4" />
              )}
            </svg>
          </button>
        ))}
        {box.gap !== '0px' && (
          <span className="ed-popover pointer-events-none px-1 text-[10px]" title="Gap or top margin">
            {box.gap}
          </span>
        )}
      </div>
    </>
  );
}
