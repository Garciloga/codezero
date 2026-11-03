import {defineConfig} from '@playwright/test';
import {existsSync} from 'node:fs';
const target=process.env.TALENT_QA_BASE_URL;
if(!target) throw Error('BLOCKED: TALENT_QA_BASE_URL required; suite not executed');
const url=new URL(target);
if(url.protocol!=='http:' || !['localhost','127.0.0.1'].includes(url.hostname) || url.username || url.password || url.pathname!=='/' || url.search || url.hash)
  throw Error('BLOCKED: only a local QA server is permitted');
if(process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://lfbviwinvgcydgcpfezp.supabase.co')
  throw Error('BLOCKED: exact isolated Supabase QA project required');
if(process.env.TALENT_ENABLED==='1') throw Error('BLOCKED: this suite requires global flag OFF');
for(const route of ['app/api/talent/simulations/route.ts','app/api/talent/intelligence/route.ts','app/api/talent/development/route.ts'])
  if(!existsSync(route)) throw Error('BLOCKED: module route not integrated: '+route);
export default defineConfig({
  testDir:'tests/talent-integration-12',fullyParallel:false,workers:1,retries:0,
  reporter:[['list'],['json',{outputFile:'reports/talent-integration-12/playwright.json'}]],
  use:{baseURL:target,trace:'off',screenshot:'off'},
});
