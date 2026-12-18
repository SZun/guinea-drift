import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1100 },
  });
  const paths = {};
  page.on("response", async (r) => {
    if (r.url().endsWith("/runs")) {
      const result = await r.json();
      if (result.config.count === 1)
        paths[result.config.depth_m] = result.frames.map((f) => f.reference);
    }
  });
  await page.goto("http://127.0.0.1:8000/");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: "Field lab" }).waitFor();
  await page.waitForFunction(() => document.querySelector(".ocean svg"));
  await click("Field lab");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "East" }).check();
  await dialog.screenshot({ path: "assets/question.png" });
  await click("Compare depths");
  await dialog.getByRole("img").waitFor();
  await dialog.screenshot({ path: "assets/depth.png" });
  await click("Real drifter");
  await dialog.screenshot({ path: "assets/buoy.png" });
  if (Object.keys(paths).length !== 3) throw Error("Three tracks required");
  writeFileSync("paths.json", JSON.stringify(paths));
} finally {
  await browser.close();
}
