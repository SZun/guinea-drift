import { toCanvas } from "html-to-image";
import "./exchange.css";
import { useState } from "react";
import type { Metadata, Run, Result } from "./types";

const schema = "guinea-drift/run-v1";
export function saveRun(result: Result, meta: Metadata) {
  return JSON.stringify(
    {
      schema,
      sha256: result.sha256 ?? meta.sha256,
      engine: result.engine ?? meta.engine,
      source: meta.source,
      config: result.config,
    },
    null,
    2,
  );
}

export function replay(text: string, meta: Metadata): Run {
  const saved = JSON.parse(text);
  if (saved?.schema !== schema)
    throw new Error("Select a Guinea Drift run JSON file.");
  if (!meta.sha256 || saved.sha256 !== meta.sha256)
    throw new Error("This run needs a different historical cache.");
  if (saved.engine !== meta.engine)
    throw new Error("This run needs another OpenDrift version.");
  const c = saved.config;
  const [west, south, east, north] = meta.bounds;
  const within = (x: number, min: number, max: number) =>
    Number.isFinite(x) && x >= min && x <= max;
  if (
    !c ||
    Object.keys(c).some((key) => !Object.hasOwn(meta.defaults, key)) ||
    Object.entries(meta.defaults).some(([key, value]) =>
      value === null
        ? c[key] !== null && !Number.isFinite(c[key])
        : typeof value !== typeof c[key],
    ) ||
    (c.mode !== undefined &&
      !["rescue", "larvae", "ensemble", "debris"].includes(c.mode)) ||
    (c.method !== undefined && !["euler", "rk4"].includes(c.method)) ||
    (c.second_lon == null) !== (c.second_lat == null) ||
    (c.second_lon != null &&
      (!within(c.second_lon, west, east) ||
        !within(c.second_lat, south, north))) ||
    !within(c.lon, west, east) ||
    !within(c.lat, south, north) ||
    !Number.isInteger(c.count) ||
    !within(c.count, 1, 10000) ||
    !Number.isInteger(c.seed) ||
    !within(c.seed, 0, 2147483647) ||
    !Number.isInteger(c.hours) ||
    !within(c.hours, 1, 48) ||
    !within(
      Date.parse(c.start),
      Date.parse(meta.start),
      Date.parse(meta.end) - c.hours * 3600000,
    ) ||
    !within(c.spread_m, 0, 3000) ||
    !within(c.kh_m2_s, 0, 100) ||
    !within(c.depth_m, 0, 30) ||
    !within(c.kz_m2_s, 0, c.depth_m ? 0.005 : 0) ||
    !Number.isInteger(c.step_s) ||
    !within(c.step_s, 60, 600) ||
    3600 % c.step_s !== 0
  )
    throw new Error(
      "Invalid run settings or start outside the historical period.",
    );
  return c;
}

type Tracks = Result & { particle_ids?: number[] };

function identity(data: Tracks, i: number) {
  const member = data.member_ids?.[i] ?? 0;
  return {
    source_id: data.source_ids?.[i],
    member_id: member,
    released_hour: data.released_hour?.[i] ?? 0,
    settlement_id: data.settlement_ids?.[i],
    current_factor: data.member_factors?.[member],
    weight: data.weight_per_particle,
  };
}

export function trajectories(data: Tracks) {
  const header = [
    "particle_id",
    "time_utc",
    "longitude_deg",
    "latitude_deg",
    "depth_m",
    "status",
    ...Object.keys(identity(data, 0)),
  ];
  const ids = data.frames[0].lon.map((_, i) =>
    Object.values(identity(data, i)),
  );
  const rows = [header.join(",")];
  for (const frame of data.frames) {
    frame.lon.forEach((lon, i) => {
      const coordinates =
        frame.status[i] === "unreleased"
          ? [null, null, null]
          : [lon, frame.lat[i], frame.depth_m[i]];
      rows.push(
        [
          data.particle_ids?.[i] ?? i,
          frame.time,
          ...coordinates,
          frame.status[i],
          ...ids[i],
        ].join(","),
      );
    });
  }
  return rows.join("\n") + "\n";
}

export function paths(data: Tracks) {
  const features = data.frames[0].lon.map((_, i) => {
    const released = data.frames.filter((f) => f.status[i] !== "unreleased");
    const coordinates = released.map((f) => [f.lon[i], f.lat[i]]);
    return {
      type: "Feature",
      id: data.particle_ids?.[i] ?? i,
      geometry:
        coordinates.length > 1
          ? { type: "LineString", coordinates }
          : coordinates.length
            ? { type: "Point", coordinates: coordinates[0] }
            : null,
      properties: {
        ...identity(data, i),
        time: released.map((f) => f.time),
        status: released.map((f) => f.status[i]),
        depth_m: released.map((f) => f.depth_m[i]),
      },
    };
  });
  return JSON.stringify({ type: "FeatureCollection", features });
}

function report(data: Result, meta: Metadata, index: number) {
  const frame = data.frames[index];
  return [
    "Guinea Drift | Historical transport",
    "Educational simulation only. Never use for rescue decisions.",
    meta.source + " · OpenDrift " + meta.engine,
    "Cache SHA-256 " + meta.sha256,
    "Start " + data.config.start + " · End " + data.frames.at(-1)!.time,
    "Selected hour +" + index + " · " + frame.time,
    "Rejected release draws " + data.rejected,
    "Cloud statistics use active markers only. RMS radius is in metres.",
    ...Object.entries(frame.stats).map(
      ([name, value]) => name + "   " + (value ?? "unavailable"),
    ),
    "Reference " + frame.reference.join(", ") + " · " + frame.reference_status,
    "Marker counts describe this simulation only. They do not estimate forecast confidence.",
    "Run settings",
    JSON.stringify(data.config, null, 2),
  ].join("\n");
}

function download(blob: Blob, extension: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "guinea-drift." + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

async function netcdf(config: Run) {
  const res = await fetch("/netcdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Cannot generate NetCDF. Check the local server.",
    );
  }
  return res.blob();
}

// html-to-image clones SVG as a single subtree. Inline its paint and
// convert nested canvas pixels before serialization, leaving the live map alone.
export function snapshotCopy(chart: HTMLElement) {
  const copy = chart.cloneNode(true) as HTMLElement;
  const originals = chart.querySelectorAll("svg *");
  copy.querySelectorAll<SVGElement>("svg *").forEach((node, i) => {
    const paint = getComputedStyle(originals[i]);
    for (const prop of [
      "fill",
      "stroke",
      "stroke-width",
      "stroke-dasharray",
      "paint-order",
      "font-size",
      "font-weight",
      "opacity",
    ]) {
      node.style.setProperty(prop, paint.getPropertyValue(prop));
    }
  });
  const pixels = chart.querySelector("canvas");
  const layer = copy.querySelector("foreignObject");
  if (pixels && layer) {
    const image = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "image",
    );
    image.setAttribute("href", pixels.toDataURL());
    for (const key of ["x", "y", "width", "height"])
      image.setAttribute(key, layer.getAttribute(key) ?? "0");
    layer.replaceWith(image);
  }
  copy
    .querySelectorAll(".chart-layers,.chart-tools")
    .forEach((el) => el.remove());
  return copy;
}

async function screenshot(data: Result, meta: Metadata, index: number) {
  const chart = document.querySelector<HTMLElement>("[data-chart]");
  if (!chart) throw new Error("The chart is unavailable.");
  const copy = snapshotCopy(chart);
  const container = document.createElement("div");
  container.style.cssText =
    "position:fixed;left:-100000px;top:0;width:" +
    chart.clientWidth +
    "px;height:" +
    chart.clientHeight +
    "px";
  container.append(copy);
  document.body.append(container);
  const image = await toCanvas(copy, { pixelRatio: 2 }).finally(() =>
    container.remove(),
  );
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height + 130;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");
  ctx.fillStyle = "#081c30";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 65);
  ctx.fillStyle = "#eefaff";
  ctx.font = "bold 28px system-ui";
  ctx.fillText(
    "Guinea Drift · " +
      data.frames[index].time +
      " · " +
      data.config.depth_m +
      " m release",
    24,
    44,
    canvas.width - 48,
  );
  ctx.font = "25px system-ui";
  ctx.fillText(
    meta.source + " · Educational simulation only · No rescue guidance",
    24,
    canvas.height - 22,
    canvas.width - 48,
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error("Could not encode PNG.")),
    ),
  );
}

interface Props {
  result: Result | undefined;
  meta: Metadata;
  index: number;
  restore: (run: Run) => void;
}
export default function Exchange({ meta, restore, result, index }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function exportData(format: string) {
    if (!result) return;
    setError("");
    setBusy(true);
    try {
      switch (format) {
        case "Run JSON":
          download(
            new Blob([saveRun(result, meta)], { type: "application/json" }),
            "json",
          );
          break;
        case "CSV":
          download(
            new Blob([trajectories(result)], { type: "text/csv" }),
            "csv",
          );
          break;
        case "GeoJSON":
          download(
            new Blob([paths(result)], { type: "application/geo+json" }),
            "geojson",
          );
          break;
        case "Report":
          download(
            new Blob([report(result, meta, index)], { type: "text/plain" }),
            "txt",
          );
          break;
        case "PNG":
          download(await screenshot(result, meta, index), "png");
          break;
        case "NetCDF":
          download(await netcdf(result.config), "nc");
          break;
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="exchange">
      <summary>Save &amp; export</summary>
      {result && (
        <div className="export-grid">
          {["Run JSON", "CSV", "GeoJSON", "NetCDF", "Report", "PNG"].map(
            (name) => (
              <button
                key={name}
                type="button"
                disabled={busy}
                onClick={() => exportData(name)}
              >
                {name}
              </button>
            ),
          )}
        </div>
      )}
      {busy && <p role="status">Preparing file…</p>}
      <label>
        Load run JSON
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (!file) return;
            setError("");
            try {
              if (file.size > 65536)
                throw new Error("Select a small run settings file.");
              restore(replay(await file.text(), meta));
            } catch (err) {
              setError(
                err instanceof SyntaxError
                  ? "Invalid JSON file."
                  : (err as Error).message,
              );
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
