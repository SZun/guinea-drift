import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium, expect } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const base = process.argv[2] ?? "http://127.0.0.1:8321/guinea-drift/";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(-1000));
  });
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (
      url.startsWith("http") &&
      (!url.startsWith(base) || route.request().method() !== "GET")
    ) {
      errors.push(url);
      return route.abort();
    }
    return route.continue();
  });
  const res = await page.goto(base);
  assert.equal(res.status(), 200);
  assert.ok(
    (
      await page.locator("script[type=module]").first().getAttribute("src")
    ).startsWith("/guinea-drift/"),
    "Page assets must resolve under the project path",
  );
  const button = (name) => page.getByRole("button", { name, exact: true });
  const ready = async () => {
    await page
      .locator('[aria-label="Elapsed hours"],[role=alert]')
      .first()
      .waitFor();
    assert.equal(
      await page.getByRole("alert").count(),
      0,
      await page.locator("body").innerText(),
    );
  };
  await ready();
  assert.equal(await page.getByLabel("Elapsed hours").inputValue(), "24");
  await page.getByText("41.54 km", { exact: true }).first().waitFor();
  console.log("default run verified");
  const picker = page.getByRole("group", { name: "Current model" });
  assert.deepEqual(await picker.getByRole("button").allTextContents(), [
    "HYCOM",
    "Copernicus",
    "ROMS",
  ]);
  const sources = new Set();
  for (const [name, model, distance, month] of [
    ["Copernicus", "GLORYS12V1", "29.22 km", "May 2022"],
    ["ROMS", "Rutgers ROMS", "37.19 km", "Jun 2024"],
    ["HYCOM", "HYCOM GOFS", "41.54 km", "May 2022"],
  ]) {
    const choice = picker.getByRole("button", { name, exact: true });
    await choice.click();
    await picker
      .locator('[aria-pressed="true"]')
      .filter({ hasText: name })
      .waitFor();
    await ready();
    assert.equal(await page.getByLabel("Elapsed hours").inputValue(), "24");
    assert.equal(
      await page.getByLabel("Distance from release").innerText(),
      distance,
    );
    assert.ok((await page.locator("footer").innerText()).includes(model));
    assert.ok((await page.locator("header time").innerText()).includes(month));
    const digest = await page
      .locator("footer [title]")
      .first()
      .getAttribute("title");
    assert.match(digest, /^[a-f0-9]{64}$/);
    sources.add(digest);
    if (name === "ROMS") {
      // The pressed state starts a CSS transition when the replay commits.
      await expect(choice).toHaveCSS("background-color", "rgb(204, 0, 51)");
      await button("Credits").click();
      const dialog = page.getByRole("dialog", { name: "Model credits" });
      assert.match(await dialog.innerText(), /John Wilkin/);
      await dialog.getByRole("button", { name: "Close" }).click();
    }
    console.log("verified", model, distance, month, digest.slice(0, 8));
  }
  assert.equal(sources.size, 3);
  await button("Research").click();
  await page.getByLabel("Duration (h)").fill("6");
  await page.getByLabel("Particles", { exact: true }).first().fill("119");
  await page.getByLabel("Depth (m)").fill("10");
  await page.getByLabel("Vertical Kz (m²/s)").fill("0.001");
  await button("Compute simulation").click();
  await ready();
  assert.equal(await page.getByLabel("Elapsed hours").inputValue(), "6");
  console.log("custom mixed-depth run verified");
  await button("Explore").click();
  await button("Pin run").click();
  await page.getByText("Layers", { exact: true }).click();
  await page.getByLabel("Density", { exact: true }).check();
  await page.getByLabel("Containment").selectOption("75");
  await page.getByText("75% target").waitFor();
  await page.getByText("Layers", { exact: true }).click();
  for (const [mode, label] of [
    ["debris", "Released mass"],
    ["larvae", "Connectivity"],
    ["ensemble", "Forcing members"],
  ]) {
    await page.getByLabel("Experiment", { exact: true }).selectOption(mode);
    await page.getByLabel("Particles", { exact: true }).first().fill("120");
    if (mode === "debris") await page.getByLabel("Interval (h)").fill("4");
    await button("Compute simulation").click();
    await ready();
    await page.getByText(label, { exact: true }).waitFor();
    console.log(mode, "verified");
  }
  await page.getByText("Save & export", { exact: true }).click();
  let jsonPath;
  for (const name of [
    "CSV",
    "GeoJSON",
    "Report",
    "PNG",
    "NetCDF",
    "Run JSON",
  ]) {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      button(name).click(),
    ]);
    assert.equal(await download.failure(), null);
    const path = await download.path();
    const bytes = readFileSync(path);
    assert.ok(bytes.length > 100);
    if (name === "NetCDF") assert.equal(bytes.subarray(0, 3).toString(), "CDF");
    if (name === "Run JSON") jsonPath = path;
    console.log("export", name, bytes.length);
  }
  await page.getByLabel("Experiment", { exact: true }).selectOption("rescue");
  await page
    .getByLabel("Load run JSON")
    .first()
    .setInputFiles({
      name: "ensemble.json",
      mimeType: "application/json",
      buffer: readFileSync(jsonPath),
    });
  await ready();
  assert.equal(
    await page.getByLabel("Experiment", { exact: true }).inputValue(),
    "ensemble",
  );
  await button("Lessons").click();
  await button("Close lessons").click();
  await button("Field lab").click();
  await page.getByRole("radio", { name: "East" }).check();
  await button("Compare depths").click();
  await page.getByText("0.213° W").waitFor();
  await button("Real drifter").click();
  assert.equal(
    await page.getByLabel("Model separation").innerText(),
    "16.95 km",
  );
  console.log("lessons and observed drifter verified");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
