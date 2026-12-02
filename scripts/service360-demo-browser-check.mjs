import assert from "node:assert/strict";
import { chromium } from "../sandbox-runtime/node_modules/playwright/index.mjs";

// Run with an app listening on port 3000 and the sandbox-runtime test dependencies installed.
const browser = await chromium.launch({
  executablePath: process.env.SERVICE360_CHROMIUM_PATH || undefined,
  headless: true,
  args: ["--disable-dev-shm-usage"],
});
try {
  for (const [width, height, colorScheme] of [[390, 844, "light"], [390, 844, "dark"], [820, 1180, "light"], [1440, 900, "dark"]]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme });
    page.setDefaultTimeout(60000);
    const errors = [];
    const writes = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (!["GET", "HEAD"].includes(request.method()) && path !== "/__nextjs_original-stack-frames") {
        writes.push(request.url());
      }
    });
    const response = await page.goto("http://localhost:3000/service-360/demo", { timeout: 90000, waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    await page.getByText("Demostración · datos ficticios", { exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Estado", exact: true }).selectOption("resolved");
    await page.getByText("Pendientes", { exact: true }).locator("..").getByText("9", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Restablecer simulación" }).click();
    await page.getByText("Pendientes", { exact: true }).locator("..").getByText("10", { exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Canal", exact: true }).selectOption("9");
    assert.equal(await page.getByRole("button", { pressed: true }).count(), 1);
    await page.locator("main[lang]").getByRole("combobox", { name: "Idioma", exact: true }).selectOption("fr");
    await page.getByText("Démo · données fictives", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    console.log(`PASS ${width}×${height} ${colorScheme}`);
    await page.close();
  }
} finally {
  await browser.close();
}
