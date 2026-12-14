import { useMemo } from "react";
import { diffLines } from "diff";
import { Group, Text } from "@mantine/core";
import "./promptAdmin.css";

function splitLines(value) {
  const body = value.endsWith("\n") ? value.slice(0, -1) : value;
  return body.split("\n");
}

// Flattens diffLines() output into rows, keeping `context` unchanged lines
// around each change and collapsing longer unchanged stretches.
function buildRows(before, after, context) {
  const lines = [];
  // Without this, a last line that gains a trailing newline (e.g. when text
  // is appended after it) shows up as removed and added again.
  for (const part of diffLines(before, after, { ignoreNewlineAtEof: true })) {
    const type = part.added ? "added" : part.removed ? "removed" : "same";
    for (const text of splitLines(part.value)) lines.push({ type, text });
  }

  const visible = lines.map((line) => line.type !== "same");
  lines.forEach((line, index) => {
    if (line.type === "same") return;
    const start = Math.max(0, index - context);
    const end = Math.min(lines.length - 1, index + context);
    for (let i = start; i <= end; i += 1) visible[i] = true;
  });

  const rows = [];
  let hidden = 0;
  lines.forEach((line, index) => {
    if (visible[index]) {
      if (hidden) rows.push({ type: "collapsed", count: hidden });
      hidden = 0;
      rows.push(line);
    } else {
      hidden += 1;
    }
  });
  if (hidden) rows.push({ type: "collapsed", count: hidden });

  return {
    rows,
    added: lines.filter((line) => line.type === "added").length,
    removed: lines.filter((line) => line.type === "removed").length,
  };
}

const SIGNS = { added: "+", removed: "−", same: " " };

// Line diff between two prompt texts. Props: before, after, context (lines of
// unchanged text kept around each change, default 3).
export default function DiffView({ before, after, context = 3 }) {
  const { rows, added, removed } = useMemo(
    () => buildRows(before, after, context),
    [before, after, context],
  );

  if (!added && !removed) {
    return (
      <Text c="dimmed">
        {before === after
          ? "Nenhuma diferença."
          : "Só muda a quebra de linha no fim do texto."}
      </Text>
    );
  }

  return (
    <div>
      <Group gap="md" mb="xs">
        <Text size="sm" c="green.8" fw={600}>
          +{added} {added === 1 ? "linha" : "linhas"}
        </Text>
        <Text size="sm" c="red.8" fw={600}>
          −{removed} {removed === 1 ? "linha" : "linhas"}
        </Text>
      </Group>
      <div className="prompt-diff" role="table" aria-label="Diferenças entre as versões">
        {rows.map((row, index) =>
          row.type === "collapsed" ? (
            <div key={index} className="prompt-diff__collapsed" role="row">
              … {row.count} {row.count === 1 ? "linha igual" : "linhas iguais"} …
            </div>
          ) : (
            <div key={index} className={`prompt-diff__line prompt-diff__line--${row.type}`} role="row">
              <span className="prompt-diff__sign" aria-hidden="true">
                {SIGNS[row.type]}
              </span>
              <span className="prompt-diff__text">{row.text || " "}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
