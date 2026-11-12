import { expect, test } from "vitest";

import { placeSideBySide } from "./layout";

test("overlapping time ranges get separate columns, others use the full width", () => {
  const morning = { startMinutes: 540, endMinutes: 600 };
  const call = { startMinutes: 570, endMinutes: 630 };
  const lunch = { startMinutes: 720, endMinutes: 780 };

  const placements = placeSideBySide([lunch, call, morning]);

  expect(placements.get(morning)).toEqual({ column: 0, columnCount: 2 });
  expect(placements.get(call)).toEqual({ column: 1, columnCount: 2 });
  expect(placements.get(lunch)).toEqual({ column: 0, columnCount: 1 });
});
