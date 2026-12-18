import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const base = process.argv[2] ?? "http://127.0.0.1:8321/guinea-drift/";
const work = mkdtempSync(join(tmpdir(), "guinea-lab-"));
const python = (source, ...args) =>
  execFileSync(
    "uv",
    ["run", "--offline", "--frozen", "python", "-c", source, ...args],
    { cwd: fileURLToPath(new URL("../", import.meta.url)), stdio: "inherit" },
  );
const browser = await chromium.launch({ channel: "chrome" });
try {
  const history = join(work, "history.nc"),
    result = join(work, "currents.nc");
  python(
    `import runpy,sys
runpy.run_path('tests/test_roms.py')['history'].__wrapped__().to_netcdf(sys.argv[1])`,
    history,
  );
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(130000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", (route) => {
    const req = route.request();
    if (
      req.url().startsWith("http") &&
      (!req.url().startsWith(base) || req.method() !== "GET")
    ) {
      errors.push(req.url());
      return route.abort();
    }
    return route.continue();
  });
  await p.goto(base);
  const trigger = p.getByRole("button", { name: "Python & ROMS" });
  await trigger.waitFor();
  for (const width of [1440, 1280, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    assert(
      await p.locator("header").evaluate((h) => h.scrollWidth <= h.clientWidth),
      "Header overflow at " + width,
    );
  }
  await trigger.press("Enter");
  const dialog = p.getByRole("dialog", { name: "Python and ROMS" });
  const editor = dialog.getByRole("textbox");
  await editor.fill(
    (await editor.inputValue()).replace("[0, 30]", "[0, 10, 30]"),
  );
  const highlighted = dialog.locator("code");
  assert.equal(await highlighted.textContent(), await editor.inputValue());
  const colors = await highlighted.locator("span").evaluateAll((tokens) =>
    ["for", "10", '"active"'].map((text) => {
      const token = tokens.find((t) => t.textContent === text);
      return getComputedStyle(token).color;
    }),
  );
  assert.equal(
    new Set(colors).size,
    3,
    "Keywords, numbers and strings need distinct colors",
  );
  async function run() {
    const runButton = dialog.getByRole("button", { name: "Run Python" });
    await runButton.click();
    await runButton.and(dialog.locator(":enabled")).waitFor();
    assert.equal(
      await dialog.getByRole("alert").count(),
      0,
      await dialog.innerText(),
    );
    return dialog.getByRole("status").innerText();
  }
  assert.match(
    await run(),
    /0 m 0.36316 degrees\s+10 m 0.27077 degrees\s+30 m -0.01287 degrees/,
  );
  await dialog.getByLabel("Exercise").selectOption("spread");
  assert.match(await run(), /668 m vs 657 m\s+20 m²\/s 1337 m vs 1315 m/);
  console.log("Edited Python loop and diffusion exercise verified");
  await dialog.getByRole("button", { name: "ROMS" }).click();
  await dialog.getByLabel("History file").setInputFiles(history);
  await dialog.getByRole("button", { name: "Convert currents" }).click();
  const link = dialog.getByRole("link", { name: "Download currents.nc" });
  await link.or(dialog.getByRole("alert")).waitFor();
  assert.equal(
    await dialog.getByRole("alert").count(),
    0,
    await dialog.innerText(),
  );
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    link.click(),
  ]);
  await download.saveAs(result);
  python(
    `import sys,xarray as xr,numpy as np
from drift.roms import currents
expected=currents(xr.load_dataset(sys.argv[1]))
actual=xr.load_dataset(sys.argv[2])
for key in ('u','v','depth','lon','lat'):
    np.testing.assert_allclose(actual[key],expected[key],atol=1e-10)`,
    history,
    result,
  );
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await trigger.evaluate((e) => e === document.activeElement));
  assert.deepEqual(errors, []);
  console.log("ROMS current conversion agrees with native Python");
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
