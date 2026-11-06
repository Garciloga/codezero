import {defineConfig,devices} from '@playwright/test';
// Read-only public QA; private role sessions belong to the isolated test lab.
export default defineConfig({
 testDir:'./tests/e2e',testMatch:'vision3-mobile-visual.spec.mjs',
 timeout:30_000,expect:{timeout:10_000},workers:1,retries:0,
 reporter:[['list']],
 use:{baseURL:process.env.GARCILOGA_VISION3_QA_URL||'https://garciloga.com',trace:'off',screenshot:'only-on-failure'},
 projects:[
  {name:'phone-360',use:{...devices['Pixel 7'],viewport:{width:360,height:800}}},
  {name:'phone-390',use:{...devices['Pixel 7'],viewport:{width:390,height:844}}},
  {name:'phone-430',use:{...devices['Pixel 7'],viewport:{width:430,height:932}}},
  {name:'landscape',use:{...devices['Pixel 7'],viewport:{width:844,height:390}}}
 ]
});
