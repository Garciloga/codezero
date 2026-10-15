// Real Next page/handlers; local synthetic Auth/REST only. Does not certify cloud RLS.
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=id(100),app='http://127.0.0.1:3277',db='http://127.0.0.1:5477';
const users=[1,2,3,4].map(n=>({id:id(n),email:`synthetic${n}@codezero.example.test`,aud:'authenticated',role:'authenticated',user_metadata:{locale:'es'},app_metadata:{provider:'email'}}));
const sessions=users.map(user=>{const payload={sub:user.id,aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600};return {user,access_token:[{alg:'HS256'},payload].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.synthetic-signature',refresh_token:'synthetic',expires_at:payload.exp,expires_in:3600,token_type:'bearer'};});
const members=[1,2,3].map(n=>({organization_id:org,user_id:id(n),display_name:n===1?'Manager ficticio':`Persona ${n}`,role:n===1?'manager':'learner',active:true,reports_to:n===1?null:id(1),learning_position_key:'customer_success'}));
const evidence=(n,k,changes={})=>({id:id(1000+n*10+k),organization_id:org,user_id:id(n),activity_key:`task-${n}-${k}`,independent_key:`task-${n}-${k}`,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-09-05T12:00:00Z',critical_errors:[],...changes});
const tables={profiles:users.map(u=>({...u,status:'active',role:'student'})),organizations:[{id:org,name:'Equipo sintético',active:true}],organization_memberships:members,learning_job_profiles:DEFAULT_JOB_PROFILES,learning_evidence_history:[...[1,2,3].map(k=>evidence(2,k)),...[1,2,3].map(k=>evidence(3,k,{competency_scores:{communication:1},assistance:'recognition',observed_at:'2026-10-05'})),evidence(2,4,{activity_key:'reviewed-task',critical_errors:['invalid_closure'],observed_at:'2026-10-05'})],learning_assignments:[{organization_id:org,user_id:id(2),activity_id:7,activity_key:'route_unit:7',due_at:'2026-10-01'}],learning_evidence:[{organization_id:org,user_id:id(2),activity_key:'route_unit:7',completed:true,score:100,observed_at:'2026-10-06'}],learning_activity_catalog:[{id:7,content_key:'reviewed-task'}]};
let failHistory=false; const requests=[];
const database=http.createServer(async(req,res)=>{
 const u=new URL(req.url,db);requests.push(u.pathname);res.setHeader('Content-Type','application/json');
 const actor=sessions.find(s=>req.headers.authorization===`Bearer ${s.access_token}`)?.user;
 if(u.pathname==='/auth/v1/user'){res.writeHead(actor?200:401);return res.end(JSON.stringify(actor??{message:'Invalid fixture token'}));}
 if(!u.pathname.startsWith('/rest/v1/')){res.writeHead(404);return res.end('{}');}
 const table=u.pathname.split('/').pop();
 if(u.pathname.includes('/rpc/')){
  if(table==='workspace_directory')return res.end(JSON.stringify(members));
  if(table==='workspace_current_levels')return res.end('[]');
  if(table==='consume_api_rate_limit')return res.end(JSON.stringify({allowed:true,count:1,retry_after_seconds:0}));
  if(table==='log_monthly_report_download')return res.end('null');
  res.writeHead(400);return res.end('{}');
 }
 if(failHistory&&table==='learning_evidence_history'){res.writeHead(503);return res.end(JSON.stringify({message:'synthetic unavailable'}));}
 let rows=[...(tables[table]??[])];
 for(const [key,value]of u.searchParams){if(value.startsWith('eq.'))rows=rows.filter(r=>String(r[key])===value.slice(3));if(value.startsWith('in.'))rows=rows.filter(r=>value.slice(4,-1).split(',').includes(String(r[key])));}
 rows=rows.slice(Number(u.searchParams.get('offset')??0),Number(u.searchParams.get('offset')??0)+Number(u.searchParams.get('limit')??1000));
 return res.end(JSON.stringify(req.headers.accept?.includes('vnd.pgrst.object')?rows[0]??null:rows));
});
const env={...process.env,NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_URL:db,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-placeholder',SUPABASE_SECRET_KEY:'synthetic-placeholder',NEXT_PUBLIC_APP_URL:app,CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ROLE_TRAINING:'1',CODEZERO_SANDBOX_PROJECT_REF:'local'};
let server,browser,logs='';
const cookie=n=>'sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(sessions[n-1])).toString('base64url');
const get=(n,path)=>fetch(app+path,{headers:n?{cookie:cookie(n)}:{},redirect:'manual'});
const path=`/teams/${org}/monthly?month=2026-10`,api=`/api/teams/${org}/monthly?month=2026-10`;
try {
 await new Promise(resolve=>database.listen(5477,'127.0.0.1',resolve));
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3277'],{env,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',x=>logs+=x);server.stderr.on('data',x=>logs+=x);
 for(let n=0;n<120;n++){try{await fetch(app+'/login');break;}catch{}if(n===119)throw Error('Next startup timeout');await pause(250);}
 const page=await get(1,path);assert.equal(page.status,200);const html=await page.text();
 assert.match(html,/Personas comparables/);assert.match(html,/Solo se comparan personas/);assert.match(html,/vencidas/);
 const csv=await get(1,api+'&format=csv');assert.equal(csv.status,200);const text=await csv.text();
 assert.match(text,/"Persona 2","Comunicación con el cliente","3","0","0","1"/);
 assert.match(text,/"Persona 3","Comunicación con el cliente","1","","0","0"/);
 assert.doesNotMatch(text,/Manager ficticio/);assert.match(csv.headers.get('cache-control'),/no-store/);
 const pdf=await get(1,api+'&format=pdf');assert.equal(pdf.status,200);assert.match(Buffer.from(await pdf.arrayBuffer()).toString('latin1'),/Personas comparables/);
 assert.equal((await get(2,api+'&format=csv')).status,403);assert.equal((await get(4,api+'&format=csv')).status,403);assert.equal((await get(null,api+'&format=csv')).status,403);
 assert.equal((await get(1,api+'&format=xml')).status,400);
 failHistory=true;assert.equal((await get(1,api+'&format=csv')).status,503);failHistory=false;
 assert.ok(requests.includes('/rest/v1/learning_evidence_history'));
 console.log('PASS HTTP: real monthly page, reviewed CSV/PDF, role/anonymous/outsider denial, invalid format, fail-closed dependency . Synthetic data only.');
 if(process.argv.includes('--browser')){
  const {chromium}=await import(process.env.CODEZERO_PLAYWRIGHT_MODULE??'../sandbox-runtime/node_modules/playwright/index.mjs');
  browser=await chromium.launch({headless:true});
  for(const width of [320,360,390,412,768,1280]){
   const context=await browser.newContext({viewport:{width,height:900}});await context.addCookies([{name:'sb-127-auth-token',value:cookie(1).split('=')[1],url:app}]);
   const p=await context.newPage();await p.goto(app+path);await p.getByRole('heading',{name:'Reporte mensual',exact:true}).waitFor();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`page overflow at ${width}`);
   for(const link of await p.getByRole('link',{name:/Descargar reporte/}).all()){const box=await link.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width);}
   await p.getByRole('region',{name:'Competencias con revisión humana'}).focus();
   assert.equal(await p.getByRole('columnheader',{name:'Personas comparables'}).count(),1);await context.close();
  }
  console.log('PASS browser: 6 responsive widths, export touch targets, keyboard table region.');
 }
} catch(error){console.error(logs.slice(-4000));throw error;}
finally {await browser?.close();if(server){server.kill();await new Promise(resolve=>server.once('exit',resolve));}await new Promise(resolve=>database.close(resolve));}
