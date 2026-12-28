# Third-Party Notices

Rhizomaybor itself is licensed under MPL-2.0. The following dependencies retain their own licenses.

## MarkText / Muya

- Package: `@muyajs/core`
- License: MIT
- Source: [marktext/muya at dfcdb8b](https://github.com/marktext/muya/tree/dfcdb8b757ff41c6e83950e86597daa86a8fc0b7) and [local patch provenance](../security/muya-provenance.json)
- Use: MarkText-compatible visual Markdown editing engine

## 7-Zip WASM

- Package: `7z-wasm` 1.2.0
- Bundled runtime: 7-Zip 24.09
- License: see the 7-Zip and unRAR notices distributed with the runtime
- Source: [Emscripten port and build scripts](https://github.com/use-strict/7z-wasm/tree/521d2cf93f5964f4e77b01049e19f1b29305c454) and [7-Zip source](https://github.com/ip7z/7zip/tree/e5431fa6f5505e385c6f9367260717e9c47dc2ee)
- [LGPL terms, BSD notices and unRAR restrictions](../public/vendor/7z/THIRD-PARTY-NOTICES.txt). Preserve these alongside the runtime. The port patches upstream code and build files.
- Runtime copies: `public/vendor/7z/License.txt`, `public/vendor/7z/unRarLicense.txt`

The browser loads the local UMD/WASM runtime. It does not download an executable at runtime.

## DOMPurify

- License: Apache-2.0 or MPL-2.0, as declared by the package
- Use: browser-side HTML sanitization

## sanitize-html

- License: MIT
- Use: Node-side HTML sanitization

## Tauri

- License: Apache-2.0 or MIT
- Use: desktop shell and local filesystem bridge

## Next.js and React

- Next.js and React retain their respective package licenses
- Use: online editor, existing garden website and static build

## Typesetting and original examples

The Markdown renderer uses the existing [KaTeX](https://github.com/KaTeX/KaTeX) package (MIT) for MathML. The generated page does not load the KaTeX runtime. Fontsource packages for Cormorant Garamond, Inter, Source Serif 4 and JetBrains Mono declare OFL-1.1. Keep their font licences and copyright notices when distributing fonts. The six Expressivity examples use original prose, system font fallbacks and CSS. They contain no third-party themes, logos or sample media.

See the [design and licence comparison](expressivity-review.md) and [GLib provenance](../security/glib-provenance.json). Expressivity introduces no dependency version changes. The lockfile entry for khroma 2.1.0 lacks an SPDX string. Its distribution includes an MIT licence from Fabio Spampinato and Andrew Maney. caniuse-lite data is CC-BY-4.0. Native image tooling includes LGPL components. Keep upstream terms with any redistributed binaries.

## Playwright and Vitest

- Apache-2.0 / MIT as declared by the packages
- Use: automated browser and unit tests only

Package lockfiles are the authoritative inventory for transitive dependencies. Release packaging must preserve the applicable license texts and notices.
