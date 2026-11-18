import type { TimeBox } from "./parse";

export interface CardPiece {
  box: TimeBox;
  /** The piece holds the time box line. */
  isStart: boolean;
  /** The piece holds the last line of the time box. */
  isEnd: boolean;
}

/**
 * Finds the time box a rendered piece of a note belongs to. `from` and `to`
 * are the first and the last line of the piece. Returns null when the piece is
 * outside every time box or spans more than one.
 */
export function getCardPiece(boxes: TimeBox[], from: number, to: number): CardPiece | null {
  const box = boxes.find((candidate) => candidate.line <= from && to < Math.max(candidate.endLine, candidate.line + 1));
  if (!box) return null;
  return { box, isStart: from === box.line, isEnd: to >= Math.max(box.endLine, box.line + 1) - 1 };
}
