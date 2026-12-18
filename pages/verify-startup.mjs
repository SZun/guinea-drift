import { sampleWater } from "../web/tests/water.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const base = process.argv[2] ?? "http://127.0.0.1:8321/guinea-drift/";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => {
    function inspect() {
      const chart = document.querySelector("[data-chart]");
      if (!chart?.checkVisibility({ visibilityProperty: true })) {
        requestAnimationFrame(inspect);
        return;
      }
      const texture = chart.querySelector(
        'canvas[aria-label="Current texture at release depth"]',
      );
      window.firstMap = {
        coast: !!chart.querySelector('[aria-label="Natural Earth shoreline"]'),
        currents: !!texture
          ?.getContext("2d")
          .getImageData(0, 0, texture.width, texture.height)
          .data.some((value) => value),
        hour: document.querySelector('[aria-label="Elapsed hours"]')?.value,
      };
    }
    requestAnimationFrame(inspect);
  });
  // Context routing sees network traffic from service workers as well as the
  // page, and disables Chrome's ordinary HTTP cache.
  const downloads = [];
  await page.context().route("**/*", (route) => {
    const url = route.request().url();
    if (/\.(whl|zip|wasm|nc)$/.test(url)) downloads.push(url);
    return route.continue();
  });
  await page.goto(base);
  await page.waitForFunction(() => window.firstMap);
  assert.deepEqual(await page.evaluate(() => window.firstMap), {
    coast: true,
    currents: true,
    hour: "24",
  });
  const water = await sampleWater(page);
  assert.ok(water.teal > 0.5 && water.streaks > 0.005, JSON.stringify(water));
  console.log(
    "First visible map includes coastline, painted currents and hour 24",
  );
  assert.ok(
    downloads.some((url) => url.endsWith(".whl")),
    "Cold start must load wheels",
  );
  assert.ok(
    downloads.some((url) => url.endsWith(".wasm")),
    "Cold start must load WebAssembly",
  );
  downloads.length = 0;
  await page.reload();
  await page.waitForSelector('[role=alert], [aria-label="Elapsed hours"]');
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.deepEqual(downloads, [], "Runtime downloads repeated on reload");
  console.log("Reload transferred no packages, WebAssembly or regional data");
} finally {
  await browser.close();
}
