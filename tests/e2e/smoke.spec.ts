import { test, expect } from "@playwright/test";
import { encodePng } from "../../src/lib/generate/stub";

function samplePng(): Buffer {
  const size = 300;
  const px = new Uint8Array(size * size * 3).fill(255);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 100, y - 110);
      const i = (y * size + x) * 3;
      if (d <= 60) px[i] = px[i + 1] = px[i + 2] = d > 55 ? 20 : 90;
      else if (x > 170 && x < 270 && y > 150 && y < 240) px[i] = px[i + 1] = px[i + 2] = 140;
    }
  return Buffer.from(encodePng(size, size, px));
}

test("uploads a sample image, reaches the board, steps to the last stage", async ({ page }) => {
  await page.route("**/api/plan", (route) => route.fulfill({ status: 502, body: "{}" }));
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({ name: "sample.png", mimeType: "image/png", buffer: samplePng() });
  await page.waitForURL(/\/board\//, { timeout: 60_000 });
  await expect(page.getByText(/Step 1 of \d+/)).toBeVisible();

  const next = page.getByRole("button", { name: "Next", exact: true });
  while (await next.isEnabled()) await next.click();
  await expect(page.getByText(/Step (\d+) of \1/)).toBeVisible();
});

test("on a phone-sized screen the guidance sits below the drawing", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.route("**/api/plan", (route) => route.fulfill({ status: 502, body: "{}" }));
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({ name: "sample.png", mimeType: "image/png", buffer: samplePng() });
  await page.waitForURL(/\/board\//, { timeout: 60_000 });
  const canvas = await page.getByLabel("Current drawing stage").boundingBox();
  const guidance = await page.getByText(/Step 1 of/).boundingBox();
  expect(canvas && guidance && guidance.y).toBeGreaterThanOrEqual(canvas!.y + canvas!.height);
});
