import DOMPurify from 'dompurify';

export function sanitizeBrowserHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOW_DATA_ATTR: true,
    ALLOW_ARIA_ATTR: true,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['data-editor-id','data-editor-kind','data-rz','data-component-type','data-card-index','contenteditable','draggable','style', 'srcdoc', 'formaction', 'onerror', 'onclick', 'onload'],
    USE_PROFILES: { html: true },
  });
}
