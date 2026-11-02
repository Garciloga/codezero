import {defineConfig,devices} from '@playwright/test';
/** Real QA only; never tests a production domain or a synthetic fixture server. */
const target=process.env.GARCILOGA_COMPANY_COURSE_QA_URL;
if(!target)throw Error('QA_E2E_CONFIGURATION_MISSING: GARCILOGA_COMPANY_COURSE_QA_URL');
const url=new URL(target);
if(url.protocol!=='https:'||!url.hostname.endsWith('.vercel.app')||!url.hostname.includes('codezero'))
 throw Error('QA_E2E_UNSAFE_TARGET');
export default defineConfig({
 testDir:'./tests/e2e',testMatch:'company-courses-qa.spec.mjs',
 timeout:90000,expect:{timeout:12000},fullyParallel:false,workers:1,retries:0,
 reporter:[['list'],['json',{outputFile:'reports/company-courses/qa-e2e.json'}]],
 outputDir:'reports/company-courses/browser',use:{
  baseURL:url.origin,trace:'off',video:'off',screenshot:'off',
  actionTimeout:18000,navigationTimeout:30000,
  ignoreHTTPSErrors:false
 },
 projects:[
  {name:'desktop',use:{...devices['Desktop Chrome']}},
  {name:'android',use:{...devices['Pixel 7']}}
 ]
});
