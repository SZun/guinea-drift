import { expect, test, vi, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Exchange, {
  replay,
  saveRun,
  trajectories,
  paths,
  snapshotCopy,
} from "./Exchange";
import type { Metadata, Result, Run, Frame } from "./types";

const start = "2022-05-08T09:00:00Z";
const defaults: Run = {
  lon: 0,
  lat: 4,
  start,
  seed: 42,
  spread_m: 0,
  count: 2,
  hours: 1,
  kh_m2_s: 1,
  kz_m2_s: 0,
  depth_m: 0,
  step_s: 300,
};
const meta: Metadata = {
  defaults,
  start,
  end: "2022-05-08T10:00:00Z",
  bounds: [-3, 3, 2, 6],
  engine: "1.14.13",
  source: "HYCOM",
  sha256: "a".repeat(64),
  depths_m: [0, 10, 30],
  grid_step_deg: [0.08, 0.04],
};
const frame: Frame = {
  time: start,
  lon: [0, 1],
  lat: [4, 5],
  depth_m: [0, 0],
  status: ["active", "unreleased"],
  reference: [0, 4],
  reference_status: "active",
  stats: {
    active: 1,
    missing: 0,
    exited: 0,
    stranded: 0,
    lon: 0,
    lat: 4,
    rms_m: 0,
  },
  vectors: [],
};
const result: Result = {
  config: { ...defaults, seed: 13 },
  frames: [frame, { ...frame, time: meta.end, status: ["stranded", "active"] }],
  rejected: 0,
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("replay retains run parameters and checks the schema and forcing digest", () => {
  const text = saveRun(result, meta);
  expect(replay(text, meta)).toEqual(result.config);
  expect(() => replay(text, { ...meta, sha256: "b".repeat(64) })).toThrow(
    /cache/,
  );
  const saved = JSON.parse(text);
  for (const bad of [
    { ...saved, schema: "future" },
    { ...saved, config: {} },
    { ...saved, config: { ...defaults, count: 0 } },
    { ...saved, config: { ...defaults, lon: "0" } },
    { ...saved, config: { ...defaults, start: "invalid" } },
  ]) {
    expect(() => replay(JSON.stringify(bad), meta)).toThrow();
  }
});

test("trajectory files include stable IDs and UTC hours and distinguish pending markers", () => {
  const data = {
    ...result,
    particle_ids: [7, 8],
    source_ids: [0, 1],
    member_ids: [0, 0],
    released_hour: [0, 1],
  };
  const csv = trajectories(data).trim().split("\n");
  expect(csv).toHaveLength(5);
  expect(csv[0]).toContain("longitude_deg,latitude_deg,depth_m,status");
  expect(csv[2]).toContain("8," + start + ",,,,unreleased,1,0,1");
  const features = JSON.parse(paths(data)).features;
  expect(features[0].geometry.type).toBe("LineString");
  expect(features[0].properties.status).toEqual(["active", "stranded"]);
  expect(features[1].geometry).toEqual({ type: "Point", coordinates: [1, 5] });
  expect(features[1].properties.time).toEqual([meta.end]);
});

test("a saved configuration can be restored even before a first successful run", async () => {
  const restore = vi.fn();
  render(
    <Exchange meta={meta} index={0} result={undefined} restore={restore} />,
  );
  const input = screen.getByLabelText("Load run JSON");
  const upload = (text: string) =>
    fireEvent.change(input, {
      target: { files: [new File([text], "run.json")] },
    });
  upload("{}");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(restore).not.toHaveBeenCalled();
  upload(saveRun(result, meta));
  await waitFor(() => expect(restore).toHaveBeenCalledWith(result.config));
});

test("exports cover a full run and label the selected report frame", async () => {
  const blobs: Blob[] = [];
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    blobs.push(blob as Blob);
    return "blob:test";
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<Exchange meta={meta} result={result} index={1} restore={vi.fn()} />);
  for (const name of ["Run JSON", "CSV", "GeoJSON", "Report"]) {
    fireEvent.click(screen.getByRole("button", { name }));
  }
  await waitFor(() => expect(blobs).toHaveLength(4));
  expect(replay(await blobs[0].text(), meta)).toEqual(result.config);
  expect(await blobs[1].text()).toContain(meta.end);
  expect(JSON.parse(await blobs[2].text()).features).toHaveLength(2);
  const report = await blobs[3].text();
  expect(report).toContain(meta.end);
  expect(report).toContain(meta.sha256);
  expect(report).toContain("stranded");
});

test("NetCDF sends the exact configuration and reports a rejected export", async () => {
  const api = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ detail: "Unavailable cache" }, { status: 503 }),
    );
  vi.stubGlobal("fetch", api);
  render(<Exchange meta={meta} result={result} index={1} restore={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "NetCDF" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Unavailable cache",
  );
  expect(api.mock.calls[0][0]).toBe("/netcdf");
  expect(JSON.parse(api.mock.calls[0][1].body)).toEqual(result.config);
});

test("PNG explains when the chart is unavailable", async () => {
  render(<Exchange meta={meta} result={result} index={0} restore={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "PNG" }));
  expect((await screen.findByRole("alert")).textContent).toContain("chart");
});

test("snapshot captures nested canvas pixels and styled current arrows", () => {
  const { container } = render(
    <div data-chart="">
      <style>{"g{stroke:cyan}"}</style>
      <svg>
        <g />
        <foreignObject>
          <canvas />
        </foreignObject>
      </svg>
    </div>,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
    "data:image/png;base64,ABC",
  );
  const chart = container.firstElementChild as HTMLElement;
  const copy = snapshotCopy(chart);
  expect(copy.querySelector("image")?.getAttribute("href")).toBe(
    "data:image/png;base64,ABC",
  );
  expect(copy.querySelector("g")?.style.stroke).toBe("rgb(0, 255, 255)");
  expect(chart.querySelector("canvas")).toBeTruthy();
});

test("rejects unknown experiment names and nested objects in nullable coordinates", () => {
  const scenario = {
    ...defaults,
    mode: "rescue" as const,
    second_lon: null,
    second_lat: null,
  };
  const expanded = { ...meta, defaults: scenario };
  const text = saveRun({ ...result, config: scenario }, expanded);
  expect(replay(text, expanded)).toEqual(scenario);
  for (const bad of [
    { mode: "unknown" },
    { second_lon: {} },
    { second_lon: 0, second_lat: null },
  ]) {
    const corrupt = { ...JSON.parse(text), config: { ...scenario, ...bad } };
    expect(() => replay(JSON.stringify(corrupt), expanded)).toThrow();
  }
});

test("numeric scenario settings obey replay bounds and cohort constraints", () => {
  const config: Run = {
    ...defaults,
    count: 12,
    mode: "ensemble",
    members: 3,
    current_range: 0.2,
    mortality_h: 0,
    windage: 0,
    release_every_h: 0,
  };
  const expanded = { ...meta, defaults: config };
  const file = JSON.parse(saveRun({ ...result, config }, expanded));
  expect(replay(JSON.stringify(file), expanded)).toEqual(config);
  for (const invalid of [
    { members: 5000 },
    { members: 3.5 },
    { current_range: 1.5 },
    { mortality_h: -1 },
    { windage: 0.01 },
    { count: 2 },
    { release_every_h: 0.5 },
    { start: "2022-05-08T09:00:00" },
  ]) {
    expect(() =>
      replay(
        JSON.stringify({ ...file, config: { ...config, ...invalid } }),
        expanded,
      ),
    ).toThrow();
  }
});

test("the texture and active particles both survive chart export", () => {
  const { container } = render(
    <div>
      <svg>
        <foreignObject>
          <canvas />
        </foreignObject>
        <foreignObject>
          <canvas />
        </foreignObject>
      </svg>
    </div>,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL")
    .mockReturnValueOnce("ocean")
    .mockReturnValueOnce("cloud");
  const copy = snapshotCopy(container.firstElementChild as HTMLElement);
  expect(
    Array.from(copy.querySelectorAll("image"), (el) => el.getAttribute("href")),
  ).toEqual(["ocean", "cloud"]);
});

test("chart export preserves the ocean canvas behind the SVG", () => {
  const { container } = render(
    <div>
      <canvas width={900} height={600} />
      <svg />
    </div>,
  );
  const chart = container.firstElementChild as HTMLElement;
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  snapshotCopy(chart);
  expect(drawImage).toHaveBeenCalledWith(chart.querySelector("canvas"), 0, 0);
});
