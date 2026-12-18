import { site } from "./site.mjs";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 1280, height: 640 },
  deviceScaleFactor: 1.75,
});
const button = (name) => page.getByRole("button", { name, exact: true });
page.setDefaultTimeout(60000);
const lab = page.getByRole("dialog");
const slider = lab.getByRole("slider");
const grab = async (name) =>
  page.screenshot({ path: "assets/" + name + ".png", animations: "disabled" });
const targets = {};
async function mark(name, el) {
  const { x, y, width, height } = await el.boundingBox();
  targets[name] = [x + width / 2, y + height / 2, width, height].map(
    Math.round,
  );
}
async function slide(prefix, from, to) {
  await mark(prefix, slider);
  await slider.press("Home");
  for (let h = from; h <= to; h++) {
    if (h !== from) await slider.press("ArrowRight");
    assert.equal(await slider.inputValue(), String(h));
    await grab(prefix + h);
  }
}
try {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.goto(site);
  await button("Play").waitFor();
  await page
    .locator('[aria-label="Natural Earth shoreline"]')
    .waitFor({ state: "attached" });
  await page.getByText(/Current · 0 m/).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.pauseAt(new Date("2026-01-01T00:05:00Z"));
  await mark("play", button("Play"));
  await mark("field", button("Field lab"));
  await button("Restart").click();
  await grab("map");
  await button("Play").click();
  for (let i = 0; i <= 24; i++) {
    if (i) await page.clock.runFor(350);
    assert.equal(
      await page.getByLabel("Elapsed hours").inputValue(),
      String(i),
    );
    await grab("map" + i);
  }
  await page.clock.resume();
  await button("Field lab").click();
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.screenshot(); // Flush the old compositor surface after resizing.
  const east = lab.getByRole("radio", { name: "East" });
  await mark("east", east);
  await grab("question");
  await east.check();
  await mark("run", button("Compare depths"));
  await grab("guess");
  await button("Compare depths").click();
  await lab.getByRole("img").waitFor();
  await mark("real", button("Real drifter"));
  await mark("download", lab.getByRole("link"));
  await mark("reset", button("Start over"));
  await mark("chart", lab.getByRole("img"));
  await mark("west", lab.getByRole("img").locator("g[stroke] circle").last());
  await mark("longitude", lab.getByText("0.213° W"));
  await grab("result");
  await slide("depth", 1, 24);
  await button("Real drifter").click();
  await mark("lesson", button("Depth lesson"));
  await mark("model", lab.getByLabel("Model separation"));
  await mark(
    "baseline",
    lab.getByLabel("Stationary baseline", { exact: true }),
  );
  await mark("buoy", lab.getByRole("img").first().locator("g[stroke] circle"));
  await mark("warning", lab.getByText(/NOAA hourly positions/));
  await grab("case");
  await slide("hour", 0, 24);
  assert.equal(
    await lab.getByLabel("Model separation").innerText(),
    "16.95 km",
  );
  await button("Depth lesson").click();
  await lab.getByRole("link").hover();
  await grab("link");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    lab.getByRole("link").click(),
  ]);
  assert.equal(file.suggestedFilename(), "03_depth.ipynb");
  await button("Start over").click();
  await grab("again");
  writeFileSync("targets.json", JSON.stringify(targets, null, 2));
} finally {
  await browser.close();
}
