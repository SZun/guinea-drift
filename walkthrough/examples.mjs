import { createRequire } from "node:module";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 640 },
    deviceScaleFactor: 1.6,
  });
  for (const key of [
    "command",
    "converted",
    "original",
    "edited",
    "editedRun",
    "shorter",
    "shorterRun",
  ]) {
    await p.goto(new URL("assets/" + key + ".html", import.meta.url).href);
    await p.screenshot({ path: "assets/" + key + ".png" });
  }
} finally {
  await browser.close();
}
