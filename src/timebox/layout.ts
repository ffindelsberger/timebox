export interface Placement {
  column: number;
  columnCount: number;
}

interface TimeRange {
  startMinutes: number;
  endMinutes: number;
}

/** Places overlapping time ranges side by side. Ranges that overlap share the same column count. */
export function placeSideBySide<T extends TimeRange>(items: T[]): Map<T, Placement> {
  const placements = new Map<T, Placement>();
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes);

  let group: T[] = [];
  let columnEnds: number[] = [];
  let groupEnd = -1;

  const closeGroup = () => {
    for (const item of group) placements.get(item)!.columnCount = columnEnds.length;
    group = [];
    columnEnds = [];
  };

  for (const item of sorted) {
    if (item.startMinutes >= groupEnd) closeGroup();
    let column = columnEnds.findIndex((end) => end <= item.startMinutes);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = item.endMinutes;
    groupEnd = Math.max(groupEnd, item.endMinutes);
    group.push(item);
    placements.set(item, { column, columnCount: 0 });
  }
  closeGroup();
  return placements;
}
