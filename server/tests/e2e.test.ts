import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { startTestServer } from "./helpers.js";

let baseUrl = "";
let close: () => Promise<void> = async () => {};
let browser: Browser;

beforeAll(async () => {
  const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
  const started = await startTestServer(publicDir);
  baseUrl = started.baseUrl;
  close = started.close;
  browser = await chromium.launch({ args: ["--no-sandbox"] });
});

afterAll(async () => {
  await browser?.close();
  await close();
});

describe("demo UI (real Chromium)", () => {
  it("loads the demo, creates a brief and runs a consistency check", async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${baseUrl}/demo`);
      expect(await page.locator("h1").textContent()).toContain("ShortForge");
      expect(await page.locator("#briefs .card").count()).toBe(1);

      await page.getByRole("button", { name: "Create brief" }).click();
      await expect.poll(async () => page.locator("#briefs .card").count()).toBe(2);

      await page.locator("#briefs .card").first().getByRole("button", { name: "Consistency check" }).click();
      await expect.poll(async () => page.locator("#out").textContent()).toContain("score");
      expect(await page.locator("#out").textContent()).toContain("100");
    } finally {
      await page.close();
    }
  }, 60_000);
});
