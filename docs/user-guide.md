# User Guide

## Open the editor

Online:

```bash
npm run dev
```

Open `http://localhost:3000/editor/`.

The initial project is the generated Rhizomaybor demo. Open the project name and choose **Import** to open a project JSON or project `.7z` archive.

## Workspace appearance

The editor chrome defaults to a light paper appearance and is independent from the site theme you are editing: the toolbar's moon/sun control switches the editor between light and dark, and the choice is remembered per browser. The **i** button gathers version, format, storage, export and shortcut notes; warnings, errors and unsaved state always stay visible in the workspace itself and are never hidden inside it.

## Select and edit

Click to select. Double-click a heading, button label, card title or supported HTML paragraph to edit it in place. Select words in rich text for bold, italic, heading, paragraph and link controls. Paste inserts plain text. Click outside or press Esc to finish. A completed session is one project undo step.

Right-click, touch and hold, press Shift+F10 or use **•••** in the bottom dock for actions on the selection. Use the sliders for detailed properties. Open the current page name for search, page actions, structure, documents and local assets. Both drawers float over the canvas.

Choose **New** or **Duplicate** in the page drawer to create a draft. **Settings** changes its title, path and visibility. A path must be unique and use lowercase letters, digits, hyphens and slashes. Changing it updates navigation entries bound to the page ID. Deleting a page also removes these entries. Review manually authored links separately.

The preview does not become the project. Selection attaches model IDs to rendered elements; edits update the `SiteProject` JSON.

## Edit rich content

Open the page drawer and use **Content** to open a content document, or select a rich-text component and choose **Edit rich content**.

Three modes are available:

- **Visual** — direct rendered editing through Muya for Markdown/MDX, or HTML-aware contentEditable for HTML;
- **Source** — original Markdown, MDX or HTML source;
- **Preview** — script-free isolated preview.

Unknown HTML is reported before visual editing. Source mode remains the authoritative fallback for structures that should not be converted.

## Layout editing

Select a section and open **Layout & style**. Use **＋**, **/** or **Insert before/after** to choose a component. Search by name, filter by category and check the destination and position. Only compatible components are available. Create another section when capacity is reached.

Double-click an image to replace it. Use the image properties to set width, crop, alternate text and link. Files imported from your device start as drafts. Change asset visibility in **Content** before publishing. Removing an image from a component keeps the asset available to other components.

Drag components inside a section to reorder them. Drag cards inside a card grid to reorder cards. Cross-section component drops are rejected when the target layout does not support the component.

## Theme editing

The inspector’s **Theme** tab exposes bounded values:

- colors;
- heading and body font families;
- type scale;
- spacing;
- corner radius.

These are model values, not arbitrary CSS overrides.

## Responsive preview

Use the bottom dock to choose Desktop (1440 px), Tablet (820 px), Mobile (390 px) or Fit width. Wider previews scroll horizontally. The preview iframe changes width without changing the persistent layout model.

## Undo, redo and save

- `Ctrl/Cmd+Z`: undo
- `Ctrl/Cmd+Shift+Z` or `Ctrl+Y`: redo
- `Ctrl/Cmd+S`: save

Browser save downloads project JSON. Desktop save writes to the selected project directory.

The header shows dirty state and last autosave time. Browser autosave and recovery records are stored locally in the browser.

## Import and export

**Import** accepts:

- a `.json` SiteProject;
- a genuine `.7z` editable project archive containing `rhizomaybor.project.json`.

**Export** offers two intents:

- **Save Project** — the editable `.7z` archive, which keeps drafts and private notes and is the format Import reads back;
- **Publish Website** — a deployable static site, as a standard `.zip` or as `.7z`, containing published content only.

Both are validated before creation. The publishable archive omits draft/private pages, sections, documents and assets, and both website containers are built from the same file plan, so they hold identical content.

While an archive is being written the dialog reports progress and can be cancelled; `Esc` cancels a running export and otherwise closes the dialog, returning focus to the **Export** button.

## Keyboard and mouse guidance

- **?** opens the searchable guide and diagnostics. **/** opens the inserter.
- **Shift+F10** opens actions. Use arrows, Home, End and Enter or Space.
- **Ctrl/Cmd+B**, **I** and **K** with the same modifier toggle bold, italic or set a link in rich text. Enter finishes single-line editing. Ctrl/Cmd+Enter finishes a paragraph.
- Click to select a supported item.
- Drag: reorder within supported containers.
- Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y: undo and redo model history.
- Ctrl/Cmd+S: save the project.
- Esc: close the open dialog, or cancel an export in progress.
- [ and ]: collapse or restore the page tree and the inspector (ignored while typing in a field or the visual editor).
- Preview: open a standalone browser preview of the current page.
- Build: desktop mode writes generated site files into `dist/` beneath the selected project directory.
