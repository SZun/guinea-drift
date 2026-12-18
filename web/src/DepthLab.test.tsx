import { afterEach, expect, test, vi } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { DepthLab } from "./DepthLab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function launch(broken = false) {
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
  render(<DepthLab />);
  const button = screen.getByRole("button", { name: "Compare depths" });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("West"));
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(button);
  return api;
}
test("predict first, then compare fixed-depth trajectories at a shared hour", async () => {
  const api = launch();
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
