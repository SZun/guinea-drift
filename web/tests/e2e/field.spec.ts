import { test, expect } from "@playwright/test";
test("field lab works offline with keyboard and preserves the main experiment", async ({
  page,
}) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.goto("/");
  const open = page.getByRole("button", { name: "Field lab" });
  await expect(open).toBeVisible({ timeout: 3500 });
  await open.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "West" }).check();
  await dialog.getByRole("button", { name: "Compare depths" }).click();
  await expect(dialog.getByRole("img", { name: /three fixed/i })).toBeVisible({
    timeout: 30000,
  });
  await expect(dialog.getByText("0.213° W")).toBeVisible();
  await dialog.getByRole("button", { name: "Real drifter" }).click();
  await expect(dialog.getByLabel("Model separation")).toContainText("km");
  await dialog.getByRole("slider").press("Home");
  await expect(dialog.getByLabel("Model separation")).toHaveText("0.00 km");
  await dialog.getByRole("button", { name: "Depth lesson" }).click();
  await expect(dialog.getByText("0.213° W")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});
