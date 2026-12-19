import type { CurrentModel } from "./types";
import { modelRoute } from "./models";
import { requestData } from "./browserEngine";
import { useEffect, useState } from "react";
export interface CurrentGrid {
  model?: CurrentModel;
  depth: number;
  sha256: string;
  lon: number[];
  lat: number[];
  times: string[];
  uv: (number | null)[][];
}
function locate(axis: number[], value: number) {
  let a = 0,
    b = axis.length - 1;
  if (value < axis[a] || value > axis[b]) return;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (axis[m] > value) b = m;
    else a = m;
  }
  return { i: a, w: (value - axis[a]) / (axis[b] - axis[a]) };
}
export function velocityAt(grid: CurrentGrid, time: string, factor: number) {
  const t = locate(
    grid.times.map((x) => Date.parse(x)),
    Date.parse(time),
  );
  if (!t) return;
  return (lon: number, lat: number) => {
    const x = locate(grid.lon, lon),
      y = locate(grid.lat, lat);
    if (!x || !y) return;
    let u = 0,
      v = 0;
    for (let k = 0; k <= 1; k++)
      for (let j = 0; j <= 1; j++)
        for (let i = 0; i <= 1; i++) {
          const weight =
            (i ? x.w : 1 - x.w) * (j ? y.w : 1 - y.w) * (k ? t.w : 1 - t.w);
          if (!weight) continue;
          const row = grid.uv[t.i + k],
            idx = ((y.i + j) * grid.lon.length + x.i + i) * 2;
          const east = row[idx],
            north = row[idx + 1];
          if (east === null || north === null) return;
          u += weight * east;
          v += weight * north;
        }
    return [u * factor, v * factor];
  };
}

export interface FieldSpec {
  model?: CurrentModel;
  time?: string;
  depth: number;
  factor: number;
  digest: string;
}
export async function fetchCurrentGrid(
  { depth, digest, model }: Pick<FieldSpec, "depth" | "digest" | "model">,
  signal: AbortSignal,
): Promise<CurrentGrid> {
  const load = async () => {
    const response = await requestData(
      modelRoute("/metadata/current?depth_m=" + depth, model),
      {
        signal,
      },
    );
    if (!response.ok) throw Error("Current grid unavailable");
    return response;
  };

  const response = await load().catch((error) => {
    if (signal.aborted) throw error;
    return load();
  });
  const value: CurrentGrid = await response.json();
  if (value.sha256 !== digest || value.depth !== depth)
    throw Error("Current grid does not match the selected source or depth.");
  return model ? { ...value, model } : value;
}

export function useCurrentGrid(
  field?: FieldSpec,
  attempt = 0,
  initialGrid?: CurrentGrid,
) {
  const model = field?.model,
    depth = field?.depth,
    digest = field?.digest;
  // Keep the last verified field visible while the next depth loads.
  const [grid, save] = useState<CurrentGrid>();
  const [failure, fail] = useState<{
    depth: number;
    digest: string;
    attempt: number;
  }>();
  const prepared = initialGrid?.sha256 === digest ? initialGrid : undefined;
  const displayed =
    prepared?.depth === depth || grid?.sha256 !== digest ? prepared : grid;
  const ready = displayed !== undefined && displayed.depth === depth;
  const valid =
    depth !== undefined && Number.isFinite(depth) && depth >= 0 && depth <= 30;
  useEffect(() => {
    fail(undefined);
    if (!valid || !digest || ready) return;
    const controller = new AbortController();
    fetchCurrentGrid({ depth, digest, model }, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          save(value);
          fail(undefined);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail({ depth, digest, attempt });
      });
    return () => controller.abort();
  }, [depth, digest, attempt, ready, valid, model]);
  const failed =
    failure !== undefined &&
    failure.depth === depth &&
    failure.digest === digest &&
    failure.attempt === attempt;
  return { grid: displayed, failed, pending: valid && !ready && !failed };
}

// Display only. The historical field and simulation retain every missing value.
export function coastalTexture(grid: CurrentGrid): CurrentGrid {
  const width = grid.lon.length;
  const uv = grid.uv.map((row) => {
    let values = row;
    // HYCOM's rows are twice as dense as its columns. GLORYS is square.
    const square = grid.model !== undefined && grid.model !== "hycom";
    for (let pass = 1; pass <= (square ? 3 : 6); pass++) {
      const next = values.slice();
      for (let i = 0; i < values.length; i += 2) {
        if (values[i] !== null && values[i + 1] !== null) continue;
        const column = (i / 2) % width;
        const neighbors = [i - 2 * width, i + 2 * width];
        if (square || pass % 2 === 0) {
          if (column > 0) neighbors.push(i - 2);
          if (column < width - 1) neighbors.push(i + 2);
        }
        let east = 0,
          north = 0,
          count = 0;
        for (const j of neighbors) {
          const u = values[j],
            v = values[j + 1];
          if (u == null || v == null) continue;
          east += u;
          north += v;
          count++;
        }
        if (count) {
          next[i] = east / count;
          next[i + 1] = north / count;
        }
      }
      values = next;
    }
    return values;
  });
  return { ...grid, uv };
}

// Four samples in the Shoal speed ramp, spaced by 1/3.55 m/s.
const ramp = [
  [4, 23, 55],
  [8, 51, 90],
  [7, 89, 117],
  [18, 131, 137],
];
interface Bounds {
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  width: number;
  height: number;
}
export function paintField(
  visible: HTMLCanvasElement,
  buffer: HTMLCanvasElement,
  grid: CurrentGrid,
  texture: CurrentGrid,
  time: string,
  factor: number,
  { cx, cy, sx, sy, width, height }: Bounds,
) {
  const sample = velocityAt(texture, time, factor);
  const original = velocityAt(grid, time, factor);
  const target = visible.getContext("2d");
  if (!sample || !original || !target) return;
  // Render both speed and streaks offscreen. Resizing a canvas, even to
  // its current size, discards its contents immediately.
  const ratio = Math.min(2, devicePixelRatio);
  buffer.width = Math.round(width * ratio);
  buffer.height = Math.round(height * ratio);
  const ctx = buffer.getContext("2d");
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  const point = (x: number, y: number) =>
    sample(cx + (x - width / 2) / sx, cy - (y - height / 2) / sy);
  const raster = document.createElement("canvas");
  raster.width = Math.ceil(width / 6);
  raster.height = Math.ceil(height / 6);
  const rasterContext = raster.getContext("2d");
  if (!rasterContext) return;
  const image = rasterContext.createImageData(raster.width, raster.height);
  for (let y = 0; y < raster.height; y++)
    for (let x = 0; x < raster.width; x++) {
      const v = point(x * 6 + 3, y * 6 + 3);
      if (!v) continue;
      const p = Math.min(2.999, Math.hypot(...v) * 3.55),
        k = Math.floor(p),
        index = (y * raster.width + x) * 4;
      for (let i = 0; i < 3; i++)
        image.data[index + i] =
          ramp[k][i] + (ramp[k + 1][i] - ramp[k][i]) * (p - k);
      image.data[index + 3] = 255;
    }
  rasterContext.putImageData(image, 0, 0);
  ctx.drawImage(raster, 0, 0, raster.width * 6, raster.height * 6);
  // Stable pseudorandom sample locations. Stroke brightness increases downstream.
  let seed = 9182;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.lineCap = "round";
  for (let i = 0; i < (width * height) / 192; i++) {
    let x = random() * width,
      y = random() * height;
    const mult = (12 + random() * 55) / 4,
      alpha = (0.14 + random() * 0.54) * 0.86,
      weight = 0.45 + random() * 0.75;
    const v = point(x, y);
    if (!v || (!v[0] && !v[1])) continue;
    let estimated = !original(
      cx + (x - width / 2) / sx,
      cy - (y - height / 2) / sy,
    );
    ctx.lineWidth = weight;
    for (let j = 1; j <= 4; j++) {
      const endX = x + v[0] * mult,
        endY = y - v[1] * mult;
      if (!point(endX, endY)) break;
      // A streak that enters a gap must not imply support beyond its origin.
      estimated ||= !original(
        cx + (endX - width / 2) / sx,
        cy - (endY - height / 2) / sy,
      );
      ctx.strokeStyle = estimated ? "#a0d7ed" : "#84ede8";
      ctx.globalAlpha = ((alpha * j) / 4) * (estimated ? 0.95 : 1);
      ctx.beginPath();
      ctx.moveTo(x, y);
      if (estimated) ctx.lineTo(x + 0.7 * (endX - x), y + 0.7 * (endY - y));
      else ctx.lineTo(endX, endY);
      ctx.stroke();
      x = endX;
      y = endY;
    }
  }

  if (visible.width !== buffer.width) visible.width = buffer.width;
  if (visible.height !== buffer.height) visible.height = buffer.height;
  // Replace transparent masked cells too, without clearing the live layer first.
  target.globalCompositeOperation = "copy";
  target.drawImage(buffer, 0, 0);
}
