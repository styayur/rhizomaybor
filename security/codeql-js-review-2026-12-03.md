# JavaScript and TypeScript CodeQL review

The review covers alerts 1–21 from the main-branch analysis of `1d793e4463f5f40219336a330a87a89a20c783b7`, analysis ID `2303682676`. The original SARIF and per-alert API records are retained in the phase-three audit artifacts. Alerts 22–28 are reviewed separately by the coordinator.

## Findings and disposition

| Alert | Rule and location | Finding and change |
| --- | --- | --- |
| 1 | `js/redos`, `lib/project/schema.ts` | The nested optional slash permits exponential partitioning of repeated hyphens. Require separators between repeated slug segments. Preserve root, leading/trailing slash and existing segment syntax. Tests cover accepted paths and a 100,001-character rejected input. |
| 2 | `js/polynomial-redos`, `markdownToState.ts`, thematic breaks | Replace the unanchored trailing-newline expression with a backward scan. |
| 3 | `js/polynomial-redos`, `markdownToState.ts`, code blocks | Use the backward newline scan while retaining the existing leading-newline trim and the option controlling code-block edge trimming. |
| 4 | `js/polynomial-redos`, `renderToStaticHTML.ts` | Replace repeated lazy searches for a footnote closing tag with a forward opener scan and `indexOf`. Stop when no closing tag remains. Preserve first-definition precedence and existing footnote output. |
| 5 | `js/polynomial-redos`, `markdownToState.ts`, fallback tokens | Apply the same backward newline scan to raw fallback tokens. |
| 6 | `js/polynomial-redos`, `utils/index.ts` | Scan block delimiters and search each unmatched tag type at most once. Retain the existing escaping output for style, script and title blocks. |
| 7 | `js/code-injection`, `lib/admin-content.ts` | Confirmed executable frontmatter. `gray-matter` 4.0.3's default JavaScript engine calls `eval`. The authenticated admin POST accepts the source string, and older content also reaches readers and migration tools. Override both JavaScript aliases with a rejecting parser at every application import. Parse errors return a failed write before filesystem mutation. Tests cover language aliases, repeated parsing, malformed YAML, executable YAML tags and existing stored content. |
| 8 | `js/xss-through-dom`, `block/base/content.ts` | The base renderer interpolated DOM-derived text into `innerHTML`. Construct the span and assign `textContent` so markup remains literal text. |
| 9 | `js/xss-through-dom`, `inlineRenderer/utils.ts` | Sanitize HTML before extracting attributes through DOMPurify's DOM-returning API. The related ruby preview consumed raw token HTML, so sanitize that input before conversion into live virtual DOM as well. Tests check event attributes, JavaScript URLs and ruby markup. |
| 10 | `js/stored-xss`, `components/ArticleCard.tsx` | The source is a single content filename. The existing fixed `/writing/` prefix and React attribute handling constrain script execution. Encode the slug as one URL path segment to prevent filename metacharacters from changing link interpretation. |
| 11 | `js/incomplete-hostname-regexp`, `formatUnlink.spec.ts`, first link fixture | False positive. The SARIF points to `validateEmphasize`'s two dynamic expressions. Their interpolated `marker` comes from capture 1 of the strong/em rules, whose possible values are `**`, `__`, `*` and `_`. The fixture URL is input text. `Format.unlink` itself performs substring concatenation and never constructs a hostname expression. Keep the literal fixture and its exact output assertion. |
| 12 | Same rule, `formatUnlink.spec.ts`, mid-paragraph fixture | False positive with the same constrained marker data flow. The test asserts exact preservation of the surrounding text after substring replacement. |
| 13 | Same rule, `formatUnlink.spec.ts`, caret fixture | False positive with the same constrained marker data flow. The test asserts the rewritten anchor's exact caret position. |
| 14 | Same rule, `commonmarkExamples.spec.ts`, `www.example.com` fixture | False positive. The input reaches the tokenizer as Markdown text. Autolinks use a fixed expression with an escaped `www` separator. The two SARIF-related dynamic expressions only interpolate the constrained emphasis marker described above. |
| 15 | `js/path-injection`, `lib/admin-content.ts`, create directory | The existing slug allowlist blocks ordinary traversal. Add resolved-path containment and reject symbolic links at the published directory, kind directory and target file before creating the parent directory. |
| 16 | Same rule, write file | Apply the same containment and link rejection to writes. Tests verify traversal, absolute paths, Windows separators, UNC, encoded traversal, NUL and linked directories leave external files untouched. |
| 17 | Same rule, existence check before deletion | Resolve and validate the target through the shared safe-path helper before checking existence. |
| 18 | Same rule, remove file | Delete only a target accepted by that helper. Reads and listing use the same directory and file checks. Use own-property kind lookup to reject inherited object keys. |
| 19 | `js/bad-tag-filter`, `renderToStaticHTML.spec.ts` | False positive. The exact lowercase `<script>` match is a positive assertion for the explicitly unsanitized `sanitize:false` fixture. The default and `sanitize:true` cases already assert removal case-insensitively. Additional tests cover lowercase, uppercase and mixed-case tags in both modes. |
| 20 | `js/incomplete-sanitization`, `components/editor/PreviewFrame.tsx` | Use `CSS.escape` for the selected identifier in the attribute selector, covering backslashes and all CSS metacharacters. |
| 21 | `js/incomplete-sanitization`, `markdownToState.ts`, table escape restoration | False positive. Marked removes the table escape before each literal pipe while retaining other source backslashes. This function restores that removed escape in Markdown cell source. Doubling existing backslashes would corrupt the source. Tests assert exact cell source and state equality through Markdown export/import for escaped pipes, existing backslashes and combined cases. HTML output still goes through the renderers' sanitization boundary. |

## Regression coverage

`tests/frontmatter.test.mjs`, `tests/unit/admin-content.test.ts`, `tests/unit/schema.test.ts` and `tests/unit/muya-security.test.ts` cover the changed boundaries. The Muya security suite imports the original unlink, inline CommonMark and static HTML fixtures into the application's jsdom test environment so the reviewed assertions run in ordinary `npm test`.

The existing browser suite exercises Muya editing, source preservation, math, chemistry and Mermaid rendering. Application and Muya manifests continue to pin KaTeX `0.19.1`. The existing Mermaid dependency override remains part of the prior compatibility decision.

Muya source hashes and the pre-change hashes are recorded in `muya-provenance.json`. The normal install still validates every inventoried file before rebuilding Muya. PR checks and the post-merge main analysis provide the final execution and scanning evidence.
