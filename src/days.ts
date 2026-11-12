export const DAY_FORMAT = "YYYY-MM-DD";

export function today(): string {
  return window.moment().format(DAY_FORMAT);
}

export function addDays(day: string, amount: number): string {
  return window.moment(day, DAY_FORMAT).add(amount, "days").format(DAY_FORMAT);
}

export function getWeekDays(day: string, firstDayOfWeek: "monday" | "sunday"): string[] {
  const date = window.moment(day, DAY_FORMAT);
  const firstDayIndex = firstDayOfWeek === "monday" ? 1 : 0;
  const offset = (date.day() - firstDayIndex + 7) % 7;
  const weekStart = date.subtract(offset, "days").format(DAY_FORMAT);
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

export function formatDay(day: string, format: string): string {
  return window.moment(day, DAY_FORMAT).format(format);
}
