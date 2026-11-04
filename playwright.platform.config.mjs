import {defineConfig,devices} from '@playwright/test';
import {readFileSync} from 'node:fs';
const target=JSON.parse(readFileSync('reports/platform/target.json','utf8'));
if(target.status!=='PASS'||!target.baseURL)throw Error('Verified QA Preview required');
export default defineConfig({
 testDir:'tests/platform-e2e',testMatch:'real.spec.mjs',workers:1,retries:1,
 timeout:45000,globalTimeout:600000,
 reporter:[['list'],['json',{outputFile:'reports/platform/real-e2e.json'}]],
 outputDir:'reports/platform/browser',
 // Deliberately no trace/video: these can contain Auth cookies and passwords.
 use:{baseURL:target.baseURL,trace:'off',video:'off',screenshot:'off',extraHTTPHeaders:process.env.VERCEL_AUTOMATION_BYPASS_SECRET?{'x-vercel-protection-bypass':process.env.VERCEL_AUTOMATION_BYPASS_SECRET}:{}},
 projects:[
  {name:'desktop',use:{...devices['Desktop Chrome']}},
  {name:'tablet',use:{...devices['iPad (gen 7)']}},
  {name:'mobile',use:{...devices['Pixel 7']}},
 ],
});
