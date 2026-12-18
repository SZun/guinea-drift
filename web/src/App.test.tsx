import { afterEach, expect, test, vi } from "vitest";
import {
  render,
  cleanup,
  screen,
  fireEvent,
  act,
} from "@testing-library/react";
import App from "./App";
import type { Run, Frame } from "./types";

const start = "2022-05-08T09:00:00Z";
const defaults: Run = {
  start,
  lat: 5,
  lon: 0,
  count: 1,
  hours: 1,
  depth_m: 0,
  kz_m2_s: 0,
  kh_m2_s: 10,
  spread_m: 100,
  seed: 42,
  step_s: 300,
};
const meta = {
  engine: "1.14.13",
  grid_step_deg: [0.08, 0.04],
  depths_m: [0, 10, 30],
  defaults,
  start,
  end: "2022-05-10T09:00:00Z",
  source: "HYCOM",
  bounds: [-3, 3, 2, 6],
  sha256: "abcdef",
};
const frame: Frame = {
  time: start,
  lon: [0],
  lat: [5],
  depth_m: [0],
  status: ["active"],
  reference: [0, 5],
  reference_status: "active",
  stats: {
    lat: 5,
    lon: 0,
    rms_m: 0,
    active: 1,
    missing: 0,
    stranded: 0,
    exited: 0,
  },
  vectors: [[0, 5, 0.1, -0.2]],
};
function response(config = defaults) {
  return Response.json({
    config,
    rejected: 4,
    engine: "1.14.13",
    frames: [frame, { ...frame, time: "2022-05-08T10:00:00Z" }],
  });
}
function mount() {
  const api = vi
    .fn()
    .mockResolvedValueOnce(Response.json(meta))
    .mockResolvedValueOnce(response());
  vi.stubGlobal("fetch", api);
  render(<App />);
  return api;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
test("opens the historical demonstration at its final hour", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  expect(api.mock.calls[0][0]).toBe("/metadata");
  expect(api.mock.calls[1][0]).toBe("/runs");
  expect(JSON.parse(api.mock.calls[1][1].body)).toEqual(defaults);
});

vi.mock("./Map", () => ({
  default: ({
    onRelease,
  }: {
    onRelease: (lon: number, lat: number) => void;
  }) => <button onClick={() => onRelease(-1, 4)}>Choose location</button>,
}));
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

test("map and edits set the release, enforce the end date and report server rejection", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("Choose location");
  change("Seed", "43");
  change("Start (UTC)", "2022-05-09T09:00");
  change("Duration (h)", "25");
  click("Run simulation");
  expect(api).toHaveBeenCalledTimes(2);
  change("Duration (h)", "24");
  api.mockResolvedValueOnce(
    Response.json({ detail: "On land" }, { status: 422 }),
  );
  click("Run simulation");
  expect((await screen.findByRole("alert")).textContent).toContain("On land");
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    seed: 43,
    lon: -1,
    lat: 4,
    hours: 24,
  });
  expect(screen.queryByText(/10:00 UTC/)).toBeNull();
});

test("slow earlier responses cannot replace a later run", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  const old = Promise.withResolvers<Response>();
  api.mockReturnValueOnce(old.promise);
  change("Seed", "43");
  click("Run simulation");
  change("Seed", "44");
  api.mockResolvedValueOnce(response({ ...defaults, seed: 44 }));
  click("Run simulation");
  await screen.findByText(/10:00 UTC/);
  await act(async () => {
    old.resolve(Response.json({ detail: "Stale error" }, { status: 422 }));
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("keyboard stepping, presentation and research share the current hour", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  const slider = screen.getByRole("slider", { name: "Elapsed hours" });
  fireEvent.keyDown(slider, { key: "ArrowLeft" });
  click("Research");
  click("Present");
  expect(screen.getByText(/09:00 UTC/)).toBeTruthy();
  click("Play");
  await screen.findByText(/10:00 UTC/);
  click("Exit presentation");
  expect(screen.getByLabelText("Depth (m)")).toBeTruthy();
});

test("surface release removes mixing while preserving context and measurements", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  expect(screen.getByText(/HYCOM/)).toBeTruthy();
  expect(screen.getByText(/educational/i)).toBeTruthy();
  expect(screen.getByText(/RMS/)).toBeTruthy();
  click("Research");
  change("Depth (m)", "10");
  change("Vertical Kz (m²/s)", "0.002");
  change("Depth (m)", "0");
  expect(screen.queryByLabelText("Vertical Kz (m²/s)")).toBeNull();
  api.mockResolvedValueOnce(response());
  click("Run simulation");
  await screen.findByText(/10:00 UTC/);
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    depth_m: 0,
    kz_m2_s: 0,
  });
});

test("missing historical cache shows the recovery step", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { detail: "Historical cache missing. Run make prepare." },
          { status: 503 },
        ),
      ),
  );
  render(<App />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "make prepare",
  );
});
test("names the active experiment and discloses rejected draws in Research", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  expect(
    screen.getByText("Search and rescue · Passive surface markers"),
  ).toBeTruthy();
  click("Research");
  expect(screen.getByText("4 rejected draws")).toBeTruthy();
  change("Depth (m)", "10");
  expect(screen.getByText("Depth lab")).toBeTruthy();
});
test("research exposes transport assumptions and submitted integration interval", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  expect(screen.queryByText("Method & data")).toBeNull();
  click("Research");
  fireEvent.click(screen.getByText("Method & data"));
  expect(screen.getByText(/OpenDrift 1.14.13/)).toBeTruthy();
  expect(screen.getByText(/RK4/)).toBeTruthy();
  expect(screen.getByText(/2KΔt/)).toBeTruthy();
  change("Time step (s)", "150");
  api.mockResolvedValueOnce(response({ ...defaults, step_s: 150 }));
  click("Run simulation");
  await screen.findByText(/10:00 UTC/);
  expect(JSON.parse(api.mock.calls[2][1].body).step_s).toBe(150);
});
test("diffusion and spread sliders stay synchronized with numeric controls", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  change("Adjust spread (m)", "750");
  expect(
    (screen.getByLabelText("Spread σ (m)") as HTMLInputElement).value,
  ).toBe("750");
  change("Horizontal K (m²/s)", "2.5");
  expect(
    (screen.getByLabelText("Adjust horizontal K (m²/s)") as HTMLInputElement)
      .value,
  ).toBe("2.5");
});

test("a failed mixed run exits presentation to expose the reason and retry controls", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("Research");
  change("Depth (m)", "10");
  change("Vertical Kz (m²/s)", "0.001");
  const pending = Promise.withResolvers<Response>();
  api.mockReturnValueOnce(pending.promise);
  click("Run simulation");
  click("Present");
  expect(screen.getByRole("contentinfo").textContent).toMatch(
    /illustrative Kz.*no vertical advection/i,
  );
  await act(async () => {
    pending.resolve(
      Response.json({ detail: "Outside water" }, { status: 422 }),
    );
  });
  expect(screen.getByRole("alert").textContent).toContain("Outside water");
  expect(screen.getByRole("button", { name: "Run simulation" })).toBeTruthy();
});

test("switches experiments without leaking previous results or parameters", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  change("Experiment", "debris");
  expect(screen.queryByText("Active cloud")).toBeNull();
  change("Mass (kg)", "20");
  change("Windage", "0.02");
  api.mockResolvedValueOnce(response());
  click("Run simulation");
  await screen.findByText(/10:00 UTC/);
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    mode: "debris",
    mass_kg: 20,
    windage: 0.02,
  });
  change("Experiment", "larvae");
  expect(screen.getByLabelText("Lifetime (h)")).toBeTruthy();
  change("Experiment", "ensemble");
  expect(screen.getByLabelText("Members")).toBeTruthy();
  change("Experiment", "rescue");
  expect(screen.queryByLabelText("Windage")).toBeNull();
});
