import {defineConfig,devices} from '@playwright/test';
import os from 'node:os';import path from 'node:path';
// Business Expansion (Operations + Intelligence). Sin credenciales de despliegue.
// Anónimo: corre contra BUSINESS_OPS_BASE_URL (por defecto un `next start` local en :3296).
// Autenticado: además necesita sesiones sintéticas de QA (scripts/qa/business-ops-sessions.mjs); sin ellas se omite.
const baseURL=process.env.BUSINESS_OPS_QA_URL||process.env.BUSINESS_OPS_BASE_URL||'http://127.0.0.1:3296';
if(/garciloga\.com|vercel\.app/.test(baseURL))throw Error('Estas pruebas crean datos: nunca contra producción ni vistas previas');
const executablePath=process.env.CODEZERO_BROWSER_EXECUTABLE;
// Fuera del repositorio: las capturas de fallos muestran datos de QA.
const out=process.env.BUSINESS_OPS_QA_OUTPUT||path.join(os.tmpdir(),'business-expansion-e2e');
export default defineConfig({
 testDir:'./tests/e2e',testMatch:['business-operations.spec.mjs','business-intelligence.spec.mjs'],workers:1,retries:0,timeout:120000,expect:{timeout:15000},
 outputDir:path.join(out,'artifacts'),
 reporter:[['list'],['json',{outputFile:path.join(out,'results.json')}]],
 use:{baseURL,locale:'es-MX',trace:'off',actionTimeout:15000,screenshot:'only-on-failure',launchOptions:{...(executablePath?{executablePath}:{}),args:['--no-sandbox','--disable-dev-shm-usage']}},
 projects:[{name:'desktop',use:{...devices['Desktop Chrome']}},{name:'android',use:{...devices['Pixel 7']}},{name:'tablet',use:{...devices['Galaxy Tab S4']}}],
});
