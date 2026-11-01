#!/usr/bin/env node
/**
 * Public-data-only browser runtime proof. No QA identities, tokens, previews,
 * Supabase, or external URLs are accessed. This is NOT authenticated E2E.
 */
import {chromium} from '@playwright/test';
let browser=null;
try{
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({serviceWorkers:'block',javaScriptEnabled:true});
 const page=await ctx.newPage();
 await page.setContent('<!doctype html><html><body><label for="name">QA</label><input id="name"><button type="button" id="go">Verificar</button><output id="result"></output><script>document.querySelector("#go").addEventListener("click",()=>{document.querySelector("#result").textContent=document.querySelector("#name").value})</script></body></html>');
 await page.locator('#name').fill('nara-qa-runtime-safe');
 await page.locator('#go').click();
 const value=await page.locator('#result').textContent();
 if(value!=='nara-qa-runtime-safe')throw Error('INTERACTION_MISMATCH');
 console.log('NARA_QA_CHROMIUM_RUNTIME PASS · local_page_click_and_input · headless');
 await ctx.close();
}catch{
 console.error('NARA_QA_CHROMIUM_RUNTIME BLOCKED · launch_or_interaction_failed');
 process.exitCode=2;
}finally{await browser?.close().catch(()=>{});}
