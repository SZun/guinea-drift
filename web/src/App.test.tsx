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
  rutgers_available: true,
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
  click("Compute simulation");
  expect(api).toHaveBeenCalledTimes(2);
  change("Duration (h)", "24");
  api.mockResolvedValueOnce(
    Response.json({ detail: "On land" }, { status: 422 }),
  );
  click("Compute simulation");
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
  click("Compute simulation");
  change("Seed", "44");
  api.mockResolvedValueOnce(response({ ...defaults, seed: 44 }));
  click("Compute simulation");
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
  expect(screen.getByRole("contentinfo").textContent).toContain("HYCOM");
  expect(screen.getByText(/Educational use only/i)).toBeTruthy();
  expect(screen.getByText(/RMS/)).toBeTruthy();
  click("Research");
  change("Depth (m)", "10");
  change("Vertical Kz (m²/s)", "0.002");
  change("Depth (m)", "0");
  expect(screen.queryByLabelText("Vertical Kz (m²/s)")).toBeNull();
  api.mockResolvedValueOnce(response());
  click("Compute simulation");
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
  click("Compute simulation");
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
  click("Compute simulation");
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
  expect(
    screen.getByRole("button", { name: "Compute simulation" }),
  ).toBeTruthy();
});

test("switches experiments without leaking previous results or parameters", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  change("Experiment", "debris");
  expect(screen.queryByText("Active cloud")).toBeNull();
  change("Mass (kg)", "20");
  change("Windage", "0.02");
  api.mockResolvedValueOnce(response());
  click("Compute simulation");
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
test("pinning preserves an earlier frame, restoring a run clears the pin on request", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("Pin run");
  change("Seed", "111");
  api.mockResolvedValueOnce(response({ ...defaults, seed: 111 }));
  click("Compute simulation");
  await screen.findByText(/10:00 UTC/);
  expect(screen.getByText(/Pinned seed 42/)).toBeTruthy();
  click("Clear comparison");
  expect(screen.queryByText(/Pinned seed 42/)).toBeNull();
  expect(screen.getByText("Save & export")).toBeTruthy();
});
test("source accounting separates scheduled markers from represented release mass", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  change("Experiment", "debris");
  const cfg = { ...defaults, mode: "debris", count: 2 };
  api.mockResolvedValueOnce(
    Response.json({
      config: cfg,
      source_ids: [0, 0],
      weight_per_particle: 50,
      frames: [
        {
          ...frame,
          status: ["stranded", "unreleased"],
          stats: { ...frame.stats, active: 0, stranded: 1, unreleased: 1 },
        },
      ],
    }),
  );
  click("Compute simulation");
  expect(await screen.findByText("Released mass")).toBeTruthy();
  expect(screen.getAllByText("50.00 kg").length).toBeGreaterThan(0);
});
test("offers guided predictions, a tidal benchmark and analytics for a run", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  click("Lessons");
  expect(screen.getByRole("dialog")).toBeTruthy();
  change("Lesson", "4");
  expect(screen.getByText(/Cosine tide/i)).toBeTruthy();
  change("Tide phase (h)", "3");
  expect(screen.getByText(/6.88 km/)).toBeTruthy();
  click("Close lessons");
  click("Research");
  expect(screen.getByText("Numerical checks")).toBeTruthy();
});
test("only offers sources inside the available regional grid", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  change("Experiment", "debris");
  expect(screen.queryByText("Nun · Niger Delta")).toBeNull();
  click("Volta · Ada");
  api.mockResolvedValueOnce(response());
  click("Compute simulation");
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    lat: 5.7,
    lon: 0.68,
  });
  await screen.findByText(/10:00 UTC/);
});

test("connectivity denominator excludes larvae not yet spawned", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  change("Experiment", "larvae");
  api.mockResolvedValueOnce(
    Response.json({
      config: { ...defaults, mode: "larvae" },
      source_ids: [0, 0, 1],
      settlement_ids: [0, -1, -1],
      frames: [{ ...frame, status: ["settled", "unreleased", "unreleased"] }],
    }),
  );
  click("Compute simulation");
  expect(await screen.findByText("1 / 1")).toBeTruthy();
  expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
});

test("presents historical forcing modifications even with inspectors closed", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  click("Research");
  change("Current factor", "0");
  click("Explore");
  click("Present");
  expect(screen.getByRole("contentinfo").textContent).toContain("Current ×0");
});
test("choosing a new experiment exits presentation and exposes run controls", async () => {
  mount();
  await screen.findByText(/10:00 UTC/);
  click("Present");
  change("Experiment", "debris");
  expect(
    screen.getByRole("button", { name: "Compute simulation" }),
  ).toBeTruthy();
});
test("depth shortcuts invalidate the old run, synchronize Research, and reset mixing at surface", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("30 m");
  expect(screen.queryByLabelText("Elapsed hours")).toBeNull();
  click("Research");
  expect((screen.getByLabelText("Depth (m)") as HTMLInputElement).value).toBe(
    "30",
  );
  change("Vertical Kz (m²/s)", "0.001");
  click("Explore");
  click("0 m");
  api.mockResolvedValueOnce(response());
  click("Compute simulation");
  await screen.findByText(/10:00 UTC/);
  expect(JSON.parse(api.mock.calls[2][1].body)).toMatchObject({
    depth_m: 0,
    kz_m2_s: 0,
  });
  change("Experiment", "debris");
  expect(screen.queryByRole("button", { name: "30 m" })).toBeNull();
});

const copernicus = {
  ...meta,
  source: "Copernicus GLORYS12V1 · daily means",
  current_model: "copernicus",
  sha256: "cdef12",
};
test("changes the actual run source, preserving settings and the labeled pin", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("Pin run");
  change("Seed", "1234");
  api
    .mockResolvedValueOnce(Response.json(copernicus))
    .mockResolvedValueOnce(
      Response.json({
        ...(await response({ ...defaults, seed: 1234 }).json()),
        sha256: copernicus.sha256,
        source: copernicus.source,
        current_model: "copernicus",
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ depth: 0, sha256: copernicus.sha256 }),
    );
  click("Copernicus");
  await screen.findByText(/10:00 UTC/);
  expect(api.mock.calls[2][0]).toBe("/metadata?model=copernicus");
  expect(api.mock.calls[3][0]).toBe("/runs?model=copernicus");
  expect(JSON.parse(api.mock.calls[3][1].body)).toEqual({
    ...defaults,
    seed: 1234,
  });
  expect(screen.getByRole("contentinfo").textContent).toContain("GLORYS12V1");
  expect(document.querySelector(".compare")?.textContent).toContain("HYCOM");
  api
    .mockResolvedValueOnce(Response.json(meta))
    .mockResolvedValueOnce(response())
    .mockResolvedValueOnce(Response.json({ depth: 0, sha256: meta.sha256 }));
  click("HYCOM");
  await vi.waitFor(() => expect(api.mock.calls[6]?.[0]).toBe("/runs"));
  expect(screen.getByRole("contentinfo").textContent).toContain("HYCOM");
});

test("unavailable or mislabeled sources never replace a working replay", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  api.mockResolvedValueOnce(Response.json(meta));
  click("Copernicus");
  expect((await screen.findByRole("alert")).textContent).toMatch(/source/i);
  expect(screen.getByRole("contentinfo").textContent).toContain("HYCOM");
  expect(screen.getByLabelText("Elapsed hours")).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(3);
});

test("the three-part picker selects Rutgers, moves dates and credits Wilkin", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  const group = screen.getByRole("group", { name: "Current model" });
  expect(
    [...group.querySelectorAll("button")].map((b) => b.textContent),
  ).toEqual(["HYCOM", "Copernicus", "ROMS"]);
  const settings = { ...defaults, start: "2024-06-15T00:00:00Z" };
  const next = {
    ...meta,
    current_model: "rutgers",
    source: "Rutgers ROMS · COESSING 004",
    sha256: "roms-digest",
    defaults: settings,
    start: settings.start,
    end: "2024-06-16T00:00:00Z",
  };
  api
    .mockResolvedValueOnce(Response.json(next))
    .mockResolvedValueOnce(
      Response.json({
        config: settings,
        frames: [{ ...frame, time: settings.start }],
        current_model: "rutgers",
        sha256: next.sha256,
        rejected: 0,
      }),
    )
    .mockResolvedValueOnce(Response.json({ depth: 0, sha256: next.sha256 }));
  click("ROMS");
  await screen.findByText(/00:00 UTC/);
  expect(
    screen.getByRole("button", { name: "ROMS" }).getAttribute("aria-pressed"),
  ).toBe("true");
  expect(api.mock.calls[2][0]).toBe("/metadata?model=rutgers");
  expect(api.mock.calls[3][0]).toBe("/runs?model=rutgers");
  expect(Date.parse(JSON.parse(api.mock.calls[3][1].body).start)).toBe(
    Date.parse(settings.start),
  );
  expect(screen.getByRole("contentinfo").textContent).toContain("Rutgers ROMS");
  expect(screen.getByText(/Jun 2024 · John Wilkin/)).toBeTruthy();
});

test("a release outside Rutgers coverage does not silently move or run", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  click("Choose location");
  api.mockResolvedValueOnce(
    Response.json({
      ...meta,
      current_model: "rutgers",
      bounds: [-1.5, 4.375, 1.5, 5.83],
    }),
  );
  click("ROMS");
  expect((await screen.findByRole("alert")).textContent).toContain("outside");
  expect(api).toHaveBeenCalledTimes(3);
  expect(
    screen.getByRole("button", { name: "HYCOM" }).getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    (screen.getByLabelText("Latitude (°)") as HTMLInputElement).value,
  ).toBe("4");
});

test("keeps the labeled replay until both the next run and currents arrive", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  const run = Promise.withResolvers<Response>();
  const grid = Promise.withResolvers<Response>();
  api
    .mockResolvedValueOnce(Response.json(copernicus))
    .mockReturnValueOnce(run.promise)
    .mockReturnValueOnce(grid.promise);
  click("Copernicus");
  await vi.waitFor(() => expect(api.mock.calls[3]?.[0]).toContain("/runs"));
  const previous = () => {
    expect(screen.getByRole("contentinfo").textContent).toContain("HYCOM");
    expect(screen.getByLabelText("Elapsed hours")).toBeTruthy();
    expect(screen.getByText(/10:00 UTC/)).toBeTruthy();
  };
  previous();
  await act(async () =>
    run.resolve(
      Response.json({
        ...(await response().json()),
        current_model: "copernicus",
        sha256: copernicus.sha256,
      }),
    ),
  );
  previous();
  await act(async () =>
    grid.resolve(Response.json({ depth: 0, sha256: copernicus.sha256 })),
  );
  expect(screen.getByRole("contentinfo").textContent).toContain("GLORYS");
});

test("a mismatched current grid leaves the previous replay usable", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  api
    .mockResolvedValueOnce(Response.json(copernicus))
    .mockResolvedValueOnce(
      Response.json({
        ...(await response().json()),
        current_model: "copernicus",
        sha256: copernicus.sha256,
      }),
    )
    .mockResolvedValueOnce(Response.json({ depth: 0, sha256: meta.sha256 }));
  click("Copernicus");
  expect((await screen.findByRole("alert")).textContent).toMatch(/grid/i);
  expect(screen.getByRole("contentinfo").textContent).toContain("HYCOM");
  expect(screen.getByLabelText("Elapsed hours")).toBeTruthy();
});

test("the computation control is distinct from timeline playback", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  const button = screen.getByRole("button", { name: "Compute simulation" });
  expect(button.querySelector(".lucide-calculator")).toBeTruthy();
  api.mockReturnValueOnce(new Promise(() => {}));
  fireEvent.click(button);
  expect(button.textContent).toBe("Computing…");
  expect(button.hasAttribute("disabled")).toBe(true);
});

test("choosing the displayed model cancels a pending switch", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  api
    .mockResolvedValueOnce(Response.json(copernicus))
    .mockReturnValueOnce(new Promise(() => {}))
    .mockReturnValueOnce(new Promise(() => {}));
  click("Copernicus");
  await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(5));
  click("HYCOM");
  expect(api.mock.calls[3][1].signal.aborted).toBe(true);
  expect(
    screen
      .getByRole("group", { name: "Current model" })
      .getAttribute("aria-busy"),
  ).toBe("false");
  expect(api).toHaveBeenCalledTimes(5);
  expect(screen.getByText(/10:00 UTC/)).toBeTruthy();
});

test("switch errors remain visible after entering presentation mode", async () => {
  const api = mount();
  await screen.findByText(/10:00 UTC/);
  api
    .mockResolvedValueOnce(Response.json(copernicus))
    .mockRejectedValueOnce(new Error("Simulation failed"))
    .mockReturnValueOnce(new Promise(() => {}));
  click("Copernicus");
  click("Present");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Simulation failed",
  );
});
