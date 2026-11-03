import {defineConfig,devices} from '@playwright/test';
// talent-02 · two owner journeys against a local Next dev server with the in-memory talent fixture.
export default defineConfig({
 testDir:'tests/e2e',
 testMatch:'talent-crm.spec.mjs',
 fullyParallel:false,
 workers:1,
 retries:0,
 timeout:120_000,
 reporter:'list',
 use:{baseURL:'http://127.0.0.1:3297',trace:'retain-on-failure',screenshot:'only-on-failure'},
 // Optional local browser binary (e.g. preinstalled Chromium); default is Playwright's own download.
 projects:[{name:'desktop-chromium',use:{...devices['Desktop Chrome'],...(process.env.TALENT_E2E_CHROMIUM?{launchOptions:{executablePath:process.env.TALENT_E2E_CHROMIUM}}:{})}}],
 webServer:{command:'node scripts/talent-e2e-server.mjs',url:'http://127.0.0.1:3297/login',reuseExistingServer:false,timeout:300_000},
});
