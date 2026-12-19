import type { ComponentProps } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { DepthLab } from "./DepthLab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function launch(
  broken = false,
  meta?: ComponentProps<typeof DepthLab>["meta"],
) {
  const api = vi.fn(async (_url: string, { body }: { body: string }) => {
    const config = JSON.parse(body);
    if (broken && config.depth_m === 10)
      return new Response(null, { status: 503 });
    const frames = Array.from({ length: 25 }, (_, h) => ({
      time: new Date(Date.parse(config.start) + h * 3600000).toISOString(),
      reference_status: "active",
      reference: [config.lon + (h * (20 - config.depth_m)) / 1000, config.lat],
    }));
    return Response.json({ frames, config, sha256: "abc" });
  });
  vi.stubGlobal("fetch", api);
  const { rerender } = render(<DepthLab meta={meta} />);
  const button = screen.getByRole("button", { name: "Compare depths" });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("West"));
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(button);
  return { api, rerender };
}
test("predict first, then compare fixed-depth trajectories at a shared hour", async () => {
  const { api } = launch();
  await screen.findByRole("img", { name: /three/i });
  const inputs = api.mock.calls.map(([url, { body }]) => {
    expect(url).toBe("/runs");
    return JSON.parse(body);
  });
  expect(inputs.map((c) => c.depth_m)).toEqual([0, 10, 30]);
  for (const config of inputs)
    expect(config).toEqual({
      ...inputs[0],
      depth_m: config.depth_m,
      kh_m2_s: 0,
      kz_m2_s: 0,
    });
  expect(screen.getByText("0.440° W")).toBeTruthy();
  fireEvent.change(screen.getByRole("slider"), { target: { value: "12" } });
  expect(screen.getByText("0.320° W")).toBeTruthy();
  fireEvent.click(screen.getByText("Start over"));
  expect(screen.queryByRole("img")).toBeNull();
});
test("reject an incomplete comparison and allow retry", async () => {
  launch(true);
  expect((await screen.findByRole("alert")).textContent).toMatch(/try again/i);
  expect(screen.queryByRole("img")).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Compare depths" })
      .hasAttribute("disabled"),
  ).toBe(false);
});
test("offer editable local Python without sending code to the backend", () => {
  render(<DepthLab />);
  expect(
    screen.getByRole("link", { name: /python/i }).getAttribute("download"),
  ).toBe("03_depth.ipynb");
});
test("keep focus in the lesson as controls are replaced", async () => {
  launch();
  await screen.findByRole("slider");
  const title = screen.getByRole("heading");
  expect(document.activeElement === title).toBe(true);
  const reset = screen.getByText("Start over");
  reset.focus();
  fireEvent.click(reset);
  expect(document.activeElement === title).toBe(true);
});

const copernicus = {
  current_model: "copernicus",
  start: "2022-05-08T09:00:00Z",
  source: "Copernicus GLORYS12V1",
  sha256: "abc",
} as const;

test("the depth lesson follows the selected archive and clears tracks on a switch", async () => {
  const { api, rerender } = launch(false, copernicus);
  await screen.findByRole("slider");
  expect(api.mock.calls.map(([url]) => url)).toEqual(
    Array(3).fill("/runs?model=copernicus"),
  );
  expect(screen.getByText(/Off Accra.*Copernicus/)).toBeTruthy();
  rerender(
    <DepthLab
      meta={{
        ...copernicus,
        current_model: "hycom",
        source: "HYCOM",
        sha256: "def",
      }}
    />,
  );
  expect(screen.queryByRole("img")).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Compare depths" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

test("reject even three consistent tracks from the wrong archive", async () => {
  launch(false, { ...copernicus, sha256: "another" });
  await screen.findByRole("alert");
  expect(screen.queryByRole("img")).toBeNull();
});

test("the fixed 2022 depth lesson stays on labeled HYCOM when a local ROMS file is active", async () => {
  const { api } = launch(false, {
    current_model: "roms",
    start: "2019-01-01T00:00:00Z",
    source: "ROMS",
    sha256: "local",
  });
  await screen.findByRole("slider");
  expect(api.mock.calls.map(([url]) => url)).toEqual(Array(3).fill("/runs"));
  expect(screen.getByText(/Off Accra.*HYCOM/)).toBeTruthy();
});

test("Rutgers depth tracks use the June 2024 start on all three requests", async () => {
  const { api } = launch(false, {
    current_model: "rutgers",
    source: "Rutgers ROMS · COESSING 004",
    start: "2024-06-15T00:00:00+00:00",
    sha256: "abc",
  });
  await screen.findByRole("slider");
  expect(
    screen.getByText(/Off Accra.*15 Jun 2024.*00:00 UTC.*Rutgers ROMS/),
  ).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(3);
  for (const [url, { body }] of api.mock.calls) {
    expect(url).toBe("/runs?model=rutgers");
    expect(Date.parse(JSON.parse(body).start)).toBe(
      Date.parse("2024-06-15T00:00:00Z"),
    );
  }
});
