# Immediacy · v0.7.0

[User guide](user-guide.md) · [Architecture](architecture.md) · [Changelog](../CHANGELOG.md) · [Release records](https://github.com/styayur/rhizomaybor/releases)

## Where tools moved

| Lucidity | Immediacy |
| --- | --- |
| Pages sidebar | Current page name or `[` opens page search, settings, creation, duplication and deletion |
| Sections and palette | Page structure shows sections, components and cards. Use ＋ or `/` for a filtered list and position picker |
| Documents, Muya and assets | Current page → Content. Image properties also accept a local file |
| Content inspector | Double-click text to write. Select words for formatting. Sliders or `]` open detailed properties |
| Layout and Theme tabs | Right-click a block for layout or the background for site theme |
| Import, Save and desktop folder/build | Project name menu. The save status also saves on click |
| History, preview, export, editor appearance | Top toolbar. Recovery and storage failures surface in the workspace |
| Info popover | Searchable **i** guide with categories and diagnostics |
| Responsive preview | Bottom dock with Desktop, Tablet, Mobile and Fit width |

Editing an HTML field uses the existing sanitizer. Source-sensitive structures, Markdown and MDX keep the advanced editor. Inline paste accepts plain text. The published site still omits drafts and private records. Use project JSON or project 7z to preserve all material. The desktop installer remains unsigned.

## Chromium evidence

These captures use the shipped fictional garden. Both desktop workspace captures use 1440 × 900.

| Workspace | Light | Dark |
| --- | --- | --- |
| v0.6.0 desktop | [Before](assets/immediacy/before.png) | [Historical](assets/lucidity/desktop-10-dark-theme.png) |
| v0.7.0 desktop | [After](assets/immediacy/desktop-01-workspace.png) | [Dark](assets/immediacy/desktop-10-dark-theme.png) |
| Tablet, 820 × 1180 | [Light](assets/immediacy/tablet-workspace.png) | [Dark](assets/immediacy/tablet-dark.png) |
| Phone, 390 × 844 | [Light](assets/immediacy/phone-workspace.png) | [Dark](assets/immediacy/phone-dark.png) |

[Actions](assets/immediacy/desktop-02-actions.png) · [Inline formatting](assets/immediacy/desktop-inline.png) · [Insert](assets/immediacy/desktop-insert.png) · [Properties](assets/immediacy/desktop-03-selection-inspector.png) · [Structure](assets/immediacy/desktop-structure.png) · [Guide](assets/immediacy/desktop-11-info-panel.png)

The [browser tests](../tests/e2e/immediacy.spec.ts) exercise real browser input, including Chromium composition and touch through CDP. These are browser viewport and input tests. Hardware keyboards, physical phones and installed desktop upgrade tests require separate evidence. Run the [capture script](../scripts/capture-editor.mjs) against the root example build for the visual matrix.

## Local comparison

[Raw samples](assets/immediacy/measurements.json) cover ten pairs of fresh Chromium contexts on the same Windows host. The order alternated between two local static servers using the v0.6.0 and v0.7.0 builds. Each run timed navigation through visibility of the iframe H1, then clicking the collection heading through its active outline. Timings include Playwright overhead, filesystem caching and local load. The first v0.6.0 navigation took 4863 ms and remains in the data. Medians describe this fixture only.

| Metric | v0.6.0 | v0.7.0 |
| --- | ---: | ---: |
| Iframe width | 794 px | 1416 px |
| Median ready | 424.5 ms | 427 ms |
| Median selection | 72.5 ms | 72.5 ms |
