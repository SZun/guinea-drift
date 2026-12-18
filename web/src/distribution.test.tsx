import { expect, it } from "vitest";
import { distribution } from "./distribution";

it("ranks disconnected equal-area cells, counting all ties against active particles only", () => {
  const cloud = {
    lon: [-1, -1, -1, 1, 1, 2, 2, 0, 0, 0],
    lat: Array(10).fill(5),
    status: [...Array(8).fill("active"), "unreleased", "stranded"],
  };
  const { cells, regions, total } = distribution(cloud, 2);
  expect(total).toBe(8);
  expect(cells.map((c) => c.count)).toEqual([3, 2, 2, 1]);
  expect(cells[0].west).toBeLessThan(-1);
  expect(cells[0].east).toBeGreaterThan(-1);
  expect(cells[1].west).toBeGreaterThan(0);
  expect(regions).toEqual([
    { target: 50, count: 7, area: 12, threshold: 2 },
    { target: 75, count: 7, area: 12, threshold: 2 },
    { target: 95, count: 8, area: 16, threshold: 1 },
  ]);
});
it("keeps the same spherical area across latitude bands", () => {
  const { cells } = distribution(
    { lon: [0, 0], lat: [0, 60], status: ["active", "active"] },
    1,
  );
  const radians = Math.PI / 180;
  for (const { east, west, south, north } of cells) {
    expect(
      6371.0088 ** 2 *
        (east - west) *
        radians *
        (Math.sin(north * radians) - Math.sin(south * radians)),
    ).toBeCloseTo(1, 7);
  }
});
it("reports no regions without active markers, and bins stranded hotspots separately", () => {
  const cloud = {
    lon: [0, 0, 0],
    lat: [4, 4, 4],
    status: ["missing", "stranded", "stranded"],
  };
  expect(distribution(cloud, 1)).toEqual({ cells: [], regions: [], total: 0 });
  expect(distribution(cloud, 1, "stranded").cells[0].count).toBe(2);
});
