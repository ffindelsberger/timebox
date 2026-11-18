import type { MarkdownPostProcessorContext, TFile } from "obsidian";

import { getDayOfDailyNote } from "../daily-notes";
import { parseNote, timeRangeInTextRegExp, type ParseOptions, type TimeBox } from "../timebox/parse";
import { getCardPiece } from "../timebox/sections";

/**
 * Reading view draws a note in blocks (a list, a paragraph, a callout), so a
 * time box usually covers several blocks, and one list can hold the start of
 * more than one time box. Every block inside a time box gets card classes;
 * a list that holds time box lines gets them on each list item instead.
 */
export function createTimeboxCardsPostProcessor(
  getOptions: () => ParseOptions,
  getFile: (path: string) => TFile | null,
) {
  return (element: HTMLElement, context: MarkdownPostProcessorContext) => {
    const file = getFile(context.sourcePath);
    if (!file || !getDayOfDailyNote(file)) return;
    const section = context.getSectionInfo(element);
    if (!section) return;

    const { boxes } = parseNote(section.text, getOptions());
    const piece = getCardPiece(boxes, section.lineStart, section.lineEnd);
    if (piece) {
      addCardClasses(element, piece.box, boxes, piece.isStart, piece.isEnd);
      if (piece.isStart) markTimeRange(element);
      return;
    }

    const list = element.querySelector<HTMLElement>(":scope > ul, :scope > ol");
    if (list && boxes.some((box) => box.line >= section.lineStart && box.line <= section.lineEnd)) {
      markListItems(list, section.lineStart, section.lineEnd, boxes);
    }
  };
}

function addCardClasses(element: HTMLElement, box: TimeBox, boxes: TimeBox[], isStart: boolean, isEnd: boolean) {
  element.classList.add("timebox-card-part", boxes.indexOf(box) % 2 === 0 ? "timebox-block-even" : "timebox-block-odd");
  element.classList.toggle("timebox-card-start", isStart);
  element.classList.toggle("timebox-card-end", isEnd);
}

/** List item `data-line` values count from the first line of the list. */
function markListItems(list: HTMLElement, listStartLine: number, listEndLine: number, boxes: TimeBox[]) {
  const items = [...list.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
  items.forEach((item, index) => {
    const from = listStartLine + Number(item.dataset.line ?? 0);
    const nextItem = items[index + 1];
    const to = nextItem ? listStartLine + Number(nextItem.dataset.line ?? 0) - 1 : listEndLine;
    const box = boxes.find((candidate) => candidate.line <= from && from < Math.max(candidate.endLine, candidate.line + 1));
    if (!box) return;
    const boxEnd = Math.max(box.endLine, box.line + 1) - 1;
    addCardClasses(item, box, boxes, from === box.line, to >= boxEnd);
    if (from === box.line) markTimeRange(item);
  });
}

const REBUILD_WATCH_MS = 2000;

/**
 * Colours the time range of a time box line. Plugins such as Tasks rebuild
 * list items after this runs, so the line is watched for a short time and
 * coloured again if the rebuild removed the colour.
 */
function markTimeRange(element: HTMLElement) {
  wrapTimeRange(element);
  const observer = new MutationObserver(() => {
    if (element.querySelector(".timebox-time")) return;
    if (wrapTimeRange(element)) observer.disconnect();
  });
  observer.observe(element, { childList: true, subtree: true });
  window.setTimeout(() => observer.disconnect(), REBUILD_WATCH_MS);
}

/** Wraps the first time range in the element, so it can be coloured like in the editor. */
function wrapTimeRange(element: HTMLElement): boolean {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const match = timeRangeInTextRegExp.exec(text.data);
    if (!match) continue;
    const range = text.splitText(match.index);
    range.splitText(match[0].length);
    const wrapper = element.ownerDocument.createElement("span");
    wrapper.className = "timebox-time";
    range.replaceWith(wrapper);
    wrapper.append(range);
    return true;
  }
  return false;
}
