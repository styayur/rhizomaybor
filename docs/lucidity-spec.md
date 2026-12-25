# Lucidity — v0.6.0 Editor Design Spec

*Less interface. More creation.* Extracted from the live Pearlite727 design
source (`dist/style.css`, `dist/guide.css`, `dist/inventory.css`,
`dist/micro.css`, `dist/index.html` at v0.12.0), adapted for a creation tool.
Baseline screenshots: `docs/assets/lucidity-baseline/`.

## 1. Tokens (editor-scoped, independent of the visitor site theme)

The editor UI reads its palette from `.editor-scope` on the shell root so the
public-site dark/light toggle never changes it. The preview iframe renders
`renderHtmlShell` srcDoc with the user's own theme and stays untouched.

| Token | Light (default) | Dark (kept) |
| --- | --- | --- |
| `--bg` canvas surround | `227 232 227` (#e3e8e3) | `7 9 12` |
| `--paper` panels/dialogs | `248 250 246` (#f8faf6) | `18 21 26` |
| `--surface` raised | `255 255 255` | `24 28 34` |
| `--ink` | `36 54 50` (#243632) | `229 231 235` |
| `--muted` | `85 103 96` (#556760) | `156 163 175` |
| `--faint` | `120 136 128` | `105 112 122` |
| `--line` | `197 205 198` (#c5cdc6) | `41 46 54` |
| `--accent` | `49 91 80` (#315b50) | `125 211 252` |
| hover fill | `#dce8e0` family | `accent/15` |
| focus ring | `2px solid #367b6a` | `accent/70` |
| error text | `#99381e` | red-200 |

Editor fonts: UI `15px/1.5 "Segoe UI","Microsoft YaHei",system-ui`; dialog
titles Georgia serif; mono only for identifiers, never for whole-UI labels.
Editor theme choice persists in `localStorage` key `rhizomaybor.editor.theme`
(`light` default, `dark` opt-in); it is chrome state, not SiteProject data.

## 2. Borderless rules

- Buttons in chrome are borderless: transparent fill, hover `#dce8e0`,
  current/pressed = tinted fill + weight 600 (`aria-current`/`aria-pressed`).
- Real borders remain only where they carry meaning: text inputs/selects,
  validation errors, selection outlines in the preview, focus-visible rings,
  privacy/recovery warnings.
- Popovers: paper background, 1px `#a9b7ae`, radius 11px, shadow
  `0 9px 32px rgba(37,59,50,.15)`, padding 7px, borderless items.
- Dialogs: radius 12px, backdrop `rgba(41,60,53,.28)`, shadow
  `0 14px 50px rgba(35,59,48,.16)`; no nested cards inside.
- Kill uppercase mono micro-labels (`PAGES`, `SECTION LAYOUT` …) → sentence-case
  12–13px muted labels.

## 3. Workspace layout

- Header (h-12): brand mark, project name + one-line save state, undo/redo,
  import, save, preview, export (primary), `i` info, theme toggle.
  Device switch leaves the header.
- Left panel 264px, collapsible (`[`), borderless page tree, current page =
  tinted row + weight 600; sections/components indent without cards.
- Inspector: auto-hidden when nothing is selected; slides in on selection;
  manual collapse (`]`). Page/theme entry points stay reachable from the
  toolbar when collapsed. Width fixed 340px to avoid jumps between components.
- Canvas: fills remaining space; floating bottom-center toolbar carries
  Desktop/Tablet/Mobile + width readout; preview shell keeps a hairline
  border only for tablet/mobile framing.

## 4. Interaction & motion

- Transitions 120–200ms ease-out; dialog enter = opacity .4→1 + translateY 5px;
  all wrapped in `@media (prefers-reduced-motion: no-preference)`.
- Icon buttons keep accessible names + tooltips; visible text labels stay on
  primary actions (Save/Export).
- Unsaved/failed/recovery states stay in the header or banners — never inside
  the `i` panel.
- `i` panel holds: app version, project format, autosave/recovery explanation,
  export container details, help links, known limits, theme toggle.

## 5. Muya & dialogs

- `.marktext-editor` variable map now resolves inside `.editor-scope`, so the
  visual engine follows the light chrome; dark scope keeps the old mapping.
- ContentEditor/ExportDialog keep all v0.5.3–v0.5.4 behaviour (intent split,
  cancel, focus trap, aria-live, scrollable errors); only chrome is restyled.

## 6. Non-negotiables

- No editor CSS reaches the preview iframe or exported site (srcDoc isolation
  already guarantees this; do not add iframe-injected styles).
- SiteProject `schemaVersion`/`projectVersion` untouched.
- Existing `data-testid` hooks and shortcuts (Ctrl+Z/Y/S) preserved; new hooks:
  `left-collapse`, `left-expand`, `inspector-collapse`, `inspector-expand`,
  `editor-info`, `editor-theme`.
