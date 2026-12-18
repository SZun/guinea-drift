import { test, expect } from "@playwright/test";
test("the two science panels flank the replay controls and the prediction shortcut opens the lab", async ({
  page,
}) => {
  await page.goto("/");
  const slider = page.getByLabel("Elapsed hours");
  await expect(slider).toHaveValue("24", { timeout: 40000 });
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const chart = await page.locator(".ocean").boundingBox();
    const timeline = await page.locator(".timeline").boundingBox();
    expect(timeline!.x).toBeCloseTo(chart!.x, 0);
    expect(timeline!.width).toBeCloseTo(chart!.width, 0);
    expect(chart!.width).toBeGreaterThan(width * 0.6);
    expect(chart!.height).toBeGreaterThan(height * 0.7);
    await expect(
      page.getByRole("button", { name: "Try a prediction" }),
    ).toBeInViewport();
  }
  await page.getByRole("button", { name: "Try a prediction" }).click();
  await expect(page.getByRole("radio", { name: "West" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(slider).toHaveValue("24");
});
