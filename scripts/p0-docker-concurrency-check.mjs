#!/usr/bin/env node
/**
 * End-to-end PostgreSQL concurrency QA on an isolated ephemeral Docker container.
 * Never publishes a port; --network none prevents DB access to remote services.
 * No psql needed on the host: each of 20 separate docker exec calls runs psql
 * inside the PostgreSQL container. No production/Stripe/Supabase credentials.
 * Usage: npm run test:p0:concurrency:docker
 */
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const nonce=randomUUID().replaceAll('-','').slice(0,16);
const name='garciloga-p0-qa-'+nonce;
const database='garciloga_p0_disposable_'+nonce;
const password=randomBytes(24).toString('hex');
const result={protocol:'garciloga-p0-docker-concurrency-v1',
 mode:'isolated-docker-no-network',status:'BLOCKED',
 parallelClients:20,accepted:0,rejectedCapacity:0,unexpected:0,
 rowsReserved:null,pastRedemptions:null,cleanup:'NOT_STARTED',
 arrivalEligible:false};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=uuid(1),learner=uuid(2),grant=uuid(70);
const run=(cmd,args,input='',timeout=60000)=>new Promise(resolveRun=>{
 let stdout='',stderr='',finished=false,expired=false;
 const child=spawn(cmd,args,{cwd:root,windowsHide:true,
  env:process.env,stdio:['pipe','pipe','pipe']});
 const deadline=setTimeout(()=>{expired=true;child.kill();},timeout);
 const done=(code,error)=>{
  if(finished)return;
  finished=true;clearTimeout(deadline);
  resolveRun({code,stdout:stdout.trim(),stderr:stderr.trim(),
   error:error??(expired?'TIMEOUT':null)});
 };
 child.stdout.on('data',chunk=>{stdout=(stdout+chunk.toString()).slice(-12000);});
 child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-12000);});
 child.on('error',error=>done(null,error.message));
 child.on('close',code=>done(code,null));
 child.stdin.on('error',()=>{});
 child.stdin.end(input);
});
const docker=(args,input='',timeout=60000)=>run('docker',args,input,timeout);
const requireOK=async(label,args,input='',timeout=60000)=>{
 const r=await docker(args,input,timeout);
 if(r.code!==0)throw Error(label+': '+(r.error??r.stderr).slice(0,400));
 return r.stdout;
};
const psql=(sql)=>docker(['exec','-i',name,'psql','-X','-w','-q','-A','-t',
 '-v','ON_ERROR_STOP=1','-U','postgres','-d',database],sql);
const query=async(sql,label)=>{
 const r=await psql(sql+'\n');
 if(r.code!==0)throw Error(label+': '+(r.error??r.stderr).slice(0,400));
 return r.stdout.trim();
};
let started=false;
try{
 // The active Docker context and transport must be local; refuse remote
 // environments even if their Docker daemon happens to be reachable.
 if(process.env.DOCKER_HOST||process.env.DOCKER_TLS_VERIFY||process.env.DOCKER_CERT_PATH)
  throw Error('BLOCKED_DOCKER_ENV_OVERRIDE');
 const endpoint=await requireOK('Inspect Docker context',
  ['context','inspect','--format','{{.Endpoints.docker.Host}}']);
 if(!/^(unix:\/\/|npipe:\/\/)/.test(endpoint))
  throw Error('BLOCKED_REMOTE_DOCKER_CONTEXT');
 const image=process.env.GARCILOGA_P0_DOCKER_IMAGE||'postgres:17-alpine';
 if(image!=='postgres:17-alpine')
  throw Error('BLOCKED_UNVERIFIED_IMAGE');
 await requireOK('Start isolated disposable PostgreSQL',[
  'run','--detach','--rm','--pull=missing',
  '--name',name,'--network','none',
  '--label','garciloga.p0.temporary='+nonce,
  '-e','POSTGRES_PASSWORD='+password,
  '-e','POSTGRES_DB='+database,image
 ],'',240000);
 started=true;
 let ready=false;
 for(let i=0;i<50;i++){
  // The image first starts a socket-only bootstrap server, then stops it.
  // Wait for the final TCP listener to avoid accepting that temporary server.
  const r=await docker(['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres','-d',database]);
  if(r.code===0){ready=true;break;}
  await new Promise(resolveDelay=>setTimeout(resolveDelay,350));
 }
 if(!ready)throw Error('DISPOSABLE_POSTGRES_NOT_READY');
 const actual=await query('select current_database();','Confirm test database');
 if(actual!==database)throw Error('DISPOSABLE_DATABASE_IDENTITY_MISMATCH');
 const prior=await query(
  "select count(*)::int from pg_roles where rolname in ('anon','authenticated','service_role');",
  'Confirm fresh database cluster');
 if(prior!=='0')throw Error('DISPOSABLE_POSTGRES_CLUSTER_NOT_FRESH');
 const files=[
  'scripts/p0-disposable-postgres-fixture.sql',
  'supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql',
  'supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql',
  'supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql'
 ];
 for(const file of files){
  const content=readFileSync(join(root,file),'utf8');
  const r=await psql(content+'\n');
  if(r.code!==0)throw Error('Load '+file+': '+(r.error??r.stderr).slice(0,400));
 }
 await query("set role service_role; select public.p0_discount_grant_create("+
  "'"+owner+"','"+grant+"','user','"+learner+"',null,'starter',20,'test_coupon_20',"+
  "clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',1);",
  'Create one-capacity grant');
 // Every Docker exec launches an independent PostgreSQL backend. Promise.all
 // intentionally races twenty requests against the same FOR UPDATE row lock.
 const attempts=Array.from({length:20},(_,i)=>psql(
  "set role service_role; select public.p0_discount_reserve_checkout("+
  "'"+learner+"','"+grant+"','"+uuid(100+i)+"','starter');\n"));
 const done=await Promise.all(attempts);
 result.accepted=done.filter(x=>x.code===0).length;
 result.rejectedCapacity=done.filter(x=>x.code!==0&&
  x.stderr.includes('DISCOUNT_CAPACITY_EXHAUSTED')).length;
 result.unexpected=20-result.accepted-result.rejectedCapacity;
 result.rowsReserved=Number(await query(
  "select count(*)::int from public.p0_discount_checkout_reservations "+
  "where grant_id='"+grant+"' and status='reserved' and expires_at>clock_timestamp();",
  'Count live reservations'));
 result.pastRedemptions=Number(await query(
  "select redemptions::int from public.p0_discount_grants where id='"+grant+"';",
  'Assert no captures'));
 if(result.accepted!==1||result.rejectedCapacity!==19||result.unexpected!==0||
    result.rowsReserved!==1||result.pastRedemptions!==0)
  throw Error('CONCURRENCY_INVARIANT_FAILED');
 result.status='PASS';
}catch(error){
 result.reason=error instanceof Error?error.message:'DOCKER_CONCURRENCY_FAILED';
 result.status=result.reason.startsWith('BLOCKED_')||
  /ENOENT|not found|Cannot connect to the Docker daemon|image pull/i.test(result.reason)
   ?'BLOCKED':'FAIL';
}finally{
 if(started){
  try{
   const label=await requireOK('Verify owned Docker container',
    ['inspect','--format','{{index .Config.Labels "garciloga.p0.temporary"}}',name]);
   if(label!==nonce)throw Error('DOCKER_OWNERSHIP_MISMATCH');
   await requireOK('Stop and remove disposable container',['stop','--time','2',name]);
   result.cleanup='REMOVED';
  }catch(error){
   result.cleanup='FAILED';
   result.cleanupError=error instanceof Error?error.message:'CLEANUP_FAILED';
   result.status='FAIL';
  }
 }
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 process.exitCode=result.status==='PASS'?0:result.status==='BLOCKED'?2:1;
}
