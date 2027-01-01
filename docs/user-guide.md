# User Guide

## Open the editor

[Open the hosted editor](https://styayur.github.io/rhizomaybor/editor/) or start a local copy from the repository root with Node.js 22 and npm 10 or later.

```bash
npm ci
npm run dev
```

For a local copy, open `http://localhost:3000/editor/` unless the terminal shows a different port.

The initial project is the generated Rhizomaybor demo. Open the project name and choose **Import** to open a project JSON or project `.7z` archive.

## Connected notebooks

Open the project menu and choose **New from template → Last ferry**. Double-click *Slack water* and type a new tide name. The running head changes to capitals and the closing quotation follows in sentence case. Both remain ordinary text in a published website. **Start from scratch** gives you one empty, publishable section instead.

1. Insert two headings in one section. Select the second and press **]** for Properties. Choose **Connect heading**, a source, and a transformation. Add a prefix or suffix and apply. A source can itself follow another field. Count measures Unicode code points, including spaces. Derived text is limited to 4,096 UTF-16 units and chains to 32 steps.
2. Open **Page map** beside the page name. Each tile shows a section, its publication state and the number of connections. Choose a section to see nested blocks. Choose a block to return to the canvas or follow ↖ to inspect the source. Double-clicking a connected title opens its properties. **Unlink** keeps the displayed result. Undo restores the connection.
3. Select the container of five observations. In **Layout → Adaptive rows**, try Balance, Lead and Alternate. Vary the preview width or the container's own width. The minimum column size sets when rows change. Switch Columns back to a number or auto-fit to exit. [Examples and constraints](morphogenesis.md).

Connections use local visible text in one section. Keep connected blocks together when moving or copying them. Unlink before deleting a referenced source or turning connected blocks into a shared fragment. URLs, media, linked documents and rich HTML cannot be used as sources. This prevents connections crossing publication boundaries.

Save an editable JSON or project archive before moving between versions. Use v0.15.0 for connected fields and adaptive rows. Earlier editors may show the original value, reject the new style, or fail to maintain connections on copy. Website and prose exports flatten calculated text. The [local operations protocol](operations.md) offers the same edits without the browser.

## Workspace appearance

The editor chrome defaults to a light paper appearance and is independent from the site theme you are editing: the toolbar's moon/sun control switches the editor between light and dark, and the choice is remembered per browser. The **i** button gathers version, format, storage, export and shortcut notes; warnings, errors and unsaved state always stay visible in the workspace itself and are never hidden inside it.

## Select and edit

Click to select. Double-click a heading, button label, card title or supported HTML paragraph to edit it in place. Select words in rich text for bold, italic, heading, paragraph and link controls. Paste inserts plain text. Click outside or press Esc to finish. A completed session is one project undo step.

Right-click, touch and hold, press Shift+F10 or use **•••** in the bottom dock for actions on the selection. Use the sliders for detailed properties. Open the current page name for search, page actions, structure, documents and local assets. Both drawers float over the canvas.

Choose **New** or **Duplicate** in the page drawer to create a draft. **Settings** changes its title, path and visibility. A path must be unique and use lowercase letters, digits, hyphens and slashes. Changing it updates navigation entries bound to the page ID. Deleting a page also removes these entries. Review manually authored links separately.

The preview does not become the project. Selection attaches model IDs to rendered elements; edits update the `SiteProject` JSON.

## Arrange a page

Choose **New from template** from the project menu for six bilingual examples. Save your current project first. Each starter uses a fresh ID, two pages and local sample content. The example pages are published. Review visibility before sharing.

1. Insert **Container** with **＋**. Right-click its outline and choose **Insert inside**, or choose its path in the insertion list. The page drawer shows nested blocks.
2. Drag a block to an edge to insert beside a sibling, or into the middle of a container. A line or outline marks a valid destination. Esc cancels. Use the grip on a selected block for touch, or choose **Move to…** from the menu (Alt+M) and pick a parent and gap. Move up and down work within a parent. Select a container in the page drawer to move a whole subtree.
3. Shift-click siblings to select several. **Group selection** (Ctrl/Cmd+G) collects them at the first selected position in reading order. **Ungroup** (add Shift) restores the children there if the parent allows them. Undo reverses the whole command.
4. Choose **Layout & style**. Under **Flow & alignment**, set Display to grid, Columns to 2 and Gap to 1rem. Set Mobile Columns to 1. Press Enter or leave a text field to commit. Use the arrow beside a value to inherit it again. **Reset mobile** clears the whole mobile override. Copy and paste styles transfers the local declarations for the selected breakpoint.
5. **Base** applies everywhere. **Tablet** adds rules up to 960 px. **Mobile** adds rules up to 540 px. The preview dock changes the frame width independently. The resize handle writes to the selected styling breakpoint and snaps near quarter, third, half and full widths. Its arrow keys resize in five percentage point steps. Size & spacing also accepts relative units.
6. Theme colours include accent, surface, text, muted, bg and border. Use a name for live inheritance or a six-digit hex colour for a local override. Advanced declarations accept only supported CSS property names with the same values as the controls, for example `display: flex; gap: 16px; color: accent`. URLs and selectors are refused. Font sizes use pixels. Grid counts range from 1 to 12, with auto-fit available for columns.

## Share a block

In **Properties**, choose **Save as shared**, name the block or local group, then search **＋** for its name. Edits on an instance override that copy. **Edit shared fields** changes the linked text and links. **Update all** promotes the selected root properties and style, keeping other instances’ explicit overrides. **Clear overrides** returns to the shared defaults. To rearrange the children of a shared group, detach it and save a new definition. You can remove a definition from an instance to turn every reference into an independent copy. A linked document remains a reference to that document.

Shared content can appear on other pages. Review every published use before promoting a change. The editable JSON and project 7z include the library. Static export expands only placed instances in published sections and checks linked assets and documents separately.

## Edit rich content

Open the page drawer and use **Content** to open a content document, or select a rich-text component and choose **Edit rich content**.

Use Ctrl/Cmd+K to link selected rich text. The image properties include replacement, width, crop and vertical focal point. Imported assets start as drafts. For Markdown, use single dollar signs for inline math or paired double dollar signs on one line for display math. A local KaTeX chunk produces MathML. Older browsers may need a current math font. The source remains editable.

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
- **Publish Website** — a deployable static site, as a standard `.zip` or as `.7z`, containing published content only. From v0.8.1, embedded images referenced under `/garden-assets/` in rich content resolve to the published files in `/assets/`. Re-export older projects to repair their standalone sites.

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

## Fragment library

Shift-click several siblings and use the project menu or Shift+F10 to open **Fragment library**. Enter a name and optional category to save a snapshot. Saving a selection leaves the originals independent. Choose a destination, then **Insert copy** for local blocks or **Insert linked** for an instance. Use Properties to override fields, edit the source, reset or detach. Source edits affect linked instances immediately except for local overrides. Removing a source detaches its copies with their current values. Undo reverses a transaction.

Ctrl+C and Ctrl+V copy selected siblings after another block in this project. Drag a selection together or group it with Ctrl+G and use Alt+M to change parent. Ctrl+Shift+G ungroups. Use the context menu to delete a selection in one operation.

Export fragment writes a separate JSON file. Treat it as private source. Import copies independent components with fresh IDs. Use the complete project for definitions with project-specific assets or linked documents. Portable files must fit 4 MiB of UTF-8 JSON. Try the [field journal fragment](../examples/field-journal.fragment.json). Collection blocks query the receiving project's content. Review links, images and publication status before sharing.

**Export page Markdown** and **Export page HTML** use the current published page and exclude unpublished sections and linked material. Markdown flattens layout, tables, formulas and responsive styling. HTML retains supported styles. Keep external files with relative links. Importing Markdown or HTML inserts one rich-text block. Project JSON and editable 7z retain the component hierarchy.
