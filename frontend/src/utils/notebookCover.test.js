import test from "node:test";
import assert from "node:assert/strict";
import { findNotebookCover } from "./notebookCover.js";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/PZ0AAAAASUVORK5CYII=";

test("finds the first saved notebook image without executing cells", () => {
  const notebook = { cells: [
    { cell_type: "code", source: "raise RuntimeError()", outputs: [{ data: { "image/png": [png.slice(0, 20), png.slice(20)] } }] },
    { cell_type: "code", outputs: [{ data: { "image/png": png } }] },
  ] };
  assert.equal(findNotebookCover(notebook), `data:image/png;base64,${png}`);
});

test("finds saved markdown attachments", () => {
  const notebook = { cells: [{ cell_type: "markdown", attachments: { "plot.png": { "image/png": png } } }] };
  assert.equal(findNotebookCover(notebook), `data:image/png;base64,${png}`);
});

test("returns no cover for tables or unsupported and oversized images", () => {
  const notebook = { cells: [{ outputs: [
    { data: { "text/html": "<table></table>", "image/svg+xml": "<svg/>" } },
    { data: { "image/png": "A".repeat(1_500_000) } },
  ] }] };
  assert.equal(findNotebookCover(notebook), null);
  assert.throws(() => findNotebookCover({}), /notebook válido/);
});
