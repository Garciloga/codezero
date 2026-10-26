import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const sql=await readFile(new URL('../supabase/local_qa_drafts/learning_recommendation_feedback.DRAFT.sql',import.meta.url),'utf8');
const me='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',org='33333333-3333-4333-8333-333333333333',org2='44444444-4444-4444-8444-444444444444';
const req=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
 create table public.organizations(id uuid primary key);
 create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean not null default true,primary key(organization_id,user_id));
 grant select on public.organization_memberships to authenticated;
 insert into auth.users values('${me}'),('${other}');insert into public.organizations values('${org}'),('${org2}');
 insert into public.organization_memberships values('${org}','${me}',true),('${org2}','${me}',false),('${org}','${other}',true);`);
 await db.exec(sql);return db;
}
async function as(db,user,fn){await db.exec(`set role authenticated;select set_config('request.jwt.sub','${user}',false);`);try{return await fn();}finally{await db.exec('reset role;')}}
const insert=(db,o={})=>db.query(`insert into public.learning_recommendation_feedback(user_id,organization_id,request_id,recommendation_id,activity_key,competency,action,until) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict (user_id,request_id) do nothing`,
 [o.user??me,o.org===undefined?org:o.org,o.request??req(1),o.rec??'rec_abc','course:plan:v2',o.competency??'planning',o.action??'dismissed',o.until??null]);
const denied=async p=>{await assert.rejects(p,e=>/row-level security|permission denied|violates check/.test(e.message));};

test('own rows in an active organization or personal context; retries are idempotent',async()=>{
 const db=await fixture();
 await as(db,me,async()=>{
  await insert(db);await insert(db);await insert(db,{org:null,request:req(2)});
  const until=new Date(Date.now()+7*86400000).toISOString();
  await insert(db,{request:req(3),action:'postponed',until});
  const {rows}=await db.query('select action from public.learning_recommendation_feedback order by id');
  assert.deepEqual(rows.map(r=>r.action),['dismissed','dismissed','postponed']);
 });
});
test('no impersonation, inactive or foreign organization, bad dates, or invalid values',async()=>{
 const db=await fixture();
 await as(db,me,async()=>{
  await denied(insert(db,{user:other}));
  await denied(insert(db,{org:org2,request:req(4)}));
  await denied(insert(db,{action:'postponed',until:new Date(Date.now()-1000).toISOString(),request:req(5)}));
  await denied(insert(db,{action:'postponed',until:new Date(Date.now()+120*86400000).toISOString(),request:req(6)}));
  await denied(insert(db,{action:'postponed',request:req(7)}));
  await denied(insert(db,{competency:'leadership',request:req(8)}));
  await denied(insert(db,{rec:'<script>',request:req(9)}));
 });
});
test('append-only and invisible to other people',async()=>{
 const db=await fixture();
 await as(db,me,()=>insert(db));
 await as(db,me,async()=>{
  await denied(db.query(`update public.learning_recommendation_feedback set action='restored'`));
  await denied(db.query('delete from public.learning_recommendation_feedback'));
 });
 await as(db,other,async()=>{assert.equal((await db.query('select * from public.learning_recommendation_feedback')).rows.length,0);});
 // Losing membership hides organization rows without deleting history.
 await db.exec(`update public.organization_memberships set active=false where user_id='${me}' and organization_id='${org}'`);
 await as(db,me,async()=>{assert.equal((await db.query('select * from public.learning_recommendation_feedback')).rows.length,0);});
 assert.equal((await db.query('select count(*)::int n from public.learning_recommendation_feedback')).rows[0].n,1);
});
