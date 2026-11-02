import {defineConfig,devices} from '@playwright/test';
// Garciloga Business Operations (Frente 1). Sin credenciales de despliegue.
// Anónimo: corre contra BUSINESS_OPS_BASE_URL (por defecto un `next start` local en :3296).
// Autenticado: sólo con BUSINESS_OPS_QA_URL + sesiones QA sintéticas (BLOCKED si faltan).
const baseURL=process.env.BUSINESS_OPS_QA_URL||process.env.BUSINESS_OPS_BASE_URL||'http://127.0.0.1:3296';
const executablePath=process.env.CODEZERO_BROWSER_EXECUTABLE;
export default defineConfig({
 testDir:'./tests/e2e',testMatch:['business-operations.spec.mjs','business-intelligence.spec.mjs'],workers:1,retries:0,timeout:45000,
 outputDir:'reports/business-operations/browser-artifacts',
 reporter:[['list'],['json',{outputFile:'reports/business-operations/e2e.json'}]],
 use:{baseURL,trace:'retain-on-failure',screenshot:'only-on-failure',launchOptions:{...(executablePath?{executablePath}:{}),args:['--no-sandbox','--disable-dev-shm-usage']}},
 projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'android',use:{...devices['Pixel 7']}},{name:'tablet',use:{...devices['Galaxy Tab S4']}}],
});
