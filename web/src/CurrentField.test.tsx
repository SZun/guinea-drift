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
import {
  paintField,
  coastalTexture,
  velocityAt,
  useCurrentGrid,
} from "./CurrentField";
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

it("estimates only the display texture from neighbors at the same depth and time", () => {
  const source = {
    ...grid,
    uv: [
      [2, 4, null, null, 6, 8, null, null, null, null, null, null],
      Array(12).fill(null),
    ],
  };
  const texture = coastalTexture(source);
  const sample = velocityAt(texture, grid.times[0], 1)!;
  expect(sample(0, 1)).toEqual([4, 6]);
  expect(sample(-1, 1)).toEqual([2, 4]);
  expect(sample(-2, 1)).toBeUndefined();
  expect(velocityAt(texture, grid.times[1], 1)!(0, 1)).toBeUndefined();
  expect(velocityAt(source, grid.times[0], 1)!(0, 1)).toBeUndefined();
});

it("bounds the coastal estimate and never wraps the last column onto the next row", () => {
  const lon = Array.from({ length: 10 }, (_, i) => i);
  const row = Array(40).fill(null);
  row[18] = 1;
  row[19] = 2;
  const display = coastalTexture({ ...grid, lon, uv: [row, row] });
  const sample = velocityAt(display, grid.times[0], 1)!;
  expect(sample(0, 2)).toBeUndefined();
  expect(sample(6, 1)).toEqual([1, 2]);
  expect(sample(5, 1)).toBeUndefined();
});

it("breaks streaks that cross from supported water into a masked cell", () => {
  // With this projection the right half of the canvas is masked.
  const field = {
    ...grid,
    lon: [0, 1, 2],
    lat: [0, 1],
    uv: [0, 1].map(() => [1, 0, 1, 0, null, null, 1, 0, 1, 0, null, null]),
  };
  const strokes: Array<{ color: string; start: number; end: number }> = [];
  let start = 0;
  const ctx = {
    strokeStyle: "",
    scale() {},
    drawImage() {},
    beginPath() {},
    stroke() {},
    putImageData() {},
    createImageData(w: number, h: number) {
      return { data: new Uint8ClampedArray(4 * w * h) };
    },
    moveTo(x: number) {
      start = x;
    },
    lineTo(end: number) {
      strokes.push({ color: this.strokeStyle, start, end });
    },
  };
  const spy = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  try {
    paintField(
      document.createElement("canvas"),
      document.createElement("canvas"),
      field,
      coastalTexture(field),
      grid.times[0],
      1,
      { width: 400, height: 200, cx: 1, cy: 0.5, sx: 200, sy: 200 },
    );
    const crossing = strokes.filter((s) => s.start < 200 && s.end > 200);
    expect(crossing.length).toBeGreaterThan(0);
    expect(crossing.every((s) => s.color === "#a0d7ed")).toBe(true);
  } finally {
    spy.mockRestore();
  }
});

it("fetches the selected model's currents even when depth stays unchanged", async () => {
  const request = vi.fn(async (url: string) =>
    Response.json({
      ...grid,
      sha256: url.includes("copernicus") ? "456" : "123",
    }),
  );
  vi.stubGlobal("fetch", request);
  try {
    const hook = renderHook(
      (other: boolean) =>
        useCurrentGrid({
          depth: 0,
          factor: 1,
          digest: other ? "456" : "123",
          model: other ? "copernicus" : "hycom",
        }),
      { initialProps: false },
    );
    await waitFor(() => expect(hook.result.current.grid?.sha256).toBe("123"));
    hook.rerender(true);
    expect(hook.result.current.grid).toBeUndefined();
    await waitFor(() => expect(hook.result.current.grid?.sha256).toBe("456"));
    expect(request).toHaveBeenLastCalledWith(
      "/metadata/current?depth_m=0&model=copernicus",
      expect.anything(),
    );
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("recenters when the previous grid center is outside the new coverage", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  try {
    const chart = (bounds: number[]) => (
      <Map
        bounds={bounds}
        release={[0, 5]}
        second={[0, 5]}
        history={[]}
        frame={undefined}
        onRelease={() => {}}
      />
    );
    const view = render(chart([-3, 3, 10, 7]));
    const marker = () =>
      screen.getByLabelText("Second release").getAttribute("transform");
    const center = marker();
    fireEvent.click(screen.getByLabelText("Fit current grid"));
    expect(marker()).not.toBe(center);
    view.rerender(chart([-1.5, 4.375, 1.5, 5.83]));
    expect(marker()).toBe(center);
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});
