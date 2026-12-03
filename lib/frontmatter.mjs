import matter from 'gray-matter';

function rejectJavaScript() {
  throw new Error('JavaScript frontmatter is not supported. Use YAML or JSON.');
}

/** Parse content metadata without enabling gray-matter's executable engines.
 * @param {string} source
 */
export function parseFrontmatter(source) {
  return matter(source, {
    engines: {
      javascript: rejectJavaScript,
      js: rejectJavaScript,
    },
  });
}
