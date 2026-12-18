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
