import { site } from "./site.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1.6,
  });
  page.setDefaultTimeout(120000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const editor = page.getByRole("textbox", { name: "Python code" });
  const dialog = page.getByRole("dialog", { name: "Python and ROMS" });
  const targets = {};
  async function snap(name) {
    await page.screenshot({
      path: "assets/" + name + ".png",
      animations: "disabled",
      caret: "hide",
    });
  }
  async function mark(name, locator) {
    const { x, y, width, height } = await locator.boundingBox();
    targets[name] = [Math.round(x + width / 2), Math.round(y + height / 2)];
  }
  await page.goto(site);
  await page.getByLabel("Elapsed hours").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await mark("openPython", button("Python & ROMS"));
  await snap("pythonMenu");
  await button("Python & ROMS").click();
  await mark("romsTab", button("ROMS"));
  await snap("original");
  await button("ROMS").click();
  await page.getByLabel("History file").setInputFiles("assets/history.nc");
  await mark("convert", button("Convert currents"));
  await snap("command");
  await button("Convert currents").click();
  const download = dialog.getByRole("link", { name: "Download currents.nc" });
  await download.or(dialog.getByRole("alert")).waitFor();
  assert.equal(
    await dialog.getByRole("alert").count(),
    0,
    await dialog.innerText(),
  );
  await mark("downloadRoms", download);
  await snap("converted");
  await button("Python exercises").click();
  const runButton = button("Run Python");
  const tokens = dialog.locator("code span");
  await mark("depthValue", tokens.filter({ hasText: /^30$/ }).first());
  await mark("hoursValue", tokens.filter({ hasText: /^24$/ }).first());
  await mark("execute", runButton);
  const setCursor = async (value, length = 0) => {
    await editor.focus();
    await editor.evaluate(
      (el, [value, length]) => {
        const i = el.value.indexOf(value);
        el.setSelectionRange(i, i + length);
      },
      [value, length],
    );
  };
  async function run(name, expected) {
    await runButton.click();
    await dialog.getByText("Running in your browser…").waitFor();
    await snap(name + "Busy");
    await runButton.and(dialog.locator(":enabled")).waitFor();
    const result = dialog.getByRole("status");
    assert.equal((await result.innerText()).trimEnd(), expected);
    await mark(name + "Output", result);
    await snap(name);
  }
  await setCursor("30");
  for (const [i, key] of [..."10, "].entries()) {
    await editor.pressSequentially(key);
    await snap("insert" + i);
  }
  await snap("edited");
  await run(
    "editedRun",
    "0 m 0.36316 degrees\n10 m 0.27077 degrees\n30 m -0.01287 degrees",
  );
  await setCursor("24", 2);
  await snap("selectHours");
  await editor.pressSequentially("1");
  await snap("firstHourDigit");
  await editor.pressSequentially("2");
  await snap("shorter");
  await run(
    "shorterRun",
    "0 m 0.19982 degrees\n10 m 0.14249 degrees\n30 m 0.00862 degrees",
  );
  writeFileSync("assets/editor-targets.json", JSON.stringify(targets, null, 2));
} finally {
  await browser.close();
}
