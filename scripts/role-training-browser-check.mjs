import {POSITION_ITEMS,positionItem,positionGrade} from '../lib/position-curriculum.ts';
// Real Next handlers and browser rendering; Auth and REST use synthetic fixtures.
// Database permissions/transactions are checked separately against PostgreSQL.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
const {chromium,firefox,webkit}=await import(process.env.CODEZERO_PLAYWRIGHT_MODULE??'../sandbox-runtime/node_modules/playwright/index.mjs');
const browserEngine={chromium,firefox,webkit}[process.env.CODEZERO_BROWSER_ENGINE??'chromium'];
import {TRAINING_ACTIVITIES,findTrainingActivity} from '../lib/role-training-content.ts';
import {ROLE_SKILLS} from '../lib/role-skills.ts';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
const origin='http://localhost:3260',dbOrigin='http://127.0.0.1:5460';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');const org=id(100);
const users=[1,2,3,4].map(n=>({id:id(n),email:`synthetic${n}@codezero.example.test`,aud:'authenticated',role:'authenticated',email_confirmed_at:new Date().toISOString(),user_metadata:{full_name:'Synthetic '+n,locale:'es'},app_metadata:{provider:'email'}}));
const sessions=users.map(user=>{const claims={sub:user.id,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000)};const access_token=[{alg:'HS256',typ:'JWT'},claims].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.synthetic-fixture-signature';return {access_token,refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:claims.exp,user};});
const members=[{organization_id:org,user_id:id(1),display_name:'Manager ficticio',role:'manager',active:true,reports_to:null,job_title:'Customer Success',learning_position_key:'customer_success'}, {organization_id:org,user_id:id(2),display_name:'Colaborador ficticio',role:'learner',active:true,reports_to:id(1),job_title:'Customer Success',learning_position_key:'customer_success'}];
const tables={profiles:users.map((u,i)=>({...u,full_name:u.user_metadata.full_name,status:'active',role:i===2?'owner':'student',plan_name:'enterprise',learning_position_key:'customer_success',deleted_at:null})),organizations:[{id:org,name:'Sandbox ficticio',active:true}],organization_memberships:members,learning_activity_catalog:TRAINING_ACTIVITIES.map((a,i)=>({id:i+1,content_key:a.key,title:a.title,kind:a.kind,competencies:a.competencies,route_key:a.route,active:true})),learning_job_profiles:DEFAULT_JOB_PROFILES,learning_evidence_history:[],learning_practice_submissions:[],learning_assignments:[],learning_evidence:[],learning_errors:[],learning_project_review_flows:[],learning_project_review_runs:[],learning_project_review_votes:[]};
tables.learning_activity_catalog.push(...POSITION_ITEMS.map((a,i)=>({id:10000+i,content_key:a.key,title:a.title.es,kind:['exam','diagnostic'].includes(a.type)?'exercise':a.type==='project'?'project':'deliverable',competencies:a.source.competencies,route_key:a.position,active:true})));
tables.platform_usage_start=[{singleton:true,started_at:new Date().toISOString()}];
const rpcCalls=[];let sequence=0;
const history=(s,a,props)=>({id:id(2000+sequence++),submission_id:s.id,user_id:s.user_id,organization_id:s.organization_id,activity_key:a.content_key,independent_key:a.content_key,kind:a.kind,competency_scores:s.self_scores,assistance:s.assistance,review_source:'self',observed_at:new Date().toISOString(),reevaluation_of:null,critical_errors:[],feedback:null,...props});
const database=http.createServer(async(req,res)=>{
 const url=new URL(req.url,dbOrigin);res.setHeader('Content-Type','application/json');
 const actor=sessions.find(s=>req.headers.authorization==='Bearer '+s.access_token)?.user;
 if(url.pathname==='/auth/v1/user'){res.writeHead(actor?200:401);return res.end(JSON.stringify(actor??{message:'Synthetic Auth denial'}));}
 if(!url.pathname.startsWith('/rest/v1/')){res.writeHead(404);return res.end('{}');}
 const table=url.pathname.split('/').pop();
 if(url.pathname.includes('/rpc/')){
  let raw='';for await(const chunk of req)raw+=chunk;const p=JSON.parse(raw||'{}');rpcCalls.push({name:table,p});
  if(table==='consume_api_rate_limit')return res.end(JSON.stringify({allowed:true,count:1,retry_after_seconds:0}));
  if(table==='record_platform_usage')return res.end('null');
  if(table==='platform_usage_report')return res.end(JSON.stringify(tables.profiles.filter(u=>u.role!=='owner'&&u.status==='active').map((u,i)=>({user_id:u.id,email:u.email,full_name:u.full_name,clicks:i*3,visits:i,active_days:i,last_seen:i?new Date().toISOString():null,total_users:3}))));
  if(table==='organization_activity_progress')return res.end(JSON.stringify([{user_id:id(2),display_name:'Colaborador ficticio',activity_key:ROLE_SKILLS[0].lab.key,attempts:2,best_correct:4,total:4,mastered:true,last_at:new Date().toISOString()}]));
  if(table==='workspace_directory')return res.end(JSON.stringify(members));
  if(table==='workspace_current_levels')return res.end(JSON.stringify(members.map(m=>({user_id:m.user_id,current_level:1}))));
  if(table==='submit_position_practice'){
   const a=tables.learning_activity_catalog.find(a=>a.content_key===p.p_activity_key),item=positionItem(p.p_activity_key),prior=tables.learning_practice_submissions.find(s=>s.id===p.p_request);
   if(!prior){const r={id:p.p_request,user_id:p.p_actor,organization_id:p.p_org,activity_id:a.id,answers:p.p_answers,draft:p.p_draft,self_scores:Object.fromEntries(a.competencies.map(k=>[k,1])),assistance:a.kind==='exercise'?'recognition':p.p_assistance,created_at:new Date().toISOString()};tables.learning_practice_submissions.push(r);positionGrade(item,p.p_answers).forEach((v,i)=>tables.learning_evidence_history.push(history(r,a,{independent_key:a.content_key+':decision:'+(i+1),kind:'exercise',competency_scores:{[a.competencies[i%a.competencies.length]]:v},review_source:'auto',assistance:'recognition'})));if(a.kind!=='exercise')tables.learning_evidence_history.push(history(r,a,{}));}
   return res.end(JSON.stringify('saved'));
  }
  if(table==='submit_training_practice'){
   const a=tables.learning_activity_catalog.find(a=>a.id===p.p_activity),prior=tables.learning_practice_submissions.find(s=>s.id===p.p_request);
   if(!prior){const s={id:p.p_request,user_id:p.p_actor,organization_id:p.p_org,activity_id:p.p_activity,draft:p.p_draft,self_scores:p.p_scores,assistance:p.p_assistance,created_at:new Date().toISOString()};tables.learning_practice_submissions.push(s);
    p.p_auto_results.forEach((v,i)=>tables.learning_evidence_history.push(history(s,a,{independent_key:a.content_key+':decision:'+(i+1),kind:'exercise',competency_scores:{[a.competencies[i%a.competencies.length]]:v},review_source:'auto',assistance:'recognition'})));
    if(a.kind!=='exercise')tables.learning_evidence_history.push(history(s,a,{}));
    if(a.kind==='project'&&tables.learning_project_review_flows.length){const f=tables.learning_project_review_flows.at(-1);tables.learning_project_review_runs.push({submission_id:s.id,organization_id:s.organization_id,learner_id:s.user_id,authorizer_id:f.created_by,state:'pending',current_stage:0,created_at:new Date().toISOString(),snapshot:f.stages.map(step=>({...step,reviewers:[{id:id(1),name:'Manager ficticio',role:'manager'}]})),progress:{}});}
   }
   return res.end(JSON.stringify(p.p_request));
  }
  if(table==='review_training_practice'){
   const s=tables.learning_practice_submissions.find(s=>s.id===p.p_submission),a=tables.learning_activity_catalog.find(a=>a.id===s.activity_id);
   const role=tables.profiles.find(u=>u.id===p.p_actor)?.role;
   if(role!=='owner'&&(p.p_actor!==id(1)||s.user_id!==id(2)||!['deliverable','project'].includes(a.kind))){res.writeHead(403);return res.end(JSON.stringify({message:'FORBIDDEN'}));}
   const run=tables.learning_project_review_runs.find(r=>r.submission_id===s.id);if(run){if(run.current_stage!==p.p_stage||run.state==='approved'){res.writeHead(409);return res.end(JSON.stringify({message:'STAGE_CONFLICT'}));}const v={id:id(8000+sequence++),submission_id:s.id,stage_index:p.p_stage,user_id:p.p_actor,decision:p.p_decision,feedback:p.p_feedback,observed_at:new Date().toISOString()};tables.learning_project_review_votes.push(v);run.progress[String(p.p_stage)]={approved:1,changes_requested:0};if(run.current_stage<run.snapshot.length-1){run.current_stage++;return res.end(JSON.stringify(v.id));}run.state='approved';}
   const e=history(s,a,{approval_submission_id:run?s.id:null,competency_scores:p.p_scores,assistance:p.p_assistance,review_source:role==='owner'?'admin':'manager',feedback:p.p_feedback,critical_errors:p.p_errors});tables.learning_evidence_history.push(e);return res.end(JSON.stringify(e.id));
  }
  if(table==='assign_training_reinforcement'){
   for(const aId of p.p_activities){const a=tables.learning_activity_catalog.find(a=>a.id===aId);tables.learning_assignments.push({organization_id:org,user_id:p.p_user,activity_id:aId,activity_type:'route_unit',activity_key:'route_unit:'+aId,title:a.title,competency:a.competencies[0],due_at:p.p_due,created_at:new Date().toISOString(),reinforcement_before:p.p_before,reinforcement_after:null});}return res.end('null');
  }
  if(table==='complete_training_reinforcement'){for(const a of tables.learning_assignments.filter(a=>a.activity_id===p.p_activity&&a.user_id===p.p_user))a.reinforcement_after=p.p_after;return res.end('null');}
  if(table==='save_project_review_flow'){if(p.p_actor!==id(1)){res.writeHead(403);return res.end(JSON.stringify({message:'FORBIDDEN'}));}const flow={id:id(9000+sequence++),flow_key:p.p_key??randomUUID(),version:p.p_version+1,name:p.p_name,enabled:p.p_enabled,priority:p.p_priority,audience:p.p_audience,stages:p.p_stages,organization_id:p.p_org,created_by:p.p_actor};tables.learning_project_review_flows.push(flow);return res.end(JSON.stringify(flow.id));}
  if(['record_activation_return','log_monthly_report_download'].includes(table))return res.end('null');
  if(table==='activation_cohorts')return res.end('[]');
  if(table==='set_training_position')return res.end('null');
  if(table==='issue_training_route_diploma'){res.writeHead(400);return res.end(JSON.stringify({message:'DIPLOMA_NOT_ELIGIBLE'}));}
  res.writeHead(400);return res.end(JSON.stringify({message:'Unsupported fixture RPC '+table}));
 }
 if(['public_portfolios','organization_setup_drafts','user_preferences'].includes(table)&&['POST','PATCH'].includes(req.method)){let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw||'{}');tables[table]??=[];const key=table==='organization_setup_drafts'?'organization_id':'user_id';const value=input[key]??url.searchParams.get(key)?.slice(3);const old=tables[table].find(r=>r[key]===value);if(old)Object.assign(old,input);else tables[table].push(input);return res.end(JSON.stringify([input]));}
 let rows=[...(tables[table]??[])];
 if(actor&&['organization_memberships','learning_assignments','learning_evidence','learning_errors','learning_evidence_history','learning_practice_submissions'].includes(table))rows=rows.filter(r=>actor.id===id(1)?[id(1),id(2)].includes(r.user_id):r.user_id===actor.id);
 if(actor&&table==='organizations'&&![id(1),id(2),...(process.env.CODEZERO_UI_CAPTURE_DIR?[id(5)]:[])].includes(actor.id))rows=[];
 for(const [key,value]of url.searchParams){if(value.startsWith('eq.'))rows=rows.filter(r=>String(r[key])===value.slice(3));if(value==='is.null')rows=rows.filter(r=>r[key]===null);if(value.startsWith('in.'))rows=rows.filter(r=>value.slice(3).slice(1,-1).split(',').includes(String(r[key])));}
 const order=url.searchParams.get('order');if(order){const specs=order.split(',').map(x=>x.split('.'));rows.sort((a,b)=>{for(const [k,d]of specs){const v=String(a[k]??'').localeCompare(String(b[k]??''),undefined,{numeric:true});if(v)return d==='desc'?-v:v;}return 0;});}
 const start=Number(url.searchParams.get('offset')??0),limit=Number(url.searchParams.get('limit')??500);rows=rows.slice(start,start+limit);
 if(req.headers.accept?.includes('vnd.pgrst.object'))return res.end(JSON.stringify(rows[0]??null));return res.end(JSON.stringify(rows));
});await new Promise(r=>database.listen(5460,'127.0.0.1',r));
const logs=[];const env={...process.env,NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_URL:dbOrigin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-placeholder',SUPABASE_SECRET_KEY:'synthetic-placeholder',NEXT_PUBLIC_APP_URL:origin,CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ROLE_TRAINING:'1',GARCILOGA_TOOL_LABS:process.env.CODEZERO_UI_CAPTURE_DIR?'1':process.env.GARCILOGA_TOOL_LABS,CODEZERO_SANDBOX_PROJECT_REF:'local'};
if(process.env.CODEZERO_UI_CAPTURE_DIR&&process.env.CODEZERO_UI_REUSE_BUILD!=="1"){
 const code=await new Promise((resolve,reject)=>{const job=spawn(process.execPath,["node_modules/next/dist/bin/next","build"],{env,stdio:"inherit"});job.once("error",reject);job.once("exit",resolve);});if(code!==0)throw Error("Role fixture build failed");
}
const server=spawn(process.execPath,['node_modules/next/dist/bin/next',process.env.CODEZERO_UI_CAPTURE_DIR?'start':'dev','-H','127.0.0.1','-p','3260'],{env,stdio:['ignore','pipe','pipe']});server.stdout.on('data',x=>logs.push(String(x)));server.stderr.on('data',x=>logs.push(String(x)));let browser;let finished=false;
try{
 for(let i=0;i<120;i++){try{if((await fetch(origin+'/login')).ok)break;}catch{}await pause(250);if(i===119)throw Error('Next unavailable');}
 if(process.env.CODEZERO_UI_CAPTURE_DIR){
  const captureFs=await import("node:fs/promises");
  const dir=process.env.CODEZERO_UI_CAPTURE_DIR;
  if(dir!=="reports/ui-polish-v2/roles")throw Error("Unexpected capture directory");
  await captureFs.mkdir(dir,{recursive:true});
  // Fictitious evidence in the existing in-memory fixture, never in a remote database.
  for(const organization_id of [null,org])for(let i=0;i<3;i++){
   tables.learning_evidence_history.push(history({id:id(700+i),user_id:id(2),organization_id,self_scores:{communication:2},assistance:"independent"},{content_key:"cs-project-adoption",kind:"project"},{
    independent_key:"visual-fixture-"+i,review_source:"manager",reviewed_by:id(1),observed_at:new Date(Date.now()-(30-i*14)*86400000).toISOString()
   }));
  }
  users.push({...users[0],id:id(5),email:"bi-fixture@example.invalid"});
  sessions.push({...sessions[0],user:users[4],access_token:sessions[0].access_token.replace(".synthetic-fixture-signature",".bi-fixture-signature")});
  tables.profiles.push({...tables.profiles[0],id:id(5)});
  members.push({...members[0],user_id:id(5),role:"admin"});
  if(process.env.CODEZERO_UI_DEVICE_HOST){
   const {serveDevices}=await import("./ui-polish-device-gateway.mjs");await serveDevices({host:process.env.CODEZERO_UI_DEVICE_HOST,origin,org,sessions});
  }else{
  const results=[];
  for(const [engine,type]of [["chromium",chromium],["webkit",webkit]]){
   browser=await type.launch({headless:true});
   for(const [role,n,path]of [["learner",2,"/inicio"],["manager",1,"/teams/"+org+"/evidence"],["skills",1,"/teams/"+org+"/skills"],["owner",3,"/admin"],["bi",5,"/bi/"+org+"?mode=simulated"]]){
    for(const [width,height]of [[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,1000]]){
     for(const mode of width===390?["light","dark"]:["light"]){
      const context=await browser.newContext({viewport:{width,height},colorScheme:mode,reducedMotion:"reduce",hasTouch:width<=1024,isMobile:width<=430});
      await context.addCookies([{name:"sb-127-auth-token",value:"base64-"+Buffer.from(JSON.stringify(sessions[n-1])).toString("base64url"),url:origin}]);
      const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const response=await page.goto(origin+path,{waitUntil:"networkidle"});
      await page.evaluate(()=>document.fonts.ready);
      const row={engine,role,width,height,mode,path,status:response.status(),url:new URL(page.url()).pathname,errors,
       overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)};
      await page.screenshot({path:dir+"/"+engine+"-"+role+"-"+mode+"-"+width+".jpg",type:"jpeg",quality:75});
      results.push(row);await captureFs.writeFile(dir+"/results.json",JSON.stringify(results,null,2));
      assert.equal(row.status,200,role+" renders");assert.notEqual(row.url,"/login",role+" session");assert.equal(row.overflow,false,role+" reflow "+width);
      if(role==="learner"&&width===390&&mode==="light"){
       const details=page.locator("details.gx-details");if(await details.count())await details.locator(":scope > summary").click();
       const point=page.locator(".inicio-chart-hit").first();
       row.chart=await point.count()?"available":"no validated timeline in fixture";
       if(await point.count()){try{
        await point.press("Enter");await page.waitForFunction(()=>document.querySelector(".inicio-chart-hit")?.getAttribute("aria-pressed")==="true",undefined,{timeout:5000});assert.equal(await point.getAttribute("aria-pressed"),"true");
        await page.locator('.inicio-trend-card button[aria-haspopup="dialog"]').click();
        const dialog=page.locator("dialog.inicio-chart-dialog");await dialog.waitFor({state:"visible"});
        await page.keyboard.press("Tab");assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true);
        await page.screenshot({path:dir+"/"+engine+"-chart-dialog-390.jpg",type:"jpeg",quality:75});
        await page.keyboard.press("Escape");assert.equal(await dialog.evaluate(el=>el.open),false);row.chart="keyboard selection and dialog passed";
       }catch(error){row.chart="FAILED: "+error.message;row.chartFocus=await page.evaluate(()=>({tag:document.activeElement?.tagName,css:document.activeElement?.getAttribute("class")}));}
       }
       await page.goto(origin+"/profile",{waitUntil:"networkidle"});
       await page.screenshot({path:dir+"/"+engine+"-profile-390.jpg",type:"jpeg",quality:75,fullPage:true});
      }
      if(role==="manager"&&width===390&&mode==="light"){
       const trigger=page.locator(".gx-search-trigger").first();
       if(await trigger.count()){
        await trigger.click();await page.locator(".gx-search-modal").waitFor({state:"visible"});
        await page.screenshot({path:dir+"/"+engine+"-search-sheet-390.jpg",type:"jpeg",quality:75});
        await page.keyboard.press("Escape");assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);row.search="dialog and focus restoration passed";
       }
      }
      if(role==="bi"&&width===390&&mode==="light"){
       const filters=page.getByRole("button",{name:"Filtros",exact:true});await filters.click();
       const sheet=page.locator("dialog[aria-labelledby=bi-filter-title]");await sheet.waitFor({state:"visible"});
       await page.screenshot({path:dir+"/"+engine+"-bi-filters-390.jpg",type:"jpeg",quality:75});
       await page.keyboard.press("Escape");assert.equal(await filters.evaluate(el=>el===document.activeElement),true);
       await page.getByRole("button",{name:"Ampliar gráfica",exact:true}).click();
       const chart=page.locator("dialog[aria-labelledby=bi-chart-title]");await chart.waitFor({state:"visible"});
       const first=chart.locator("circle[role=button]").first();await first.press("Enter");
       await page.waitForFunction(()=>document.querySelector("dialog[open] circle[role=button]")?.getAttribute("aria-pressed")==="true");
       await page.keyboard.press("Escape");row.bi="bottom sheet, chart selection and focus restoration passed";
       await page.getByText("Consultar datos de la tendencia en tabla",{exact:true}).first().click();
       await page.screenshot({path:dir+"/"+engine+"-bi-cards-390.jpg",type:"jpeg",quality:75});
      }
      assert.deepEqual(errors,[],role+" JS errors");
      await captureFs.writeFile(dir+"/results.json",JSON.stringify(results,null,2));await context.close();
     }
    }
   }
   await browser.close();browser=undefined;
  }
  console.log(JSON.stringify({roleCaptures:results.length,issues:results.filter(r=>r.overflow||r.status!==200||r.errors.length)}));
  }
  finished=true;
 }else{

 const cookie=n=>'sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(sessions[n-1])).toString('base64url');
  const get=(n,path)=>fetch(origin+path,{headers:{cookie:cookie(n)},redirect:'manual'});
  const post=(n,path,form,requestOrigin=origin)=>fetch(origin+path,{method:'POST',headers:{cookie:cookie(n),origin:requestOrigin},body:new URLSearchParams(form),redirect:'manual'});
  // Suggestions use real Next pages and handlers, with clearly synthetic backing services.
  assert.equal((await get(1,`/teams/${org}/monthly?month=2026-10`)).status,200);
  const csv=await get(1,`/api/teams/${org}/monthly?month=2026-10&format=csv`);assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/csv/);assert.match(await csv.text(),/Colaborador ficticio/);
  const pdf=await get(1,`/api/teams/${org}/monthly?month=2026-10&format=pdf`);assert.equal(pdf.status,200);assert.match(pdf.headers.get('content-type'),/pdf/);assert.match(await pdf.text(),/^%PDF-/);
  assert.equal((await get(2,`/api/teams/${org}/monthly?month=2026-10&format=csv`)).status,403);
  assert.equal((await get(4,`/api/teams/${org}/monthly?month=2026-10&format=csv`)).status,403);
  const personal=id(9900);tables.learning_evidence_history.push({id:personal,user_id:id(2),organization_id:null,activity_key:'cs-project-adoption',independent_key:'personal-approved',kind:'project',competency_scores:{communication:3},assistance:'independent',review_source:'manager',reviewed_by:id(1),observed_at:new Date().toISOString(),critical_errors:[],feedback:'PRIVATE FEEDBACK MUST NOT LEAK'});
  const portfolio={action:'publish',display_name:'Portfolio ficticio',consent:'yes',evidence:personal};
  assert.equal((await post(2,'/api/portfolio',{...portfolio,evidence:id(9999)})).status,400);
  assert.equal((await post(2,'/api/portfolio',portfolio,'https://invalid.example')).status,403);
  assert.equal((await post(2,'/api/portfolio',portfolio)).status,303);
  const token=tables.public_portfolios[0].share_token;const shared=await fetch(origin+'/portfolio/share/'+token);assert.equal(shared.status,200);const publicHtml=await shared.text();assert.match(publicHtml,/Portfolio ficticio/);assert.ok(!publicHtml.includes('PRIVATE FEEDBACK MUST NOT LEAK'));assert.ok(!publicHtml.includes('Sandbox ficticio'));
  assert.equal((await post(2,'/api/portfolio',{action:'unpublish'})).status,303);assert.equal((await fetch(origin+'/portfolio/share/'+token)).status,404);
  tables.learning_evidence_history.length=0;
  assert.equal((await get(3,'/admin/companies/setup')).status,200);assert.equal((await post(2,'/api/company/setup',{action:'advance',organization_id:org})).status,403);assert.equal((await post(3,'/api/company/setup',{action:'advance',organization_id:org,step:'2'})).status,303);assert.equal(tables.organization_setup_drafts[0].step,3);
  assert.equal((await get(2,'/news')).status,200);assert.equal((await get(2,'/weekly-cases')).status,200);
  console.log('PASS suggestions: scoped monthly CSV/PDF, opt-in owned personal portfolio/revocation, setup resumption and news/cases');

 const usagePost=(n,payload,requestOrigin=origin)=>fetch(origin+'/api/usage',{method:'POST',headers:{...(n?{cookie:cookie(n)}:{}),origin:requestOrigin,'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const usageBatch={id:randomUUID(),section:'learning',clicks:3,visits:1};
 assert.equal((await usagePost(2,usageBatch)).status,204);
 assert.equal(rpcCalls.filter(c=>c.name==='record_platform_usage').at(-1).p.p_user,id(2));
 assert.equal((await usagePost(2,{...usageBatch,user_id:id(3)})).status,400);
 assert.equal((await usagePost(2,usageBatch,'https://invalid.example')).status,403);
 assert.equal((await usagePost(null,usageBatch)).status,401);
 const beforeOwner=rpcCalls.filter(c=>c.name==='record_platform_usage').length;assert.equal((await usagePost(3,usageBatch)).status,204);assert.equal(rpcCalls.filter(c=>c.name==='record_platform_usage').length,beforeOwner);
 assert.equal((await get(2,'/admin/usage')).status,307);
 const usagePage=await get(3,'/admin/usage?days=7&order=most');assert.equal(usagePage.status,200);assert.match(await usagePage.text(),/Sin actividad registrada/);
 console.log('PASS usage real HTTP: verified identity, anonymous/origin/forged identity rejection, owner exclusion and owner-only ranking');
 if(process.env.CODEZERO_HTTP_ONLY==='1'){
  assert.equal((await get(3,'/teams/'+org+'/settings')).status,404);
  assert.equal((await post(2,'/api/company/manage',{action:'contract_update',organization_id:org,seats:'999999',plan:'enterprise',valid_until:'2030-01-01'})).status,403);
  assert.equal((await post(2,'/api/company/manage',{action:'invite',organization_id:org,email:'outside@codezero.example.test'},'https://invalid.example')).status,403);
  assert.equal((await post(3,'/api/company/'+org+'/brand?kind=logo',{})).status,403);
  console.log('PASS real company handlers reject outside membership, quota self-edit and hostile origin');
  for(const [language,phrase] of [['en','Useful communication helps someone act'],['pt','Uma comunicação útil permite agir'],['fr','Une communication utile permet']]){
   users[1].user_metadata.locale=language;const translated=await get(2,'/role-training?organization_id='+org+'&activity=common-communication');assert.equal(translated.status,200);const text=await translated.text();assert.ok(text.includes(phrase));assert.ok(text.includes('name="decision_0"'));assert.ok(text.includes('value="guided"'));
  }users[1].user_metadata.locale='es';console.log('PASS EN/PT/FR pilot lessons render through real Next handlers without changing form values');
  const first=await get(2,'/role-training?organization_id='+org);assert.equal(first.status,200);const html=await first.text();assert.match(html,/Formación por puesto/);assert.match(html,/práctica simulada/);assert.match(html,/select name="assistance"/);assert.ok(!html.includes('input type="hidden" name="assistance"'));
  const request=html.match(/name="request_id" value="([^"]+)"/)[1],activity=findTrainingActivity('common-communication');
  const payload={action:'submit',organization_id:org,activity:activity.key,request_id:request,draft:'Entrega ficticia: evidencia verificable, decisión, incertidumbre, responsable y siguiente paso. '.repeat(3),assistance:'guided',...Object.fromEntries(activity.competencies.map(k=>['score_'+k,'3'])),...Object.fromEntries(activity.decisions.map((q,i)=>['decision_'+i,String(q.correct)]))};
  assert.equal((await post(2,'/api/role-training',payload)).status,303);assert.equal(tables.learning_practice_submissions.length,1);assert.equal(tables.learning_practice_submissions[0].assistance,'guided');assert.equal(tables.learning_evidence_history.length,4);
  assert.equal((await post(2,'/api/role-training',payload)).status,303);assert.equal(tables.learning_evidence_history.length,4);console.log('PASS HTTP rendered form → real Next submit handler → fixture RPC → evidence; replay does not duplicate');
  assert.equal((await post(2,'/api/role-training',{action:'position'},'https://invalid.example')).status,403);const learnerQueue=await get(2,'/role-training/review?organization_id='+org);assert.equal(learnerQueue.status,200);assert.match(await learnerQueue.text(),/No hay entregas para revisar/);assert.equal((await get(2,`/teams/${org}/person/${id(2)}`)).status,307);console.log('PASS hostile origin, learner has no delegated projects and unchanged leader-only URL');
  assert.equal((await post(1,'/api/role-training',{action:'reinforce',organization_id:org,user_id:id(2),units:activity.key,due_at:'2099-10-08'})).status,303);assert.equal(tables.learning_assignments.length,1);assert.equal(tables.learning_assignments[0].reinforcement_before.competencies.length,10);
  const queue=await get(1,'/role-training/review?organization_id='+org);assert.equal(queue.status,200);assert.match(await queue.text(),/Evidencia ficticia|Entrega ficticia/);
  const review={submission_id:request,expected:'',assistance:'independent',feedback:'Evidencia ficticia: decisión justificada y autonomía comprobada; siguiente paso verificable.',...Object.fromEntries(activity.competencies.map(k=>['score_'+k,'3']))};assert.equal((await post(1,'/api/role-training/review',review)).status,303);assert.equal(tables.learning_evidence_history.length,5);assert.equal(tables.learning_assignments[0].reinforcement_after.competencies.length,10);console.log('PASS real assign/review handlers preserve before/date and calculate after');
  const boss=await get(1,`/teams/${org}/person/${id(2)}`),own=await get(2,'/role-training?organization_id='+org);assert.equal(boss.status,200);assert.equal(own.status,200);const bossHtml=await boss.text(),ownHtml=await own.text();const matrix=x=>x.match(/<table><caption>Niveles demostrados[\s\S]*?<\/table>/)[0];assert.equal(matrix(bossHtml),matrix(ownHtml));assert.match(ownHtml,/Comparación registrada/);console.log('PASS identical matrix/evidence presentation for learner and boss, shared snapshots');
  const map=await get(1,`/teams/${org}/skills`);assert.equal(map.status,200);assert.match(await map.text(),/Mapa del equipo/);assert.equal((await get(4,'/role-training?organization_id='+org)).status,404);assert.equal((await get(3,'/role-training/profiles')).status,200);assert.equal((await get(3,'/role-training/review')).status,200);assert.equal((await post(2,'/api/role-training',{action:'diploma',organization_id:org})).status,409);assert.ok(rpcCalls.every(c=>!c.name.includes('quota')));console.log('PASS scoped map, Admin screens, unqualified diploma rejected and no quota RPC');
  const config=await get(1,'/role-training/approval-flow?organization_id='+org);assert.equal(config.status,200);assert.match(await config.text(),/Aprobación opcional de proyectos/);assert.equal((await get(2,'/role-training/approval-flow?organization_id='+org)).status,404);
  const selector={all:false,roles:['learner'],positions:[],users:[]};const flowForm={organization_id:org,version:'0',name:'Flujo HTTP de prueba',enabled:'true',priority:'100',audience:JSON.stringify(selector),stages:JSON.stringify([{name:'Manager',required:1,reviewers:{...selector,roles:['manager']}},{name:'Segunda revisión',required:1,reviewers:{...selector,roles:[],users:[id(1)]}}])};assert.equal((await post(1,'/api/role-training/approval-flow',flowForm,'https://invalid.example')).status,403);assert.equal((await post(1,'/api/role-training/approval-flow',{...flowForm,stages:'[]'})).status,400);assert.equal((await post(2,'/api/role-training/approval-flow',flowForm)).status,409);assert.equal((await post(1,'/api/role-training/approval-flow',flowForm)).status,303);assert.equal(tables.learning_project_review_flows.length,1);const f=tables.learning_project_review_flows[0];const saved=await get(1,'/role-training/approval-flow?organization_id='+org+'&flow='+f.flow_key);assert.equal(saved.status,200);assert.match(await saved.text(),/Flujo HTTP de prueba/);console.log('PASS flow config through real Next handler; scope, origin and malformed steps rejected');
  const project=findTrainingActivity('cs-project-adoption'),projectRequest=randomUUID(),projectForm={action:'submit',activity:project.key,request_id:projectRequest,organization_id:org,assistance:'independent',draft:payload.draft,...Object.fromEntries(project.competencies.map(k=>['score_'+k,'3']))};assert.equal((await post(2,'/api/role-training',projectForm)).status,303);const count=tables.learning_evidence_history.length,completedBefore=rpcCalls.filter(c=>c.name==='complete_training_reinforcement').length;const projectReview={...review,submission_id:projectRequest,expected:'',decision:'approve',stage:'0',...Object.fromEntries(project.competencies.map(k=>['score_'+k,'3']))};const flowQueue=await get(1,'/role-training/review?organization_id='+org);assert.match(await flowQueue.text(),/name="stage" value="0"/);assert.equal((await post(1,'/api/role-training/review',projectReview)).status,303);assert.equal(tables.learning_evidence_history.length,count);assert.equal(rpcCalls.filter(c=>c.name==='complete_training_reinforcement').length,completedBefore);assert.equal((await post(1,'/api/role-training/review',{...projectReview,stage:'1'})).status,303);assert.equal(tables.learning_evidence_history.length,count+1);assert.equal(rpcCalls.filter(c=>c.name==='complete_training_reinforcement').length,completedBefore+1);const ownProgress=await get(2,'/role-training?organization_id='+org);assert.match(await ownProgress.text(),/Aprobación completa/);console.log('PASS real project-review handler withholds evidence/after snapshot until complete workflow; learner sees progress');
  finished=true;
 }else{
 browser=await browserEngine.launch({headless:true,...(process.env.CODEZERO_BROWSER_EXECUTABLE?{executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE}:{}),...(browserEngine===chromium?{args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
 const context=await browser.newContext({viewport:{width:1280,height:900}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const signIn=async n=>{await context.clearCookies();await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(sessions[n-1])).toString('base64url'),url:origin}]);};
 const go=async path=>{const r=await page.goto(origin+path);assert.equal(r.status(),200,path);await page.waitForLoadState('networkidle');};
 // Assign before the first submission changes the learner's top three gaps.
 await signIn(1);await go(`/teams/${org}/person/${id(2)}`);assert.ok(await page.locator('h2').filter({hasText:'Competencias por evidencia'}).count());
 const reinforce=page.locator('form[action="/api/role-training"]').filter({has:page.locator('input[name=action][value=reinforce]')}).filter({has:page.locator('input[name=units][value=common-communication]')}).first();await reinforce.locator('input[name=units][value=common-communication]').check();await reinforce.locator('input[name=due_at]').fill('2099-10-08');await Promise.all([page.waitForNavigation({waitUntil:'networkidle'}),reinforce.locator('button').click()]);assert.match(page.url(),/result=saved/);assert.equal(tables.learning_assignments.length,1);assert.equal(tables.learning_assignments[0].reinforcement_before.competencies.length,10);
 await signIn(2);await go('/role-training?organization_id='+org);assert.match(await page.locator('h1').innerText(),/Formación por puesto/);assert.match(await page.locator('main').innerText(),/práctica simulada/);assert.equal(await page.locator('input[name=assistance]').count(),0);assert.equal(await page.locator('select[name=assistance]').count(),1);
 const form=page.locator('form[action="/api/role-training"]').filter({has:page.locator('input[name=action][value=submit]')});const a=findTrainingActivity('common-communication');for(const [i,q]of a.decisions.entries()){const choice=form.locator(`input[name=decision_${i}][value="${q.correct}"]`);await choice.locator('xpath=..').click();assert.equal(await choice.isChecked(),true,'decision '+i+' selected by accessible label');}await form.locator('textarea[name=draft]').fill('Entrega ficticia: se describe impacto observado, evidencia, alternativas, responsable, incertidumbre y fecha de siguiente actualización. '.repeat(3));for(const k of a.competencies)await form.locator(`select[name=score_${k}]`).selectOption('3');await form.locator('select[name=assistance]').selectOption('guided');await Promise.all([page.waitForURL(u=>u.pathname==='/role-training'&&u.searchParams.get('result')==='saved',{waitUntil:'domcontentloaded'}),form.locator('button').click()]);assert.match(page.url(),/result=saved/);assert.equal(tables.learning_practice_submissions.length,1);assert.equal(tables.learning_practice_submissions[0].assistance,'guided');assert.equal(tables.learning_evidence_history.length,4);console.log('PASS actual browser submit → Next API → fixture RPC → immutable evidence rendered');
 const hostile=await context.request.post(origin+'/api/role-training',{headers:{origin:'https://invalid.example'},form:{action:'position',position:'customer_success'}});assert.equal(hostile.status(),403);
 assert.equal((await context.request.get(origin+`/teams/${org}/person/${id(2)}`,{maxRedirects:0})).status(),307,'legacy person URL remains restricted to leaders');
 await go('/role-training/review?organization_id='+org);assert.equal(await page.locator('form[action="/api/role-training/review"]').count(),0);console.log('PASS origin rejection and unchanged learner/leader route scope');
 await signIn(1);await go('/role-training/review?organization_id='+org);const review=page.locator('form[action="/api/role-training/review"]').first();for(const k of a.competencies)await review.locator(`select[name=score_${k}]`).selectOption('3');await review.locator('select[name=assistance]').selectOption('independent');await review.locator('textarea[name=feedback]').fill('Evidencia ficticia: decisión justificada, contexto claro y autonomía comprobada; siguiente paso verificable.');await Promise.all([page.waitForNavigation({waitUntil:'networkidle'}),review.locator('button').click()]);assert.equal(tables.learning_evidence_history.length,5);assert.equal(tables.learning_assignments[0].reinforcement_after.competencies.length,10);assert.equal(rpcCalls.filter(c=>c.name==='review_training_practice').length,1);console.log('PASS manager assigns with before/date, uses identical rubric and persists after');
 await go(`/teams/${org}/person/${id(2)}`);const bossTable=await page.locator('section').filter({has:page.locator('h2').filter({hasText:'Competencias por evidencia'})}).locator('table').first().innerText();await signIn(2);await go('/role-training?organization_id='+org);const ownTable=await page.locator('section').filter({has:page.locator('h2').filter({hasText:'Competencias por evidencia'})}).locator('table').first().innerText();assert.equal(ownTable,bossTable);await page.locator('section').filter({has:page.locator('h2').filter({hasText:'Refuerzos · antes y después'})}).locator('details').first().locator('summary').click();assert.match(await page.locator('main').innerText(),/Comparación registrada/);console.log('PASS collaborator and boss see identical evidence calculation and before/after');
 await signIn(1);await go(`/teams/${org}/skills`);assert.ok(await page.locator('h2').filter({hasText:'Mapa del equipo'}).count());const filter=page.locator('label').filter({hasText:'Filtrar por puesto'}).locator('select');await filter.selectOption('customer_success');await page.locator('.competency-desktop .competency-cell').first().click();assert.equal(await page.getByRole('region',{name:'Evidencia de competencia'}).count(),1);await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Evidencia de competencia');await page.getByRole('button',{name:'Cerrar detalle'}).click();assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('competency-cell')));for(const width of [390,1280]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'matrix '+width);}await page.setViewportSize({width:1280,height:900});await signIn(4);assert.equal((await context.request.get(origin+'/role-training?organization_id='+org)).status(),404);await signIn(3);await go('/role-training/profiles');assert.equal(await page.locator('form').filter({has:page.locator('input[name=action][value=profile]')}).count(),16);await go('/role-training/review');console.log('PASS team map, isolated organization, Admin queue and sixteen reused position profiles');
 await signIn(2);await go('/role-training?organization_id='+org);for(const width of [390,1280]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'responsive pilot '+width);}
 await page.addScriptTag({path:'sandbox-runtime/node_modules/axe-core/axe.min.js'});const violations=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);assert.ok(rpcCalls.every(c=>!['consume_usage','consume_project_quota','consume_monthly_usage'].includes(c.name)));console.log('PASS mobile/desktop, WCAG automated checks, console and no project-quota mutation');

 await signIn(2);await page.setViewportSize({width:1280,height:900});await go('/role-training?organization_id='+org);
 const beforeClicks=rpcCalls.filter(c=>c.name==='record_platform_usage').length;
 await page.locator('select[name=assistance]').click();
 await go('/profile');await page.waitForFunction(()=>true);await pause(300);
 assert.ok(rpcCalls.slice().filter(c=>c.name==='record_platform_usage').length>beforeClicks);
 assert.ok(rpcCalls.filter(c=>c.name==='record_platform_usage').some(c=>c.p.p_user===id(2)&&c.p.p_clicks>0));
 await signIn(3);await go('/admin');
 for(const width of [390,1280,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'admin reflow '+width);const bounds=await page.locator('main.wrap').evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.closest('.vivo-content').getBoundingClientRect().width}));assert.ok(bounds.parent-bounds.width<2,'workspace fills available canvas');}
 await page.setViewportSize({width:1920,height:900});assert.ok(await page.locator('.admin-user-edit label').count());await page.locator('.admin-create>summary').click();assert.ok(await page.locator('.admin-create[open]').count());
 if(process.env.CODEZERO_BROWSER_ENGINE==='chromium')await page.screenshot({path:'/tmp/codezero-admin-usage-layout.png',fullPage:true});
 await go('/admin/usage');for(const width of [390,1280,1920]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'usage reflow '+width);}
 await page.addScriptTag({path:'sandbox-runtime/node_modules/axe-core/axe.min.js'});assert.deepEqual(await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))),[]);assert.deepEqual(errors,[]);
 await signIn(2);await page.setViewportSize({width:390,height:900});await go('/positions?organization_id='+org);
 assert.equal(await page.locator('main h1').textContent(),'Formación por puesto');assert.equal(await page.locator('main a[href*="item=position-cs-l"]').count(),92);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await go('/positions?organization_id='+org+'&item=position-cs-l1-1');const lessonForm=page.locator('main form[action="/api/positions"]').last();
 for(let i=0;i<2;i++)await lessonForm.locator(`[name="q_${i}"][value="${positionItem('position-cs-l1-1').decisions[i].correct}"]`).check();
 await lessonForm.locator('textarea').fill('A fictional account deliverable with baseline, calculation, owner, scope, alternatives, review date and acceptance criteria. '.repeat(2));await lessonForm.locator('button').click();await page.waitForURL(/result=saved/);assert.ok(await page.getByRole('heading',{name:'Retroalimentación del intento'}).count());
 await go('/positions?organization_id='+org+'&diagnostic=1');assert.equal(await page.locator('main fieldset').count(),30);
 await page.addScriptTag({path:'sandbox-runtime/node_modules/axe-core/axe.min.js'});assert.deepEqual(await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))),[]);
 await go('/positions?organization_id='+org+'&position=onboarding');assert.equal(await page.locator('main h2',{hasText:'Onboarding Specialist'}).count(),1);assert.equal(await page.locator('main a[href*="item=position-onboarding-l"]').count(),92);assert.equal(await page.locator('main a[href*="item=position-cs-l"]').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await go('/positions?organization_id='+org+'&item=position-onboarding-l1-1');const roleForm=page.locator('main form[action="/api/positions"]').last();assert.equal(await roleForm.locator('fieldset').count(),1);assert.equal(await roleForm.locator('[name="q_0"]').count(),3);assert.ok(await page.getByText('Librerías Faro',{exact:false}).count());
 await page.addScriptTag({path:'sandbox-runtime/node_modules/axe-core/axe.min.js'});assert.deepEqual(await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))),[]);
 console.log('PASS second position browser: Onboarding route with 92 lesson links, one three-option decision per lesson, mobile reflow and WCAG');
 console.log('PASS position browser: role entry, 92 lesson links, formative submission, feedback, 30 diagnostic decisions, mobile reflow and WCAG');
 console.log('PASS usage browser: trusted click → bounded API batch, full-width admin at 390/1280/1920, separated user controls, owner ranking and WCAG checks');
 finished=true;await context.close();
 }
 }
}finally{await browser?.close();server.kill('SIGTERM');if(server.exitCode===null)await new Promise(resolve=>server.once('close',resolve));database.close();if(!finished||logs.some(x=>/TRAINING_DATA_UNAVAILABLE|REVIEW_DATA_UNAVAILABLE|Error:/.test(x)))console.error(logs.join('').slice(-9000));}

