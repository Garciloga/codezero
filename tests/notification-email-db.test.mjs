import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

/** Disposable PostgreSQL in process. No hosted DB, network or credentials. */
const draft=readFileSync(new URL('../supabase/migrations/20261021090000_notification_email_outbox.sql',import.meta.url),'utf8');
const user='123e4567-e89b-42d3-a456-426614174000';
const org='a93e4567-e89b-42d3-a456-426614174001';
const ids=Array.from({length:12},(_,i)=>'87654321-1234-4321-aaaa-'+String(i+1).padStart(12,'0'));
async function setup(){
 const db=new PGlite();
 await db.exec('create role anon;create role authenticated;create role service_role bypassrls;'
  +'grant usage on schema public to anon,authenticated,service_role;'
  +'create schema auth;grant usage on schema auth to authenticated,service_role;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting(\'request.jwt.claim.sub\',true),\'\')::uuid $$;'
  +'create table public.profiles(id uuid primary key,status text);'
  +'create table public.organizations(id uuid primary key,active boolean);'
  +'create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,role text);'
  +'grant select,update on public.profiles,public.organizations,public.organization_memberships to service_role;');
 await db.query('insert into public.profiles(id,status) values($1,$2)',[user,'active']);
 await db.query('insert into public.organizations(id,active) values($1,true)',[org]);
 await db.exec(draft);
 await db.query("insert into public.notification_email_preferences(user_id,opted_in,enabled_types) values($1,true,array['ticket']::text[])",[user]);
 await db.query('insert into public.organization_memberships(organization_id,user_id,active,role) values($1,$2,true,$3)',[org,user,'learner']);
 return db;
}
test('SQL draft applies; per-user atomic reservations stop at 10',async()=>{
 const db=await setup();
 try{
  for(let i=0;i<ids.length;i++)await db.query(
   "insert into public.notification_email_outbox(id,user_id,organization_id,event_key,category,status,attempts,locked_at) values ($1,$2,$3,$4,'ticket','sending',1,now())",
   [ids[i],user,org,'test-queue:'+i]);
  await db.exec('set role service_role');
  const verdicts=[];
  for(const id of ids){
   const {rows}=await db.query('select public.reserve_notification_email_quota($1::uuid,1) as reserved',[id]);
   verdicts.push(rows[0].reserved);
  }
  assert.equal(verdicts.filter(x=>x==='reserved').length,10);
  assert.deepEqual(verdicts.slice(10),['quota_exhausted','quota_exhausted']);
  const replay=await db.query('select public.reserve_notification_email_quota($1::uuid,1) as reserved',[ids[0]]);
  assert.equal(replay.rows[0].reserved,'reserved','repeated reservation may not use more quota');
  const tally=await db.query('select reserved_count from public.notification_email_daily_quota where user_id=$1',[user]);
  assert.equal(tally.rows[0].reserved_count,10);
  const stale=await db.query('select public.reserve_notification_email_quota($1::uuid,2) as reserved',[ids[0]]);
  // A different attempt number than the live claim is a stale claim, not an eligibility change.
  assert.equal(stale.rows[0].reserved,'stale_claim');
 }finally{await db.close();}
});
test('receipt dedupe, state precedence and bounce suppression',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,provider_id) values($1,$2,'receipt:1','ticket','accepted',1,'provider-123')",
   [ids[0],user]);
  await db.exec('set role service_role');
  const call=async(event,status,provider='provider-123')=>
   (await db.query('select public.record_notification_email_receipt($1,$2,$3) as recorded',
    [event,provider,status])).rows[0].recorded;
  assert.equal(await call('qa-event-101','delivered'),true);
  assert.equal(await call('qa-event-101','delivered'),false);
  assert.equal(await call('qa-event-102','bounced'),true);
  assert.equal(await call('qa-event-103','delivered'),false);
  assert.equal(await call('qa-event-104','complained'),true);
  const state=await db.query('select status from public.notification_email_outbox where id=$1',[ids[0]]);
  assert.equal(state.rows[0].status,'complained');
  const suppression=await db.query('select reason from public.notification_email_suppressions where user_id=$1',[user]);
  assert.equal(suppression.rows[0].reason,'complained');
  const history=await db.query('select status from public.notification_email_events where job_id=$1 order by id',[ids[0]]);
  assert.deepEqual(history.rows.map(r=>r.status),['delivered','bounced','complained']);
 }finally{await db.close();}
});
test('claim respects scheduled work; finalized attempt cannot replay',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts) values($1,$2,'claim:1','ticket','pending',0)",
   [ids[0],user]);
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,scheduled_for,next_attempt_at) values($1,$2,'claim:2','ticket','pending',0,now()+interval '2 days',now()+interval '2 days')",
   [ids[1],user]);
  await db.exec('set role service_role');
  const claimed=await db.query('select id,attempts,status from public.claim_notification_email_batch(10)');
  assert.deepEqual(claimed.rows.map(r=>r.id),[ids[0]]);
  assert.equal(claimed.rows[0].attempts,1);
  assert.equal((await db.query('select id from public.claim_notification_email_batch(10)')).rows.length,0);
  const changed=await db.query("select public.finish_notification_email_attempt($1::uuid,1,'simulated',null,null,null) as changed",[ids[0]]);
  assert.equal(changed.rows[0].changed,true);
  const replay=await db.query("select public.finish_notification_email_attempt($1::uuid,1,'simulated',null,null,null) as changed",[ids[0]]);
  assert.equal(replay.rows[0].changed,false);
  const events=await db.query('select status from public.notification_email_events where job_id=$1 order by id',[ids[0]]);
  assert.deepEqual(events.rows.map(r=>r.status),['sending','simulated']);
 }finally{await db.close();}
});

test('authenticated role has no access to backend delivery tables or RPCs',async()=>{
 const db=await setup();
 try{
  // Verify we reached table-level ACLs, not an earlier schema-usage denial.
  const privileges=await db.query(`
   select
    has_schema_privilege('authenticated','public','USAGE') as schema_access,
    has_table_privilege('authenticated','public.notification_email_preferences','SELECT') as own_pref_read,
    has_table_privilege('authenticated','public.notification_email_outbox','SELECT') as outbox_read,
    has_table_privilege('authenticated','public.notification_email_receipts','SELECT') as receipt_read,
    has_function_privilege('authenticated','public.reserve_notification_email_quota(uuid,integer)','EXECUTE') as quota_execute,
    has_function_privilege('authenticated','public.cancel_notification_email_job(uuid,uuid)','EXECUTE') as cancel_execute,
    has_function_privilege('authenticated','public.begin_notification_email_provider_call(uuid,integer)','EXECUTE') as begin_execute,
    has_function_privilege('anon','public.claim_notification_email_batch(integer)','EXECUTE') as anon_claim
  `);
  assert.deepEqual(privileges.rows[0],{
   schema_access:true,own_pref_read:true,outbox_read:false,receipt_read:false,
   quota_execute:false,cancel_execute:false,begin_execute:false,anon_claim:false
  });
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select id from public.notification_email_outbox'),/permission denied/i);
  await assert.rejects(db.query('select event_id from public.notification_email_receipts'),/permission denied/i);
  await assert.rejects(db.query('select public.reserve_notification_email_quota($1::uuid,1)',[ids[0]]),/permission denied/i);
  const prefs=await db.query('select user_id from public.notification_email_preferences');
  assert.equal(prefs.rows.length,0);
 }finally{await db.close();}
});
test('an expired fifth-attempt lease is marked dead rather than reclaimed',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'lease-expired:1','ticket','sending',5,now()-interval '16 minutes')",
   [ids[0],user]);
  await db.exec('set role service_role');
  const batch=await db.query('select id from public.claim_notification_email_batch(10)');
  assert.equal(batch.rows.length,0);
  const state=await db.query('select status,last_error_code from public.notification_email_outbox where id=$1',[ids[0]]);
  assert.deepEqual(state.rows[0],{status:'dead',last_error_code:'LEASE_EXPIRED'});
  const events=await db.query('select status,error_code from public.notification_email_events where job_id=$1',[ids[0]]);
  assert.deepEqual(events.rows,[{status:'dead',error_code:'LEASE_EXPIRED'}]);
 }finally{await db.close();}
});

test('atomic quota requires opt-in, organization membership and no suppression',async()=>{
 const db=await setup();
 try{
  const job=ids[0];
  await db.query("insert into public.notification_email_outbox(id,user_id,organization_id,event_key,category,status,attempts,locked_at) values($1,$2,$3,'eligibility:1','ticket','sending',1,now())",[job,user,org]);
  await db.exec('set role service_role');
  const reserve=async()=> (await db.query('select public.reserve_notification_email_quota($1::uuid,1) as ok',[job])).rows[0].ok;
  await db.query('update public.notification_email_preferences set opted_in=false where user_id=$1',[user]);
  assert.equal(await reserve(),'ineligible');
  await db.query('update public.notification_email_preferences set opted_in=true where user_id=$1',[user]);
  await db.query('update public.organization_memberships set active=false where organization_id=$1 and user_id=$2',[org,user]);
  assert.equal(await reserve(),'ineligible');
  await db.query('update public.organization_memberships set active=true where organization_id=$1 and user_id=$2',[org,user]);
  await db.query("insert into public.notification_email_suppressions(user_id,reason) values($1,'bounced')",[user]);
  assert.equal(await reserve(),'ineligible');
  await db.query('delete from public.notification_email_suppressions where user_id=$1',[user]);
  await db.query("update public.profiles set status='inactive' where id=$1",[user]);
  assert.equal(await reserve(),'ineligible');
  await db.query("update public.profiles set status='active' where id=$1",[user]);
  await db.query('update public.organizations set active=false where id=$1',[org]);
  assert.equal(await reserve(),'ineligible');
  await db.query('update public.organizations set active=true where id=$1',[org]);
  await db.query("update public.notification_email_preferences set enabled_types=array['review']::text[] where user_id=$1",[user]);
  assert.equal(await reserve(),'ineligible');
  await db.query("update public.notification_email_preferences set enabled_types=array['ticket']::text[] where user_id=$1",[user]);
  assert.equal(await reserve(),'reserved');
  assert.equal(await reserve(),'reserved');
  const tally=await db.query('select reserved_count from public.notification_email_daily_quota where user_id=$1',[user]);
  assert.equal(tally.rows[0].reserved_count,1);
 }finally{await db.close();}
});

test('scheduled email can be cancelled only by owner before first claim',async()=>{
 const db=await setup();
 try{
  const future=ids[0],sending=ids[1],otherUser='00000000-0000-4000-8000-000000000000';
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,scheduled_for,next_attempt_at) values($1,$2,'scheduled:cancel','ticket','pending',0,now()+interval '1 day',now()+interval '1 day')",
   [future,user]);
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'scheduled:claimed','ticket','sending',1,now())",
   [sending,user]);
  await db.exec('set role service_role');
  const cancel=async(uid,jid)=>(await db.query('select public.cancel_notification_email_job($1::uuid,$2::uuid) as ok',[uid,jid])).rows[0].ok;
  assert.equal(await cancel(otherUser,future),false,'wrong owner');
  assert.equal(await cancel(user,sending),false,'already claimed');
  assert.equal(await cancel(user,future),true,'valid cancellation');
  assert.equal(await cancel(user,future),false,'idempotent final state');
  const state=await db.query('select status from public.notification_email_outbox where id=$1',[future]);
  assert.equal(state.rows[0].status,'cancelled');
  const hist=await db.query('select attempt_no,status from public.notification_email_events where job_id=$1',[future]);
  assert.deepEqual(hist.rows,[{attempt_no:0,status:'cancelled'}]);
  assert.equal((await db.query('select id from public.claim_notification_email_batch(10)')).rows.length,0);
 }finally{await db.close();}
});

test('deduplication distinguishes tenant IDs and treats a missing tenant consistently',async()=>{
 const db=await setup();
 try{
  const secondOrg='a93e4567-e89b-42d3-a456-426614174002';
  await db.query('insert into public.organizations(id,active) values($1,true)',[secondOrg]);
  const insert=(id,tenant,key)=>db.query(
   "insert into public.notification_email_outbox(id,user_id,organization_id,event_key,category) values($1,$2,$3,$4,'ticket')",
   [id,user,tenant,key]
  );
  await insert(ids[0],org,'same-event:1');
  await insert(ids[1],secondOrg,'same-event:1');
  await insert(ids[2],null,'same-event:1');
  await assert.rejects(insert(ids[3],org,'same-event:1'),/duplicate key/i);
  await assert.rejects(insert(ids[4],null,'same-event:1'),/duplicate key/i);
  await insert(ids[5],org,'different-event:1');
  const {rows}=await db.query(
   "select organization_id,event_key from public.notification_email_outbox where user_id=$1 order by event_key,id",
   [user]
  );
  assert.equal(rows.length,4);
  assert.equal(rows.filter(r=>r.event_key==='same-event:1').length,3);
 }finally{await db.close();}
});

test('lease expiration prevents quota reservation and cannot be used to send',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,organization_id,event_key,category,status,attempts,locked_at) values($1,$2,$3,'expired-lease:1','ticket','sending',1,now()-interval '16 minutes')",
   [id,user,org]
  );
  await db.exec('set role service_role');
  const reserve=async(attempt=1)=>(await db.query(
   'select public.reserve_notification_email_quota($1::uuid,$2::integer) as status',[id,attempt]
  )).rows[0].status;
  assert.equal(await reserve(),'stale_claim','expired reservation is refused');
  assert.equal(await reserve(2),'stale_claim','different attempt is refused');
  let counts=await db.query('select count(*)::integer as n from public.notification_email_quota_reservations');
  assert.equal(counts.rows[0].n,0,'no quota reservation may occur');
  await db.query('update public.notification_email_outbox set locked_at=now() where id=$1',[id]);
  assert.equal(await reserve(),'reserved','the same still-owned lease can be validated when renewed');
  counts=await db.query('select reserved_count from public.notification_email_daily_quota where user_id=$1',[user]);
  assert.equal(counts.rows[0].reserved_count,1);
 }finally{await db.close();}
});

test('expired or reclaimed worker can never finalize or overwrite the next attempt',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'finalize:expired','ticket','sending',1,now()-interval '16 minutes')",
   [id,user]);
  await db.exec('set role service_role');
  const finish=async(attempt,status='simulated')=>(await db.query(
   "select public.finish_notification_email_attempt($1::uuid,$2::integer,$3::text,null,null,null) as ok",
   [id,attempt,status])).rows[0].ok;
  assert.equal(await finish(1),false,'expired worker must not finalize');
  const unchanged=await db.query('select status,attempts from public.notification_email_outbox where id=$1',[id]);
  assert.deepEqual(unchanged.rows[0],{status:'sending',attempts:1});
  const claimed=await db.query('select id,attempts from public.claim_notification_email_batch(1)');
  assert.equal(claimed.rows.length,1,'recovery claims the expired job');
  assert.equal(claimed.rows[0].id,id);
  assert.equal(claimed.rows[0].attempts,2);
  assert.equal(await finish(1),false,'old worker cannot overwrite a reclaimed job');
  assert.equal(await finish(2),true,'current worker finishes its valid lease');
  assert.equal(await finish(2),false,'duplicate finish cannot change terminal state');
  const status=await db.query('select status,attempts from public.notification_email_outbox where id=$1',[id]);
  assert.deepEqual(status.rows[0],{status:'simulated',attempts:2});
  const events=await db.query('select attempt_no,status from public.notification_email_events where job_id=$1 order by id',[id]);
  assert.deepEqual(events.rows,[{attempt_no:2,status:'sending'},{attempt_no:2,status:'simulated'}]);
 }finally{await db.close();}
});

test('provider receipt IDs must match adapter contract at both table and finalize RPC',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'provider-id:1','ticket','sending',1,now())",
   [id,user]
  );
  await assert.rejects(
   db.query("update public.notification_email_outbox set provider_id='bad' where id=$1",[id]),
   /check constraint|violates check/i
  );
  await db.exec('set role service_role');
  const finish=async(provider)=>(await db.query(
   "select public.finish_notification_email_attempt($1::uuid,1,'accepted',null,$2,null) as ok",
   [id,provider]
  )).rows[0].ok;
  await assert.rejects(finish('bad'),/INVALID_NOTIFICATION_TRANSITION/);
  await assert.rejects(finish('wrong id with spaces'),/INVALID_NOTIFICATION_TRANSITION/);
  assert.equal(await finish('provider-valid-123'),false,'acceptance without a provider-call marker is forbidden');
  const quota=await db.query('select public.reserve_notification_email_quota($1::uuid,1) as verdict',[id]);
  assert.equal(quota.rows[0].verdict,'reserved');
  const begun=await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as verdict',[id]);
  assert.equal(begun.rows[0].verdict,'started');
  assert.equal(await finish('provider-valid-123'),true);
  const stored=await db.query('select status,provider_id from public.notification_email_outbox where id=$1',[id]);
  assert.deepEqual(stored.rows[0],{status:'accepted',provider_id:'provider-valid-123'});
 }finally{await db.close();}
});

test('service role alone can execute private delivery operations and see the audit tables',async()=>{
 const db=await setup();
 try{
  const {rows}=await db.query(`
   select
    has_function_privilege('service_role','public.reserve_notification_email_quota(uuid,integer)','EXECUTE') as quota,
    has_function_privilege('service_role','public.cancel_notification_email_job(uuid,uuid)','EXECUTE') as cancel,
    has_function_privilege('service_role','public.begin_notification_email_provider_call(uuid,integer)','EXECUTE') as begin_send,
    has_function_privilege('service_role','public.record_notification_email_receipt(text,text,text)','EXECUTE') as receipts,
    has_function_privilege('service_role','public.finish_notification_email_attempt(uuid,integer,text,text,text,timestamptz)','EXECUTE') as finish,
    has_table_privilege('service_role','public.notification_email_outbox','SELECT') as outbox,
    has_table_privilege('service_role','public.notification_email_events','SELECT') as events
  `);
  assert.deepEqual(rows[0],{quota:true,cancel:true,begin_send:true,receipts:true,finish:true,outbox:true,events:true});
 }finally{await db.close();}
});

test('authenticated RLS exposes only own preferences and forbids direct writes',async()=>{
 const db=await setup();
 try{
  const anotherUser='00000000-0000-4000-8000-000000000001';
  await db.query('insert into public.profiles(id,status) values($1,$2)',[anotherUser,'active']);
  await db.query("insert into public.notification_email_preferences(user_id,opted_in,enabled_types) values($1,false,array['ticket']::text[])",[anotherUser]);
  await db.exec('set role authenticated');
  const identity=async(id)=>db.query("select set_config('request.jwt.claim.sub',$1,false) as claim",[id]);
  await identity(user);
  let visible=await db.query('select user_id,opted_in from public.notification_email_preferences');
  assert.deepEqual(visible.rows,[{user_id:user,opted_in:true}],'RLS must hide other users');
  await identity(anotherUser);
  visible=await db.query('select user_id,opted_in from public.notification_email_preferences');
  assert.deepEqual(visible.rows,[{user_id:anotherUser,opted_in:false}],'same SQL role, different verified identity');
  await assert.rejects(
   db.query('update public.notification_email_preferences set opted_in=true where user_id=$1',[anotherUser]),
   /permission denied/i,'preference mutation must use protected backend'
  );
  await assert.rejects(
   db.query('delete from public.notification_email_preferences where user_id=$1',[anotherUser]),
   /permission denied/i,'direct deletion must not bypass the API'
  );
  await identity('');
  visible=await db.query('select user_id from public.notification_email_preferences');
  assert.deepEqual(visible.rows,[],'missing JWT subject must see no preferences');
 }finally{await db.close();}
});

test('anonymous role cannot read private mail preferences even with public schema access',async()=>{
 const db=await setup();
 try{
  const available=await db.query("select has_schema_privilege('anon','public','USAGE') as usage");
  assert.equal(available.rows[0].usage,true);
  await db.exec('set role anon');
  await assert.rejects(db.query('select user_id from public.notification_email_preferences'),/permission denied/i);
  await assert.rejects(db.query('select id from public.notification_email_outbox'),/permission denied/i);
  await assert.rejects(db.query('select public.cancel_notification_email_job($1::uuid,$2::uuid)',[user,ids[0]]),/permission denied/i);
 }finally{await db.close();}
});

test('external provider attempt is fenced once and expired uncertain send is never replayed',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'provider-crash:1','ticket','sending',1,now())",
   [ids[0],user]);
  await db.exec('set role service_role');
  assert.equal((await db.query('select public.reserve_notification_email_quota($1::uuid,1) as reserved',[ids[0]])).rows[0].reserved,'reserved');
  const begin=async(id=ids[0],attempt=1)=>(await db.query(
   'select public.begin_notification_email_provider_call($1::uuid,$2::integer) as started',[id,attempt]
  )).rows[0].started;
  assert.equal(await begin(),'started','one provider call may start');
  assert.equal(await begin(),'stale_claim','repeated begin cannot make a second call');
  assert.equal(await begin(ids[0],2),'stale_claim','stale attempt cannot start');
  await db.query("update public.notification_email_outbox set locked_at=now()-interval '16 minutes' where id=$1",[ids[0]]);
  assert.equal(await begin(),'stale_claim','expired sender cannot restart');
  const claimed=await db.query('select id from public.claim_notification_email_batch(10)');
  assert.equal(claimed.rows.length,0,'unknown external outcome must not be reclaimed');
  const row=await db.query('select status,attempts,last_error_code from public.notification_email_outbox where id=$1',[ids[0]]);
  assert.deepEqual(row.rows[0],{status:'dead',attempts:1,last_error_code:'SEND_OUTCOME_UNKNOWN'});
  const events=await db.query('select status,error_code from public.notification_email_events where job_id=$1',[ids[0]]);
  assert.deepEqual(events.rows,[{status:'dead',error_code:'SEND_OUTCOME_UNKNOWN'}]);
 }finally{await db.close();}
});
test('known provider rejection allows a scheduled retry without retaining the call fence',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'provider-retry:1','ticket','sending',1,now())",
   [ids[0],user]);
  await db.exec('set role service_role');
  assert.equal((await db.query('select public.reserve_notification_email_quota($1::uuid,1) as reserved',[ids[0]])).rows[0].reserved,'reserved');
  assert.equal((await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as ok',[ids[0]])).rows[0].ok,'started');
  assert.equal((await db.query(
   "select public.finish_notification_email_attempt($1::uuid,1,'pending','PROVIDER_TEMPORARY',null,now()+interval '2 minutes') as ok",
   [ids[0]])).rows[0].ok,true);
  const row=await db.query('select status,provider_call_started_at from public.notification_email_outbox where id=$1',[ids[0]]);
  assert.equal(row.rows[0].status,'pending');
  assert.equal(row.rows[0].provider_call_started_at,null);
  assert.equal((await db.query('select id from public.claim_notification_email_batch(10)')).rows.length,0,'backoff remains intact');
 }finally{await db.close();}
});

test('external dispatch cannot begin before daily quota reservation',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query("insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'no-quota:1','ticket','sending',1,now())",[id,user]);
  await db.exec('set role service_role');
  const attempt=async()=>(await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as ok',[id])).rows[0].ok;
  assert.equal(await attempt(),'stale_claim');
  assert.equal((await db.query('select public.reserve_notification_email_quota($1::uuid,1) as verdict',[id])).rows[0].verdict,'reserved');
  assert.equal(await attempt(),'started');
 }finally{await db.close();}
});

test('late provider begin rechecks consent, suppression, profile and tenant after quota',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,organization_id,event_key,category,status,attempts,locked_at) values($1,$2,$3,'late-opt-out:1','ticket','sending',1,now())",
   [id,user,org]);
  await db.exec('set role service_role');
  const reserve=(await db.query('select public.reserve_notification_email_quota($1::uuid,1) as result',[id])).rows[0].result;
  assert.equal(reserve,'reserved');
  const begin=async()=>(await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as result',[id])).rows[0].result;
  const assertNotStarted=async(label)=>{
   assert.equal(await begin(),'ineligible',label);
   const q=await db.query('select provider_call_started_at from public.notification_email_outbox where id=$1',[id]);
   assert.equal(q.rows[0].provider_call_started_at,null,label+' cannot mark the provider called');
  };
  await db.query('update public.notification_email_preferences set opted_in=false where user_id=$1',[user]);
  await assertNotStarted('opted out');
  await db.query("update public.notification_email_preferences set opted_in=true,enabled_types=array['review']::text[] where user_id=$1",[user]);
  await assertNotStarted('category disabled');
  await db.query("update public.notification_email_preferences set enabled_types=array['ticket']::text[] where user_id=$1",[user]);
  await db.query('update public.organization_memberships set active=false where user_id=$1',[user]);
  await assertNotStarted('membership revoked');
  await db.query('update public.organization_memberships set active=true where user_id=$1',[user]);
  await db.query('update public.organizations set active=false where id=$1',[org]);
  await assertNotStarted('organization deactivated');
  await db.query('update public.organizations set active=true where id=$1',[org]);
  await db.query("update public.profiles set status='inactive' where id=$1",[user]);
  await assertNotStarted('profile inactive');
  await db.query("update public.profiles set status='active' where id=$1",[user]);
  await db.query("insert into public.notification_email_suppressions(user_id,reason) values($1,'bounced')",[user]);
  await assertNotStarted('suppression active');
  await db.query('delete from public.notification_email_suppressions where user_id=$1',[user]);
  assert.equal(await begin(),'started','restored eligibility permits exactly one call');
  assert.equal(await begin(),'stale_claim','second begin is fenced out');
 }finally{await db.close();}
});

test('simulated completion is rejected after beginning an external provider call',async()=>{
 const db=await setup();
 try{
  const id=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'simulated-fence:1','ticket','sending',1,now())",
   [id,user]
  );
  await db.exec('set role service_role');
  const quota=await db.query('select public.reserve_notification_email_quota($1::uuid,1) as verdict',[id]);
  assert.equal(quota.rows[0].verdict,'reserved');
  const begin=await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as verdict',[id]);
  assert.equal(begin.rows[0].verdict,'started');
  const attempt=await db.query(
   "select public.finish_notification_email_attempt($1::uuid,1,'simulated',null,null,null) as ok",
   [id]
  );
  assert.equal(attempt.rows[0].ok,false,'a real provider attempt may not be recorded as a simulation');
  const record=await db.query('select status,provider_call_started_at from public.notification_email_outbox where id=$1',[id]);
  assert.equal(record.rows[0].status,'sending');
  assert.ok(record.rows[0].provider_call_started_at);
  const accepted=await db.query(
   "select public.finish_notification_email_attempt($1::uuid,1,'accepted',null,'provider-fence-123',null) as ok",
   [id]
  );
  assert.equal(accepted.rows[0].ok,true,'a marked external attempt can be accepted');
 }finally{await db.close();}
});

test('audit attempt zero belongs exclusively to cancellation, not a delivery',async()=>{
 const db=await setup();
 try{
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts) values($1,$2,'audit-zero:1','ticket','pending',0)",
   [ids[0],user]
  );
  const insert=async(attempt,status)=>db.query(
   'insert into public.notification_email_events(job_id,attempt_no,status) values($1,$2,$3)',
   [ids[0],attempt,status]
  );
  await assert.rejects(insert(0,'sending'),/check constraint|violates check/i);
  await assert.rejects(insert(0,'accepted'),/check constraint|violates check/i);
  await assert.rejects(insert(1,'cancelled'),/check constraint|violates check/i);
  await assert.rejects(insert(6,'sending'),/check constraint|violates check/i);
  await insert(1,'sending');
  const rows=await db.query('select attempt_no,status from public.notification_email_events where job_id=$1',[ids[0]]);
  assert.deepEqual(rows.rows,[{attempt_no:1,status:'sending'}]);
 }finally{await db.close();}
});

test('uncertain provider response cannot be requeued after external call began',async()=>{
 const db=await setup();
 try{
  const job=ids[0];
  await db.query(
   "insert into public.notification_email_outbox(id,user_id,event_key,category,status,attempts,locked_at) values($1,$2,'ambiguous-response:1','ticket','sending',1,now())",
   [job,user]
  );
  await db.exec('set role service_role');
  assert.equal((await db.query('select public.reserve_notification_email_quota($1::uuid,1) as verdict',[job])).rows[0].verdict,'reserved');
  assert.equal((await db.query('select public.begin_notification_email_provider_call($1::uuid,1) as verdict',[job])).rows[0].verdict,'started');
  const retry=async(code)=>(await db.query(
   "select public.finish_notification_email_attempt($1::uuid,1,'pending',$2,null,now()+interval '2 minutes') as ok",
   [job,code]
  )).rows[0].ok;
  for(const code of ['PROVIDER_UNCERTAIN','UPDATE_FAILED','PROCESSING_ERROR']){
   assert.equal(await retry(code),false,'ambiguous external result must not schedule another email');
  }
  const state=await db.query('select status,provider_call_started_at from public.notification_email_outbox where id=$1',[job]);
  assert.equal(state.rows[0].status,'sending');
  assert.ok(state.rows[0].provider_call_started_at);
  assert.equal(await retry('PROVIDER_TEMPORARY'),true,'only explicit retryable HTTP rejection can requeue');
  const allowed=await db.query('select status,provider_call_started_at from public.notification_email_outbox where id=$1',[job]);
  assert.equal(allowed.rows[0].status,'pending');
  assert.equal(allowed.rows[0].provider_call_started_at,null);
 }finally{await db.close();}
});
