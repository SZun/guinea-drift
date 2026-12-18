import {
  fireEvent,
  render,
  screen,
  cleanup,
  renderHook,
  waitFor,
} from "@testing-library/react";
import Map from "./Map";
import { expect, it, vi } from "vitest";
import { velocityAt, useCurrentGrid } from "./CurrentField";
const grid = {
  sha256: "123",
  depth: 0,
  lon: [-1, 0, 2],
  lat: [1, 2],
  times: ["2022-01-01T00:00Z", "2022-01-01T02:00Z"],
  uv: [
    [0, 0, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4],
    [0, 0, 2, 2, 4, 4, 4, 4, 6, 6, null, null],
  ],
};
it("interpolates chart direction and speed on nonuniform axes with the current multiplier", () => {
  const velocity = velocityAt(grid, "2022-01-01T01:00Z", 2);
  expect(velocity?.(-0.5, 1.5)).toEqual([4.5, 4.5]);
  expect(velocity?.(1, 1)).toEqual([4.5, 4.5]);
  expect(velocity?.(1, 1.5)).toBeUndefined();
  expect(velocity?.(-2, 1.5)).toBeUndefined();
  expect(velocityAt(grid, "2022-01-01T03:00Z", 1)).toBeUndefined();
  expect(velocityAt(grid, grid.times[0], 1)?.(2, 2)).toEqual([4, 4]);
  expect(velocityAt(grid, grid.times[1], 0)?.(0, 2)).toEqual([0, 0]);
});

it("requests only the current field for the release depth and supports switching layers", async () => {
  const fetch = vi.fn(async (url: string) =>
    Response.json(url === "/land.geojson" ? { features: [] } : grid),
  );
  vi.stubGlobal("fetch", fetch);
  try {
    const view = render(
      <Map
        release={[-0.2, 5.16]}
        bounds={[-3, 3, 10, 7]}
        field={{ depth: 0, factor: 1, digest: "123" }}
        history={[]}
        frame={undefined}
        onRelease={() => {}}
      />,
    );
    expect(fetch).toHaveBeenCalledWith(
      "/metadata/current?depth_m=0",
      expect.anything(),
    );
    expect(screen.getByLabelText("Current texture").matches(":checked")).toBe(
      true,
    );
    expect(screen.getByLabelText("Currents").matches(":checked")).toBe(false);
    fireEvent.click(screen.getByLabelText("Current texture"));
    expect(screen.getByLabelText("Current texture").matches(":checked")).toBe(
      false,
    );
    await screen.findByRole("alert");
    expect(
      view.container.querySelector(".port text")?.getAttribute("x"),
    ).toEqual("10");
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("drops mismatched grids and blocks invalid depths without an API request", async () => {
  const request = vi.fn(async () => Response.json(grid));
  vi.stubGlobal("fetch", request);
  try {
    const hook = renderHook(
      (depth: number) => useCurrentGrid({ depth, factor: 1, digest: "wrong" }),
      { initialProps: -1 },
    );
    expect(request).not.toHaveBeenCalled();
    hook.rerender(0);
    await waitFor(() =>
      expect(hook.result.current).toEqual({
        grid: undefined,
        failed: true,
        pending: false,
      }),
    );
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("offers a retry if the initial grid stays unavailable and shows currents after recovery", async () => {
  let offline = true;
  const context = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(null);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/land.geojson") return Response.json({ features: [] });
      return offline
        ? new Response(null, { status: 503 })
        : Response.json(grid);
    }),
  );
  try {
    render(
      <Map
        release={[-0.2, 5.16]}
        bounds={[-3, 3, 10, 7]}
        field={{ time: grid.times[0], depth: 0, factor: 1, digest: "123" }}
        history={[]}
        frame={undefined}
        onRelease={() => {}}
      />,
    );
    const retry = await screen.findByRole("button", { name: "Retry currents" });
    offline = false;
    fireEvent.click(retry);
    expect(await screen.findByLabelText("Current texture at 0 m")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry currents" })).toBeNull();
  } finally {
    context.mockRestore();
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("keeps the displayed depth accurate after a failed change and retries in place", async () => {
  let offline = true;
  const context = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(null);
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/land.geojson") return Response.json({ features: [] });
    const depth = Number(url.split("=")[1]);
    if (depth === 10 && offline) return new Response(null, { status: 503 });
    return Response.json({ ...grid, depth });
  });
  const chart = (depth: number) => (
    <Map
      release={[-0.2, 5.16]}
      bounds={[-3, 3, 10, 7]}
      field={{ time: grid.times[0], depth, factor: 1, digest: "123" }}
      history={[]}
      frame={undefined}
      onRelease={() => {}}
    />
  );
  try {
    const view = render(chart(0));
    const canvas = await screen.findByLabelText("Current texture at 0 m");
    view.rerender(chart(10));
    const retry = await screen.findByRole("button", { name: "Retry currents" });
    expect(canvas.isConnected).toBe(true);
    expect(screen.getByLabelText("Map legend").textContent).toContain(
      "Current · 0 m",
    );
    expect(retry.isConnected).toBe(true);
    expect(canvas.getAttribute("aria-label")).toBe("Current texture at 0 m");
    view.rerender(chart(0));
    view.rerender(chart(10));
    expect(screen.queryByRole("button", { name: "Retry currents" })).toBeNull();
    expect(screen.getByText("Loading 10 m…")).toBeTruthy();
    const nextRetry = await screen.findByRole("button", {
      name: "Retry currents",
    });
    offline = false;
    fireEvent.click(nextRetry);
    await waitFor(() =>
      expect(screen.getByLabelText("Map legend").textContent).toContain(
        "Current · 10 m",
      ),
    );
    expect(canvas.isConnected).toBe(true);
    expect(canvas.getAttribute("aria-label")).toBe("Current texture at 10 m");
  } finally {
    context.mockRestore();
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("does not present a previous map as currents for a time outside the archive", async () => {
  const context = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(null);
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json(url === "/land.geojson" ? { features: [] } : grid),
  );
  const chart = (time: string) => (
    <Map
      release={[-0.2, 5.16]}
      bounds={[-3, 3, 10, 7]}
      field={{ time, depth: 0, factor: 1, digest: "123" }}
      history={[]}
      frame={undefined}
      onRelease={() => {}}
    />
  );
  try {
    const view = render(chart(grid.times[0]));
    await screen.findByLabelText("Current texture at 0 m");
    view.rerender(chart("2022-01-02T00:00Z"));
    expect(screen.queryByLabelText("Current texture at 0 m")).toBeNull();
  } finally {
    context.mockRestore();
    cleanup();
    vi.unstubAllGlobals();
  }
});
