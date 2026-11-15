import { ItemView, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { mount, unmount } from "svelte";

import type { TimeboxController } from "../controller";
import { getDayOfDailyNote } from "../daily-notes";
import { today } from "../days";
import Planner from "./Planner.svelte";

export const VIEW_TYPE_TIMEBOX = "timebox-planner";

export type PlannerMode = "day" | "week";

interface PlannerExports {
  showDay: (day: string) => void;
}

export class TimeboxView extends ItemView {
  private planner: PlannerExports | null = null;
  private mode: PlannerMode = "day";

  constructor(
    leaf: WorkspaceLeaf,
    private readonly controller: TimeboxController,
  ) {
    super(leaf);
  }

  getViewType() {
    return VIEW_TYPE_TIMEBOX;
  }

  getDisplayText() {
    return "Timebox";
  }

  getIcon() {
    return "calendar-clock";
  }

  getState(): Record<string, unknown> {
    return { mode: this.mode };
  }

  async setState(state: { mode?: PlannerMode }, result: ViewStateResult) {
    if (state.mode && state.mode !== this.mode) {
      this.mode = state.mode;
      if (this.planner) await this.mountPlanner();
    }
    await super.setState(state, result);
  }

  async onOpen() {
    this.contentEl.addClass("timebox-view");
    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        const day = file ? getDayOfDailyNote(file) : null;
        if (day) this.planner?.showDay(day);
      }),
    );
    await this.mountPlanner();
  }

  async onClose() {
    await this.unmountPlanner();
  }

  private async mountPlanner() {
    await this.unmountPlanner();
    this.planner = mount(Planner, {
      target: this.contentEl,
      props: {
        controller: this.controller,
        initialMode: this.mode,
        initialDay: this.getActiveDailyNoteDay() ?? today(),
        onStateChange: ({ mode }: { mode: PlannerMode }) => {
          if (mode === this.mode) return;
          this.mode = mode;
          this.app.workspace.requestSaveLayout();
        },
      },
    }) as PlannerExports;
  }

  private getActiveDailyNoteDay(): string | null {
    const file = this.app.workspace.getActiveFile();
    return file ? getDayOfDailyNote(file) : null;
  }

  private async unmountPlanner() {
    if (this.planner) await unmount(this.planner);
    this.planner = null;
    this.contentEl.empty();
  }
}
