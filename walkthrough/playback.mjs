import { createRequire } from "node:module";
import { strict as assert } from "node:assert";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 810 } });
  await page.goto(new URL("renders/Watch.html", import.meta.url).href);
  const video = page.locator("video");
  assert(await video.evaluate((v) => v.controls && !v.autoplay && v.paused));
  assert.equal(await page.getByRole("heading", { level: 2 }).count(), 8);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const chapter = page.getByRole("button", { name: "Where the paths split" });
  const expected = Number(await chapter.getAttribute("data-time"));
  assert(expected > 0);
  await chapter.press("Enter");
  await page.waitForFunction(
    (time) =>
      Math.abs(document.querySelector("video").currentTime - time) < 0.1,
    expected,
  );
  await video.focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(() => !document.querySelector("video").paused);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => document.querySelector("video").paused);
  console.log(
    "Local keyboard playback, seek, transcript and mobile layout passed",
  );
} finally {
  await browser.close();
}
