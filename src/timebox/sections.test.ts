import { expect, test } from "vitest";

import { parseNote } from "./parse";
import { getCardPiece } from "./sections";

const note = [
  "# Day planner",
  "",
  "- 09:30 - 12:00 WIS",
  "- 13:20 - 16:30 WIS",
  "Continuation of the list item",
  "",
  "> [!NOTE] Callout",
  "> body",
  "",
  "Last paragraph",
  "",
].join("\n");
const { boxes } = parseNote(note, { plannerHeading: "Day planner", defaultDurationMinutes: 30 });

test("a piece inside one time box knows whether it starts or ends the card", () => {
  expect(getCardPiece(boxes, 2, 2)).toMatchObject({ box: boxes[0], isStart: true, isEnd: true });
  expect(getCardPiece(boxes, 3, 4)).toMatchObject({ box: boxes[1], isStart: true, isEnd: false });
  expect(getCardPiece(boxes, 6, 7)).toMatchObject({ box: boxes[1], isStart: false, isEnd: false });
  expect(getCardPiece(boxes, 9, 9)).toMatchObject({ box: boxes[1], isStart: false, isEnd: true });
});

test("a piece outside the time boxes or across two of them is not part of a card", () => {
  expect(getCardPiece(boxes, 0, 0)).toBeNull();
  expect(getCardPiece(boxes, 2, 4)).toBeNull();
});
