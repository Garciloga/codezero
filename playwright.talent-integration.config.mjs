import {defineConfig} from '@playwright/test';
const target=process.env.TALENT_QA_BASE_URL??'http://localhost:3377';
const url=new URL(target);
if(url.protocol!=='http:'||!['localhost','127.0.0.1'].includes(url.hostname)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
 throw Error('BLOCKED: only a local QA server is permitted');
export default defineConfig({
 testDir:'tests/talent-integration-12',testMatch:'disabled.spec.mjs',fullyParallel:false,workers:1,retries:0,timeout:120000,
 reporter:[['list'],['json',{outputFile:'reports/talent-integration-12/playwright.json'}]],
 use:{baseURL:target,trace:'off',screenshot:'off'},
 webServer:{command:"node scripts/talent-integration-12-server.mjs",
  url:target+'/api/talent/finance?organization=00000000-0000-4000-8000-000000000001',reuseExistingServer:false,timeout:180000,
  env:{TALENT_ENABLED:'0',TALENT_NETWORK_ENABLED:'0',TALENT_COMMERCIAL_PREVIEW:'0',GARCILOGA_BUILD_CPUS:'2',
   NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'qa-only-placeholder',
   SUPABASE_SECRET_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',STRIPE_SECRET_KEY:'',STRIPE_TEST_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:''}},
});
