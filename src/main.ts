import { Plugin, TFile, type TAbstractFile } from "obsidian";
import { writable } from "svelte/store";

import { TimeboxController } from "./controller";
import { DayPlanStore, isMarkdownFile } from "./day-plan-store";
import { timeboxLines } from "./editor/timebox-lines";
import { createTimeboxCardsPostProcessor } from "./reading/timebox-cards";
import { DEFAULT_SETTINGS, TimeboxSettingTab, type TimeboxSettings } from "./settings";
import { TimeboxView, VIEW_TYPE_TIMEBOX, type PlannerMode } from "./view/timebox-view";

export default class TimeboxPlugin extends Plugin {
  settings: TimeboxSettings = DEFAULT_SETTINGS;
  private readonly settingsStore = writable(DEFAULT_SETTINGS);
  private store!: DayPlanStore;

  async onload() {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<TimeboxSettings> | null) };
    this.settingsStore.set(this.settings);
    this.store = new DayPlanStore(this.app, () => this.settings);
    const controller = new TimeboxController(this.app, this.settingsStore, this.store, () => this.settings);

    this.registerView(VIEW_TYPE_TIMEBOX, (leaf) => new TimeboxView(leaf, controller));
    this.addSettingTab(new TimeboxSettingTab(this.app, this));
    this.registerEditorExtension(timeboxLines(() => this.settings));
    this.registerMarkdownPostProcessor(
      createTimeboxCardsPostProcessor(
        () => this.settings,
        (path) => {
          const file = this.app.vault.getAbstractFileByPath(path);
          return file instanceof TFile ? file : null;
        },
      ),
    );

    const handleChange = (file: TAbstractFile) => {
      if (isMarkdownFile(file)) this.store.handleFileChange(file);
    };
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.vault.on("modify", handleChange));
      this.registerEvent(this.app.vault.on("create", handleChange));
      this.registerEvent(this.app.vault.on("delete", () => this.store.reloadAll()));
      this.registerEvent(this.app.vault.on("rename", () => this.store.reloadAll()));
      this.store.reloadAll();
    });

    this.addRibbonIcon("calendar-clock", "Open timebox day view", () => this.openView("day"));
    this.addCommand({ id: "open-day-view", name: "Open day view", callback: () => this.openView("day") });
    this.addCommand({ id: "open-week-view", name: "Open week view", callback: () => this.openView("week") });
  }

  async updateSettings(changes: Partial<TimeboxSettings>) {
    this.settings = { ...this.settings, ...changes };
    this.settingsStore.set(this.settings);
    await this.saveData(this.settings);
    this.store.reloadAll();
  }

  /** The day view lives in the right sidebar, the week view in a tab of the main area. */
  private async openView(mode: PlannerMode) {
    const { workspace } = this.app;
    const existing = workspace
      .getLeavesOfType(VIEW_TYPE_TIMEBOX)
      .find((leaf) => (leaf.view.getState() as { mode?: PlannerMode }).mode === mode);
    const leaf = existing ?? (mode === "day" ? workspace.getRightLeaf(false) : workspace.getLeaf("tab"));
    if (!leaf) return;
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE_TIMEBOX, active: true, state: { mode } });
    await workspace.revealLeaf(leaf);
  }
}
