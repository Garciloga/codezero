// Isolated browser → Next route → supabase-js → local RPC facade → existing CRM SQL.
// The facade is QA-only and is not evidence of a deployed Supabase environment.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {commercialDb,ACTOR} from '../tests/fixtures/talent-commercial-db.mjs';

const output=process.env.TALENT_QA_OUTPUT??'/tmp/talent-commercial-evidence';mkdirSync(output,{recursive:true});
const qa=await commercialDb();
const api=http.createServer(async(req,res)=>{
  try{
    let body='';for await(const part of req)body+=part;
    const args=JSON.parse(body||'{}');let data;
    if(req.url==='/rest/v1/rpc/consume_api_rate_limit'){
      const allowed=await qa.consume(args.p_bucket_key,args.p_limit,args.p_window_seconds);data={allowed};
    }else if(req.url==='/rest/v1/rpc/crm_create_account')data=await qa.save(args);
    else if(req.url==='/rest/v1/rpc/crm_capture_lead')data=await qa.capture(args);
    else {res.writeHead(404);res.end('{}');return;}
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(data));
  }catch{res.writeHead(503,{'content-type':'application/json'});res.end('{"error":"QA_RPC_FAILED"}');}
});
await new Promise(resolve=>api.listen(0,'127.0.0.1',resolve));
const dbUrl=`http://127.0.0.1:${api.address().port}`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3101'],{
  env:{...process.env,TALENT_ENABLED:'1',TALENT_COMMERCIAL_PREVIEW:'1',TALENT_COMMERCIAL_INTAKE_APPROVED:'1',
    TALENT_COMMERCIAL_FORM_SECRET:randomBytes(32).toString('hex'),TALENT_COMMERCIAL_CRM_ACTOR_ID:ACTOR,
    GARCILOGA_OPERATIONS_ENABLED:'1',NEXT_PUBLIC_SUPABASE_URL:dbUrl,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'qa-only-placeholder',
    SUPABASE_SECRET_KEY:'qa-only-placeholder',GARCILOGA_PWA:'0',TALENT_COMMERCIAL_ORIGIN:'http://127.0.0.1:3101'},stdio:['ignore','pipe','pipe'],
});
let log='';const capture=x=>{log+=x;writeFileSync(`${output}/next.log`,log);};server.stdout.on('data',capture);server.stderr.on('data',capture);
const base='http://127.0.0.1:3101';let browser;
const results=[];
try{
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error(log);
    try{if((await fetch(base+'/talent')).ok)break;}catch{}
    if(i===59)throw Error('NEXT_START_TIMEOUT');
    await new Promise(r=>setTimeout(r,500));
  }
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':chromium.executablePath()),args:['--no-sandbox']});
  const page=await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const axePath=process.env.AXE_PATH;
  for(const locale of ['es','en','pt','fr']){
    const c=JSON.parse(readFileSync(`lib/talent/commercial/${locale}.json`));
    for(const width of [360,768,1440]){
      await page.setViewportSize({width,height:900});
      const response=await page.goto(`${base}/talent?lang=${locale}`,{waitUntil:'networkidle'});assert.equal(response.status(),200);
      await page.getByRole('heading',{name:c.headline,exact:true}).waitFor();
      assert.equal(await page.locator('[data-talent-commercial]').getAttribute('lang'),locale);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${locale} ${width}: overflow`);
      await page.getByRole('button',{name:c.optionA,exact:true}).click();await page.getByText(c.resultA,{exact:true}).waitFor();
      await page.getByRole('button',{name:c.optionB,exact:true}).click();await page.getByText(c.resultB,{exact:true}).waitFor();
      await page.getByRole('button',{name:c.reset,exact:true}).click();
      assert.equal(await page.getByRole('button',{name:c.reset,exact:true}).count(),0);
      assert.equal(await page.getByText('Talent Essential',{exact:true}).count(),0,'anonymous pricing leak');
      if(axePath){await page.addScriptTag({path:axePath});const audit=await page.evaluate(async()=>window.axe.run('[data-talent-commercial]',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));writeFileSync(`${output}/axe-${locale}-${width}.json`,JSON.stringify(audit,null,2));assert.deepEqual(audit.violations.map(x=>({id:x.id,impact:x.impact})),[]);}
      if(width===360||width===1440)await page.screenshot({path:`${output}/${locale}-${width}.png`,fullPage:true});
      results.push({locale,width,status:'PASS',axe:axePath?'PASS':'BLOCKED: set AXE_PATH'});console.log(`PASS ${locale} ${width}`);
    }
    // Public form on the Talent landing (service pages are now served by the workspace shell).
    await page.goto(`${base}/talent?lang=${locale}`);
    await page.locator('select[name=intent]').selectOption('vacancy');await page.locator('select[name=service]').selectOption('assessment');
    await page.locator('input[name=company]').fill('Talent QA '+locale);await page.locator('input[name=name]').fill('Synthetic QA');
    await page.locator('input[name=email]').fill(`browser-${locale}@example.test`);await page.locator('input[name=role]').fill('Customer Success');
    await page.locator('input[name=consent]').check();
    await page.waitForTimeout(2100);
    const responsePromise=page.waitForResponse(r=>r.url().endsWith('/api/talent/commercial/leads')&&r.request().method()==='POST');
    await page.getByRole('button',{name:c.submit,exact:true}).click();const submitted=await responsePromise;
    assert.equal(submitted.status(),201,await submitted.text());await page.getByText(c.saved,{exact:true}).waitFor();console.log(`PASS CRM ${locale}`);
  }
  console.log('PASS public form → CRM → notifications for 4 locales');
  const published=JSON.parse(readFileSync('lib/position-curricula/published.json'));
  for(const role of published)assert.equal((await page.request.get(base+'/talent/roles/'+role.key+'?lang=fr')).status(),200);
  assert.equal((await page.request.get(base+'/talent/services/unknown')).status(),404);
  assert.equal((await page.request.get(base+'/talent/roles/private-candidate-id')).status(),404);
  await page.goto(base+'/talent?lang=unknown');assert.equal(await page.locator('[data-talent-commercial]').getAttribute('lang'),'es');
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('Tab');
  const {rows}=await qa.db.query('select i.detail,i.product,c.email from crm_lead_intakes i join crm_contacts c on c.account_id=i.account_id');
  assert.equal(rows.length,4);assert.ok(rows.every(r=>r.email.endsWith('@example.test')&&r.detail.marketing===false&&r.product==='assessment'));
  // CRM-03: every public submission notified each active owner/admin exactly once, with a deep link.
  const notices=(await qa.db.query("select count(*)::int n,bool_and(href like '/admin/crm/solicitudes?id=%') linked from user_inbox_notifications where dedupe_key like 'crm-lead:%'")).rows[0];
  assert.deepEqual(notices,{n:8,linked:true});console.log('PASS CRM-03 owner notifications 8/8');
  if(process.env.LIGHTHOUSE_CLI){
    const lighthouse=spawn(process.execPath,[process.env.LIGHTHOUSE_CLI,base+'/talent?lang=es','--only-categories=accessibility','--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage','--output=json',`--output-path=${output}/lighthouse.json`,'--quiet'],{env:{...process.env,CHROME_PATH:process.env.CHROMIUM_PATH??'/usr/bin/chromium'},stdio:['ignore','pipe','pipe']});
    let diagnostic='';lighthouse.stderr.on('data',d=>diagnostic+=d);
    assert.equal(await new Promise(resolve=>lighthouse.on('exit',resolve)),0,diagnostic);
    const report=JSON.parse(readFileSync(`${output}/lighthouse.json`));assert.ok(report.categories.accessibility.score>=.95);
    console.log(`PASS Lighthouse accessibility ${report.categories.accessibility.score*100}`);
  }
  writeFileSync(`${output}/summary.json`,JSON.stringify({status:'PASS',matrix:results,crmLeads:rows.length,routes:7+published.length,backend:'Disposable PGlite + local RPC facade; not hosted Supabase'},null,2));
  console.log(JSON.stringify({status:'PASS',matrix:results.length,crmLeads:rows.length,output}));
}finally{writeFileSync(`${output}/next.log`,log);await browser?.close();server.kill('SIGTERM');await new Promise(resolve=>api.close(resolve));await qa.db.close();}
