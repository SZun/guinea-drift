import { sampleWater } from "../water.mjs";
import { test, expect } from "@playwright/test";
test("the two science panels flank the replay controls and the prediction shortcut opens the lab", async ({
  page,
}) => {
  await page.goto("/");
  const slider = page.getByLabel("Elapsed hours");
  await expect(slider).toHaveValue("24", { timeout: 40000 });
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const chart = await page.locator(".ocean").boundingBox();
    const timeline = await page.locator(".timeline").boundingBox();
    expect(timeline!.x).toBeCloseTo(chart!.x, 0);
    expect(timeline!.width).toBeCloseTo(chart!.width, 0);
    expect(chart!.width).toBeGreaterThan(width * 0.6);
    expect(chart!.height).toBeGreaterThan(height * 0.7);
    await expect(
      page.getByRole("button", { name: "Try a prediction" }),
    ).toBeInViewport();
  }
  await page.getByRole("button", { name: "Try a prediction" }).click();
  await expect(page.getByRole("radio", { name: "West" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(slider).toHaveValue("24");
});

test("switching experiments keeps the current map and clears run overlays", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const slider = page.getByLabel("Elapsed hours");
  await expect(slider).toHaveValue("24", { timeout: 45000 });
  await slider.press("ArrowLeft");
  await expect(slider).toHaveValue("23");
  await page.getByRole("button", { name: "Zoom in" }).click();
  const texture = page.getByLabel("Current texture at release depth");
  const pixels = () =>
    texture.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await pixels();
  const chart = page.locator("[data-chart]");
  const bounds = await chart.boundingBox();
  await page.getByLabel("Particles", { exact: true }).first().fill("150");
  expect((await pixels()) === before).toBe(true);
  for (const mode of ["debris", "larvae", "ensemble", "rescue"]) {
    await page.getByLabel("Experiment", { exact: true }).selectOption(mode);
    await expect(page.getByLabel(/active particle positions/)).toHaveCount(0);
    await expect(texture).toBeVisible();
    expect(await chart.boundingBox()).toEqual(bounds);
    expect((await pixels()) === before).toBe(true);
  }
});

test("the favicon matches the menu waves and colors", async ({ page }) => {
  await page.goto("/");
  const logo = page.locator("header h1 svg");
  const menu = await logo.evaluate((svg) => ({
    paths: Array.from(svg.querySelectorAll("path"), (path) =>
      path.getAttribute("d"),
    ),
    stroke: getComputedStyle(svg).stroke,
    background: getComputedStyle(svg.closest("header")!).backgroundColor,
  }));
  const icon = await page
    .locator('link[rel="icon"]')
    .evaluate(async (link: HTMLLinkElement) => {
      const svg = new DOMParser().parseFromString(
        await (await fetch(link.href)).text(),
        "image/svg+xml",
      );
      const color = (value: string | null) => {
        const element = document.createElement("span");
        element.style.color = value ?? "";
        return element.style.color;
      };
      return {
        paths: Array.from(svg.querySelectorAll("path"), (path) =>
          path.getAttribute("d"),
        ),
        stroke: color(svg.documentElement.getAttribute("stroke")),
        background: color(
          svg.querySelector("rect")?.getAttribute("fill") ?? null,
        ),
      };
    });
  expect(icon).toEqual(menu);
});

test("a first-load grid failure recovers without a refresh and paints visible water", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let failed = false;
  await page.route(
    "**/metadata/current?*",
    (route) => {
      failed = true;
      return route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await page.goto("/");
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  await expect(
    page.getByLabel("Current texture at release depth"),
  ).toBeVisible();
  // A browser may populate an SVG foreignObject canvas without compositing it.
  await page.addStyleTag({ content: "foreignObject { visibility:hidden }" });
  expect(failed).toBe(true);
  const water = await sampleWater(page);
  expect(water.streaks).toBeGreaterThan(0.005);
  expect(water.teal).toBeGreaterThan(0.5);
  await page.getByText("Layers", { exact: true }).click();
  await page.getByLabel("Current texture", { exact: true }).uncheck();
  await page.getByText("Layers", { exact: true }).click();
  expect((await sampleWater(page)).teal).toBeLessThan(0.1);
});
