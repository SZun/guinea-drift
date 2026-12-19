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
  const texture = page.getByLabel("Current texture at 0 m");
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
  await expect(page.getByLabel("Current texture at 0 m")).toBeVisible();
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

test("depth changes keep the same painted map until verified currents arrive", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  const texture = page.getByLabel("Current texture at 0 m");
  const legend = page.getByLabel("Map legend");
  const depth = (m: number) =>
    page.getByRole("button", { name: m + " m", exact: true }).click();
  await expect(texture).toBeVisible();
  const original = await texture.elementHandle();
  const pixels = () =>
    original!.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const surface = await pixels();
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/metadata/current?depth_m=10", async (route) => {
    await hold;
    await route.continue();
  });
  const pending = page.waitForRequest("**/metadata/current?depth_m=10");
  await depth(10);
  await pending;
  try {
    expect((await sampleWater(page)).streaks).toBeGreaterThan(0.005);
    await expect(legend).toContainText("Current · 0 m");
    expect((await pixels()) === surface).toBe(true);
    await depth(30);
    await expect(legend).toContainText("Current · 30 m");
    expect((await pixels()) === surface).toBe(false);
  } finally {
    resume();
  }
  await depth(0);
  await expect(legend).toContainText("Current · 0 m");
  expect((await pixels()) === surface).toBe(true);
  expect(await original!.evaluate((c) => c.isConnected)).toBe(true);
});

test("depth switches never clear the visible ocean or expose an unfinished field", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  const texture = page.getByLabel("Current texture at 0 m");
  await expect(texture).toBeVisible();
  const monitor = await texture.evaluateHandle((canvas: HTMLCanvasElement) => {
    const report = { resets: 0, partialPaints: 0, blankFrames: 0, frames: 0 };
    // Assigning even the same width or height discards every canvas pixel.
    const observer = new MutationObserver(
      (records) => (report.resets += records.length),
    );
    observer.observe(canvas, {
      attributes: true,
      attributeFilter: ["width", "height"],
    });
    const ctx = canvas.getContext("2d")!;
    const stroke = ctx.stroke.bind(ctx);
    ctx.stroke = () => {
      report.partialPaints++;
      stroke();
    };
    let frame = 0;
    const inspect = () => {
      const { width, height } = canvas;
      const pixels = ctx.getImageData(
        width * 0.3,
        height * 0.72,
        width * 0.4,
        height * 0.1,
      ).data;
      let bright = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i + 1] > 131) bright++;
      if (!canvas.isConnected || !canvas.checkVisibility() || bright === 0)
        report.blankFrames++;
      report.frames++;
      frame = requestAnimationFrame(inspect);
    };
    inspect();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      ctx.stroke = stroke;
      return report;
    };
  });
  for (const m of [10, 30, 0, 30, 10, 0]) {
    await page.getByRole("button", { name: m + " m", exact: true }).click();
    await expect(
      page.getByLabel("Current texture at " + m + " m"),
    ).toBeVisible();
    expect((await sampleWater(page)).streaks).toBeGreaterThan(0);
  }
  const report = await monitor.evaluate((stop) => stop());
  expect(report.frames).toBeGreaterThan(6);
  expect(report).toMatchObject({ resets: 0, partialPaints: 0, blankFrames: 0 });
});

test("the water just offshore of Accra has a labeled texture across the 30 m grid gap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  await page.getByRole("button", { name: "30 m", exact: true }).click();
  const water = page.getByLabel("Current texture at 30 m");
  await expect(water).toBeVisible();
  // At this viewport this patch is offshore, above the first complete 30 m cell.
  const patch = await water.evaluate((c: HTMLCanvasElement) => {
    const pixels = c.getContext("2d")!.getImageData(245, 174, 85, 43).data;
    let filled = 0,
      streaks = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3]) filled++;
      // The speed ramp never exceeds 18 red. Only streaks can exceed 24.
      if (pixels[i] > 24) streaks++;
    }
    return { coverage: filled / (pixels.length / 4), streaks };
  });
  expect(patch.coverage).toBeGreaterThan(0.98);
  expect(patch.streaks).toBeGreaterThan(5);
  await expect(page.getByLabel("Map legend")).toContainText("Coastal estimate");
});

test("PNG keeps the coastal estimate key inside the legend", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  await page.getByRole("button", { name: "30 m", exact: true }).click();
  await page
    .getByRole("button", { name: "Compute simulation", exact: true })
    .click();
  await expect(page.getByLabel("Elapsed hours")).toHaveValue("24", {
    timeout: 45000,
  });
  const key = await page
    .getByText("Coastal estimate", { exact: false })
    .first()
    .boundingBox();
  const chart = await page.locator("[data-chart]").boundingBox();
  await page.getByText("Save & export", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  const file = await (await download).path();
  const { readFileSync } = await import("node:fs");
  const letters = await page.evaluate(
    async ({ src, x, y }) => {
      const image = new Image();
      image.src = "data:image/png;base64," + src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 140;
      canvas.height = 40;
      const ctx = canvas.getContext("2d")!;
      // 2x export with a 65px heading. Sample the last label on its original row.
      ctx.drawImage(image, -x, -y);
      return ctx
        .getImageData(0, 0, 140, 40)
        .data.filter((c, i) => i % 4 === 0 && c > 180).length;
    },
    {
      src: readFileSync(file!).toString("base64"),
      x: 2 * (key!.x - chart!.x + 24),
      y: 65 + 2 * (key!.y - chart!.y),
    },
  );
  expect(letters).toBeGreaterThan(80);
});

test("the same painted ocean stays visible through all three model switches", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const elapsed = page.getByLabel("Elapsed hours");
  await expect(elapsed).toHaveValue("24", { timeout: 45000 });
  const texture = page.getByLabel("Current texture at 0 m");
  await expect(texture).toBeVisible();
  const canvas = await texture.elementHandle();
  const pixels = () =>
    canvas!.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  for (const name of ["Copernicus", "ROMS", "HYCOM"]) {
    const previous = await pixels();
    const source = await page.locator("footer").innerText();
    const gate = Promise.withResolvers<void>();
    const routePattern = "**/metadata/current?depth_m=0*";
    await page.route(
      routePattern,
      async (route) => {
        await gate.promise;
        await route.continue();
      },
      { times: 1 },
    );
    const pending = page.waitForRequest(routePattern);
    const choice = page.getByRole("button", { name, exact: true });
    await choice.click();
    await pending;
    try {
      await expect(page.locator("footer")).toHaveText(source, {
        useInnerText: true,
      });
      await expect(elapsed).toHaveValue("24");
      expect(await canvas!.evaluate((c) => c.isConnected)).toBe(true);
      expect((await pixels()) === previous).toBe(true);
    } finally {
      gate.resolve();
    }
    await expect(choice).toHaveAttribute("aria-pressed", "true", {
      timeout: 30000,
    });
    expect(await canvas!.evaluate((c) => c.isConnected)).toBe(true);
    expect((await pixels()) === previous).toBe(false);
    expect((await sampleWater(page)).streaks).toBeGreaterThan(0);
  }
});
