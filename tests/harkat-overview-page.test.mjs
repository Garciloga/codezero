import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync,writeFileSync} from 'node:fs';
import {createFixture,id} from './helpers/harkat-overview-fixture.mjs';
const require=createRequire(import.meta.url);
const bundle=await build({entryPoints:['app/admin/crm/page.tsx'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',jsx:'automatic',loader:{'.css':'empty'},plugins:[{
 name:'server-fixture',setup(b){
  b.onResolve({filter:/^next\/(link|navigation)$/},args=>({path:args.path,namespace:'fixture'}));
  b.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path==='next/link'?"import React from 'react';export default function Link({prefetch,children,...props}){return React.createElement('a',props,children)}":"export function notFound(){throw Error('NOT_FOUND')}"}));
  const modules=[
   [/\/lib\/admin\.ts$/,"export const createAdminSupabase=()=>{globalThis.__crmFixture.creates++;return globalThis.__crmFixture.admin}"],
   [/\/lib\/operations-server\.ts$/,"export const operationsStaff=async()=>globalThis.__crmFixture.role?{profile:{role:globalThis.__crmFixture.role}}:null"],
   [/\/lib\/support-session\.ts$/,"export const supportSession=async()=>globalThis.__crmFixture.support"],
   [/\/lib\/finance-access\.ts$/,"export const financeEnabled=()=>false"],
   [/\/lib\/talent\/operations\/workspace\.ts$/,"export const operationsEnabled=()=>globalThis.__crmFixture.talentOn"],
   [/\/app\/components\/localization\/server\.tsx$/,"export default function LocalizedContent({children}){return children}"]
  ];
  for(const [filter,contents] of modules)b.onLoad({filter},()=>({contents,loader:'js'}));
 }
}]});
const module={exports:{}};new Function('require','module','exports',bundle.outputFiles[0].text)(name=>name==='server-only'?{}:require(name),module,module.exports);const CrmPage=module.exports.default;
function context(db,{role='owner',support=false,rpcError=false,organizations=[],contracts=[],subs=[],talentOn=false,servicesError=false,activityError=false,realActivities=false}={}){
 const ctx={role,support,talentOn,creates:0,reads:[],rpcCalls:[],admin:{
  async rpc(name,args){ctx.rpcCalls.push({name,args});assert.ok(['crm_workspace_overview','crm_company_deals','crm_company_page','crm_account_page'].includes(name));if(rpcError===true||rpcError===name)return {error:{code:'missing'},data:null};if(name==='crm_account_page')return {error:null,data:(await db.query('select crm_account_page($1,$2,$3,$4,$5,$6,$7) as data',[args.p_query,args.p_stage,args.p_source,args.p_segment,args.p_archived,args.p_page,args.p_selected])).rows[0].data};if(name==='crm_company_page')return {error:null,data:(await db.query('select crm_company_page($1) as data',[args.p_page])).rows[0].data};if(name==='crm_company_deals')return {error:null,data:(await db.query('select crm_company_deals($1::uuid[]) as data',[args.p_organization_ids])).rows[0].data};return {error:null,data:(await db.query('select crm_workspace_overview($1,$2,$3) as data',[args.p_view,args.p_now,args.p_task_page])).rows[0].data};},
  from(table){
   ctx.reads.push({table});const record=ctx.reads.at(-1);let selected='',ids=[];
   const q={select(columns){selected=columns;record.selected=columns;return q;},order(column){(record.orders??=[]).push(column);return q;},eq(column,value){record.eq={column,value};return q;},is(){return q;},limit(value){record.limit=value;return q;},in(_column,values){ids=values;record.ids=values;return q;},
    then(resolve,reject){return (async()=>{
     if(table==='crm_accounts'){
      assert.equal(selected,'id,name','overview must never load the full account portfolio');assert.ok(ids.length>0&&ids.length<=140);
      return {error:null,data:(await db.query('select id,name from crm_accounts where id=any($1::uuid[])',[ids])).rows};
     }
     if(table==='organizations')return {error:null,data:organizations};
     if(table==='organization_contracts'||table==='talent_subscriptions')return {error:servicesError?{code:'offline'}:null,data:(table==='organization_contracts'?contracts:subs).filter(row=>!ids.length||ids.includes(row.organization_id))};
     if(table==='retention_alerts')return {error:null,data:[{id:'alert',kind:'inactive_org',severity:'warning',organization_id:null,user_id:null,crm_account_id:id(7),created_at:'2026-11-10T00:00:00Z'}]};
     if(table==='crm_activities'&&activityError)return {error:{code:'offline'},data:null};
     if(table==='crm_activities'&&realActivities)return {error:null,data:(await db.query('select id,account_id,kind,body,created_at from crm_activities'+(record.eq?' where account_id=$1':'')+' order by created_at desc'+(record.orders?.includes('id')?',id desc':'')+' limit 40',record.eq?[record.eq.value]:[])).rows};
     if(table==='crm_activities')return {error:null,data:[{id:'activity',account_id:id(7),kind:'note',body:'Actividad archivada de prueba',created_at:'2026-11-10T00:00:00Z'}]};
     assert.ok(['organizations','organization_contracts','talent_employer_requests'].includes(table),'unexpected source '+table);
     return {error:null,data:[]};
    })().then(resolve,reject);}
   };return q;
  }
 }};
 globalThis.__crmFixture=ctx;return ctx;
}
async function seedAccountActivity(db){
 await db.exec('create table crm_contacts(account_id uuid,full_name text,email text,phone text)');
 await db.exec(readFileSync('supabase/migrations/20261111101237_harkat_account_page.sql','utf8'));
 await db.exec(`create table crm_activities(id uuid primary key,account_id uuid,kind text,body text,created_at timestamptz);
 create index crm_activities_account_idx on crm_activities(account_id,created_at desc);
 insert into crm_activities select ('00000000-0000-4000-8000-'||lpad((30000+i)::text,12,'0'))::uuid,
 case when i<=4 then '${id(7)}'::uuid else '${id(6)}'::uuid end,'note',
 case when i<=4 then 'Seguimiento propio '||i else 'Nota ajena '||i end,
 case when i<=4 then '2026-11-01T00:00:00Z'::timestamptz else '2026-11-10T00:00:00Z'::timestamptz end from generate_series(1,84)i;`);
}
async function seedCompanies(db,rows){
 await db.exec('create table if not exists organizations(id uuid primary key,name text not null,active boolean not null,created_at timestamptz not null);truncate organizations');
 await db.query('insert into organizations select x.* from jsonb_populate_recordset(null::organizations,$1)x',[JSON.stringify(rows)]);
 const exists=(await db.query("select to_regprocedure('crm_company_page(bigint)') as fn")).rows[0].fn;
 if(!exists)await db.exec(readFileSync('supabase/migrations/20261111101301_harkat_company_page.sql','utf8'));
}
async function render(db,params={},options={}){const ctx=context(db,options);return {ctx,html:renderToStaticMarkup(await CrmPage({searchParams:Promise.resolve(params)}))};}
test('actual page consumes bounded SQL projections and preserves archived reference names',async()=>{
 const db=await createFixture(310);
 try{
  for(const view of ['resumen','pipeline','actividad']){
   const {ctx,html}=await render(db,{view,tareas:'2'});
   assert.equal(ctx.rpcCalls.length,1);assert.equal(ctx.rpcCalls[0].args.p_view,view);assert.equal(ctx.creates,1);
   assert.ok(!ctx.reads.some(r=>r.table==='crm_outbound_account_archives'));
   assert.ok(html.includes('<h1>Harkat</h1>'));
   if(view==='actividad'){
    assert.ok(html.includes('Páginas de tareas de seguimiento'));assert.ok(html.includes('Página 2 de'));
    assert.ok(html.includes('Empresa 7'));assert.ok(html.includes('Actividad archivada de prueba'));
   }
   if(view==='resumen')assert.ok(html.includes('Empresa 7'));
   if(view==='pipeline')assert.equal(ctx.reads.length,0,'pipeline needs only the aggregate RPC');
  }
 }finally{delete globalThis.__crmFixture;await db.close();}
});
test('page authorization precedes privileged clients; unavailable aggregate never becomes zero KPIs',async()=>{
 const db=await createFixture(0);
 try{
  for(const options of [{role:null},{support:true}]){
   const ctx=context(db,options);await assert.rejects(CrmPage({searchParams:Promise.resolve({view:'resumen'})}),/NOT_FOUND/);assert.equal(ctx.creates,0);assert.equal(ctx.rpcCalls.length,0);
  }
  await render(db,{view:'resumen'},{role:'admin'});
  await assert.rejects(render(db,{view:'resumen'},{rpcError:true}),/CRM_OVERVIEW_UNAVAILABLE/);
 }finally{delete globalThis.__crmFixture;await db.close();}
});
test('desktop/mobile HTML navigation preserves counts and page access; synthetic auth, not Next hydration E2E',{skip:process.env.HARKAT_OVERVIEW_BROWSER!=='1'},async()=>{
 const {chromium,devices}=await import('playwright');const {createServer}=await import('node:http');
 const db=await createFixture(310);let browser;
 await db.exec(readFileSync('supabase/migrations/20261111101252_harkat_company_deals.sql','utf8'));
 await db.query('update crm_accounts set organization_id=$1 where id=$2',[id(900),id(7)]);
 const companyOptions={organizations:[{id:id(900),name:'Cliente QA',active:true,created_at:'2026-11-01T00:00:00Z'}],contracts:[{organization_id:id(900),plan_name:'Plan QA',seat_limit:25,active:true,valid_until:null}]};
 await db.exec("update crm_accounts set next_step_at='2026-11-10T00:00:00Z' where stage in ('lead','contacting')");
 companyOptions.organizations.push(...Array.from({length:52},(_,i)=>({id:id(901+i),name:'Empresa QA '+String(i+1).padStart(3,'0'),active:true,created_at:'2026-11-01T00:00:00Z'})));
 companyOptions.contracts.push({organization_id:id(952),plan_name:'Último plan QA',seat_limit:10,active:true,valid_until:null});
 companyOptions.talentOn=true;companyOptions.subs=[{organization_id:id(952),plan:'growth',status:'active',current_period_end:null}];
 await db.query('update crm_accounts set organization_id=$1 where id=$2',[id(952),id(6)]);
 await seedCompanies(db,companyOptions.organizations);
 await seedAccountActivity(db);let failActivity=true;
 const css=['crm-premium.css','crm-owner-premium.css','crm-pro.css'].map(f=>readFileSync('app/admin/crm/'+f,'utf8')).join('\n');
 const server=createServer(async(req,res)=>{
  try{
   if(req.method!=='GET'){res.writeHead(405);res.end();return;}
   const params=Object.fromEntries(new URL(req.url,'http://localhost').searchParams);
   const activityError=params.view==='cuentas'&&params.account===id(7)&&failActivity;
   if(activityError)failActivity=false;
   const {html}=await render(db,params,{...companyOptions,realActivities:true,activityError});res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}.wrap{padding:16px;max-width:100%}'+css+'</style>'+html);
  }catch(e){res.writeHead(500);res.end(String(e.message));}
 });
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({headless:true});
  const base='http://127.0.0.1:'+server.address().port;
  for(const mobile of [false,true])for(const colorScheme of ['light','dark']){
   failActivity=true;
   const ctx=await browser.newContext({...mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}},colorScheme});const page=await ctx.newPage();
   await page.goto(base+'/admin/crm?view=resumen');await page.getByRole('heading',{name:'Harkat',exact:true}).waitFor();
   assert.equal(await page.locator('section[aria-labelledby="crm-tasks-title"] li').count(),6);
   await page.getByRole('link',{name:'Pipeline',exact:true}).click();await page.getByRole('heading',{name:'Pipeline comercial',exact:true}).waitFor();
   assert.equal(await page.locator('.crm-col').count(),11);assert.equal(await page.locator('.crm-deal').count(),132);
   await page.getByRole('link',{name:'Actividad y tareas',exact:true}).click();await page.getByRole('heading',{name:'Tareas de seguimiento'}).waitFor();
   const taskSection=page.locator('section').filter({has:page.getByRole('heading',{name:'Tareas de seguimiento',exact:true})});
   assert.equal(await taskSection.locator('li').count(),50);
   const overdue=await taskSection.getByText(/vencidas en toda la cartera/).textContent();
   await page.getByRole('navigation',{name:'Páginas de tareas de seguimiento'}).getByRole('link',{name:'Siguiente'}).click();
   await page.getByText(/Página 2 de/).waitFor();
   assert.equal(await page.locator('section').filter({has:page.getByRole('heading',{name:'Tareas de seguimiento',exact:true})}).getByText(/vencidas en toda la cartera/).textContent(),overdue);
   assert.ok(new URL(page.url()).searchParams.get('tareas')==='2');
   await page.getByRole('link',{name:'Empresas',exact:true}).click();
   await page.getByRole('heading',{name:'Empresas',exact:true}).waitFor();
   assert.equal(await page.getByRole('link',{name:'Empresa 7',exact:true}).count(),1);
   const contractCell=page.getByRole('row').filter({has:page.getByRole('link',{name:'Empresa 7',exact:true})}).locator('td[data-label="Contrato"]');
   assert.equal(await contractCell.textContent(),'Plan QA');assert.ok(await contractCell.isVisible());
   assert.ok((await page.getByRole('link',{name:'Empresa 7',exact:true}).getAttribute('href')).includes('account='+id(7)));
   await page.getByRole('navigation',{name:'Páginas de empresas'}).getByRole('link',{name:'Siguiente'}).click();
   await page.getByText('Página 2 de 2',{exact:true}).waitFor();
   assert.equal(new URL(page.url()).searchParams.get('empresas_pagina'),'2');
   assert.ok(await page.getByRole('link',{name:'Empresa 6',exact:true}).isVisible());
   assert.ok(await page.locator('td[data-label="Contrato"]').filter({hasText:'Último plan QA'}).isVisible());
   assert.ok(await page.locator('td[data-label="Talent"]').filter({hasText:'growth'}).isVisible());
   await page.getByRole('navigation',{name:'Páginas de empresas'}).getByRole('link',{name:'Anterior'}).click();
   await page.getByRole('link',{name:'Empresa 7',exact:true}).click();
   await page.getByRole('link',{name:'Reintentar actividad',exact:true}).waitFor();
   assert.ok(!(await page.locator('#detalle').textContent()).includes('Sin actividad registrada'));
   await page.getByRole('link',{name:'Reintentar actividad',exact:true}).click();
   await page.getByText('Seguimiento propio 4',{exact:true}).waitFor();
   assert.equal(new URL(page.url()).searchParams.get('reintento_actividad'),'1');
   assert.equal(await page.locator('#detalle .crm-timeline li').count(),4);
   assert.ok(!(await page.locator('#detalle').textContent()).includes('Nota ajena'));
   await ctx.close();console.log(`PASS SSR navigation ${mobile?'Pixel 7 emulated':'desktop'} / ${colorScheme}`);
  }
 }finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));delete globalThis.__crmFixture;await db.close();}
});

test('Empresas renders only the latest linked deal, including archives, without full CRM reads',async()=>{
 const db=await createFixture(310);
 try{
  await db.exec(readFileSync('supabase/migrations/20261111101252_harkat_company_deals.sql','utf8'));
  await db.query('update crm_accounts set organization_id=$1 where id=any($2::uuid[])',[id(900),[id(6),id(7)]]);
  await db.query('update crm_accounts set updated_at=$1 where id=any($2::uuid[])',['2026-11-11T12:00:00Z',[id(6),id(7)]]);
  const options={organizations:[{id:id(900),name:'Cliente QA',active:true,created_at:'2026-11-01T00:00:00Z'},{id:id(901),name:'Sin oportunidad',active:false,created_at:'2026-11-01T00:00:00Z'}],contracts:[{organization_id:id(900),plan_name:'Plan QA',seat_limit:25,valid_until:null,active:true}]};
  await seedCompanies(db,options.organizations);
  const {ctx,html}=await render(db,{view:'empresas'},options);
  assert.deepEqual(ctx.rpcCalls.map(r=>r.name),['crm_company_page','crm_company_deals']);
  assert.deepEqual(ctx.rpcCalls[1].args.p_organization_ids,[id(900),id(901)]);
  assert.ok(!ctx.reads.some(r=>['crm_accounts','crm_outbound_account_archives'].includes(r.table)));
  assert.ok(html.includes('Cliente QA'));assert.ok(html.includes('Plan QA'));assert.ok(html.includes('Empresa 7'));assert.ok(!html.includes('Empresa 6'));
  await render(db,{view:'empresas'},{...options,role:'admin'});
  await assert.rejects(render(db,{view:'empresas'},{...options,rpcError:'crm_company_deals'}),/CRM_COMPANY_DEALS_UNAVAILABLE/);
  for(const auth of [{role:null},{support:true}]){
   const rejected=context(db,{...options,...auth});await assert.rejects(CrmPage({searchParams:Promise.resolve({view:'empresas'})}),/NOT_FOUND/);assert.equal(rejected.creates,0);assert.equal(rejected.rpcCalls.length,0);
  }
  await assert.rejects(render(db,{view:'empresas'},{...options,servicesError:true}),/CRM_COMPANY_SERVICES_UNAVAILABLE/);
  await assert.rejects(render(db,{view:'empresas'},{...options,rpcError:true}),/CRM_COMPANIES_UNAVAILABLE/);
  await seedCompanies(db,[]);
  const empty=await render(db,{view:'empresas'});assert.deepEqual(empty.ctx.rpcCalls.map(r=>r.name),['crm_company_page']);assert.ok(empty.html.includes('Sin empresas registradas'));
 }finally{delete globalThis.__crmFixture;await db.close();}
});

test('Empresas reaches company 1203 with only page-scoped services and links, preserving Talent off/on',async()=>{
 const db=await createFixture(10);
 try{
  await db.exec(readFileSync('supabase/migrations/20261111101252_harkat_company_deals.sql','utf8'));
  const organizations=Array.from({length:1203},(_,i)=>({id:id(20000+i),name:'Compañía '+String(i).padStart(5,'0'),active:i%2===0,created_at:'2026-11-01T00:00:00Z'}));
  await seedCompanies(db,organizations);
  const last=organizations.at(-1);await db.query('update crm_accounts set organization_id=$1 where id=$2',[last.id,id(7)]);
  const options={organizations,contracts:[{organization_id:last.id,plan_name:'Plan final QA',seat_limit:50,active:true,valid_until:null}],subs:[{organization_id:last.id,plan:'growth',status:'active',current_period_end:null}],talentOn:true};
  const {ctx,html}=await render(db,{view:'empresas',empresas_pagina:'999'},options);
  assert.ok(html.includes('Página 25 de 25'));assert.ok(html.includes('Mostrando 1201–1203 de 1203 empresas.'));assert.ok(html.includes(last.name));assert.ok(html.includes('Plan final QA'));assert.ok(html.includes('growth · Activa'));assert.ok(html.includes('Empresa 7'));
  assert.ok(!ctx.reads.some(r=>['organizations','crm_accounts','crm_outbound_account_archives'].includes(r.table)));
  assert.equal(ctx.rpcCalls[1].args.p_organization_ids.length,3);
  for(const read of ctx.reads){assert.ok(['organization_contracts','talent_subscriptions'].includes(read.table));assert.equal(read.ids.length,3);assert.ok(read.ids.includes(last.id));}
  const disabled=await render(db,{view:'empresas',empresas_pagina:'25'},{...options,talentOn:false});assert.ok(!disabled.ctx.reads.some(r=>r.table==='talent_subscriptions'));assert.ok(!disabled.html.includes('growth · Activa'));
 }finally{delete globalThis.__crmFixture;await db.close();}
});

test('account detail shows its older follow-ups beyond the global 40, handles failure distinctly and never queries unknown selections',async()=>{
 const db=await createFixture(310);
 try{
  await seedAccountActivity(db);
  const baseline=(await db.query('select account_id from crm_activities order by created_at desc limit 40')).rows;assert.ok(baseline.every(a=>a.account_id!==id(7)));
  if(process.env.HARKAT_ACCOUNT_ACTIVITY_METRICS_OUT){
   const oldSql='select id,account_id,kind,body,created_at from crm_activities order by created_at desc limit 40';
   const newSql='select id,account_id,kind,body,created_at from crm_activities where account_id=$1 order by created_at desc,id desc limit 40';
   const before=[],after=[];let oldRows,newRows;
   for(let sample=0;sample<6;sample++){
    let start=performance.now();oldRows=(await db.query(oldSql)).rows;oldRows.filter(a=>a.account_id===id(7));if(sample)before.push(performance.now()-start);
    start=performance.now();newRows=(await db.query(newSql,[id(7)])).rows;if(sample)after.push(performance.now()-start);
   }
   await db.exec('analyze crm_activities');
   const plan=(await db.query('explain(analyze,buffers,format json) '+newSql,[id(7)])).rows;
   const median=a=>a.sort((a,b)=>a-b)[2];
   const metrics={environment:'PGlite local; 84 synthetic events, 4 older events for selected archived account and 80 newer for another account; 1 warmup + 5 samples; no network/CPU throttle; executor shared with build, timings not isolated',before:{fetchedEvents:oldRows.length,displayedAccountEvents:oldRows.filter(a=>a.account_id===id(7)).length,jsonBytes:Buffer.byteLength(JSON.stringify(oldRows)),medianMs:median(before)},after:{fetchedEvents:newRows.length,displayedAccountEvents:newRows.length,jsonBytes:Buffer.byteLength(JSON.stringify(newRows)),medianMs:median(after)},representativeQueryPlan:plan};
   writeFileSync(process.env.HARKAT_ACCOUNT_ACTIVITY_METRICS_OUT,JSON.stringify(metrics,null,2)+'\n');console.log('ACCOUNT_ACTIVITY_METRICS',JSON.stringify({...metrics,representativeQueryPlan:undefined}));
  }

  for(const role of ['owner','admin']){
   const {ctx,html}=await render(db,{view:'cuentas',account:id(7),archivo:'activas'},{role,realActivities:true});
   assert.ok(html.includes('Seguimiento propio 4'));assert.ok(!html.includes('Nota ajena'));assert.ok(!html.includes('Sin actividad registrada para esta cuenta'));
   const activity=ctx.reads.filter(r=>r.table==='crm_activities');assert.equal(activity.length,1);assert.deepEqual(activity[0].eq,{column:'account_id',value:id(7)});assert.equal(activity[0].limit,40);
  }
  for(const account of ['invalid',id(99999),undefined]){const r=await render(db,{view:'cuentas',account},{realActivities:true});assert.ok(!r.ctx.reads.some(r=>r.table==='crm_activities'));}
  const failed=await render(db,{view:'cuentas',account:id(7)},{realActivities:true,activityError:true});assert.ok(failed.html.includes('Actividad no disponible'));assert.ok(failed.html.includes('Reintentar actividad'));assert.ok(failed.html.includes('reintento_actividad=1'));
  const retry=await render(db,{view:'cuentas',account:id(7),reintento_actividad:'1'},{realActivities:true,activityError:true});assert.ok(retry.html.includes('reintento_actividad=2'));assert.ok(!failed.html.includes('Sin actividad registrada para esta cuenta'));
  const empty=await render(db,{view:'cuentas',account:id(8)},{realActivities:true});assert.ok(empty.html.includes('Sin actividad registrada para esta cuenta.'));assert.ok(!empty.html.includes('Reintentar actividad'));
  for(const auth of [{role:null},{support:true}]){const ctx=context(db,{...auth,realActivities:true});await assert.rejects(CrmPage({searchParams:Promise.resolve({view:'cuentas',account:id(7)})}),/NOT_FOUND/);assert.equal(ctx.creates,0);assert.equal(ctx.reads.length,0);}
 }finally{delete globalThis.__crmFixture;await db.close();}
});
