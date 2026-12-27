import { useLayoutEffect, useRef, useState } from 'react';
import type { Breakpoint } from '@/lib/project/design';
import type { ApplyEdit } from './DesignTools';
import type { ComponentTarget } from './inline';
import { selectedNode } from './inline';

type Rect = {
  left: number;
  top: number;
  bottom: number;
  width: number;
  parent: number;
};
export function Handles({
  doc,
  css,
  target,
  apply,
  at,
  begin,
  over,
  drop,
  cancel,
}: {
  doc: Document;
  css: string;
  target?: ComponentTarget;
  apply: ApplyEdit;
  at: Breakpoint;
  begin: (id: string) => void;
  over: (x: number, y: number) => void;
  drop: (x: number, y: number) => void;
  cancel: () => void;
}) {
  const controls = useRef<HTMLDivElement>(null);
  const spacing = useRef<HTMLSpanElement>(null);
  const bounds = useRef<Rect | undefined>(undefined);
  const [guide, resize] = useState<{ box: Rect; width: number }>();
  const drag = useRef<{ x: number; kind: 'resize' | 'move'; value?: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const toolbar = controls.current!;
    const label = spacing.current!;
    toolbar.style.visibility = 'hidden';
    bounds.current = undefined;
    // Keep the buttons laid out with the preview, but hidden and without
    // listeners until there is an active component to position them against.
    if (!target) {
      if (drag.current) {
        drag.current = undefined;
        resize(undefined);
        cancel();
      }
      return;
    }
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
      const box = {
        top: f.top + r.top,
        bottom: f.top + r.bottom,
        left: f.left + r.left,
        width: r.width,
        parent: el!.parentElement!.clientWidth,
      };
      const right = f.left + r.right;
      const visible = box.parent && box.bottom >= 65 && box.top <= innerHeight - 40 &&
        right >= 20 && box.left <= innerWidth;
      // Position the mounted controls in this paint. Only a resize gesture
      // needs React to render a width guide.
      bounds.current = visible ? box : undefined;
      toolbar.style.visibility = visible ? 'visible' : 'hidden';
      const x = Math.max(4, Math.min(innerWidth - 30, right + 4));
      const y = Math.max(52, Math.min(innerHeight - 110, (box.bottom + box.top) / 2 - 30));
      toolbar.style.transform = `translate(${x}px, ${y}px)`;
      label.hidden = gap === '0px';
      if (label.textContent !== gap) label.textContent = gap;
      if (drag.current?.value) resize(visible ? { box, width: drag.current.value } : undefined);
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
  // A rule on an ancestor or a previous sibling can move the selection
  // without resizing it. Re-arm the observer on stylesheet changes too.
  }, [doc, css, target, cancel]);
  const setWidth = (value: number) =>
    target && apply({ op: 'design', at, ids: [target.componentId], patch: { width: value + '%' } });
  return (
    <>
      {target && guide && (
        <div
          className="pointer-events-none fixed z-10 border-r-2 border-dashed border-accent"
          style={{
            left: guide.box.left,
            top: guide.box.top,
            width: (guide.box.parent * guide.width) / 100,
            height: guide.box.bottom - guide.box.top,
          }}
        >
          <span className="ed-popover absolute right-0 top-0 px-2 text-xs">{guide.width}%</span>
        </div>
      )}
      <div ref={controls} className="fixed left-0 top-0 z-10 flex flex-col gap-1">
        {(['move', 'resize'] as const).map((kind) => (
          <button
            className="ed-btn ed-popover h-7 w-7 touch-none select-none px-0"
            key={kind}
            draggable={false}
            style={{ touchAction: 'none', cursor: kind === 'move' ? 'grab' : 'ew-resize' }}
            aria-label={kind === 'move' ? 'Drag component' : 'Resize width'}
            title={kind === 'move' ? 'Drag or use Alt+M' : 'Drag or use arrow keys · ' + at}
            onKeyDown={(e) => {
              const box = bounds.current;
              if (box && kind === 'resize' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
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
              if (!target || !e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, kind };
              if (kind === 'move') begin(target.componentId);
            }}
            onPointerMove={(e) => {
              const start = drag.current;
              if (!start) return;
              if (start.kind === 'move') return over(e.clientX, e.clientY);
              const box = bounds.current;
              if (!box) return;
              const raw = Math.round(((box.width + e.clientX - start.x) * 100) / box.parent);
              start.value = Math.max(
                5,
                Math.min(100, [25, 33, 50, 67, 75, 100].find((snap) => Math.abs(raw - snap) <= 2) ?? raw),
              );
              resize({ box, width: start.value });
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
        <span ref={spacing} className="ed-popover pointer-events-none px-1 text-[10px]" title="Gap or top margin" />
      </div>
    </>
  );
}
