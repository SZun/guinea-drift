import { test, expect } from "@playwright/test";

test("cold historical replay without outside requests", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:8012") return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) =>
    page.getByRole("spinbutton", { name, exact: true });
  const slider = page.getByRole("slider", { name: "Elapsed hours" });
  await page.goto("/");
  await expect(slider).toHaveValue("24", { timeout: 40000 });
  await expect(page.getByText(/Historical HYCOM/)).toBeVisible();
  await expect(page.locator("footer")).toBeInViewport();
  await page.screenshot({ path: "test-results/laptop.png" });
  await button("Restart").click();
  await expect(slider).toHaveValue("0");
  await button("Next hour").click();
  await expect(slider).toHaveValue("1");
  await button("Previous hour").click();
  await button("Play").click();
  await expect(slider).not.toHaveValue("0");
  await button("Pause").click();
  await slider.press("End");
  await expect(slider).toHaveValue("24");
  for (const name of [
    "Zoom in",
    "Zoom out",
    "Center on release",
    "Present",
    "Exit presentation",
    "Research",
  ])
    await button(name).click();
  await field("Particles").fill("120");
  await field("Duration (h)").fill("6");
  await field("Depth (m)").fill("10");
  await field("Vertical Kz (m²/s)").fill("0.001");
  await button("Compute simulation").click();
  await expect(slider).toHaveValue("6", { timeout: 15000 });
  await expect(page.getByText(/Vertical mixing ·/)).toBeVisible();
  await page.setViewportSize({ width: 2560, height: 1440 });
  await expect.poll(() => chartWidth()).toBeGreaterThan(1500);
  async function chartWidth() {
    return page
      .locator("canvas")
      .first()
      .evaluate((e) => (e as HTMLCanvasElement).width);
  }
  await page.screenshot({ path: "test-results/desktop.png" });
  await button("Explore").click();
  const chart = page.getByRole("img", { name: "Gulf of Guinea release chart" });
  const box = await chart.boundingBox();
  await chart.click({
    position: { x: box!.width * 0.5, y: box!.height * 0.55 },
  });
  await expect(slider).toHaveCount(0);
  await field("Latitude (°)").fill("5.1");
  await field("Longitude (°)").fill("-0.3");
  await button("Compute simulation").click();
  await expect(slider).toHaveValue("6");
  expect(errors).toEqual([]);
});
