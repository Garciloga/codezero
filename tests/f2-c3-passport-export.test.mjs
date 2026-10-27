import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {buildPassportExport,decodeExportScope,exportTokenHash,newExportToken,passportExportEnabled} from '../lib/passport-export.ts';

const me='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222',org='44444444-4444-4444-8444-444444444444';
const req=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`,eid=n=>`bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12,'0')}`;
const sql=await readFile(new URL('../supabase/local_qa_drafts/passport_exports.DRAFT.sql',import.meta.url),'utf8');
const scope={competencies:['communication'],from:null,to:null,include:['levels','cases','timeline']};
// Local PGlite with the real DRAFT; not remote Supabase/Auth.
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;
  create table public.profiles(id uuid primary key,status text not null);
  create table public.organizations(id uuid primary key,active boolean not null);
  create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,primary key(organization_id,user_id));
  insert into public.profiles values('${me}','active'),('${peer}','active');insert into public.organizations values('${org}',true);
  insert into public.organization_memberships values('${org}','${me}',true);`);
 await db.exec(sql);
 const as=async(role,user,q,p=[])=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user??''}',false);set role ${role}`);try{return (await db.query(q,p)).rows;}finally{await db.exec('reset role');}};
 const create=(user,{id=eid(1),o=org,hash,days=7,request=req(1),s=scope}={})=>as('authenticated',user,
  `select public.create_passport_export($1,$2,$3,'json',$4,now()+make_interval(days=>$5),$6) r`,[id,o,s,hash,days,request]).then(r=>r[0].r);
 const resolve=hash=>as('service_role',null,'select public.resolve_passport_export($1) r',[hash]).then(r=>r[0].r);
 const outcomes=()=>db.query('select outcome from public.passport_export_access order by accessed_at').then(r=>r.rows.map(x=>x.outcome));
 return {db,as,create,resolve,outcomes};
}

test('C3 holder creates once (idempotent), token resolves, revoke ends access; all accesses are logged',async()=>{
 const f=await fixture();try{
  const {token,hash}=newExportToken();assert.deepEqual(exportTokenHash(token),hash);
  assert.equal((await f.create(me,{hash})).applied,true);
  const retry=await f.create(me,{id:eid(9),hash:newExportToken().hash,days:8});assert.equal(retry.applied,false);assert.equal(retry.id,eid(1),'retry returns the original export');
  await assert.rejects(f.create(me,{hash:newExportToken().hash,s:{...scope,competencies:['data']}}),/REQUEST_CONFLICT/);
  assert.equal((await f.db.query('select count(*)::int n from public.passport_exports')).rows[0].n,1);
  const r=await f.resolve(hash);assert.equal(r.status,'served');assert.equal(r.userId,me);assert.equal(r.organizationId,org);
  await assert.rejects(f.as('authenticated',peer,`select public.revoke_passport_export('${eid(1)}')`),/NOT_FOUND/,'others cannot revoke nor learn it exists');
  await f.as('authenticated',me,`select public.revoke_passport_export('${eid(1)}')`);
  assert.deepEqual(await f.resolve(hash),{status:'unavailable'});
  assert.deepEqual(await f.outcomes(),['served','revoked']);
 }finally{await f.db.close();}
});
test('C3 expiry is bounded to 30 days; expired, unknown and lost-context tokens look identical',async()=>{
 const f=await fixture();try{
  await assert.rejects(f.create(me,{hash:newExportToken().hash,days:31}),/INVALID_EXPIRY/);
  const a=newExportToken().hash;await f.create(me,{hash:a});
  await f.db.exec(`update public.passport_exports set created_at=now()-interval '10 days',expires_at=now()-interval '1 minute'`);
  assert.deepEqual(await f.resolve(a),{status:'unavailable'});
  assert.deepEqual(await f.resolve(newExportToken().hash),{status:'unavailable'});
  const b=newExportToken().hash;await f.create(me,{id:eid(2),hash:b,request:req(2)});
  await f.db.exec(`update public.organization_memberships set active=false where user_id='${me}'`);
  assert.deepEqual(await f.resolve(b),{status:'unavailable'},'leaving the organization revokes in effect');
  assert.deepEqual(await f.outcomes(),['expired','context_inactive']);
 }finally{await f.db.close();}
});
test('C3 non-members, anonymous callers and authenticated users cannot create, resolve or read hashes',async()=>{
 const f=await fixture();try{
  await assert.rejects(f.create(peer,{hash:newExportToken().hash}),/FORBIDDEN/,'peer is not a member of org');
  await assert.rejects(f.create(null,{hash:newExportToken().hash,o:null}),/FORBIDDEN/);
  const h=newExportToken().hash;await f.create(me,{hash:h});
  await assert.rejects(f.as('authenticated',me,'select public.resolve_passport_export($1)',[h]));
  await assert.rejects(f.as('authenticated',me,'select token_hash from public.passport_exports'));
  assert.equal((await f.as('authenticated',me,'select id from public.passport_exports')).length,1);
  assert.equal((await f.as('authenticated',peer,'select id from public.passport_exports')).length,0);
 }finally{await f.db.close();}
});

const now=new Date('2026-10-26T12:00:00Z'),profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const ev=(id,patch={})=>({id,user_id:me,organization_id:org,activity_key:'act-'+id,independent_key:'case-'+id,kind:'project',competency_scores:{communication:3,data:2},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
test('C3 document: scoped competencies and window, no internal ids, explicit non-certificate notice',()=>{
 const evidence=[ev('a'),ev('b'),ev('c'),ev('old',{observed_at:'2025-01-01T00:00:00Z'}),ev('self',{review_source:'self',competency_scores:{communication:4}})];
 const doc=buildPassportExport({userId:me,organizationId:org,evidence,profile,scope:{...scope,from:'2026-01-01'},expiresAt:'2026-11-02T00:00:00Z',now});
 assert.equal(doc.notice,'not_a_certificate_or_diploma');assert.equal(doc.levels.length,1);assert.equal(doc.levels[0].key,'communication');
 assert.equal(doc.levels[0].validatedLevel,3);assert.equal(doc.levels[0].claim,'validated');
 assert.ok(doc.timeline.every(e=>!e.competencies.includes('data')));assert.ok(!doc.timeline.some(e=>e.activityKey==='act-old'));
 assert.ok(doc.timeline.some(e=>e.stage==='provisional'));
 const text=JSON.stringify(doc);for(const leak of [me,'case-a','"id"','reviewer','independentKey','user_id'])assert.ok(!text.includes(leak),leak);
 const only=buildPassportExport({userId:me,organizationId:org,evidence,profile,scope:{...scope,include:['levels']},expiresAt:'x',now});
 assert.equal(only.cases,undefined);assert.equal(only.timeline,undefined);
});
test('C3 strict scope decoding, token format and flag off by default',()=>{
 assert.ok(decodeExportScope(scope));
 for(const bad of [{...scope,competencies:[]},{...scope,competencies:['x']},{...scope,from:'2026-02-30'},{...scope,from:'2026-05-01',to:'2026-01-01'},{...scope,include:['all']},{...scope,extra:1},null])assert.equal(decodeExportScope(bad),null);
 assert.equal(exportTokenHash('short'),null);assert.equal(exportTokenHash(newExportToken().token).length,32);
 assert.equal(passportExportEnabled({}),false);
});
