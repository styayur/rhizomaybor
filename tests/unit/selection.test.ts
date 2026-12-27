// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { hitTest, selectedNode } from '../../components/editor/inline';

function preview() {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = `<main><section data-editor-kind="section" data-editor-id="s">
    <div class="section-inner">
      <div data-editor-kind="component" data-component-type="heading" data-editor-id="a"><h2>Title</h2></div>
      <div data-editor-kind="component" data-component-type="cardGrid" data-editor-id="b">
        <div class="card-grid"><article data-card-index="0"><h3>Card</h3></article></div>
      </div>
    </div>
  </section></main>`;
  return doc;
}

test('pointer hits reuse the exact wrapper only in their own preview', () => {
  const doc = preview();
  const scan = vi.spyOn(doc, 'querySelectorAll');
  const title = doc.querySelector('h2')!;
  const heading = hitTest(title, 'p');
  expect(selectedNode(doc, heading)).toBe(title.parentElement);
  const card = hitTest(doc.querySelector('h3')!, 'p');
  expect(card).toMatchObject({ componentId: 'b', field: 'title', card: 0 });
  expect(selectedNode(doc, card)).toBe(doc.querySelector('article'));
  expect(scan).not.toHaveBeenCalled();

  // Revisit a previous selection and project the same IDs into a new document.
  expect(selectedNode(doc, heading)).toBe(title.parentElement);
  const next = preview();
  expect(selectedNode(next, card)).toBe(next.querySelector('article'));
  expect(selectedNode(next, heading)).toBe(next.querySelector('h2')!.parentElement);
});
