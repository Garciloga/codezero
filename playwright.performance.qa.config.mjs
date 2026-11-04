import {defineConfig,devices} from '@playwright/test';
import {performanceQaOrigin} from './lib/perf/qa-browser-guards.mjs';
const url=performanceQaOrigin(process.env.GARCILOGA_PERF_QA_URL);
export default defineConfig({
 testDir:'./tests/e2e',testMatch:'performance-qa.spec.mjs',
 timeout:180000,expect:{timeout:18000},fullyParallel:false,workers:1,retries:0,
 reporter:[['list'],['json',{outputFile:'reports/performance/qa-e2e.json'}]],
 outputDir:'reports/performance/browser',use:{
  baseURL:url,trace:'off',video:'off',screenshot:'off',navigationTimeout:35000,
  actionTimeout:20000,ignoreHTTPSErrors:false
 },
 projects:[
  {name:'desktop',use:{...devices['Desktop Chrome']}},
  {name:'android',use:{...devices['Pixel 7']}}
 ]
});
