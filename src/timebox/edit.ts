import { parseNote, parseTimeBoxLine, type ParseOptions, type TimeBox, type TimeBoxFormat } from "./parse";
import { formatTimeRange } from "./time";

export interface EditOptions extends ParseOptions {
  plannerHeadingLevel: number;
  newTimeBoxFormat: TimeBoxFormat;
}

/** Identifies a time box in a note that may have changed since it was parsed. */
export interface TimeBoxReference {
  line: number;
  lineText: string;
}

export function formatTimeBoxLine(
  format: TimeBoxFormat,
  headingLevel: number,
  startMinutes: number,
  endMinutes: number,
  title: string,
): string {
  const prefix = format === "heading" ? "#".repeat(headingLevel) : "-";
  return `${prefix} ${formatTimeRange(startMinutes, endMinutes)} ${title}`.trimEnd();
}

export function retimeTimeBoxLine(lineText: string, startMinutes: number, endMinutes: number): string {
  const parsed = parseTimeBoxLine(lineText);
  if (!parsed) throw new Error(`Not a time box line: ${lineText}`);
  const { from, to } = parsed.timeRange;
  return lineText.slice(0, from) + formatTimeRange(startMinutes, endMinutes) + lineText.slice(to);
}

export function findTimeBox(boxes: TimeBox[], reference: TimeBoxReference): TimeBox | null {
  const sameLine = boxes.find((box) => box.line === reference.line && box.lineText === reference.lineText);
  if (sameLine) return sameLine;
  const sameText = boxes.filter((box) => box.lineText === reference.lineText);
  return sameText.length === 1 ? sameText[0]! : null;
}

function findTimeBoxOrThrow(text: string, reference: TimeBoxReference, options: ParseOptions) {
  const parsed = parseNote(text, options);
  const box = findTimeBox(parsed.boxes, reference);
  if (!box) throw new Error(`Time box not found: ${reference.lineText}`);
  return { ...parsed, box };
}

function isListLike(line: string): boolean {
  return /^(\s+\S|[-*+]\s|\d+[.)]\s)/.test(line);
}

/** Whether two lines can sit directly on top of each other without a blank line in between. */
function joinsWithoutBlankLine(upper: string | undefined, lower: string | undefined): boolean {
  if (upper === undefined || lower === undefined) return true;
  if (upper.trim() === "" || lower.trim() === "") return true;
  return isListLike(upper) && isListLike(lower);
}

function spliceBlock(lines: string[], index: number, block: string[]): string[] {
  const before = lines.slice(0, index);
  const after = lines.slice(index);
  const result = [...before];
  if (!joinsWithoutBlankLine(before.at(-1), block[0])) result.push("");
  result.push(...block);
  if (!joinsWithoutBlankLine(block.at(-1), after[0])) result.push("");
  result.push(...after);
  return result;
}

/**
 * Inserts a block (time box line plus content) at its chronological position:
 * before the first time box that starts later, otherwise after the last time
 * box including all of its content.
 */
export function insertTimeBoxBlock(text: string, block: string[], options: EditOptions): string {
  const parsed = parseNote(text, options);
  const startMinutes = parseTimeBoxLine(block[0]!)?.startMinutes ?? 0;

  if (!parsed.section) {
    const lines = [...parsed.lines];
    while (lines.length > 0 && lines.at(-1)!.trim() === "") lines.pop();
    if (lines.length > 0) lines.push("");
    lines.push(`${"#".repeat(options.plannerHeadingLevel)} ${options.plannerHeading}`, "", ...block, "");
    return lines.join("\n");
  }

  const nextBox = parsed.boxes.find((box) => box.startMinutes > startMinutes);
  let index: number;
  if (nextBox) {
    index = nextBox.line;
  } else if (parsed.boxes.length > 0) {
    index = parsed.boxes.at(-1)!.endLine;
  } else {
    index = parsed.section.to;
    while (index > parsed.section.from && parsed.lines[index - 1]!.trim() === "") index--;
  }

  return spliceBlock(parsed.lines, index, block).join("\n");
}

export function insertTimeBox(
  text: string,
  newBox: { startMinutes: number; endMinutes: number; title: string },
  options: EditOptions,
): string {
  const line = formatTimeBoxLine(
    options.newTimeBoxFormat,
    options.plannerHeadingLevel + 1,
    newBox.startMinutes,
    newBox.endMinutes,
    newBox.title,
  );
  return insertTimeBoxBlock(text, [line], options);
}

/** Removes a time box with all of its content and returns the removed block. */
export function removeTimeBox(
  text: string,
  reference: TimeBoxReference,
  options: ParseOptions,
): { text: string; block: string[] } {
  const { lines, box } = findTimeBoxOrThrow(text, reference, options);
  const block = lines.slice(box.line, box.endLine);
  const remaining = [...lines.slice(0, box.line), ...lines.slice(box.endLine)];
  const previous = remaining[box.line - 1];
  if ((previous === undefined || previous.trim() === "") && remaining[box.line]?.trim() === "") {
    remaining.splice(box.line, 1);
  }
  return { text: remaining.join("\n"), block };
}

/** Changes the time range of a time box and moves its block to keep the planner in chronological order. */
export function retimeTimeBox(
  text: string,
  reference: TimeBoxReference,
  startMinutes: number,
  endMinutes: number,
  options: EditOptions,
): string {
  const { lines, box } = findTimeBoxOrThrow(text, reference, options);
  const updated = [...lines];
  updated[box.line] = retimeTimeBoxLine(box.lineText, startMinutes, endMinutes);
  return sortTimeBoxes(updated.join("\n"), options);
}

/**
 * Reorders time box blocks by start time. Each block keeps all of its content
 * and whether a blank line followed it. Text between blocks that does not
 * belong to any time box stays in place.
 */
export function sortTimeBoxes(text: string, options: ParseOptions): string {
  const { lines, boxes } = parseNote(text, options);
  const sorted = [...boxes].sort((a, b) => a.startMinutes - b.startMinutes);
  if (sorted.every((box, index) => box === boxes[index])) return text;

  const linesAfter = (index: number) => lines.slice(boxes[index]!.endLine, boxes[index + 1]!.line);
  const isBlank = (line: string) => line.trim() === "";
  const isFollowedByBlankLine = new Map(
    boxes.slice(0, -1).map((box, index) => [box, linesAfter(index).some(isBlank)]),
  );

  const result = lines.slice(0, boxes[0]!.line);
  sorted.forEach((box, slot) => {
    const block = lines.slice(box.line, box.endLine);
    if (!joinsWithoutBlankLine(result.at(-1), block[0])) result.push("");
    result.push(...block);

    if (slot === boxes.length - 1) {
      result.push(...lines.slice(boxes.at(-1)!.endLine));
      return;
    }
    const between = linesAfter(slot);
    if (!between.every(isBlank)) result.push(...between);
    else if (isFollowedByBlankLine.get(box)) result.push("");
  });
  return result.join("\n");
}

const taskRegExp = /^(\s*(?:[-*+]|\d+[.)])\s+\[)(.)(\])/;

export function toggleTask(text: string, lineIndex: number): string {
  const lines = text.split("\n");
  const line = lines[lineIndex];
  const match = line === undefined ? null : taskRegExp.exec(line);
  if (!line || !match) return text;
  const nextStatus = match[2] === " " ? "x" : " ";
  lines[lineIndex] = match[1] + nextStatus + match[3] + line.slice(match[0].length);
  return lines.join("\n");
}
