import type { ImageResolver } from './content';
import sanitizeHtml from 'sanitize-html';
import {
  SAFE_ATTRIBUTES,
  SAFE_TAGS,
  safeDynamicAttributes,
  safeDynamicTags,
} from './html-policy';

export function sanitizeServerHtml(html: string, resolveImage?: ImageResolver): string {
  return sanitizeHtml(html, {
    allowedTags: [...SAFE_TAGS, ...safeDynamicTags(html)],
    allowedAttributes: {
      '*': [...SAFE_ATTRIBUTES, ...safeDynamicAttributes(html)],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    enforceHtmlBoundary: true,
    transformTags: {
      script: 'script-removed',
      img(tagName, attribs) {
        if (resolveImage && attribs.src) {
          const src = resolveImage(attribs.src);
          if (src !== attribs.src) delete attribs.srcset;
          if (src) attribs.src = src;
          else delete attribs.src;
        }
        return { tagName, attribs };
      },
    },
    exclusiveFilter(frame) {
      return frame.tag === 'script-removed';
    },
  });
}
