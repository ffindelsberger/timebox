import { TFile, type App } from "obsidian";
import { writable, type Writable } from "svelte/store";

import { findDailyNote, getDayOfDailyNote } from "./daily-notes";
import type { TimeboxSettings } from "./settings";
import { parseNote, type TimeBox } from "./timebox/parse";

export interface DayPlan {
  file: TFile | null;
  boxes: TimeBox[];
}

/** Time boxes of every day a view has asked for, kept in sync with the daily notes. */
export class DayPlanStore {
  readonly plans: Writable<Record<string, DayPlan>> = writable({});
  private readonly loadedDays = new Set<string>();

  constructor(
    private readonly app: App,
    private readonly getSettings: () => TimeboxSettings,
  ) {}

  load(days: string[]) {
    for (const day of days) {
      if (this.loadedDays.has(day)) continue;
      this.loadedDays.add(day);
      void this.refreshDay(day);
    }
  }

  reloadAll() {
    for (const day of this.loadedDays) void this.refreshDay(day);
  }

  handleFileChange(file: TFile) {
    const day = getDayOfDailyNote(file);
    if (day && this.loadedDays.has(day)) void this.refreshDay(day);
  }

  setDayText(day: string, file: TFile, text: string) {
    this.setPlan(day, { file, boxes: parseNote(text, this.getSettings()).boxes });
  }

  async refreshDay(day: string) {
    const file = findDailyNote(day);
    if (!file) {
      this.setPlan(day, { file: null, boxes: [] });
      return;
    }
    this.setDayText(day, file, await this.app.vault.cachedRead(file));
  }

  private setPlan(day: string, plan: DayPlan) {
    this.plans.update((plans) => ({ ...plans, [day]: plan }));
  }
}

export function isMarkdownFile(file: unknown): file is TFile {
  return file instanceof TFile && file.extension === "md";
}
