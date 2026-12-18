import type { Frame } from "./types";

const radiusKm = 6371.0088;
const radians = Math.PI / 180;

interface Cell {
  west: number;
  east: number;
  south: number;
  north: number;
  count: number;
}

// Lambert cylindrical equal-area on a sphere. A fixed origin at Greenwich
// and the equator keeps the same grid when the user pans or changes frames.
export function distribution(
  frame: Pick<Frame, "lon" | "lat" | "status">,
  sideKm: number,
  fate: "active" | "stranded" = "active",
) {
  const bins = new Map<string, Cell>();
  let total = 0;
  const unit = sideKm / radiusKm;
  const latitude = (row: number) =>
    Math.asin(Math.max(-1, Math.min(1, row * unit))) / radians;
  frame.status.forEach((status, id) => {
    if (status !== fate) return;
    const col = Math.floor((frame.lon[id] * radians) / unit);
    const row = Math.floor(Math.sin(frame.lat[id] * radians) / unit);
    const key = col + "," + row;
    const cell = bins.get(key);
    if (cell) cell.count++;
    else
      bins.set(key, {
        west: (col * unit) / radians,
        east: ((col + 1) * unit) / radians,
        south: latitude(row),
        north: latitude(row + 1),
        count: 1,
      });
    total++;
  });
  const cells = [...bins.values()].sort((a, b) => b.count - a.count);
  let count = 0,
    index = 0;
  const regions =
    total === 0
      ? []
      : [50, 75, 95].map((target) => {
          while (count * 100 < target * total) count += cells[index++].count;
          const threshold = cells[index - 1].count;
          while (cells[index]?.count === threshold)
            count += cells[index++].count;
          return { target, count, area: index * sideKm ** 2, threshold };
        });
  return { cells, total, regions };
}
