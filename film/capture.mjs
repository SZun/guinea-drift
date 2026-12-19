import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(
  new URL("../web/package.json", import.meta.url),
)("@playwright/test");
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
mkdirSync("assets/stills", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const button = (name) => page.getByRole("button", { name, exact: true });
const log = {};
try {
  for (const mode of ["rescue", "debris", "larvae", "ensemble"]) {
    const wait = page.waitForResponse((r) => r.url().endsWith("/runs"));
    if (mode === "rescue") await page.goto("http://127.0.0.1:8000/");
    else {
      await page.getByLabel("Experiment", { exact: true }).selectOption(mode);
      await button("Compute simulation").click();
    }
    const result = await (await wait).json();
    if (result.config.mode !== mode || result.frames.length !== 25)
      throw new Error(mode);
    log[mode] = {
      config: result.config,
      sha256: result.sha256,
      frames: result.frames.map((f) => ({
        time: f.time,
        marker: [f.lon[0], f.lat[0], f.status[0]],
        stats: f.stats,
      })),
    };
    await button("Restart").click();
    if (mode === "rescue") {
      await button("Zoom in").click();
      const r = await page.locator("[data-chart]").boundingBox();
      await page.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.4);
      await page.mouse.down();
      await page.mouse.move(
        r.x + r.width * 0.7 - 182,
        r.y + r.height * 0.4 + 84,
        { steps: 12 },
      );
      await page.mouse.up();
    }
    for (const [i, f] of result.frames.entries()) {
      if (i) await button("Next hour").click();
      const slider = page.getByRole("slider", { name: "Elapsed hours" });
      if (+(await slider.inputValue()) !== i) throw Error("Timeline mismatch");
      await page.evaluate(
        async ([x, y]) => {
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
          document.getElementById("film-marker")?.remove();
          const land = document.querySelector(
            '[aria-label="Natural Earth shoreline"]',
          );
          const p = new DOMPoint(x, y).matrixTransform(land.getScreenCTM());
          const box = document
            .querySelector("[data-chart]")
            .getBoundingClientRect();
          if (
            p.x < box.left ||
            p.x > box.right ||
            p.y < box.top ||
            p.y > box.bottom
          )
            throw Error("Marker off chart");
          const ring = document.createElement("div");
          ring.id = "film-marker";
          ring.style.cssText =
            "position:fixed;pointer-events:none;z-index:60;border-radius:50%;border:3px solid white;box-shadow:0 0 0 2px #071b2c,inset 0 0 0 2px #071b2c;width:32px;height:32px;left:" +
            (p.x - 16) +
            "px;top:" +
            (p.y - 16) +
            "px";
          document.body.appendChild(ring);
        },
        [f.lon[0], f.lat[0]],
      );
      await page.screenshot({
        path:
          "assets/stills/" + mode + "-" + String(i).padStart(2, "0") + ".png",
      });
    }
    console.log(mode, log[mode].frames.at(-1));
    writeFileSync("measurements.json", JSON.stringify(log, null, 2));
  }
} finally {
  await browser.close();
}
