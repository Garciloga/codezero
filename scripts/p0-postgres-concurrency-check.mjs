#!/usr/bin/env node
/**
 * REAL PostgreSQL concurrency QA, not PGlite's single connection.
 * Opt-in, fresh localhost-only disposable database; NEVER uses Supabase.
 * Requires psql on PATH and a local database named garciloga_p0_disposable_*.
 * Usage:
 *   GARCILOGA_P0_DISPOSABLE_CONFIRM=1 \
 *   GARCILOGA_P0_LOCAL_PG_URL='postgresql://postgres:pass@127.0.0.1:5432/garciloga_p0_disposable_concurrency' \
 *   node scripts/p0-postgres-concurrency-check.mjs
 * Never deletes databases, charges cards or promotes a release.
 */
import {spawn,spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {disposablePostgresTarget} from '../lib/p0/disposable-postgres-target.mjs';

const root=resolve(import.meta.dirname,'..');
const result={suite:'garciloga-p0-real-postgresql-concurrency-v1',status:'BLOCKED',
 sha:null,environment:'localhost-disposable-only',parallelClients:20,
 accepted:0,rejectedCapacity:0,unexpected:0,arrivalEligible:false};
const rev=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
if(rev.status===0)result.sha=rev.stdout.trim();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),learner=id(2),grant=id(70);
let target;
try{target=disposablePostgresTarget(process.env.GARCILOGA_P0_LOCAL_PG_URL,
 process.env.GARCILOGA_P0_DISPOSABLE_CONFIRM);}
catch(e){
 result.reason=e instanceof Error?e.message:'INVALID_DISPOSABLE_TARGET';
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 process.exitCode=2;
}
if(target){
 // No PGHOST, PGDATABASE, PGSERVICE, production tokens, or inherited credentials.
 const env={
  PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??'',
  PGPASSWORD:target.password,PGCONNECT_TIMEOUT:'3',PGSSLMODE:'disable',
  PGOPTIONS:'-c statement_timeout=20000 -c lock_timeout=15000',
  PGAPPNAME:'garciloga_p0_disposable_concurrency'
 };
 const base=['-X','-w','-q','-A','-t','-v','ON_ERROR_STOP=1',
  '-h',target.host,'-p',target.port,'-U',target.username,'-d',target.database];
 const run=(command)=>new Promise(resolveRun=>{
  const args=[...base,...command];
  let stdout='',stderr='',finished=false;
  const child=spawn('psql',args,{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',chunk=>{stdout=(stdout+chunk.toString()).slice(-8192);});
  child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-8192);});
  child.on('error',error=>{
   if(!finished){finished=true;resolveRun({status:null,error:error.message,stdout,stderr});}
  });
  child.on('close',(code,signal)=>{
   if(!finished){finished=true;resolveRun({status:code,signal,stdout:stdout.trim(),stderr:stderr.trim()});}
  });
 });
 const requireSuccess=async (label,command)=>{
  const r=await run(command);
  if(r.status!==0)throw Error(label+': '+(r.error??r.stderr).slice(0,400));
  return r.stdout;
 };
 try{
  const connected=await requireSuccess('Connection to disposable PostgreSQL',
   ['-c','select current_database()']);
  if(connected!==target.database)throw Error('DISPOSABLE_DATABASE_IDENTITY_MISMATCH');
  const empty=await requireSuccess('Exclusive empty DB preflight',
   ['-c',"select to_regclass('public.profiles') is null and to_regclass('public.p0_discount_grants') is null"]);
  if(empty!=='t')throw Error('DISPOSABLE_DATABASE_NOT_EMPTY');
  const nonSystem=await requireSuccess('No existing user tables',['-c',
   "select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace "+
   "where c.relkind in ('r','p','m','v') and n.nspname not in ('pg_catalog','information_schema') "+
   "and n.nspname not like 'pg_toast%'"]);
  if(Number(nonSystem)!==0)throw Error('DISPOSABLE_DATABASE_NOT_EMPTY');
  const sharedRoles=await requireSuccess('No preexisting shared cluster roles',['-c',
   "select count(*)::int from pg_roles where rolname in ('anon','authenticated','service_role')"]);
  if(Number(sharedRoles)!==0)throw Error('DISPOSABLE_POSTGRES_CLUSTER_NOT_FRESH');
  const superuser=await requireSuccess('Dedicated container superuser',['-c',
   "select current_setting('is_superuser')"]);
  if(superuser!=='on')throw Error('DISPOSABLE_POSTGRES_SUPERUSER_REQUIRED');
  for(const file of [
   'scripts/p0-disposable-postgres-fixture.sql',
   'supabase/local_qa_drafts/p0_commercial_tickets.DRAFT.sql',
   'supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql',
   'supabase/local_qa_drafts/p0_position_assignment_guard.DRAFT.sql'
  ])await requireSuccess('Load synthetic fixture '+file,
   [file==='scripts/p0-disposable-postgres-fixture.sql'?'-1':'-X','-f',join(root,file)]);
  await requireSuccess('Create one-slot owner grant',['-c',
   "set role service_role; select public.p0_discount_grant_create("+
   "'"+owner+"','"+grant+"','user','"+learner+"',null,'starter',20,'test_coupon_20',"+
   "clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',1)"]);
  // spawn all 20 independent psql clients without awaiting them one by one.
  const attempts=Array.from({length:20},(_,i)=>run(['-c',
   "set role service_role; select public.p0_discount_reserve_checkout("+
   "'"+learner+"','"+grant+"','"+id(100+i)+"','starter')"]));
  const done=await Promise.all(attempts);
  result.accepted=done.filter(r=>r.status===0).length;
  result.rejectedCapacity=done.filter(r=>r.status!==0&&
    r.stderr.includes('DISCOUNT_CAPACITY_EXHAUSTED')).length;
  result.unexpected=done.length-result.accepted-result.rejectedCapacity;
  const rows=await requireSuccess('Read reservation invariant',['-c',
   "select count(*)::int from public.p0_discount_checkout_reservations "+
   "where grant_id='"+grant+"' and status='reserved' and expires_at>clock_timestamp()"]);
  result.rowsReserved=Number(rows);
  const counts=await requireSuccess('Read grant redemption invariant',['-c',
   "select redemptions::int from public.p0_discount_grants where id='"+grant+"'"]);
  result.pastRedemptions=Number(counts);
  if(result.accepted!==1||result.rejectedCapacity!==19||result.unexpected!==0||
     result.rowsReserved!==1||result.pastRedemptions!==0)
   throw Error('CONCURRENCY_INVARIANT_FAILED');
  result.status='PASS';
  result.note='Exactly one of twenty independent psql sessions reserved capacity; no captures or remote writes. Not release certification.';
 }catch(e){
  result.status=String(e).includes('psql')&&String(e).includes('ENOENT')?'BLOCKED':'FAIL';
  result.reason=e instanceof Error?e.message:'POSTGRES_CONCURRENCY_ERROR';
 }
 process.stdout.write(JSON.stringify(result,null,2)+'\n');
 process.exitCode=result.status==='PASS'?0:result.status==='BLOCKED'?2:1;
}
