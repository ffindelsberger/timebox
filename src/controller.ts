import { Component, MarkdownRenderer, MarkdownView, Menu, Notice, type App, type PaneType, type TFile } from "obsidian";
import { readable, type Readable, type Writable } from "svelte/store";

import { findDailyNote, findOrCreateDailyNote } from "./daily-notes";
import { DAY_FORMAT } from "./days";
import type { DayPlanStore } from "./day-plan-store";
import { ConfirmModal, TitleModal } from "./modals";
import type { TimeboxSettings } from "./settings";
import {
  insertTimeBox,
  insertTimeBoxBlock,
  removeTimeBox,
  retimeTimeBox,
  retimeTimeBoxLine,
  toggleTask,
  type TimeBoxReference,
} from "./timebox/edit";
import type { TimeBox } from "./timebox/parse";

const NOW_REFRESH_INTERVAL_MS = 30_000;

export interface Now {
  day: string;
  minutes: number;
}

function readNow(): Now {
  const date = window.moment();
  return { day: date.format(DAY_FORMAT), minutes: date.hours() * 60 + date.minutes() };
}

/** Everything the planner views can do with the vault and the Obsidian UI. */
export class TimeboxController {
  readonly now: Readable<Now> = readable(readNow(), (set) => {
    const interval = window.setInterval(() => set(readNow()), NOW_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  });

  constructor(
    readonly app: App,
    readonly settings: Writable<TimeboxSettings>,
    readonly store: DayPlanStore,
    private readonly getSettings: () => TimeboxSettings,
  ) {}

  async createTimeBox(day: string, startMinutes: number, endMinutes: number) {
    const title = await new TitleModal(this.app).ask();
    if (title === null) return;
    const file = await findOrCreateDailyNote(day);
    await this.editNote(day, file, (text) => insertTimeBox(text, { startMinutes, endMinutes, title }, this.getSettings()));
  }

  async retimeTimeBox(sourceDay: string, box: TimeBox, targetDay: string, startMinutes: number, endMinutes: number) {
    const sourceFile = findDailyNote(sourceDay);
    if (!sourceFile) return;
    const reference = toReference(box);

    if (sourceDay === targetDay) {
      await this.editNote(sourceDay, sourceFile, (text) =>
        retimeTimeBox(text, reference, startMinutes, endMinutes, this.getSettings()),
      );
      return;
    }

    // Insert into the target note before removing from the source, so a failure never loses the content.
    let block: string[];
    try {
      block = removeTimeBox(await this.app.vault.read(sourceFile), reference, this.getSettings()).block;
    } catch (error) {
      new Notice(`Timebox: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    const retimedBlock = [retimeTimeBoxLine(block[0]!, startMinutes, endMinutes), ...block.slice(1)];
    const targetFile = await findOrCreateDailyNote(targetDay);
    const inserted = await this.editNote(targetDay, targetFile, (text) =>
      insertTimeBoxBlock(text, retimedBlock, this.getSettings()),
    );
    if (inserted) {
      await this.editNote(sourceDay, sourceFile, (text) => removeTimeBox(text, reference, this.getSettings()).text);
    }
  }

  async deleteTimeBox(day: string, box: TimeBox) {
    const file = findDailyNote(day);
    if (!file) return;
    if (box.content.trim() !== "") {
      const confirmed = await new ConfirmModal(
        this.app,
        `Delete "${box.title || "time box"}" and everything written in it?`,
      ).ask();
      if (!confirmed) return;
    }
    await this.editNote(day, file, (text) => removeTimeBox(text, toReference(box), this.getSettings()).text);
  }

  async toggleTask(day: string, line: number) {
    const file = findDailyNote(day);
    if (file) await this.editNote(day, file, (text) => toggleTask(text, line));
  }

  async openDailyNote(day: string) {
    const file = await findOrCreateDailyNote(day);
    await this.app.workspace.getLeaf(false).openFile(file);
  }

  async revealTimeBox(day: string, box: TimeBox) {
    const file = findDailyNote(day);
    if (!file) return;

    const existingLeaf = this.app.workspace
      .getLeavesOfType("markdown")
      .find((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === file.path);
    const leaf = existingLeaf ?? this.app.workspace.getLeaf(false);
    if (!existingLeaf) await leaf.openFile(file);
    this.app.workspace.setActiveLeaf(leaf, { focus: true });

    if (leaf.view instanceof MarkdownView) {
      const position = { line: box.line, ch: box.lineText.length };
      leaf.view.editor.setCursor(position);
      leaf.view.editor.scrollIntoView({ from: position, to: position }, true);
    }
  }

  showContextMenu(event: MouseEvent, day: string, box: TimeBox) {
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle("Show in daily note")
        .setIcon("file-text")
        .onClick(() => this.revealTimeBox(day, box)),
    );
    menu.addItem((item) =>
      item
        .setTitle("Delete time box")
        .setIcon("trash")
        .onClick(() => this.deleteTimeBox(day, box)),
    );
    menu.showAtMouseEvent(event);
  }

  /** Renders markdown into `element` and returns a function that cleans it up. */
  renderMarkdown(element: HTMLElement, markdown: string, sourcePath: string, onRendered: () => void): () => void {
    const component = new Component();
    component.load();
    element.empty();
    MarkdownRenderer.render(this.app, markdown, element, sourcePath, component).then(onRendered, (error) =>
      console.error("Timebox: failed to render markdown", error),
    );
    return () => component.unload();
  }

  openLink(linkText: string, sourcePath: string, newLeaf: PaneType | boolean) {
    void this.app.workspace.openLinkText(linkText, sourcePath, newLeaf);
  }

  /** Returns whether the edit was saved. Failures are shown as a notice. */
  private async editNote(day: string, file: TFile, edit: (text: string) => string): Promise<boolean> {
    try {
      const text = await this.app.vault.process(file, edit);
      this.store.setDayText(day, file, text);
      return true;
    } catch (error) {
      new Notice(`Timebox: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}

function toReference(box: TimeBox): TimeBoxReference {
  return { line: box.line, lineText: box.lineText };
}
