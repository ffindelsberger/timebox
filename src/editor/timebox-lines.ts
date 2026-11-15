import { RangeSetBuilder, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { editorInfoField } from "obsidian";

import { getDayOfDailyNote } from "../daily-notes";

import { parseNote, type ParseOptions } from "../timebox/parse";
import { formatTimeRange } from "../timebox/time";

/**
 * Marks the lines of every time box of a daily note in the editor, so styles can show where a
 * time box starts and ends. Every line of a box gets `timebox-line`, plus
 * `timebox-line-start` / `timebox-line-end` and `timebox-block-even` / `-odd`.
 * The time range on the first line gets `timebox-time`.
 */
export function timeboxLines(getOptions: () => ParseOptions): Extension {
  const buildDecorations = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    const file = view.state.field(editorInfoField, false)?.file;
    if (!file || !getDayOfDailyNote(file)) return builder.finish();
    const { doc } = view.state;
    const { boxes } = parseNote(doc.toString(), getOptions());

    boxes.forEach((box, index) => {
      const lastLine = Math.max(box.line, box.endLine - 1);
      const parity = index % 2 === 0 ? "timebox-block-even" : "timebox-block-odd";
      for (let line = box.line; line <= lastLine; line++) {
        const classes = ["timebox-line", parity];
        if (line === box.line) classes.push("timebox-line-start");
        if (line === lastLine) classes.push("timebox-line-end");
        const attributes: Record<string, string> = { class: classes.join(" ") };
        if (line === box.line) attributes["data-timebox-time"] = formatTimeRange(box.startMinutes, box.endMinutes);
        const { from } = doc.line(line + 1);
        builder.add(from, from, Decoration.line({ attributes }));
        if (line === box.line) {
          builder.add(from + box.timeRange.from, from + box.timeRange.to, Decoration.mark({ class: "timebox-time" }));
        }
      }
    });
    return builder.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }

      update(update: ViewUpdate) {
        if (update.docChanged) this.decorations = buildDecorations(update.view);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
