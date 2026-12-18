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
  const navigation = page.getByRole("navigation", { name: "Chapters" });
  assert.equal(await navigation.getByRole("button").count(), 17);
  await page.waitForFunction(
    () => document.querySelector("video").readyState >= 1,
  );
  const duration = await video.evaluate((v) => v.duration);
  for (const item of await navigation.getByRole("button").all()) {
    const t = Number(await item.getAttribute("data-time"));
    assert(t >= 0 && t < duration);
    await item.press("Enter");
    await page.waitForFunction(
      (time) =>
        Math.abs(document.querySelector("video").currentTime - time) < 0.1,
      t,
    );
    assert(await video.evaluate((v) => v === document.activeElement));
  }
  assert.equal(await page.getByRole("heading", { level: 2 }).count(), 17);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const chapter = page
    .locator("section")
    .getByRole("button", { name: "Where the paths split" });
  const expected = Number(await chapter.getAttribute("data-time"));
  assert(expected > 0);
  await chapter.press("Enter");
  await page.waitForFunction(
    (time) =>
      Math.abs(document.querySelector("video").currentTime - time) < 0.1,
    expected,
  );
  const pausedLine = page.locator("#paused-line");
  assert.equal(await pausedLine.count(), 1);
  await page.waitForFunction(() =>
    document.querySelector("#paused-line").textContent.includes("Six hours in"),
  );
  await video.focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(() => !document.querySelector("video").paused);
  await page.waitForFunction(
    () =>
      document.querySelector("#paused-line").textContent === "" &&
      !document.querySelector("video").paused,
  );
  assert.equal(await pausedLine.textContent(), "");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => document.querySelector("video").paused);
  console.log(
    "Local keyboard playback, seek, transcript and mobile layout passed",
  );
} finally {
  await browser.close();
}
