import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db=new PGlite();
const learner='00000000-0000-4000-8000-000000000001';
const outsider='00000000-0000-4000-8000-000000000002';
const owner='00000000-0000-4000-8000-000000000003';
const agent='00000000-0000-4000-8000-000000000004';
let completed=0;
async function check(title,task) {await task();console.log('PASS',title);completed++;}
async function as(role,user,task) {
  await db.exec(`begin;set local role ${role};set local "request.jwt.claim.sub"='${user}';`);
  try{const result=await task();await db.exec('commit');return result;}
  catch(error){await db.exec('rollback');throw error;}
}
const query=(sql,params)=>db.query(sql,params);
const mutate=(user,action,id,payload)=>as('service_role',user,
  ()=>query('select public.mutate_support_ticket($1,$2,$3,$4) id',[user,action,id,payload]));
const op=(user,id,action,payload={})=>as('service_role',user,
  ()=>query('select public.support_operator_action($1,$2,$3,$4) id',[user,id,action,payload]));
const own=(user,id,action)=>as('service_role',user,
  ()=>query('select public.set_support_ticket_customer_state($1,$2,$3) id',[user,id,action]));

try {
  await db.exec(`
    create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create table public.profiles(id uuid primary key,role text,status text,deleted_at timestamptz);
    create table public.admin_audit_log(actor_user_id uuid,action text,target_type text,target_id text,metadata jsonb);
    grant usage on schema public,auth to anon,authenticated,service_role;
    insert into auth.users values('${learner}'),('${outsider}'),('${owner}'),('${agent}');
    insert into public.profiles values
      ('${learner}','student','active',null),('${outsider}','student','active',null),
      ('${owner}','owner','active',null),('${agent}','admin','active',null);
  `);
  for(const filename of [
    'supabase/migrations/040_add_support_system_s1.sql',
    'supabase/migrations/20261007213241_support_atomic_workflow.sql',
    'supabase/migrations/20261007225000_support_backend_only_writes.sql',
    'supabase/qa/migrations/20261024005627_support_operator_lifecycle_integrated.sql'
  ]){
    // Original first migration needs service grants for the seeded identity sequences.
    if(filename.includes('support_atomic_workflow')) {
      await db.exec('grant all on all tables in schema public to service_role;grant all on all sequences in schema public to service_role;');
    }
    await db.exec(fs.readFileSync(filename,'utf8'));
  }
  let ticket;
  await check('create carries SLA and initial event',async()=>{
    ticket=(await mutate(learner,'create',null,{subject:'Synthetic user case',description:'This is a synthetic test ticket.',category:'tecnico'})).rows[0].id;
    const row=(await query('select * from support_tickets where id=$1',[ticket])).rows[0];
    assert.ok(row.first_response_due_at);
    assert.ok(row.resolution_due_at);
    assert.ok(row.last_customer_reply_at);
    assert.equal((await query('select count(*)::int n from support_ticket_events where ticket_id=$1',[ticket])).rows[0].n,2);
  });
  await check('no student or suspended owner can act as operator',async()=>{
    await assert.rejects(()=>op(learner,ticket,'priority',{priority:'urgent'}),/FORBIDDEN/);
    await query("update profiles set status='suspended' where id=$1",[owner]);
    await assert.rejects(()=>op(owner,ticket,'note',{body:'Unauthorized'}),/FORBIDDEN/);
    await query("update profiles set status='active' where id=$1",[owner]);
  });
  await check('soft-deleted actors cannot mutate or receive tickets',async()=>{
    await query('update profiles set deleted_at=now() where id=$1',[owner]);
    await assert.rejects(()=>op(owner,ticket,'note',{body:'Denied'}),/FORBIDDEN/);
    await assert.rejects(()=>op(agent,ticket,'assign',{assignee_id:owner}),/INVALID_ASSIGNEE/);
    await query('update profiles set deleted_at=null where id=$1',[owner]);
    await query('update profiles set deleted_at=now() where id=$1',[learner]);
    await assert.rejects(()=>own(learner,ticket,'close'),/FORBIDDEN/);
    await query('update profiles set deleted_at=null where id=$1',[learner]);
  });
  await check('assign only active staff; learner cannot be assigned',async()=>{
    await assert.rejects(()=>op(owner,ticket,'assign',{assignee_id:learner}),/INVALID_ASSIGNEE/);
    await op(owner,ticket,'assign',{assignee_id:agent});
    assert.equal((await query('select assigned_to from support_tickets where id=$1',[ticket])).rows[0].assigned_to,agent);
  });
  await check('priority has an auditable event and recalculates internal SLA',async()=>{
    const before=(await query('select first_response_due_at from support_tickets where id=$1',[ticket])).rows[0].first_response_due_at;
    await op(agent,ticket,'priority',{priority:'urgent'});
    const after=(await query('select first_response_due_at from support_tickets where id=$1',[ticket])).rows[0].first_response_due_at;
    assert.ok(Date.parse(after)<Date.parse(before));
    assert.equal((await query("select count(*)::int n from support_ticket_events where ticket_id=$1 and event_type='priority_changed'",[ticket])).rows[0].n,1);
  });
  await check('internal notes are hidden from students',async()=>{
    await op(agent,ticket,'note',{body:'Synthetic private operator note'});
    assert.equal((await query('select count(*)::int n from support_ticket_internal_notes where ticket_id=$1',[ticket])).rows[0].n,1);
    await assert.rejects(()=>as('authenticated',learner,()=>query('select * from support_ticket_internal_notes')));
    assert.equal((await as('authenticated',outsider,()=>query('select id,event_type,previous_value,new_value,created_at from support_ticket_events'))).rows.length,0);
    assert.ok((await as('authenticated',learner,()=>query('select id,event_type,previous_value,new_value,created_at from support_ticket_events'))).rows.length>0);
  });
  await check('agent reply records first response, waiting customer and conversation',async()=>{
    await op(agent,ticket,'reply',{body:'Synthetic troubleshooting steps.',status:'waiting_user'});
    const row=(await query('select status,first_response_at from support_tickets where id=$1',[ticket])).rows[0];
    assert.equal(row.status,'waiting_user');
    assert.ok(row.first_response_at);
    assert.equal((await query("select count(*)::int n from support_ticket_messages where ticket_id=$1",[ticket])).rows[0].n,2);
  });
  await check('customer response moves waiting ticket to open',async()=>{
    await mutate(learner,'reply',ticket,{body:'Synthetic reproduction details.'});
    assert.equal((await query('select status from support_tickets where id=$1',[ticket])).rows[0].status,'open');
  });
  await check('state changes reject premature waiting or premature close',async()=>{
    await assert.rejects(()=>op(owner,ticket,'close'),/RESOLUTION_REQUIRED/);
    await assert.rejects(()=>op(owner,ticket,'transition',{status:'closed'}),/INVALID_STATUS/);
    await op(owner,ticket,'transition',{status:'in_progress'});
    assert.equal((await query('select status from support_tickets where id=$1',[ticket])).rows[0].status,'in_progress');
  });
  await check('resolution requires summary and starts audited resolution',async()=>{
    await assert.rejects(()=>op(owner,ticket,'resolve',{body:'short'}),/INVALID_RESOLUTION/);
    await op(agent,ticket,'resolve',{body:'Fictional issue fixed in local test.'});
    const row=(await query('select status,resolved_at,resolution_summary from support_tickets where id=$1',[ticket])).rows[0];
    assert.equal(row.status,'resolved');assert.ok(row.resolved_at);assert.match(row.resolution_summary,/fixed/);
    await assert.rejects(()=>op(agent,ticket,'reply',{body:'not allowed'}),/TICKET_INVALID_TRANSITION/);
  });
  await check('close and reopen preserve history and increment counter',async()=>{
    await op(agent,ticket,'close');
    assert.equal((await query('select status from support_tickets where id=$1',[ticket])).rows[0].status,'closed');
    await assert.rejects(()=>op(agent,ticket,'priority',{priority:'high'}),/TICKET_CLOSED/);
    await op(agent,ticket,'reopen');
    const row=(await query('select status,reopened_count,resolved_at,closed_at from support_tickets where id=$1',[ticket])).rows[0];
    assert.equal(row.status,'open');assert.equal(row.reopened_count,1);
    assert.equal(row.resolved_at,null);assert.equal(row.closed_at,null);
    await assert.rejects(()=>op(agent,ticket,'reopen'),/TICKET_INVALID_TRANSITION/);
  });
  await check('customer close/reopen uses preexisting own-ticket RPC',async()=>{
    await own(learner,ticket,'close');await own(learner,ticket,'reopen');
    assert.equal((await query('select reopened_count from support_tickets where id=$1',[ticket])).rows[0].reopened_count,2);
    await assert.rejects(()=>own(outsider,ticket,'close'),/TICKET_NOT_FOUND/);
  });
  await check('failed private note audit rolls back its insertion',async()=>{
    await db.exec(`create function fail_operator_audit() returns trigger language plpgsql as $$
      begin if new.action='support_operator_note' then raise exception 'synthetic rollback';end if;return new;end$$;
      create trigger fail_operator_audit before insert on admin_audit_log
      for each row execute function fail_operator_audit();`);
    const before=(await query('select count(*)::int n from support_ticket_internal_notes where ticket_id=$1',[ticket])).rows[0].n;
    await assert.rejects(()=>op(agent,ticket,'note',{body:'This operation must rollback.'}),/synthetic rollback/);
    const after=(await query('select count(*)::int n from support_ticket_internal_notes where ticket_id=$1',[ticket])).rows[0].n;
    assert.equal(before,after);
  });
  await check('privileged function cannot be invoked as authenticated client',async()=>{
    await assert.rejects(()=>as('authenticated',learner,()=>query('select public.support_operator_action($1,$2,$3,$4)',[learner,ticket,'reopen',{}])));
  });
  await check('operator replies are deduplicated and altered replay is rejected atomically',async()=>{
    const key='00000000-0000-4000-8000-000000000099';
    const once=payload=>as('service_role',agent,()=>query('select public.submit_support_action_once($1,$2,$3,$4,$5)',[agent,ticket,'operator_reply',key,payload]));
    const before=(await query('select count(*)::int n from support_ticket_messages where ticket_id=$1',[ticket])).rows[0].n;
    await once({body:'Idempotent reply',status:'waiting_user'});await once({body:'Idempotent reply',status:'waiting_user'});
    assert.equal((await query('select count(*)::int n from support_ticket_messages where ticket_id=$1',[ticket])).rows[0].n,before+1);
    await assert.rejects(()=>once({body:'Changed reply',status:'waiting_user'}),/REQUEST_CONFLICT/);
  });
  await check('rollback retains private history and reapplication restores the RPCs',async()=>{
    const before=(await query('select count(*)::int n from support_ticket_events')).rows[0].n;
    await db.exec(fs.readFileSync('supabase/qa/rollback/20261024005627_support_operator_lifecycle_integrated.sql','utf8'));
    assert.equal((await query("select to_regprocedure('public.support_operator_action(uuid,bigint,text,jsonb)')::text value")).rows[0].value,null);
    assert.equal((await query('select count(*)::int n from support_ticket_events')).rows[0].n,before);
    await db.exec(fs.readFileSync('supabase/qa/migrations/20261024005627_support_operator_lifecycle_integrated.sql','utf8'));
    await op(agent,ticket,'priority',{priority:'high'});
  });
  console.log(`${completed} operator lifecycle checks passed. Synthetic PGlite only; production untouched.`);
} finally {await db.close();}

