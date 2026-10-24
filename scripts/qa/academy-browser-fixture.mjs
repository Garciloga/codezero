// Disposable QA only: synthetic Auth and real PGlite editorial/read migrations.
// No remote credentials, real identities, email, Stripe or storage.
import http from 'node:http';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {PGlite} from '@electric-sql/pglite';
import {createSupabaseFixture,RELEASE_PERSONAS} from '../release-supabase-fixture.mjs';
import {dashboardFixtureData} from './dashboard-fixture-data.mjs';
import {commandFixtureData,commandFixtureRpc} from './command-fixture-data.mjs';
RELEASE_PERSONAS.reviewer={...RELEASE_PERSONAS.owner,id:'00000000-0000-4000-8000-000000000104',email:'revision@release.invalid',full_name:'Persona Revisión'};
RELEASE_PERSONAS.other={...RELEASE_PERSONAS.learner,id:'00000000-0000-4000-8000-000000000105',email:'otra@release.invalid',full_name:'Otra Persona'};
const commandQA=process.env.PM4_COMMAND_QA==='1';
if(commandQA)for(const [key,n] of [['supervisor',901],['manager',902],['companyAdmin',903]])RELEASE_PERSONAS[key]={...RELEASE_PERSONAS.learner,id:`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,email:key.toLowerCase()+'@command.invalid',full_name:'Command '+key,plan_name:'pro'};
const immersiveQA=process.env.PM5_IMMERSIVE_QA==='1';
const dashboardQA=process.env.PM3_DASHBOARD_QA==='1'||commandQA;
const extraTables=commandQA?commandFixtureData(RELEASE_PERSONAS):dashboardQA?dashboardFixtureData(RELEASE_PERSONAS):{};
const fixture=createSupabaseFixture({extraTables,rpcResult:commandQA?(name,args)=>commandFixtureRpc(extraTables,name,args):undefined}),db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema codezero_private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table auth.users(id uuid primary key);
 create table profiles(id uuid primary key,role text,status text,deleted_at timestamptz,full_name text,plan_name text);
 create table platform_staff(user_id uuid,active boolean);
 create table platform_permission_overrides(user_id uuid,permission_key text,effect text,constraint platform_permission_overrides_permission_key_check check(permission_key in('academic.view')));
 grant usage on schema auth,codezero_private,public to service_role,authenticated;
 grant select on profiles to authenticated;grant all on profiles,platform_staff,platform_permission_overrides to service_role;
 alter table profiles enable row level security;create policy own_profile on profiles for select to authenticated using(id=auth.uid());`);
for(const file of ['20261024110000_course_editorial.sql','20261025110000_published_course_reads.sql','20261025150001_academic_lesson_prerequisites.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
for(const p of Object.values(RELEASE_PERSONAS)){
 await db.query('insert into auth.users values($1)',[p.id]);
 await db.query('insert into profiles values($1,$2,$3,null,$4,$5)',[p.id,p.role,p.status,p.full_name,p.plan_name]);
}
if(immersiveQA){
 await db.exec('create table organizations(id uuid primary key); create table organization_memberships(organization_id uuid,user_id uuid,display_name text,active boolean);');
 for(const file of ['20261023090000_academic_activity_attempts.sql','20261024100000_situation_simulator_attempts.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
}
const send=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
const body=async req=>{const chunks=[];for await(const c of req)chunks.push(c);return chunks.length?JSON.parse(Buffer.concat(chunks).toString()):{};};
const tables=new Set(['profiles','course_drafts','course_draft_versions','course_editorial_events','course_lesson_reads',...(immersiveQA?['activity_attempts']:[])]);
const functions=new Set(['course_editorial_save','course_editorial_transition','valid_course_prerequisites','mark_course_lesson_read',...(immersiveQA?['record_activity_attempt']:[])]);
let failAttempt=false,failHistory=false,failReads=false,queue=Promise.resolve(),dashboardOutage='';
const scalar=new Set(['valid_course_prerequisites','mark_course_lesson_read']);
function match(value,expression){
 if(expression.startsWith('eq.'))return String(value)===expression.slice(3);
 if(expression==='is.null')return value==null;
 if(expression.startsWith('in.'))return expression.slice(4,-1).split(',').includes(String(value));
 return false;
}
async function rest(req,res,url){
 const name=url.pathname.slice('/rest/v1/'.length),input=await body(req);
 const service=req.headers.authorization==='Bearer validation-placeholder';
 let actor=null;
 if(!service){
  const r=await fetch('http://127.0.0.1:5495/auth/v1/user',{headers:{Authorization:req.headers.authorization??''}});
  if(!r.ok)return send(res,401,{message:'Synthetic session required'});actor=(await r.json()).id;
 }
 try{
  await db.exec(`begin;set local role ${service?'service_role':'authenticated'}`);
  if(actor)await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);
  let rows;
  if(name.startsWith('rpc/')){
   const fn=name.slice(4);if(fn==='record_activity_attempt'&&failAttempt)throw Error('Synthetic attempt outage');if(!functions.has(fn))throw Error('Unexpected RPC');
   const keys=Object.keys(input);if(keys.some(k=>!/^p_[a-z_]+$/.test(k)))throw Error('Invalid RPC arguments');
   rows=(await db.query(`select * from public.${fn}(${keys.map((k,i)=>k+'=> $'+(i+1)).join(',')})`,keys.map(k=>['p_content','p_answers','p_results'].includes(k)?JSON.stringify(input[k]):input[k]))).rows;
   await db.exec('commit');return send(res,200,fn==='record_activity_attempt'?rows[0]:scalar.has(fn)?rows[0]?.[fn]:rows);
  }
  if(name==='activity_attempts'&&failHistory&&req.method==='GET')throw Error('Synthetic history outage');
  if(name==='course_lesson_reads'&&failReads&&req.method==='GET')throw Error('Synthetic progress outage');
  if(req.method==='POST'){
   if(name!=='course_drafts')throw Error('Unexpected insert');
   rows=(await db.query('insert into course_drafts(slug,created_by) values($1,$2) returning *',[input.slug,input.created_by])).rows;
  }else{
   rows=(await db.query('select * from public.'+name)).rows;
   if(name==='course_draft_versions'){
    const courses=(await db.query('select * from course_drafts')).rows;
    rows=rows.map(r=>({...r,course_drafts:courses.find(c=>c.id===r.course_id)}));
   }
   for(const [column,expression]of url.searchParams){
    if(['select','order','limit','offset'].includes(column))continue;
    rows=rows.filter(r=>match(column.split('.').reduce((v,k)=>v?.[k],r),expression));
   }
   if(req.method==='DELETE')for(const r of rows)await db.query('delete from course_lesson_reads where user_id=$1 and version_id=$2 and module_index=$3 and lesson_index=$4',[r.user_id,r.version_id,r.module_index,r.lesson_index]);
   const order=url.searchParams.get('order');if(order){const [key,direction]=order.split('.');rows.sort((a,b)=>(a[key]<b[key]?-1:a[key]>b[key]?1:0)*(direction==='desc'?-1:1));}
   const limit=Number(url.searchParams.get('limit'));if(limit>0)rows=rows.slice(0,limit);
  }
  await db.exec('commit');
  const one=String(req.headers.accept??'').includes('vnd.pgrst.object');
  return one?(rows.length===1?send(res,200,rows[0]):send(res,406,{code:'PGRST116',message:'No single row'})):send(res,200,rows);
 }catch(error){await db.exec('rollback');return send(res,400,{message:error.message,code:error.code??'QA_ERROR'});}
}
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:5495');
 if(immersiveQA&&url.pathname==='/__qa/simulation-outage'&&req.method==='POST'){failAttempt=url.searchParams.get('source')==='save';failHistory=url.searchParams.get('source')==='history';return send(res,200,{failAttempt,failHistory});}
 if(url.pathname==='/__qa/reads-outage'&&req.method==='POST'){failReads=url.searchParams.get('enabled')==='1';return send(res,200,{enabled:failReads});}
 if(dashboardQA&&url.pathname==='/__qa/dashboard-outage'&&req.method==='POST'){dashboardOutage=['learning_evidence_history','learning_assignments','organization_memberships'].includes(url.searchParams.get('source'))?url.searchParams.get('source'):'';return send(res,200,{enabled:Boolean(dashboardOutage)});}
 const name=url.pathname.slice('/rest/v1/'.length);
 if(dashboardQA&&dashboardOutage&&name===dashboardOutage&&req.method==='GET')return send(res,400,{message:'Synthetic dashboard source outage'});
 if(url.pathname.startsWith('/rest/v1/')&&(tables.has(name)||functions.has(name.replace(/^rpc\//,'')))){
  queue=queue.then(()=>rest(req,res,url)).catch(e=>send(res,500,{message:e.message}));return;
 }
 fixture.handle(req,res);
});
await new Promise(resolve=>server.listen(5495,'127.0.0.1',resolve));
const allowed=['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','COMSPEC','CI','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','NODE_EXTRA_CA_CERTS','SSL_CERT_FILE'];
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>allowed.includes(k.toUpperCase())));
Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5495',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',SUPABASE_SECRET_KEY:'validation-placeholder',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3295',NEXT_TELEMETRY_DISABLED:'1',GARCILOGA_BUILD_CPUS:'2',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_SANDBOX_PROJECT_REF:'local',CODEZERO_ROLE_TRAINING:'1',GARCILOGA_INTERNAL_CENTER_ENABLED:'1',GARCILOGA_COURSE_EDITOR:'1',GARCILOGA_PUBLISHED_COURSES:'1'});
if(immersiveQA)env.GARCILOGA_SITUATION_SIMULATOR='1';
const run=args=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,args,{env,stdio:'inherit'});p.on('error',reject);p.on('exit',code=>code===0?resolve():reject(Error('QA child failed: '+code)));});
try{
 if(process.env.PM2_QA_REUSE_BUILD!=='1'){await run(['scripts/localization-sections.mjs']);await run(['node_modules/next/dist/bin/next','build']);}
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3295'],{env,stdio:'inherit'});
 const stop=()=>{child.kill('SIGTERM');server.close();db.close().finally(()=>process.exit(0));};process.on('SIGTERM',stop);process.on('SIGINT',stop);
 child.on('exit',()=>{server.close();db.close();});
}catch(e){server.close();await db.close();throw e;}
