// Isolated browser → Next routes and retired intake → local disposable CRM.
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
  // The legacy preview and its public intake were explicitly retired.
  // Keep its historical HTTP/CRM tests in tests/talent-commercial.test.mjs;
  // this browser suite exercises the live replacement and verifies no intake is reopened.
  for(const locale of ['es','en','pt','fr']){
    for(const width of [360,768,1440]){
      await page.setViewportSize({width,height:900});
      const response=await page.goto(`${base}/talent?lang=${locale}`,{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200);
      assert.equal(new URL(page.url()).pathname,'/garciloga-talent');
      await page.locator('main h1').waitFor({state:'visible'});
      assert.equal(await page.locator('main a[href="/talent/empresa"]').count(),1,'employer entry is present');
      assert.equal(await page.locator('[data-talent-commercial],select[name="intent"],input[name="email"]').count(),0,'legacy intake is retired');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${locale} ${width}: overflow`);
      if(process.env.AXE_PATH){
        await page.addScriptTag({path:process.env.AXE_PATH});
        const audit=await page.evaluate(async()=>window.axe.run('main',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
        writeFileSync(`${output}/axe-${locale}-${width}.json`,JSON.stringify(audit,null,2));
        assert.deepEqual(audit.violations.map(x=>({id:x.id,impact:x.impact})),[]);
      }
      if(width===360||width===1440)await page.screenshot({path:`${output}/${locale}-${width}.png`,fullPage:true});
      results.push({requestedLocale:locale,width,status:'PASS',route:'current public Talent',axe:process.env.AXE_PATH?'PASS':'BLOCKED: set AXE_PATH'});
      console.log(`PASS ${locale} ${width}`);
    }
  }
  for(const intent of ['vacancy','quote']){
    await page.goto(`${base}/talent?intent=${intent}`,{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).pathname,'/talent/empresa');
    await page.locator('main h1').waitFor({state:'visible'});
    assert.equal(await page.locator('main a[href="/login?next=%2Ftalent%2Fempresa"]').count(),1,'anonymous employer must authenticate');
  }
  for(const path of ['/talent/services/unknown','/talent/roles/private-candidate-id']){
    await page.goto(base+path,{waitUntil:'domcontentloaded'});
    assert.equal(new URL(page.url()).pathname,'/garciloga-talent');
  }
  const retired=await page.request.post(base+'/api/talent/commercial/leads',{form:{company:'Synthetic QA',email:'qa@example.test',intent:'vacancy'}});
  assert.equal(retired.status(),410);
  assert.deepEqual(await retired.json(),{code:'TALENT_LEGACY_INTAKE_RETIRED',next:'/talent/empresa'});
  assert.match(retired.headers()['cache-control'],/no-store/);
  const {rows}=await qa.db.query('select count(*)::int n from crm_lead_intakes');
  assert.equal(rows[0].n,0,'retired endpoint must not write CRM leads');
  const notices=(await qa.db.query("select count(*)::int n from user_inbox_notifications where dedupe_key like 'crm-lead:%'")).rows[0];
  assert.equal(notices.n,0,'retired endpoint must not notify owners');
  writeFileSync(`${output}/summary.json`,JSON.stringify({status:'PASS',matrix:results,retiredIntakeStatus:410,crmWrites:0,ownerNotifications:0,limitations:'Anonymous browser routes and local disposable CRM; authenticated employer flow is certified separately.'},null,2));
  console.log('PASS legacy redirects, authenticated entry requirement, retired intake and no CRM writes');
}finally{writeFileSync(`${output}/next.log`,log);await browser?.close();server.kill('SIGTERM');await new Promise(resolve=>api.close(resolve));await qa.db.close();}
