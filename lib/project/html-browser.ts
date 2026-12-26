import type { ImageResolver } from './content';
import DOMPurify from 'dompurify';

export function sanitizeBrowserHtml(html: string, resolveImage?: ImageResolver): string {
  const policy = {
    ALLOW_DATA_ATTR: true,
    ALLOW_ARIA_ATTR: true,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['data-editor-id','data-editor-kind','data-rz','data-component-type','data-card-index','contenteditable','draggable','style', 'srcdoc', 'formaction', 'onerror', 'onclick', 'onload'],
    USE_PROFILES: { html: true },
  };
  if (!resolveImage || !/<img\b/i.test(html)) return DOMPurify.sanitize(html, policy);
  const fragment = DOMPurify.sanitize(html, { ...policy, RETURN_DOM_FRAGMENT: true });
  if (!fragment) throw new Error('Could not clean image markup for export.');
  for (const image of fragment.querySelectorAll('img[src]')) {
    const original = image.getAttribute('src')!;
    const src = resolveImage(original);
    if (src === original) continue;
    image.removeAttribute('srcset');
    if (src) image.setAttribute('src', src);
    else image.removeAttribute('src');
  }
  const template = document.createElement('template');
  template.content.append(fragment);
  return template.innerHTML;
}
