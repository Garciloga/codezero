// All delivered schemas plus contract 1.2 on a disposable DB. This is not hosted Auth.
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB,seedSql,users,ids,ORG_A,ORG_B,uuid} from './talent-foundation.mjs';
export {users,ids,ORG_A,ORG_B,uuid};
export const schemaOrder=[
 'scripts/talent-02/schema.sql','docs/talent/schema-proposals/candidate-portal.sql',
 'scripts/talent-05/schema.sql','scripts/talent-07/schema.sql',
 'supabase/migrations/20261105090100_talent_recruitment_finance.sql',
 'scripts/talent-09/schema.sql','docs/talent/sql/posthire-proposal.sql',
 'supabase/migrations/20261105120000_talent_network.sql','scripts/talent-integration-12/schema.sql',
];
export async function setupIntegrated(db){
 await db.exec(BASELINE_STUB);
 await db.exec(`alter table auth.users add email text,add email_confirmed_at timestamptz;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated,service_role;grant select,insert,delete on storage.objects to authenticated;
 create schema codezero_private;alter table public.profiles add column role text not null default 'user';`);
 const crm=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
 await db.exec(crm.slice(crm.indexOf('create function codezero_private.is_platform_staff'),crm.indexOf('-- ───────────── ENT-IMPORT')));
 await db.exec(crm.match(/alter table public\.crm_(?:accounts|contacts|activities) enable row level security;/g).join('\n'));
 await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
 await db.exec(seedSql());
 await db.exec(`update public.talent_vacancies set status='draft';
 alter table public.organization_memberships add column learning_position_key text;
 create table public.learning_job_profiles(position_key text,version integer,primary key(position_key,version));
 insert into public.learning_job_profiles values('customer_support',1),('customer_success',1),('account_manager',1);
 grant select on public.organization_memberships,public.organizations,public.learning_job_profiles to authenticated,service_role;
 grant update on public.organization_memberships to service_role;
 update auth.users set email=id::text||'@example.test',email_confirmed_at=now();
 update auth.users set email='ana@example.test' where id='${users.candidateA}';
 update profiles set role='admin' where id in('${users.ownerA}','${users.recruiterA}','${users.ownerB}');`);
 for(const path of schemaOrder)await db.exec(readFileSync(path,'utf8'));
 await db.exec(`insert into public.talent_candidate_profiles(organization_id,candidate_id,user_id,full_name)
 select l.organization_id,l.candidate_id,l.user_id,c.full_name from talent_private.candidate_links l
 join public.talent_candidates c on c.id=l.candidate_id;`);
}
export async function integratedFixture(database){
 const db=database??new PGlite();await setupIntegrated(db);
 const as=async(actor,sql,args=[],role=actor?'authenticated':'anon')=>{
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor??'']);await db.exec('set role '+role);
  try{return await db.query(sql,args);}finally{await db.exec("reset role;select set_config('request.jwt.claim.sub','',false)");}
 };
 const rpc=async(name,org,actor,body)=>{const r=await as(actor,`select public.${name}($1,$2,$3) r`,[org,actor,body],'service_role');return r.rows[0].r;};
 for(const org of [ORG_A,ORG_B])await db.query("insert into talent_feature_flags(organization_id,flag,enabled) select $1,unnest(array['talent.core','talent.pipeline','talent.interviews','talent.assessments','talent.shortlists','talent.offers','talent.placements','talent.billing','talent.candidate_portal','talent.outcomes','talent.network','talent.integration']),true",[org]);
 const clients=[];
 for(const [org,actor,name] of [[ORG_A,users.ownerA,'Integrated A'],[ORG_A,users.ownerA,'Other client A'],[ORG_B,users.ownerB,'Integrated B']]){
  const account=(await db.query("select crm_create_account($1,$2,'web','QA Contact','qa@example.test',null,null,null,'QA followup',now()) id",[actor,name])).rows[0].id;
  await db.query('insert into talent02_private.crm_scopes values($1,$2,$3,$4)',[org,account,actor,'Explicit business approval QA']);
  const allowed=name==='Integrated A'?[users.ownerA,users.recruiterA,users.hmA]:name==='Integrated B'?[users.ownerB]:[users.ownerA,users.hmA2];
  for(const user of allowed)await db.query('insert into talent02_private.account_grants values($1,$2,$3,true,$4,true)',[org,account,user,user===actor]);
  const id=(await as(actor,'select talent02_client_v1($1,$2,null) id',[org,account])).rows[0].id;
  if(name==='Other client A')await db.query('update talent02_private.account_grants set active=false where organization_id=$1 and account_id=$2 and user_id=$3',[org,account,users.ownerA]);
  clients.push({org,actor,id,account});
 }
 const vacancy=uuid(620);
 const spec={requirements:['Experiencia demostrable'],responsibilities:['Atender consultas'],competencies:['Comunicación'],observableCriteria:['Confirma entendimiento antes de responder']};
 async function vacancyCommand(action,actor=users.recruiterA,payload={}){
  const version=(await db.query('select version from public.talent_vacancies where id=$1',[vacancy])).rows[0]?.version??0;
  return (await as(actor,'select talent02_vacancy_v1($1,$2,$3,$4,$5,$6,$7) r',[ORG_A,clients[0].id,vacancy,version,crypto.randomUUID(),action,payload])).rows[0].r;
 }
 await vacancyCommand('create',users.recruiterA,{title:'Customer Support integrado',openings:1,salary_min_cents:null,salary_max_cents:null,currency:'MXN',program_key:'customer_support',spec});
 async function publish(){await vacancyCommand('submit');await vacancyCommand('review');await vacancyCommand('authorize',users.ownerA,{evidence:'QA approved publication'});return vacancyCommand('publish');}
 return {db,as,rpc,clients,vacancy,vacancyCommand,publish,close:()=>db.close()};
}
