import { test, expect } from "@playwright/test";
test("four historical experiments with layers, comparison and downloads", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:8012")
      return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const slider = page.getByRole("slider", { name: "Elapsed hours" });
  await expect(slider).toHaveValue("24", { timeout: 45000 });
  await page.getByText("Layers", { exact: true }).click();
  await page.getByLabel("Density", { exact: true }).check();
  await page.getByLabel("Containment").selectOption("75");
  await expect(page.getByText("75% target")).toBeVisible();
  await page.getByText("Layers", { exact: true }).click();
  await button("Pin run").click();
  await button("Lessons").click();
  await button("Close lessons").click();
  for (const [mode, title] of [
    ["debris", "Released mass"],
    ["larvae", "Connectivity"],
    ["ensemble", "Forcing members"],
  ]) {
    await page.getByLabel("Experiment", { exact: true }).selectOption(mode);
    await page.getByLabel("Particles", { exact: true }).first().fill("150");
    if (mode === "debris") {
      await button("Nun · Niger Delta").click();
      await button("Volta · Ada").click();
      await page.getByLabel("Interval (h)").fill("4");
    }
    await button("Compute simulation").click();
    await expect(slider).toHaveValue("24", { timeout: 15000 });
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    await expect(page.getByText("Pinned seed 212")).toBeVisible();
    await page.screenshot({ path: "test-results/" + mode + ".png" });
  }
  await page.getByText("Save & export").click();
  for (const name of [
    "CSV",
    "GeoJSON",
    "Run JSON",
    "Report",
    "NetCDF",
    "PNG",
  ]) {
    const download = page.waitForEvent("download", { timeout: 15000 });
    await button(name).click();
    expect(await (await download).failure()).toBeNull();
  }
  expect(errors).toEqual([]);
});
