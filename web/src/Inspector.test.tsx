import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Inspector from "./Inspector";
import type { Frame, Run, Metadata } from "./types";

afterEach(cleanup);
const start = "2022-05-08T09:00:00Z";
const config: Run = {
  start,
  lon: 0,
  lat: 5,
  count: 2,
  hours: 2,
  depth_m: 0,
  kz_m2_s: 0,
  kh_m2_s: 10,
  spread_m: 0,
  seed: 1,
  step_s: 300,
};
const meta: Metadata = {
  start,
  end: "2022-05-08T11:00:00Z",
  defaults: config,
  grid_step_deg: [0.08, 0.04],
  engine: "1.14.13",
  depths_m: [0, 10, 30],
  bounds: [-3, 3, 2, 6],
  source: "HYCOM",
  sha256: "abc",
};
function panel(index: number, missing = false, longitudeStep = 0) {
  const frames = [0, 1, 2].map((hour) => {
    const reference: [number, number] = [longitudeStep * hour, 5 + hour * 0.05];
    return {
      time: new Date(Date.parse(start) + hour * 3600000).toISOString(),
      reference,
      reference_status: missing && hour === 1 ? "exited" : "active",
      reference_distance_m:
        missing && hour === 1 ? null : [0, 5529.14, 11058.29][hour],
      stats: {
        active: missing && hour === 1 ? 0 : 2,
        missing: missing && hour === 1 ? 2 : 0,
        exited: 0,
        stranded: 0,
        rms_m: missing && hour === 1 ? null : hour * 1250,
        lon: 0,
        lat: 5,
      },
      lon: [0, 0],
      lat: [5, 5],
      depth_m: [0, 0],
      status: ["active", "active"],
      vectors: [],
    } satisfies Frame;
  });
  return (
    <Inspector
      result={{ config, frames, rejected: 0 }}
      meta={meta}
      config={config}
      index={index}
      research={false}
      pin={() => {}}
      restore={() => {}}
    />
  );
}
test("measurements follow the reference, independently of the cloud center", () => {
  const { rerender } = render(panel(2));
  expect(screen.getByLabelText("Distance from release").textContent).toContain(
    "11.06 km",
  );
  expect(screen.getByText("North of release")).toBeTruthy();
  expect(screen.getByText("5.100° N")).toBeTruthy();
  rerender(panel(0));
  expect(screen.getByLabelText("Distance from release").textContent).toContain(
    "0.00 km",
  );
  expect(screen.getByText("At release")).toBeTruthy();
});
test("the spread chart follows elapsed time over the actual run duration", () => {
  const { rerender } = render(panel(1));
  expect(screen.getByLabelText("Cloud spread").textContent).toContain(
    "1.25 km",
  );
  expect(
    screen.getByRole("img", { name: /Active RMS radius through 1 h of 2 h/ }),
  ).toBeTruthy();
  rerender(panel(2));
  expect(screen.getByLabelText("Cloud spread").textContent).toContain(
    "2.50 km",
  );
});
test("missing measurements do not create a zero value or connect across missing hours", () => {
  const { rerender } = render(panel(1, true));
  expect(screen.getByLabelText("Distance from release").textContent).toBe("—");
  expect(screen.getByLabelText("Cloud spread").textContent).toBe("—");
  expect(screen.getByText("Last position · exited")).toBeTruthy();
  rerender(panel(2, true));
  const chart = screen.getByRole("img", { name: /Active RMS radius/ });
  expect(chart.querySelectorAll("polyline")).toHaveLength(0);
  expect(chart.querySelectorAll("circle")).toHaveLength(2);
});
test("a small westward component does not obscure northward displacement", () => {
  render(panel(2, false, -0.00001));
  expect(screen.getByText("North of release")).toBeTruthy();
});
