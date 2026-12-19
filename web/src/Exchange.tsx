import { modelRoute } from "./models";
import { requestData, engineLabel } from "./browserEngine";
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
      current_model: meta.current_model,
      attribution: meta.attribution,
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
    throw new Error(
      "This run needs a different historical cache. Select the matching current model first.",
    );
  if (saved.engine !== meta.engine)
    throw new Error("This run needs a matching simulation engine.");
  const c = saved.config;
  const [west, south, east, north] = meta.bounds;
  const bounds: [keyof Run, number, number, boolean?][] = [
    ["lon", west, east],
    ["lat", south, north],
    ["second_lon", west, east],
    ["second_lat", south, north],
    ["count", 1, 10000, true],
    ["hours", 1, 48, true],
    ["seed", 0, 2147483647, true],
    ["step_s", 60, 600, true],
    ["spread_m", 0, 3000],
    ["kh_m2_s", 0, 100],
    ["depth_m", 0, 30],
    ["kz_m2_s", 0, 0.005],
    ["members", 3, 9, true],
    ["current_factor", 0, 2],
    ["current_range", 0, 1],
    ["release_every_h", 0, 48, true],
    ["mass_kg", 0.001, 1e9],
    ["wind_u", -50, 50],
    ["wind_v", -50, 50],
    ["windage", 0, 0.1],
    ["mortality_h", 0, 1],
    ["settle_probability", 0, 1],
    ["settle_start_h", 0, 48, true],
    ["lifetime_h", 1, 48, true],
    ["habitat_lon", -180, 180],
    ["habitat_lat", -90, 90],
    ["habitat_radius_km", 0.01, 100],
  ];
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
    bounds.some(([key, min, max, integer]) => {
      const value = c[key];
      return (
        value != null &&
        (!Number.isFinite(value) ||
          value < min ||
          value > max ||
          (integer && !Number.isInteger(value)))
      );
    }) ||
    !/(Z|[+-]\d{2}:\d{2})$/.test(c.start) ||
    !Number.isFinite(Date.parse(c.start)) ||
    Date.parse(c.start) < Date.parse(meta.start) ||
    Date.parse(c.start) + c.hours * 3600000 > Date.parse(meta.end) ||
    (c.kz_m2_s && (!c.depth_m || c.step_s % 30)) ||
    (c.windage && (c.mode !== "debris" || c.depth_m)) ||
    c.count <
      Math.ceil(c.hours / (c.release_every_h || c.hours)) *
        (c.second_lon == null ? 1 : 2) *
        (c.mode === "ensemble" ? c.members : 1) ||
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
    "current_model",
    "source_sha256",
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
          data.current_model,
          data.sha256,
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
  return JSON.stringify({
    type: "FeatureCollection",
    source: data.source,
    attribution: data.attribution,
    sha256: data.sha256,
    features,
  });
}

function report(data: Result, meta: Metadata, index: number) {
  const frame = data.frames[index];
  return [
    "Guinea Drift | Historical transport",
    "Educational simulation only. Never use for rescue decisions.",
    meta.source + " · " + engineLabel(meta.engine),
    ...(meta.attribution ? [meta.attribution] : []),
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

async function netcdf(config: Run, meta: Metadata) {
  const res = await requestData(modelRoute("/netcdf", meta.current_model), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Cannot generate NetCDF. Check the run settings.",
    );
  }
  return res.blob();
}

// html-to-image clones SVG as a single subtree. Inline its paint and
// convert nested canvas pixels before serialization, leaving the live map alone.
export function snapshotCopy(chart: HTMLElement) {
  const copy = chart.cloneNode(true) as HTMLElement;
  // cloneNode copies the canvas size but leaves its pixels blank.
  const ocean = chart.querySelector<HTMLCanvasElement>(":scope > canvas");
  if (ocean) {
    copy
      .querySelector<HTMLCanvasElement>(":scope > canvas")
      ?.getContext("2d")
      ?.drawImage(ocean, 0, 0);
  }
  // The PNG renderer rounds each flex item independently. Leave one pixel
  // per item so the final label cannot wrap below the measured legend.
  const legend = copy.querySelector<HTMLElement>(".chart-key");
  const liveLegend = chart.querySelector<HTMLElement>(".chart-key");
  if (legend && liveLegend) {
    legend.style.width =
      Math.ceil(liveLegend.getBoundingClientRect().width) +
      legend.childElementCount +
      "px";
  }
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
  const originalLayers = chart.querySelectorAll("foreignObject");
  copy.querySelectorAll("foreignObject").forEach((layer, i) => {
    const pixels = originalLayers[i].querySelector("canvas");
    if (!pixels) return;
    const image = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "image",
    );
    image.setAttribute("href", pixels.toDataURL());
    for (const key of ["x", "y", "width", "height"])
      image.setAttribute(key, layer.getAttribute(key) ?? "0");
    layer.replaceWith(image);
  });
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
          download(await netcdf(result.config, meta), "nc");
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
