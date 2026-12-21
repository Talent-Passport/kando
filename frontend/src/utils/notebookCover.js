// Notebook outputs are read as data; notebook code is never executed.
const MAX_COVER_BYTES = 1024 * 1024;
const MAX_ENCODED_LENGTH = 4 * Math.ceil(MAX_COVER_BYTES / 3);

function savedImage(data) {
  if (!data || typeof data !== "object") return null;
  for (const mime of ["image/png", "image/jpeg"]) {
    const value = data[mime];
    const encoded = (Array.isArray(value) ? value.join("") : value);
    if (typeof encoded !== "string") continue;
    const compact = encoded.replace(/\s/g, "");
    if (!compact || compact.length > MAX_ENCODED_LENGTH) continue;
    try {
      const bytes = atob(compact);
      const png = "\x89PNG\r\n\x1a\n";
      if (bytes.length > MAX_COVER_BYTES) continue;
      if (mime === "image/png" && !bytes.startsWith(png)) continue;
      if (mime === "image/jpeg" && !bytes.startsWith("\xff\xd8\xff")) continue;
      return `data:${mime};base64,${compact}`;
    } catch {
      // Try the next saved image if this output isn't valid base64.
    }
  }
  return null;
}

/** Return the first saved PNG/JPEG output or attachment, if one exists. */
export function findNotebookCover(notebook) {
  if (!Array.isArray(notebook?.cells)) {
    throw new Error("O arquivo selecionado não é um notebook válido.");
  }
  for (const cell of notebook.cells) {
    if (!cell || typeof cell !== "object") continue;
    const attachments = cell.attachments && typeof cell.attachments === "object"
      ? Object.values(cell.attachments)
      : [];
    const outputs = Array.isArray(cell.outputs) ? cell.outputs.map((output) => output?.data) : [];
    for (const data of [...attachments, ...outputs]) {
      const image = savedImage(data);
      if (image) return image;
    }
  }
  return null;
}
