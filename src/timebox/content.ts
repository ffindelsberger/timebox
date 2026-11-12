import type { TimeBox } from "./parse";

const taskLineRegExp = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[.\]/;

/**
 * Children of a list time box are indented below its line. Rendered on their
 * own, that indentation would turn them into a code block, so it is removed
 * up to the first line that is no longer indented.
 */
function removeListItemIndentation(lines: string[]): string[] {
  const indentation = lines.find((line) => line.trim() !== "")?.match(/^\s+/)?.[0];
  if (!indentation) return lines;

  let insideListItem = true;
  return lines.map((line) => {
    if (!insideListItem || line.trim() === "") return line;
    if (!/^\s/.test(line)) {
      insideListItem = false;
      return line;
    }
    return line.startsWith(indentation) ? line.slice(indentation.length) : line.trimStart();
  });
}

export function getRenderableContent(box: TimeBox): { markdown: string; taskLines: number[] } {
  const contentLines = box.content === "" ? [] : box.content.split("\n");
  const lines = box.format === "list" ? removeListItemIndentation(contentLines) : contentLines;
  const taskLines = contentLines.flatMap((line, index) => (taskLineRegExp.test(line) ? [box.line + 1 + index] : []));
  return { markdown: lines.join("\n"), taskLines };
}
