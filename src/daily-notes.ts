import type { TFile } from "obsidian";
import { createDailyNote, getAllDailyNotes, getDailyNote, getDateFromFile } from "obsidian-daily-notes-interface";

import { DAY_FORMAT } from "./days";

export function findDailyNote(day: string): TFile | null {
  try {
    return getDailyNote(window.moment(day, DAY_FORMAT), getAllDailyNotes());
  } catch {
    // getAllDailyNotes throws when the daily notes folder does not exist yet.
    return null;
  }
}

export async function findOrCreateDailyNote(day: string): Promise<TFile> {
  const file = findDailyNote(day) ?? (await createDailyNote(window.moment(day, DAY_FORMAT)));
  if (!file) throw new Error(`Could not create the daily note for ${day}`);
  return file;
}

export function getDayOfDailyNote(file: TFile): string | null {
  return getDateFromFile(file, "day")?.format(DAY_FORMAT) ?? null;
}
