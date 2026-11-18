import { MINUTES_PER_DAY } from "./time";

export type TimeBoxFormat = "list" | "heading";

export interface ParseOptions {
  /** Heading text of the planner section. Empty means the whole note is searched. */
  plannerHeading: string;
  /** Duration for a time box written without an end time and without a following box. */
  defaultDurationMinutes: number;
}

export interface TimeBox {
  /** Index of the time box line in the note. */
  line: number;
  /** Exclusive end of the block (time box line plus content), trailing blank lines excluded. */
  endLine: number;
  lineText: string;
  format: TimeBoxFormat;
  /** Heading level for heading time boxes, 0 for list time boxes. */
  headingLevel: number;
  /** Checkbox character of a list time box written as a task, e.g. " " or "x". */
  status: string | null;
  tags: string[];
  title: string;
  startMinutes: number;
  endMinutes: number;
  /** Lines below the time box line that belong to it, joined with "\n". */
  content: string;
  /** Character range of the time range inside `lineText`. */
  timeRange: { from: number; to: number };
}

export interface PlannerSection {
  /** Line index of the planner heading, or null when the whole note is used. */
  headingLine: number | null;
  headingLevel: number;
  /** First line of the section content. */
  from: number;
  /** Exclusive end of the section. */
  to: number;
}

export interface ParsedNote {
  lines: string[];
  section: PlannerSection | null;
  boxes: TimeBox[];
}

const time = String.raw`(?:[01]?\d|2[0-4])[:.][0-5]\d`;
const timeRange = String.raw`(?<start>${time})(?:\s*[-–—]\s*(?<end>${time}))?(?=\s|$)`;
const leadingTags = String.raw`(?<tags>(?:#[^\s#]+\s+)*)`;

/** Finds a time range in rendered text, where the markdown around it is gone. */
export const timeRangeInTextRegExp = new RegExp(String.raw`${time}(?:\s*[-–—]\s*${time})?`);

const listTimeBoxRegExp = new RegExp(
  String.raw`^(?<marker>[-*+])\s+(?:\[(?<status>.)\]\s+)?${leadingTags}${timeRange}\s*(?<title>.*)$`,
  "d",
);
const headingTimeBoxRegExp = new RegExp(
  String.raw`^(?<hashes>#{1,6})\s+${leadingTags}${timeRange}\s*(?<title>.*)$`,
  "d",
);
const headingRegExp = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

export function parseMinutes(text: string): number {
  const [hours = "0", minutes = "0"] = text.split(/[:.]/);
  return Math.min(Number(hours) * 60 + Number(minutes), MINUTES_PER_DAY);
}

export function getHeading(line: string): { level: number; text: string } | null {
  const match = headingRegExp.exec(line);
  if (!match) return null;
  return { level: match[1]!.length, text: match[2]! };
}

interface TimeBoxLine {
  format: TimeBoxFormat;
  headingLevel: number;
  status: string | null;
  tags: string[];
  title: string;
  startMinutes: number;
  endMinutes: number | null;
  timeRange: { from: number; to: number };
}

export function parseTimeBoxLine(line: string): TimeBoxLine | null {
  const listMatch = listTimeBoxRegExp.exec(line);
  const headingMatch = listMatch ? null : headingTimeBoxRegExp.exec(line);
  const match = listMatch ?? headingMatch;
  if (!match?.groups || !match.indices?.groups) return null;

  const { start, end, tags = "", title = "", status } = match.groups;
  const startIndices = match.indices.groups.start!;
  const endIndices = match.indices.groups.end ?? startIndices;

  return {
    format: listMatch ? "list" : "heading",
    headingLevel: headingMatch ? match.groups.hashes!.length : 0,
    status: status ?? null,
    tags: tags.split(/\s+/).filter(Boolean),
    title: title.trim(),
    startMinutes: parseMinutes(start!),
    endMinutes: end === undefined ? null : parseMinutes(end),
    timeRange: { from: startIndices[0], to: endIndices[1] },
  };
}

function getFrontmatterEnd(lines: string[]): number {
  if (lines[0]?.trim() !== "---") return 0;
  const closing = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  return closing === -1 ? 0 : closing + 1;
}

export function findPlannerSection(lines: string[], plannerHeading: string): PlannerSection | null {
  const wanted = plannerHeading.trim().toLowerCase();
  if (wanted === "") {
    return { headingLine: null, headingLevel: 0, from: getFrontmatterEnd(lines), to: lines.length };
  }

  const headingLine = lines.findIndex((line) => getHeading(line)?.text.trim().toLowerCase() === wanted);
  if (headingLine === -1) return null;

  const headingLevel = getHeading(lines[headingLine]!)!.level;
  let to = lines.length;
  for (let index = headingLine + 1; index < lines.length; index++) {
    const heading = getHeading(lines[index]!);
    if (heading && heading.level <= headingLevel && !parseTimeBoxLine(lines[index]!)) {
      to = index;
      break;
    }
  }
  return { headingLine, headingLevel, from: headingLine + 1, to };
}

function trimTrailingBlankLines(lines: string[], from: number, to: number): number {
  let end = to;
  while (end > from && lines[end - 1]!.trim() === "") end--;
  return end;
}

/**
 * A time box owns every line below it until the next time box, the end of the
 * planner section, or a heading that closes it (any heading for a list time
 * box, a heading of the same or a higher level for a heading time box).
 */
function closesTimeBox(line: string, box: TimeBoxLine): boolean {
  const heading = getHeading(line);
  if (!heading) return false;
  return box.format === "list" || heading.level <= box.headingLevel;
}

export function parseNote(text: string, options: ParseOptions): ParsedNote {
  const lines = text.split("\n");
  const section = findPlannerSection(lines, options.plannerHeading);
  if (!section) return { lines, section, boxes: [] };

  const found: { line: number; endLine: number; parsed: TimeBoxLine }[] = [];
  for (let index = section.from; index < section.to; index++) {
    const line = lines[index]!;
    const parsed = parseTimeBoxLine(line);
    const current = found.at(-1);
    if (parsed) {
      if (current && current.endLine === -1) current.endLine = index;
      found.push({ line: index, endLine: -1, parsed });
    } else if (current && current.endLine === -1 && closesTimeBox(line, current.parsed)) {
      current.endLine = index;
    }
  }

  const boxes = found.map(({ line, endLine, parsed }, index): TimeBox => {
    const blockEnd = trimTrailingBlankLines(lines, line + 1, endLine === -1 ? section.to : endLine);
    const nextStart = found[index + 1]?.parsed.startMinutes;
    const fallbackEnd =
      nextStart !== undefined && nextStart > parsed.startMinutes
        ? nextStart
        : parsed.startMinutes + options.defaultDurationMinutes;
    let endMinutes = parsed.endMinutes ?? fallbackEnd;
    // Time boxes that cross midnight are shown until the end of their day.
    if (endMinutes <= parsed.startMinutes) endMinutes = MINUTES_PER_DAY;

    return {
      line,
      endLine: blockEnd,
      lineText: lines[line]!,
      format: parsed.format,
      headingLevel: parsed.headingLevel,
      status: parsed.status,
      tags: parsed.tags,
      title: parsed.title,
      startMinutes: parsed.startMinutes,
      endMinutes: Math.min(endMinutes, MINUTES_PER_DAY),
      content: lines.slice(line + 1, blockEnd).join("\n"),
      timeRange: parsed.timeRange,
    };
  });

  return { lines, section, boxes };
}
