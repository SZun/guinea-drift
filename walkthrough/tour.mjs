import { site } from "./site.mjs";
import { createRequire } from "node:module";
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({
  viewport: { width: 1280, height: 640 },
  deviceScaleFactor: 1.6,
});
p.setDefaultTimeout(60000);
const button = (name) => p.getByRole("button", { name, exact: true });
const label = (name) => p.getByLabel(name, { exact: true }).first();
const text = (name) => p.getByText(name, { exact: true }).first();
const snap = async (name, el) => {
  if (el) await el.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await p.waitForTimeout(230);
  await p.screenshot({
    path: "assets/" + name + ".png",
    animations: "disabled",
  });
  console.log(name);
};
const results = {};
async function measure(name) {
  await p.locator(".inspector").evaluate((e) => (e.scrollTop = 0));
  results[name] = await p.locator(".inspector").innerText();
  writeFileSync("measurements.json", JSON.stringify(results, null, 2));
  await snap(name);
}
async function run(name) {
  await button("Compute simulation").click();
  await p.getByLabel("Elapsed hours").waitFor({ timeout: 60000 });
  await measure(name);
}
const choose = (mode) => label("Experiment").selectOption(mode);
async function open(name, image) {
  const control = text(name);
  await control.click();
  await snap(image, control.locator(".."));
}
try {
  await p.goto(site);
  await p.getByLabel("Elapsed hours").waitFor({ timeout: 60000 });
  await p.evaluate(() => document.fonts.ready);
  await snap("home");
  await button("Present").click();
  await snap("present");
  await button("Exit presentation").click();
  await text("Layers").click();
  for (const name of ["Density", "Trails", "Currents", "Stranding hotspots"])
    await label(name).check();
  await p.getByLabel("Containment").selectOption("75");
  await p.getByLabel("Grid spacing").selectOption("0.5");
  await snap("layerMenu");
  await text("Layers").click();
  await button("Focus active cloud").click();
  await snap("density");
  await button("Center on release").click();
  await p.reload();
  await p.getByLabel("Elapsed hours").waitFor({ timeout: 60000 });
  await button("Research").click();
  await snap("researchHome", p.getByLabel("Integrator"));
  await open("Method & data", "method");
  await snap("method", text("Horizontal motion"));
  await open("Numerical checks", "checks");
  await open("Spatial covariance", "covariance");
  await snap("sample", text("Eastward"));
  await button("Pin run").click();
  await snap("pin", text("Pinned seed 212"));
  await label("Depth (m)").fill("10");
  await label("Vertical Kz (m²/s)").fill("0.001");
  await snap("settings", p.getByLabel("Integrator"));
  await run("mixed");
  await snap("comparison", text("Pinned seed 212"));
  await button("Clear comparison").click();
  await button("Explore").click();
  await choose("debris");
  await button("Volta · Ada").click();
  await label("Second release location").check();
  await snap("sources", button("Volta · Ada"));
  await label("Interval (h)").fill("4");
  await snap("wind", label("Windage"));
  await run("mass");
  await p.getByLabel("Elapsed hours").press("Home");
  await measure("early");
  for (let i = 1; i <= 24; i++) {
    await p.getByLabel("Elapsed hours").press("ArrowRight");
    if (i % 4 === 0) await snap("batch" + i);
  }
  await choose("larvae");
  await snap("biology", label("Ready at (h)"));
  await run("connect");
  await choose("ensemble");
  await snap("factors", label("Members"));
  await run("members");
  await open("Save & export", "files");
  let path;
  for (const name of [
    "CSV",
    "GeoJSON",
    "PNG",
    "Report",
    "NetCDF",
    "Run JSON",
  ]) {
    const [d] = await Promise.all([
      p.waitForEvent("download", { timeout: 60000 }),
      button(name).click(),
    ]);
    assert.equal(await d.failure(), null);
    path = await d.path();
  }
  await snap("json", button("Run JSON"));
  await choose("rescue");
  const input = p.getByLabel("Load run JSON");
  if (!(await input.isVisible())) await text("Save & export").click();
  await input.setInputFiles({
    name: "currents.json",
    mimeType: "application/json",
    buffer: (await import("node:fs")).readFileSync(path),
  });
  assert.equal(await label("Experiment").inputValue(), "ensemble");
  await snap("restore");
  await p.getByLabel("Elapsed hours").waitFor({ timeout: 60000 });
  await measure("restored");
  await button("Lessons").click();
  const lesson = p.getByRole("dialog").locator("select");
  assert.equal(await lesson.locator("option").count(), 10);
  await snap("guide");
  await lesson.selectOption("4");
  const tide = p.getByRole("dialog").getByRole("slider");
  await snap("tide0");
  for (let i = 1; i <= 24; i++) {
    await tide.press("ArrowRight");
    if (i % 2 === 0) await snap("tide" + i);
  }
  await lesson.selectOption("1");
  await text("Discuss the result").click();
  await snap("discuss");
  await button("Load settings").click();
  await snap("loaded");
  await run("exercise");
  await button("Pin run").click();
  await label("Horizontal K (m²/s)").fill("20");
  await run("experiment20");
  await snap("testResult", text("Pinned seed 212"));
} finally {
  await browser.close();
}
