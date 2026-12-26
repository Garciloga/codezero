import { defineConfig, devices } from "@playwright/test";

const url = process.env.GARCILOGA_DEMO_QA_URL || process.env.GARCILOGA_DEMO_QA_FIXTURE_URL;
if (!url) throw new Error("GARCILOGA_DEMO_QA_URL_REQUIRED: provide an active signed demo or preview-only synthetic fixture URL");
const target = new URL(url);
const local = ["localhost", "127.0.0.1"].includes(target.hostname);
const preview = /^codezero-[a-z0-9-]+-codezerov1\.vercel\.app$/.test(target.hostname) &&
  target.hostname !== "codezero-codezerov1.vercel.app";
if ((!local && !preview) || (!local && target.protocol !== "https:"))
  throw new Error("GARCILOGA_DEMO_PREVIEW_ONLY");
if (!(/^\/demo\/cliente\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}\/?$/.test(target.pathname) || target.pathname === "/demo/prisma2-qa"))
  throw new Error("GARCILOGA_DEMO_SIGNED_LINK_OR_PREVIEW_FIXTURE_REQUIRED");

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "private-client-enterprise.spec.mjs",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  reporter: "list",
  use: { baseURL: target.origin, screenshot: "only-on-failure", trace: "retain-on-failure" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "android-chromium", use: { ...devices["Pixel 7"] } },
    { name: "small-mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true } },
  ],
});
