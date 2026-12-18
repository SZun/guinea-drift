// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Map from "./Map";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const release: [number, number] = [-0.2, 5.2];
const props = {
  release,
  history: [],
  frame: undefined,
  bounds: [-3, 3, 2, 6],
  onRelease: vi.fn(),
};

it("places the release at the chart center and rejects clicks outside the model", () => {
  render(<Map {...props} />);
  const chart = screen.getByRole("img", { name: /Gulf of Guinea/ });
  fireEvent.click(chart, { clientX: 400, clientY: 250 });
  expect(props.onRelease).toHaveBeenCalledWith(-0.2, 5.2);
  fireEvent.click(chart, { clientX: -4000, clientY: 100 });
  expect(props.onRelease).toHaveBeenCalledTimes(1);
});

it("keeps click coordinates aligned after zoom, drag, and recenter", () => {
  const place = vi.fn();
  render(<Map {...props} onRelease={place} />);
  const chart = screen.getByRole("img");
  fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
  fireEvent.click(chart, { clientX: 400, clientY: 150 });
  expect(place.mock.lastCall![1]).toBeCloseTo(5.35);
  fireEvent.pointerDown(chart, { clientX: 400, clientY: 150, pointerId: 1 });
  fireEvent.pointerMove(chart, { clientX: 400, clientY: 250, pointerId: 1 });
  fireEvent.pointerUp(chart, { clientX: 400, clientY: 250, pointerId: 1 });
  fireEvent.click(chart, { clientX: 400, clientY: 250 });
  expect(place).toHaveBeenCalledTimes(1);
  fireEvent.click(chart, { clientX: 400, clientY: 250 });
  expect(place.mock.lastCall![1]).toBeCloseTo(5.35);
  fireEvent.click(screen.getByRole("button", { name: "Center on release" }));
  fireEvent.click(chart, { clientX: 400, clientY: 250 });
  expect(place.mock.lastCall![1]).toBeCloseTo(5.2);
});

it("loads the same local shoreline as the model and labels the scale", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          features: [
            {
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [0, 5],
                    [1, 5],
                    [0, 6],
                    [0, 5],
                  ],
                ],
              },
            },
          ],
        }),
      ),
    ),
  );
  render(<Map {...props} />);
  expect(await screen.findByLabelText("Natural Earth shoreline")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith("/land.geojson");
  expect(screen.getByText("Accra")).toBeTruthy();
  expect(screen.getByText(/ km$/)).toBeTruthy();
});
it("warns when local land is unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<Map {...props} />);
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Shoreline unavailable",
  );
});

it("draws historical velocity and track layers and clears them on reset", () => {
  const start = {
    time: "2022-05-08T09:00:00Z",
    lon: [-0.2],
    lat: [5.2],
    status: ["active"],
    depth_m: [0],
    reference: release,
    reference_status: "active",
    stats: {
      lon: -0.2,
      lat: 5.2,
      active: 1,
      missing: 0,
      stranded: 0,
      exited: 0,
      rms_m: 0,
    },
    vectors: [[0, 5, 0.12, -0.1] as [number, number, number, number]],
  };
  const end = {
    ...start,
    lon: [0],
    lat: [5.1],
    reference: [0, 5] as [number, number],
  };
  const { rerender } = render(
    <Map {...props} history={[start, end]} frame={end} />,
  );
  expect(
    screen
      .getByLabelText("Reference trajectory")
      .getAttribute("points")
      ?.split(" "),
  ).toHaveLength(2);
  expect(screen.getByLabelText("1 active particle positions")).toBeTruthy();
  expect(screen.getByText(/East 0.12.*North −0.10 m\/s/)).toBeTruthy();
  expect(
    screen.getByLabelText("Sampled particle trajectories").children,
  ).toHaveLength(1);
  rerender(<Map {...props} />);
  expect(screen.queryByLabelText("Reference trajectory")).toBeNull();
  expect(screen.queryByLabelText("1 active particle positions")).toBeNull();
});

function sample(status: string[]) {
  return {
    time: "2022-05-08T09:00:00Z",
    lon: status.map((_, i) => i * 0.01),
    lat: status.map(() => 5.1),
    status,
    depth_m: status.map(() => 0),
    reference: release,
    reference_status: "active",
    stats: {
      lon: 0,
      lat: 5.1,
      active: status.filter((x) => x === "active").length,
      missing: 0,
      stranded: status.filter((x) => x === "stranded").length,
      exited: 0,
      rms_m: 0,
    },
    vectors: [[0, 5, 0.12, -0.1] as [number, number, number, number]],
  };
}

it("switches from particles to density and reports achieved empirical coverage", () => {
  const frame = sample(["active", "active", "active", "stranded"]);
  render(<Map {...props} frame={frame} history={[frame]} />);
  fireEvent.click(screen.getByText("Layers"));
  for (const name of ["Currents", "Particles", "Trails", "Density"])
    fireEvent.click(screen.getByLabelText(name));
  expect(screen.queryByLabelText("3 active particle positions")).toBeNull();
  expect(screen.queryByLabelText("Sampled particle trajectories")).toBeNull();
  expect(screen.queryByText(/East 0.12/)).toBeNull();
  expect(screen.getByLabelText("Active density")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Containment"), {
    target: { value: "50" },
  });
  expect(screen.getByText("3 / 3 active · 100% · 3 km²")).toBeTruthy();
  expect(screen.getByLabelText("50% empirical region")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Grid spacing"), {
    target: { value: "5" },
  });
  expect(screen.getByText("3 / 3 active · 100% · 25 km²")).toBeTruthy();
});
it("shows a clear empty state for containment and relative stranded occupancy", () => {
  const frame = sample(["stranded", "missing"]);
  render(<Map {...props} frame={frame} history={[frame]} />);
  fireEvent.click(screen.getByText("Layers"));
  fireEvent.change(screen.getByLabelText("Containment"), {
    target: { value: "95" },
  });
  expect(screen.getByText("No active particles")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Stranding hotspots"));
  expect(screen.getByText("Peak cell · 1 / 1 stranded")).toBeTruthy();
  expect(screen.getByLabelText("Stranded occupancy")).toBeTruthy();
});

it("hides unreleased positions and trims the start of each delayed trail", () => {
  const before = sample(["unreleased", "unreleased"]);
  const now = sample(["active", "unreleased"]);
  render(<Map {...props} frame={now} history={[before, now]} />);
  const trails = screen.getByLabelText("Sampled particle trajectories");
  expect(trails.children).toHaveLength(1);
  expect(trails.children[0].getAttribute("points")!.split(" ")).toHaveLength(1);
});

it("distinguishes active source groups, member groups, comparison, habitats, and fates", () => {
  const frame = sample([
    "active",
    "active",
    "stranded",
    "expired",
    "settled",
    "missing",
    "exited",
  ]);
  const comparison = sample(["active", "unreleased", "stranded"]);
  const { rerender } = render(
    <Map
      {...props}
      frame={frame}
      history={[frame]}
      comparison={comparison}
      second={[0.1, 5]}
      habitats={[[0.1, 5, 2]]}
      sourceIds={[0, 1, 1, 0, 0, 0, 0]}
    />,
  );
  expect(screen.getByLabelText("Second release")).toBeTruthy();
  expect(screen.getByLabelText("Habitat 1 · 2 km radius")).toBeTruthy();
  expect(screen.getByLabelText("Pinned cloud · 1 active")).toBeTruthy();
  expect(screen.getByText("Source 2")).toBeTruthy();
  for (const fate of ["stranded", "settled", "expired", "exited", "missing"]) {
    expect(screen.getByLabelText("1 " + fate + " marker")).toBeTruthy();
  }
  rerender(
    <Map
      {...props}
      frame={frame}
      history={[frame]}
      memberIds={[0, 1, 2, 0, 1, 2, 0]}
    />,
  );
  expect(screen.getByText("Member 3")).toBeTruthy();
  expect(screen.queryByLabelText("Pinned cloud · 1 active")).toBeNull();
});

it("centers the active cloud for a close view and allows an unobscured density layer", () => {
  const frame = sample(["active", "active"]);
  const onRelease = vi.fn();
  render(
    <Map {...props} frame={frame} history={[frame]} onRelease={onRelease} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Focus active cloud" }));
  fireEvent.click(screen.getByRole("img", { name: /Gulf of Guinea/ }), {
    clientX: 400,
    clientY: 250,
  });
  expect(onRelease.mock.lastCall![0]).toBeCloseTo(0);
  expect(onRelease.mock.lastCall![1]).toBeCloseTo(5.1);
  fireEvent.click(screen.getByText("Layers"));
  fireEvent.click(screen.getByLabelText("Reference"));
  expect(screen.queryByLabelText("Reference trajectory")).toBeNull();
  expect(screen.getByLabelText("2 active particle positions")).toBeTruthy();
});

it("fits the entire regional grid and identifies the West African coast", () => {
  const onRelease = vi.fn();
  render(
    <Map {...props} bounds={[-3.04, 3.6, 10, 6.8]} onRelease={onRelease} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Fit current grid" }));
  fireEvent.click(screen.getByRole("img", { name: /Gulf of Guinea/ }), {
    clientX: 400,
    clientY: 250,
  });
  expect(onRelease.mock.lastCall![0]).toBeCloseTo(3.48);
  expect(onRelease.mock.lastCall![1]).toBeCloseTo(5.2);
  for (const city of ["Lomé", "Cotonou", "Lagos", "Niger Delta"]) {
    expect(screen.getByText(city)).toBeTruthy();
  }
});

it("keeps latitude labels clear of the scale bar", () => {
  render(<Map {...props} release={[-0.2, 5.16]} />);
  expect(screen.getByText("5°N")).toBeTruthy();
  expect(screen.queryByText("4.5°N")).toBeNull();
});

it("keeps the chart usable while an out-of-range latitude is being edited", () => {
  const onRelease = vi.fn();
  render(<Map {...props} release={[-0.2, 90]} onRelease={onRelease} />);
  fireEvent.click(screen.getByRole("img", { name: /Gulf of Guinea/ }), {
    clientX: 400,
    clientY: 250,
  });
  expect(onRelease).toHaveBeenCalledWith(-0.2, 4.5);
});
