// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

const sanitize = vi.hoisted(() => vi.fn());
vi.mock('../../vendor/muya-core/src/utils/dompurify', () => ({ default: sanitize }));

it('returns no attributes when DOMPurify rejects the fragment or leaves it empty', async () => {
  const { getAttributes } = await vi.importActual<{
    getAttributes: (html: string) => Record<string, string | null> | null;
  }>('../../vendor/muya-core/src/inlineRenderer/utils');
  const html = '<span title="ignored"></span>';
  sanitize.mockReturnValueOnce(null).mockReturnValueOnce(document.createDocumentFragment());
  expect(getAttributes(html)).toBeNull();
  expect(getAttributes(html)).toBeNull();
  expect(sanitize).toHaveBeenCalledWith(html, { RETURN_DOM_FRAGMENT: true });
});
