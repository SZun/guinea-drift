import { useMemo, useState } from "react";
import { Layers } from "lucide-react";
import { distribution } from "./distribution";
import type { Frame } from "./types";

// Nine cividis swatches sampled at equal intervals from Matplotlib.
const ramp = [
  "#00224e",
  "#1a386f",
  "#434e6c",
  "#61656f",
  "#7d7c78",
  "#9b9476",
  "#bcae6c",
  "#dec958",
  "#fee838",
];
const blank = { cells: [], regions: [], total: 0 };
export function useLayers(frame: Frame | undefined, textureAvailable = false) {
  const [layers, change] = useState({
    currents: !textureAvailable,
    texture: textureAvailable,
    reference: true,
    particles: true,
    trails: !textureAvailable,
    density: false,
    hotspots: false,
    target: 0,
    side: 1,
  });
  const { currents, particles, trails, density, hotspots, target, side } =
    layers;
  const active = useMemo(
    () => (frame && (density || target) ? distribution(frame, side) : blank),
    [frame, density, target, side],
  );
  const stranded = useMemo(
    () => (frame && hotspots ? distribution(frame, side, "stranded") : blank),
    [frame, hotspots, side],
  );
  const region = active.regions.find((r) => r.target === target);
  const peak = active.cells[0]?.count;
  const toggle = (
    label: string,
    key:
      | "reference"
      | "currents"
      | "texture"
      | "particles"
      | "trails"
      | "density"
      | "hotspots",
  ) => (
    <label>
      <input
        type="checkbox"
        checked={layers[key]}
        onChange={() => change({ ...layers, [key]: !layers[key] })}
      />
      {label}
    </label>
  );
  const controls = (
    <details className="chart-layers">
      <summary>
        <Layers size={15} />
        Layers
      </summary>
      <div className="layer-options">
        {toggle("Currents", "currents")}
        {toggle("Particles", "particles")}
        {toggle("Trails", "trails")}
        {toggle("Density", "density")}
        {textureAvailable && toggle("Current texture", "texture")}
        {textureAvailable && layers.texture && (
          <small>
            Release depth · Brighter water indicates faster flow. Streaks
            brighten downstream. Arrows give the speed scale. Faint broken
            streaks extend nearby currents into gaps for display only.
          </small>
        )}
        {toggle("Reference", "reference")}{" "}
        {toggle("Stranding hotspots", "hotspots")}
        <label>
          Containment
          <select
            value={target}
            onChange={(e) => change({ ...layers, target: +e.target.value })}
          >
            <option value={0}>Off</option>
            {[50, 75, 95].map((p) => (
              <option key={p} value={p}>
                {p}%
              </option>
            ))}
          </select>
        </label>
        <label>
          Grid spacing
          <select
            value={side}
            onChange={(e) => change({ ...layers, side: +e.target.value })}
          >
            {[0.5, 1, 2, 5].map((size) => (
              <option key={size} value={size}>
                {size} km cells
              </option>
            ))}
          </select>
        </label>
        {(density || target > 0) && (
          <small>
            Active markers only. Equal-area cells include ties. Coverage
            describes this run.
          </small>
        )}
        <small>Land and cities · Natural Earth</small>
      </div>
    </details>
  );
  const legend = (
    <>
      {density && peak > 0 && (
        <span>
          <i
            className="density-scale"
            style={{
              background: "linear-gradient(to right," + ramp.join(",") + ")",
            }}
          />{" "}
          {peak === 1 ? "1" : "1–" + peak} active / {side ** 2} km²
        </span>
      )}
      {(density || target > 0) && !active.total && (
        <span>No active particles</span>
      )}
      {region && (
        <>
          <span className="contour">{target}% target</span>
          <span>
            {region.count} / {active.total} active ·{" "}
            {Number(((100 * region.count) / active.total).toFixed(2))}% ·{" "}
            {region.area} km²
          </span>
        </>
      )}
      {hotspots && (
        <span className="hotspots">
          {stranded.total
            ? `Peak cell · ${stranded.cells[0].count} / ${stranded.total} stranded`
            : "No stranded particles"}
        </span>
      )}
    </>
  );
  function overlay(X: (lon: number) => number, Y: (lat: number) => number) {
    const fills = ramp.map(() => ""),
      squares = [];
    for (const cell of active.cells) {
      const d = `M${X(cell.west)} ${Y(cell.north)}H${X(cell.east)}V${Y(cell.south)}H${X(cell.west)}Z`;
      if (density)
        fills[
          peak === 1 ? 8 : Math.round((8 * (cell.count - 1)) / (peak - 1))
        ] += d;
      if (region && cell.count >= region.threshold) squares.push(d);
    }
    return (
      <>
        {density && (
          <g aria-label="Active density">
            {fills.map(
              (path, i) => path && <path key={i} d={path} fill={ramp[i]} />,
            )}
          </g>
        )}
        {region && (
          <path
            d={squares.join("")}
            aria-label={target + "% empirical region"}
            fill={density ? "none" : "#9c77ff72"}
            stroke="#e6d3ff"
            strokeWidth=".9"
          />
        )}
        {hotspots && (
          <g aria-label="Stranded occupancy" fill="#ff8657" stroke="#ffe0c4">
            {stranded.cells.map((c, i) => (
              <circle
                key={i}
                cx={X((c.west + c.east) / 2)}
                cy={Y((c.south + c.north) / 2)}
                r={12 * Math.sqrt(c.count / stranded.cells[0].count)}
                fillOpacity=".65"
              >
                <title>
                  {c.count} of {stranded.total} stranded in {side ** 2} km²
                </title>
              </circle>
            ))}
          </g>
        )}
      </>
    );
  }
  return {
    reference: layers.reference,
    texture: layers.texture,
    currents,
    trails,
    particles,
    controls,
    legend,
    overlay,
  };
}
