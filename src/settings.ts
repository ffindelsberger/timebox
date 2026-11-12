import { App, PluginSettingTab, Setting } from "obsidian";

import type { TimeBoxFormat } from "./timebox/parse";
import type TimeboxPlugin from "./main";

export interface TimeboxSettings {
  plannerHeading: string;
  plannerHeadingLevel: number;
  newTimeBoxFormat: TimeBoxFormat;
  defaultDurationMinutes: number;
  snapStepMinutes: number;
  hourHeightPixels: number;
  startHour: number;
  firstDayOfWeek: "monday" | "sunday";
}

export const DEFAULT_SETTINGS: TimeboxSettings = {
  plannerHeading: "Day planner",
  plannerHeadingLevel: 1,
  newTimeBoxFormat: "list",
  defaultDurationMinutes: 30,
  snapStepMinutes: 10,
  hourHeightPixels: 60,
  startHour: 8,
  firstDayOfWeek: "monday",
};

export class TimeboxSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: TimeboxPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    const settings = this.plugin.settings;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Planner heading")
      .setDesc("Time boxes are read from this section of the daily note. Leave empty to use the whole note.")
      .addText((text) =>
        text.setValue(settings.plannerHeading).onChange((value) => this.plugin.updateSettings({ plannerHeading: value })),
      );

    new Setting(containerEl)
      .setName("Planner heading level")
      .setDesc("Used when the heading has to be added to a daily note.")
      .addDropdown((dropdown) =>
        dropdown
          .addOptions({ "1": "#", "2": "##", "3": "###", "4": "####", "5": "#####" })
          .setValue(String(settings.plannerHeadingLevel))
          .onChange((value) => this.plugin.updateSettings({ plannerHeadingLevel: Number(value) })),
      );

    new Setting(containerEl)
      .setName("Format of new time boxes")
      .setDesc("Both formats are always recognized. Headings make it easy to fold a time box in the note.")
      .addDropdown((dropdown) =>
        dropdown
          .addOptions({ list: "List item: - 09:00 - 10:00 Title", heading: "Heading: ## 09:00 - 10:00 Title" })
          .setValue(settings.newTimeBoxFormat)
          .onChange((value) => this.plugin.updateSettings({ newTimeBoxFormat: value as TimeBoxFormat })),
      );

    this.addNumberSetting("Snap to minutes", "Times are rounded to this step while drawing and dragging.", "snapStepMinutes", 1, 60);
    this.addNumberSetting(
      "Default duration in minutes",
      "Used when you click instead of drawing, and for time boxes written without an end time.",
      "defaultDurationMinutes",
      5,
      600,
    );
    this.addNumberSetting("Hour height in pixels", "Zoom of the timeline.", "hourHeightPixels", 30, 300);
    this.addNumberSetting("Start hour", "The timeline scrolls to this hour when it does not show today.", "startHour", 0, 23);

    new Setting(containerEl).setName("First day of the week").addDropdown((dropdown) =>
      dropdown
        .addOptions({ monday: "Monday", sunday: "Sunday" })
        .setValue(settings.firstDayOfWeek)
        .onChange((value) => this.plugin.updateSettings({ firstDayOfWeek: value as TimeboxSettings["firstDayOfWeek"] })),
    );
  }

  private addNumberSetting(
    name: string,
    description: string,
    key: "snapStepMinutes" | "defaultDurationMinutes" | "hourHeightPixels" | "startHour",
    min: number,
    max: number,
  ) {
    new Setting(this.containerEl)
      .setName(name)
      .setDesc(description)
      .addText((text) => {
        text.inputEl.type = "number";
        text.setValue(String(this.plugin.settings[key])).onChange((value) => {
          const parsed = Number(value);
          if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
            void this.plugin.updateSettings({ [key]: parsed });
          }
        });
      });
  }
}
