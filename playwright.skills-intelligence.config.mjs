import {defineConfig,devices} from '@playwright/test';
const raw=process.env.GARCILOGA_SKILLS_QA_URL;
if(!raw)throw new Error('GARCILOGA_SKILLS_QA_URL_REQUIRED');
const target=new URL(raw);
const host=target.hostname;
const local=['localhost','127.0.0.1'].includes(host);
const preview=/^codezero-[a-z0-9-]+-codezerov1\.vercel\.app$/.test(host)&&host!=='codezero-codezerov1.vercel.app';
if((target.protocol!=='https:'&&!local)||(!local&&!preview))throw new Error('GARCILOGA_SKILLS_PREVIEW_ONLY');
export default defineConfig({
 testDir:'tests/e2e',
 testMatch:'skills-intelligence.spec.mjs',
 fullyParallel:false,
 workers:1,
 retries:0,
 timeout:45_000,
 reporter:'list',
 use:{baseURL:target.origin,trace:'retain-on-failure',screenshot:'only-on-failure'},
 projects:[
  {name:'desktop-chromium',use:{...devices['Desktop Chrome']}},
  {name:'android-chromium',use:{...devices['Pixel 7']}},
  {name:'small-mobile',use:{...devices['Desktop Chrome'],viewport:{width:320,height:740},isMobile:true,hasTouch:true}}
 ],
});
