// Twelve tracks can express halves, thirds, quarters and a doubled lead
// without rounding. Reading order is also the grid's placement order.
export const rhythms = ['balance', 'lead', 'alternate'] as const;
type Rhythm = (typeof rhythms)[number];
export const isRhythm = (value: unknown): value is Rhythm => rhythms.some((r) => r === value);

export function rowSpans(count: number, columns: number, mode: Rhythm): number[][] {
  if (!Number.isInteger(count) || count < 1 || count > 48) return [];
  if (!Number.isInteger(columns) || columns < 1 || columns > 4) return [];
  const rows: number[][] = [];
  let left = count;
  // When there is only room for pairs, let an odd lead open the sequence.
  if (columns === 2 && mode !== 'balance' && left % 2) {
    rows.push([12]);
    left--;
  }
  while (left) {
    const lead = columns >= 3 && (mode === 'alternate' || (mode === 'lead' && !rows.length));
    const capacity = mode === 'alternate' && lead ? columns - 1 : columns;
    const remaining = Math.ceil((left + Number(lead && mode === 'lead')) / capacity);
    const size = Math.min(lead ? columns - 1 : columns, Math.ceil(left / remaining));
    const span = 12 / (size + Number(lead));
    const row = Array<number>(size).fill(span);
    if (lead) row[rows.length % 2 ? size - 1 : 0] += span;
    rows.push(row);
    left -= size;
  }
  return rows;
}

// Solve W >= n * min + (n - 1) * min(gap, .08 * W). The clamp keeps the
// eleven internal gutters smaller than even the narrowest container.
function threshold(n: number, min: number, gap: string) {
  const percent = gap.endsWith('%');
  const ratio = percent ? Math.min(8, parseFloat(gap)) / 100 : 0.08;
  const limit = (n * min) / (1 - ratio * (n - 1));
  if (percent) return limit + 'px';
  return `min(${limit}px,${n * min}px + ${n - 1} * ${gap === '0' ? '0px' : gap})`;
}

// Compare two equivalent descriptions for each small finite row plan. A
// blanket rule plus exceptions can be shorter than listing individual edits.
// :where keeps both forms at the same specificity for later thresholds.
function spanRules(child: string, next: number[], previous: number[]) {
  const rule = (span: number, suffix = '') => child + suffix + '{grid-column:span ' + span + '}';
  function emit(fallback?: number) {
    let css = fallback ? rule(fallback) : '';
    const changed = new Map<number, string[]>();
    next.forEach((span, index) => {
      if (span === (fallback ?? previous[index])) return;
      const group = changed.get(span) ?? [];
      group.push(':nth-child(' + (index + 1) + ')');
      changed.set(span, group);
    });
    for (const [span, indexes] of changed)
      css += rule(span, ':where(' + indexes.join(',') + ')');
    return css;
  }
  let best = emit();
  for (const span of new Set(next)) {
    const candidate = emit(span);
    if (candidate.length < best.length) best = candidate;
  }
  return best;
}

// The compiler supplies validated selectors and lengths. Exported pages have
// no observer or resize script. Browsers without queries get one full row per item.
export function rhythmCss(selector: string, count: number, mode: Rhythm, min: number, gap: string) {
  const child = selector + '>.component';
  let css = selector + selector +
    `{container-type:inline-size;grid-template-columns:repeat(12,minmax(0,1fr));gap:${gap};column-gap:min(8%,${gap === '0' ? '0px' : gap})}` +
    child + '{grid-column:span 12}';
  let previous = Array<number>(count).fill(12);
  for (let columns = 2; columns <= 4; columns++) {
    const next = rowSpans(count, columns, mode).flat();
    const rules = spanRules(child, next, previous);
    previous = next;
    if (rules) css += `@container(min-width:${threshold(columns, min, gap)}){${rules}}`;
  }
  return css;
}
