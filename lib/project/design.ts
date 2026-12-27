import { z } from 'zod';
import { isRhythm, rhythmCss, rhythms } from './rhythm';

// The inspector, JSON reader and CSS compiler share this vocabulary. Never interpolate
// selectors, arbitrary declarations, URLs or unconstrained strings from project data.
export const breakpoints = ['base', 'tablet', 'mobile'] as const;
export type Breakpoint = (typeof breakpoints)[number];
const paint = ['accent', 'text', 'muted', 'surface', 'bg', 'border', 'transparent'];
const size = ['auto', 'fit-content', 'min-content', 'max-content'];
export const choices = {
  display: ['block', 'flex', 'grid'],
  direction: ['row', 'column', 'row-reverse', 'column-reverse'],
  wrap: ['wrap', 'nowrap'],
  align: ['start', 'center', 'end', 'stretch', 'baseline'],
  justify: ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly'],
  columns: ['auto-fit', ...rhythms],
  trackMin: [],
  rows: [],
  gap: [],
  padding: [],
  margin: [],
  width: size,
  minWidth: size,
  maxWidth: [...size, 'none'],
  height: size,
  minHeight: size,
  maxHeight: [...size, 'none'],
  overflow: ['visible', 'hidden', 'auto', 'clip'],
  color: paint,
  background: paint,
  borderColor: paint,
  borderWidth: [],
  borderStyle: ['none', 'solid', 'dashed', 'dotted'],
  radius: [],
  shadow: ['none', 'soft', 'raised'],
  font: ['serif', 'sans', 'mono'],
  fontSize: [],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
  lineHeight: [],
  textAlign: ['start', 'center', 'end', 'justify'],
  letterSpacing: [],
} satisfies Record<string, string[]>;
export type StyleKey = keyof typeof choices;
export type Style = Partial<Record<StyleKey, string>>;
export const keys = Object.keys(choices) as StyleKey[];
const property: Record<StyleKey, string> = {
  display: 'display',
  direction: 'flex-direction',
  wrap: 'flex-wrap',
  align: 'align-items',
  justify: 'justify-content',
  columns: 'grid-template-columns',
  trackMin: '--rz-track-min',
  rows: 'grid-template-rows',
  gap: 'gap',
  padding: 'padding',
  margin: 'margin',
  width: 'width',
  minWidth: 'min-width',
  maxWidth: 'max-width',
  height: 'height',
  minHeight: 'min-height',
  maxHeight: 'max-height',
  overflow: 'overflow',
  color: 'color',
  background: 'background-color',
  borderColor: 'border-color',
  borderWidth: 'border-width',
  borderStyle: 'border-style',
  radius: 'border-radius',
  shadow: 'box-shadow',
  font: 'font-family',
  fontSize: 'font-size',
  weight: 'font-weight',
  lineHeight: 'line-height',
  textAlign: 'text-align',
  letterSpacing: 'letter-spacing',
};

export function validStyle(key: StyleKey, value: unknown): value is string {
  if (typeof value !== 'string' || !Object.hasOwn(choices, key)) return false;
  if ((choices[key] as string[]).includes(value)) return true;
  if (choices[key] === paint) return /^#[\da-f]{6}$/i.test(value);
  if (key === 'trackMin') return /^\d{3}px$/.test(value) && parseInt(value) >= 120 && parseInt(value) <= 640;
  if (key === 'columns' || key === 'rows') return /^(?:[1-9]|1[0-2])$/.test(value);
  if (key === 'lineHeight') return /^[123](\.\d{1,2})?$/.test(value) && Number(value) <= 3;
  if (
    !/^(?:gap|padding|margin|borderWidth|radius|fontSize|letterSpacing|(?:min|max)?(?:width|height))$/i.test(
      key,
    )
  )
    return false;
  if (!/^(?:0|\d{1,4}(?:\.\d{1,2})?(?:px|rem|em|%|ch|vw|vh))$/.test(value)) return false;
  const n = parseFloat(value);
  if (['fontSize', 'borderWidth', 'letterSpacing'].includes(key)) {
    return (
      (value.endsWith('px') || value === '0') &&
      n <= (key === 'fontSize' ? 180 : 32) &&
      (key !== 'fontSize' || n >= 8)
    );
  }
  return n <= (value.endsWith('px') ? 4096 : 100);
}

const styleSchema = z.record(z.string(), z.string()).superRefine((style, ctx) => {
  for (const [key, value] of Object.entries(style))
    if (!validStyle(key as StyleKey, value)) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Unsupported style value for ' + key });
    }
});
export const designSchema = z.strictObject({
  base: styleSchema.optional(),
  tablet: styleSchema.optional(),
  mobile: styleSchema.optional(),
});
export type Design = Partial<Record<Breakpoint, Style>>;

export function parseDeclarations(input: string): Style {
  const result: Style = {};
  for (const entry of input.split(';')) {
    if (!entry.trim()) continue;
    const [name, value, ...extra] = entry.split(':').map((part) => part.trim());
    const key = keys.find((k) => property[k] === name);
    if (!key || extra.length || !validStyle(key, value)) throw new Error('Unsupported declaration: ' + name);
    result[key] = value;
  }
  return result;
}

export function cascade(design: Design | undefined, at: Breakpoint): Style {
  return Object.assign({}, ...breakpoints.slice(0, breakpoints.indexOf(at) + 1).map((bp) => design?.[bp]));
}

export function combineDesign(original?: Design, patch?: Design): Design | undefined {
  if (!patch || !original) return patch ?? original;
  return Object.fromEntries(breakpoints.map((bp) => [bp, { ...original[bp], ...patch[bp] }]));
}

function cssValue(k: StyleKey, v: string) {
  if (choices[k] === paint && v !== 'transparent' && !v.startsWith('#')) return 'var(--' + v + ')';
  if (k === 'columns' && isRhythm(v)) return 'minmax(0,1fr)';
  if (k === 'columns')
    return v === 'auto-fit'
      ? 'repeat(auto-fit,minmax(min(100%,16rem),1fr))'
      : 'repeat(' + v + ',minmax(0,1fr))';
  if (k === 'rows') return 'repeat(' + v + ',auto)';
  if (k === 'shadow' && v !== 'none') return v === 'soft' ? '0 3px 15px #0002' : '0 12px 32px #0003';
  if (k === 'font')
    return v === 'mono' ? 'ui-monospace,monospace' : v === 'sans' ? 'system-ui,sans-serif' : 'Georgia,serif';
  return v;
}

// Keep layout rules within their viewport layers. A phone overriding the
// columns with a fixed grid must also lose every inherited child span.
function adaptiveCss(selector: string, design: Design, count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 48) return '';
  if (!breakpoints.some((bp) => isRhythm(design[bp]?.columns))) return '';
  const ranges = ['(width > 960px)', '(540px < width <= 960px)', '(width <= 540px)'];
  const layouts = new Map<string, { css: string; queries: string[] }>();
  breakpoints.forEach((bp, index) => {
    const { display, columns, trackMin, gap } = cascade(design, bp);
    if (display !== 'grid' || !isRhythm(columns)) return;
    const min = validStyle('trackMin', trackMin) ? parseInt(trackMin) : 220;
    const gutter = validStyle('gap', gap) ? gap : '16px';
    const key = [columns, min, gutter].join('/');
    const layout = layouts.get(key) ?? { css: rhythmCss(selector, count, columns, min, gutter), queries: [] };
    layout.queries.push(ranges[index]);
    layouts.set(key, layout);
  });
  return Array.from(layouts.values(), ({ css, queries }) =>
    queries.length === breakpoints.length ? css : '@media' + queries.join(',') + '{' + css + '}',
  ).join('');
}

export function designCss(id: string, design?: Design, childCount = 0) {
  if (!design || !/^[a-z][a-z0-9_-]{2,95}$/.test(id)) return '';
  const selector = '[data-rz="' + id + '"]';
  const normal = breakpoints
    .map((bp) => {
      const style = design[bp];
      if (!style) return '';
      const entries = keys.filter((k) => k !== 'trackMin' && validStyle(k, style[k]));
      if (!entries.length) return '';
      const decl = (k: StyleKey) => property[k] + ':' + cssValue(k, style[k]!);
      const text = entries.filter((k) =>
        ['font', 'weight', 'fontSize', 'lineHeight', 'letterSpacing', 'color'].includes(k),
      );
      let css = selector + selector + '{' + entries.map(decl).join(';') + '}';
      if (text.length)
        css +=
          selector +
          ' > :is(h1,h2,h3,h4,.hero-description,.heading-description){' +
          text.map(decl).join(';') +
          '}';
      if (bp === 'base') return css;
      return '@media(max-width:' + (bp === 'tablet' ? 960 : 540) + 'px){' + css + '}';
    })
    .join('');
  return normal + adaptiveCss(selector, design, childCount);
}
