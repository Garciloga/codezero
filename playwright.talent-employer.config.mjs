import {defineConfig,devices} from '@playwright/test';
const target=process.env.TALENT_EMPLOYER_QA_BASE_URL;
if(process.env.TALENT_EMPLOYER_QA_APPROVED!=='1'||!target)
 throw Error('BLOCKED: Talent employer E2E requires explicit QA target approval and URL');
const url=new URL(target);
const local=url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname);
const preview=url.protocol==='https:'&&url.hostname.endsWith('.vercel.app')&&
 process.env.TALENT_EMPLOYER_PREVIEW_ONLY==='1';
if(!local&&!preview)throw Error('BLOCKED: Talent employer E2E only against local QA or approved Vercel preview');
export default defineConfig({
 testDir:'tests/talent-employer-qa',testMatch:['e2e.spec.mjs','billing.spec.mjs','intelligence.spec.mjs','harkat-15.spec.mjs'],
 fullyParallel:false,workers:1,retries:0,timeout:120000,
 reporter:[['list'],['json',{outputFile:'reports/talent-employer-qa/e2e-results.json'}]],
 use:{baseURL:target,trace:'off',screenshot:'off',...devices['Desktop Chrome']},
});
