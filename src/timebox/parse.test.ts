import { describe, expect, test } from "vitest";

import { getRenderableContent } from "./content";
import { parseNote } from "./parse";

const options = { plannerHeading: "Day planner", defaultDurationMinutes: 30 };

describe("parseNote", () => {
  test("text below a time box belongs to it until the next time box", () => {
    const note = [
      "# Todays Actions",
      "",
      "# Day planner",
      "",
      "- [ ] #uni 10:10 - 11:20 WIW",
      "    - Read papers",
      "",
      "> A quote that belongs to WIW",
      "> - with a list",
      "",
      "Some plain text",
      "- 11:40 - 14:00 OpusDNS",
      "",
    ].join("\n");

    const { boxes } = parseNote(note, options);

    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toMatchObject({
      line: 4,
      endLine: 11,
      title: "WIW",
      tags: ["#uni"],
      status: " ",
      startMinutes: 10 * 60 + 10,
      endMinutes: 11 * 60 + 20,
    });
    expect(boxes[0]!.content).toBe(
      "    - Read papers\n\n> A quote that belongs to WIW\n> - with a list\n\nSome plain text",
    );
    expect(boxes[1]).toMatchObject({ line: 11, endLine: 12, title: "OpusDNS", content: "" });
  });

  test("only reads time boxes inside the planner section", () => {
    const note = ["- 08:00 - 09:00 Outside", "# Day planner", "- 09:00 - 10:00 Inside", "# Notes", "text"].join(
      "\n",
    );

    const { boxes } = parseNote(note, options);

    expect(boxes.map((box) => box.title)).toEqual(["Inside"]);
    expect(boxes[0]!.endLine).toBe(3);
  });

  test("heading time boxes keep sub-headings and end at a heading of the same level", () => {
    const note = [
      "# Day planner",
      "## 09:00 - 10:00 Deep work",
      "### Goals",
      "- [ ] Write intro",
      "## Unrelated",
      "loose text",
      "## 10:00 - 11:00 Mail",
    ].join("\n");

    const { boxes } = parseNote(note, options);

    expect(boxes[0]).toMatchObject({ format: "heading", headingLevel: 2, endLine: 4 });
    expect(boxes[0]!.content).toBe("### Goals\n- [ ] Write intro");
    expect(boxes[1]).toMatchObject({ title: "Mail", line: 6 });
  });

  test("a time box without an end lasts until the next time box", () => {
    const note = ["# Day planner", "- 09:00 Start", "- 10:30 Next"].join("\n");

    const { boxes } = parseNote(note, options);

    expect(boxes[0]!.endMinutes).toBe(10 * 60 + 30);
    expect(boxes[1]!.endMinutes).toBe(11 * 60);
  });

  test("searches the whole note when no planner heading is configured", () => {
    const note = ["---", "a: 1", "---", "- 09:00 - 10:00 Work"].join("\n");

    const { boxes } = parseNote(note, { ...options, plannerHeading: "" });

    expect(boxes.map((box) => box.line)).toEqual([3]);
  });

  test("ignores indented time ranges, which are content of a time box", () => {
    const note = ["# Day planner", "- 09:00 - 12:00 Work", "  - 10:00 - 10:15 Call"].join("\n");

    const { boxes } = parseNote(note, options);

    expect(boxes).toHaveLength(1);
    expect(boxes[0]!.content).toBe("  - 10:00 - 10:15 Call");
  });
});

describe("getRenderableContent", () => {
  test("removes the list item indentation of children and finds task lines", () => {
    const note = ["# Day planner", "- 09:00 - 10:00 Work", "    - [ ] Child task", "        - Grandchild", "> - [x] quoted task"].join(
      "\n",
    );
    const box = parseNote(note, options).boxes[0]!;

    const { markdown, taskLines } = getRenderableContent(box);

    expect(markdown).toBe("- [ ] Child task\n    - Grandchild\n> - [x] quoted task");
    expect(taskLines).toEqual([2, 4]);
  });
});
