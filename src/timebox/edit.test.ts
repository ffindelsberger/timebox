import { describe, expect, test } from "vitest";

import { insertTimeBox, insertTimeBoxBlock, removeTimeBox, retimeTimeBox, toggleTask } from "./edit";
import { parseNote } from "./parse";

const options = {
  plannerHeading: "Day planner",
  plannerHeadingLevel: 1,
  defaultDurationMinutes: 30,
  newTimeBoxFormat: "list" as const,
};

const note = [
  "# Day planner",
  "",
  "- 09:00 - 10:00 WIS",
  "    - Read one paper",
  "- 10:10 - 11:20 WIW",
  "",
  "> Notes that belong to WIW",
  "",
  "# Notes",
  "other",
].join("\n");

function reference(text: string, title: string) {
  const box = parseNote(text, options).boxes.find((candidate) => candidate.title === title)!;
  return { line: box.line, lineText: box.lineText };
}

describe("insertTimeBox", () => {
  test("adds a later time box after all content of the previous time box", () => {
    const result = insertTimeBox(note, { startMinutes: 11 * 60 + 40, endMinutes: 14 * 60, title: "OpusDNS" }, options);

    expect(result).toBe(
      [
        "# Day planner",
        "",
        "- 09:00 - 10:00 WIS",
        "    - Read one paper",
        "- 10:10 - 11:20 WIW",
        "",
        "> Notes that belong to WIW",
        "",
        "- 11:40 - 14:00 OpusDNS",
        "",
        "# Notes",
        "other",
      ].join("\n"),
    );
  });

  test("adds an earlier time box before the time box that starts later", () => {
    const result = insertTimeBox(note, { startMinutes: 8 * 60, endMinutes: 8 * 60 + 30, title: "Plan" }, options);

    expect(result.split("\n").slice(0, 4)).toEqual(["# Day planner", "", "- 08:00 - 08:30 Plan", "- 09:00 - 10:00 WIS"]);
  });

  test("creates the planner section when it is missing", () => {
    const result = insertTimeBox("# Todays Actions\n", { startMinutes: 540, endMinutes: 600, title: "Work" }, options);

    expect(result).toBe("# Todays Actions\n\n# Day planner\n\n- 09:00 - 10:00 Work\n");
  });

  test("writes heading time boxes one level below the planner heading", () => {
    const result = insertTimeBox(
      "# Day planner\n",
      { startMinutes: 540, endMinutes: 600, title: "Work" },
      { ...options, newTimeBoxFormat: "heading" },
    );

    expect(result).toBe("# Day planner\n\n## 09:00 - 10:00 Work\n");
  });
});

describe("retimeTimeBox", () => {
  test("moves the time box together with its content to keep chronological order", () => {
    const result = retimeTimeBox(note, reference(note, "WIS"), 12 * 60, 13 * 60, options);

    expect(result).toBe(
      [
        "# Day planner",
        "",
        "- 10:10 - 11:20 WIW",
        "",
        "> Notes that belong to WIW",
        "",
        "- 12:00 - 13:00 WIS",
        "    - Read one paper",
        "",
        "# Notes",
        "other",
      ].join("\n"),
    );
  });

  test("only changes the time range when the order stays the same", () => {
    const result = retimeTimeBox(note, reference(note, "WIW"), 10 * 60 + 30, 12 * 60, options);

    expect(result).toBe(note.replace("10:10 - 11:20", "10:30 - 12:00"));
  });

  test("keeps tags and checkbox of the time box line", () => {
    const text = "# Day planner\n- [ ] #wis 09:30 - 11:00 WIS";

    const result = retimeTimeBox(text, reference(text, "WIS"), 600, 660, options);

    expect(result).toBe("# Day planner\n- [ ] #wis 10:00 - 11:00 WIS");
  });
});

describe("sortTimeBoxes after retiming", () => {
  test("keeps the blank lines of each block when reordering", () => {
    const text = [
      "# Day planner",
      "",
      "- 09:30 - 11:00 WIS",
      "    - [ ] Prepare document",
      "",
      "Text written below the entry.",
      "",
      "- 13:00 - 13:45 Lunch",
      "- 18:00 - 19:10 Write",
      "",
    ].join("\n");

    const result = retimeTimeBox(text, reference(text, "Write"), 8 * 60, 9 * 60, options);

    expect(result).toBe(
      [
        "# Day planner",
        "",
        "- 08:00 - 09:00 Write",
        "- 09:30 - 11:00 WIS",
        "    - [ ] Prepare document",
        "",
        "Text written below the entry.",
        "",
        "- 13:00 - 13:45 Lunch",
        "",
      ].join("\n"),
    );
  });
});

describe("removeTimeBox", () => {
  test("removes the time box with all of its content and returns it", () => {
    const { text, block } = removeTimeBox(note, reference(note, "WIW"), options);

    expect(block).toEqual(["- 10:10 - 11:20 WIW", "", "> Notes that belong to WIW"]);
    expect(text).toBe(["# Day planner", "", "- 09:00 - 10:00 WIS", "    - Read one paper", "", "# Notes", "other"].join("\n"));
  });

  test("a removed block can be inserted into another note", () => {
    const { block } = removeTimeBox(note, reference(note, "WIW"), options);

    const result = insertTimeBoxBlock("# Day planner\n- 12:00 - 13:00 Lunch", block, options);

    expect(result).toBe(
      ["# Day planner", "", "- 10:10 - 11:20 WIW", "", "> Notes that belong to WIW", "", "- 12:00 - 13:00 Lunch"].join("\n"),
    );
  });
});

describe("toggleTask", () => {
  test("toggles a nested task", () => {
    expect(toggleTask("a\n    - [ ] task", 1)).toBe("a\n    - [x] task");
    expect(toggleTask("- [x] task", 0)).toBe("- [ ] task");
  });
});
