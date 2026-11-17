import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {personalizeCommercialTemplate} from '../lib/harkat/commercial-template-content.mjs';
import {renderHarkatEmail} from '../lib/harkat/communications-email.mjs';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const template=JSON.parse(read('assets/harkat-commercial/template.json'));
const migration=read('supabase/migrations/20261117051847_harkat_commercial_template.sql');
const db=new PGlite();const actor=randomUUID();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema codezero_private;
create table profiles(id uuid primary key,role text,status text);
create table organizations(id uuid primary key,active boolean);
create table organization_contracts(organization_id uuid,active boolean,valid_until timestamptz);
create table crm_accounts(id uuid primary key,stage text,organization_id uuid,updated_at timestamptz default now());
create table crm_contacts(account_id uuid,email text);
create table crm_activities(account_id uuid,actor_id uuid,kind text,body text,metadata jsonb);
create table crm_outbound_account_archives(account_id uuid);
create table harkat_communication_preferences(email text primary key,marketing_opt_in_at timestamptz,marketing_consent_source text,marketing_opt_out_at timestamptz,blocked_at timestamptz);
create table harkat_communication_account_locales(account_id uuid primary key,country_code text,locale text);
create table harkat_communication_campaigns(id uuid primary key default gen_random_uuid(),created_by uuid,audience text,category text,title text,subject text,body text,
 target_locale text,target_country_code text,status text,recipient_count integer default 0,batch_series_id uuid,batch_number integer default 1,prepared_at timestamptz,run_after timestamptz,queued_at timestamptz,updated_at timestamptz,unique(batch_series_id,batch_number));
create table harkat_communication_recipients(id uuid primary key default gen_random_uuid(),campaign_id uuid,account_id uuid,email text,contact_name text,country_code text,locale text,unique(campaign_id,email));
create table harkat_communication_attachments(campaign_id uuid,storage_path text unique,filename text,mime_type text,file_size bigint,is_inline boolean,content_id text unique);
create table harkat_communication_delivery_jobs(id uuid primary key default gen_random_uuid(),campaign_id uuid,recipient_id uuid unique,state text default 'queued',delivery_state text default 'unknown',attempts integer default 0,next_attempt_at timestamptz default now(),claim_token uuid,claimed_at timestamptz,provider_message_id text,accepted_at timestamptz,last_error_code text,updated_at timestamptz,created_at timestamptz default now());
create table harkat_communication_dispatch_quotas(day_mx date primary key,reservations integer,updated_at timestamptz);
insert into profiles values('${actor}','owner','active');
grant usage on schema public,codezero_private to service_role;
grant all on all tables in schema public to service_role;`);
function fn(file,name){const s=read(file),a=s.indexOf('create or replace function public.'+name+'(');assert.ok(a>=0);return s.slice(a,s.indexOf('end;$$;',a)+8);}
await db.exec(fn('supabase/migrations/20261110215000_harkat_communications_full_audience.sql','harkat_prepare_communication'));
await db.exec(fn('supabase/migrations/20261110212000_harkat_communications_100_per_campaign.sql','harkat_queue_communication'));
await db.exec(fn('supabase/migrations/20261110200000_harkat_communications_delivery_outbox.sql','harkat_delivery_eligible'));
await db.exec(read('supabase/migrations/20261117002240_harkat_email_pipeline.sql'));
await db.exec(migration);
async function fixture(){
 const account=randomUUID(),email=randomUUID()+'@example.test';
 await db.query("insert into crm_accounts(id,stage) values($1,'lead')",[account]);
 await db.query('insert into crm_contacts values($1,$2)',[account,email]);
 await db.query("insert into harkat_communication_account_locales values($1,'MX','es')",[account]);
 await db.query("insert into harkat_communication_preferences(email,marketing_opt_in_at,marketing_consent_source) values($1,now(),'explicit')",[email]);
 return {account,email};
}
const reserve=async(f,who=actor)=>(await db.query('select harkat_commercial_template_campaign($1,$2,$3,$4,$5,$6) id',[who,f.account,f.email,template.version,template.subject,template.body])).rows[0].id;
const files=id=>template.files.map(f=>({...f,storage_path:id+'/'+f.filename,content_id:f.content_id?f.content_id+'-'+id.replaceAll('-',''):null}));
async function attach(id){for(const f of files(id))await db.query('insert into harkat_communication_attachments values($1,$2,$3,$4,$5,$6,$7)',[id,f.storage_path,f.filename,f.mime_type,f.file_size,f.is_inline,f.content_id]);}
const finalize=async(id)=>(await db.query('select harkat_finalize_commercial_template($1,$2,$3,$4,$5,$6) status',[actor,id,template.version,template.subject,template.body,JSON.stringify(files(id))])).rows[0].status;
const count=async table=>(await db.query('select count(*)::int n from '+table)).rows[0].n;
test('approved template retains all seven inline images, exact binary hashes and real PDF attachment',()=>{
 assert.equal(template.version,'de517720b9e0600aeeaaca44270fb0946f717c9f9ca0dc1e3a1613c66b69af50');
 assert.equal(template.files.length,8);assert.equal(template.files.filter(f=>f.is_inline).length,7);
 for(const f of template.files){const bytes=readFileSync(new URL('assets/harkat-commercial/'+f.filename,root));assert.equal(bytes.length,f.file_size);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);}
 const html=renderHarkatEmail({body:template.body,category:'marketing',attachments:template.files,unsubscribeUrl:'https://garciloga.com/comunicaciones/baja?token=synthetic'}).html;
 assert.equal((html.match(/src="cid:/g)??[]).length,7);
 assert.ok(template.files.some(f=>f.mime_type==='application/pdf'&&!f.is_inline));
});
test('per-contact CID namespaces preserve approved content, stay stable on retries and differ by email/version',()=>{
 const one=personalizeCommercialTemplate(template,'A@EXAMPLE.TEST'),again=personalizeCommercialTemplate(template,'a@example.test');
 const two=personalizeCommercialTemplate(template,'b@example.test');
 const next=personalizeCommercialTemplate({...template,version:'b'.repeat(64)},'a@example.test');
 assert.ok(one.body.length<=12000);assert.deepEqual(one,again);assert.notEqual(one.files[0].content_id,two.files[0].content_id);assert.notEqual(one.files[0].content_id,next.files[0].content_id);
 let restored=one.body;
 for(let i=0;i<one.files.length;i++){
  const mapped=one.files[i],original=template.files[i];if(!mapped.is_inline)continue;
  assert.match(mapped.content_id,/^[a-z0-9-]{1,64}$/);assert.ok(one.body.includes('[[imagen:'+mapped.content_id+']]'));
  restored=restored.replaceAll(mapped.content_id,original.content_id);
 }
 assert.equal(restored,template.body);
 assert.equal((renderHarkatEmail({body:one.body,category:'marketing',attachments:one.files,unsubscribeUrl:'https://garciloga.com/comunicaciones/baja?token=test'}).html.match(/src="cid:/g)??[]).length,7);
});
test('preview reserves one draft, repeats use same campaign, no jobs and no stage advance',async()=>{
 const f=await fixture(),n=await count('harkat_communication_delivery_jobs');const id=await reserve(f);
 assert.equal(await reserve({...f,email:f.email.toUpperCase()}),id);
 assert.equal(await count('harkat_communication_delivery_jobs'),n);
 assert.equal((await db.query('select stage from crm_accounts where id=$1',[f.account])).rows[0].stage,'lead');
});
test('two contacts reserve distinct campaign batch numbers in one template series',async()=>{
 const a=await reserve(await fixture()),b=await reserve(await fixture());assert.notEqual(a,b);
 const rows=(await db.query('select batch_number,batch_series_id from harkat_communication_campaigns where id in ($1,$2)',[a,b])).rows;
 assert.equal(rows[0].batch_series_id,rows[1].batch_series_id);assert.notEqual(rows[0].batch_number,rows[1].batch_number);
});
test('missing consent, optout, block, archive, unknown language, client, paused and closed are excluded',async()=>{
 for(const change of ["update harkat_communication_preferences set marketing_opt_in_at=null where email=$2", "update harkat_communication_preferences set marketing_opt_out_at=now() where email=$2", "update harkat_communication_preferences set blocked_at=now() where email=$2", "insert into crm_outbound_account_archives values($1)","update harkat_communication_account_locales set locale='en' where account_id=$1",...['won','lost','on_hold','nurture'].map(s=>`update crm_accounts set stage='${s}' where id=$1`)]){
  const f=await fixture();await db.query(change.includes('$2')?change.replace('$2','$1'):change,[change.includes('$2')?f.email:f.account]);
  await assert.rejects(()=>reserve(f),/TEMPLATE_NOT_ELIGIBLE/);
 }
});
test('a contact belonging to another account and non-owner cannot reserve',async()=>{
 const f=await fixture();await assert.rejects(()=>reserve({...f,account:randomUUID()}),/TEMPLATE_NOT_ELIGIBLE/);
 await assert.rejects(()=>reserve(f,randomUUID()),/INVALID_TEMPLATE_OR_OWNER/);
});
test('missing or altered attachments never prepare or queue a message',async()=>{
 const f=await fixture(),id=await reserve(f);await assert.rejects(()=>finalize(id),/TEMPLATE_FILES_CHANGED/);
 await attach(id);await db.query("update harkat_communication_attachments set file_size=1 where campaign_id=$1 and mime_type='application/pdf'",[id]);
 await assert.rejects(()=>finalize(id),/TEMPLATE_FILES_CHANGED/);
 assert.equal((await db.query('select recipient_count from harkat_communication_campaigns where id=$1',[id])).rows[0].recipient_count,0);
});
test('consent revoked after preview atomically rolls back preparation and queue',async()=>{
 const f=await fixture(),id=await reserve(f);await attach(id);
 await db.query('update harkat_communication_preferences set marketing_opt_out_at=now() where email=$1',[f.email]);
 await assert.rejects(()=>finalize(id),/ELIGIBILITY_CHANGED/);
 assert.equal((await db.query('select status from harkat_communication_campaigns where id=$1',[id])).rows[0].status,'draft');
 assert.equal((await db.query('select count(*)::int n from harkat_communication_recipients where campaign_id=$1',[id])).rows[0].n,0);
});
test('one click queues exactly selected contact, repeat finalize returns same queued job',async()=>{
 const f=await fixture(),id=await reserve(f);await attach(id);assert.equal(await finalize(id),'queued');assert.equal(await finalize(id),'queued');
 const rows=(await db.query('select r.email,j.state from harkat_communication_recipients r join harkat_communication_delivery_jobs j on j.recipient_id=r.id where r.campaign_id=$1',[id])).rows;
 assert.deepEqual(rows,[{email:f.email,state:'queued'}]);
});
test('scoped dispatch claims only selected template campaign, shares quota and never reclaims uncertain',async()=>{
 const f=await fixture(),id=await reserve(f);await attach(id);await finalize(id);
 const other=await fixture(),otherId=await reserve(other);await attach(otherId);await finalize(otherId);
 await db.query('delete from harkat_communication_dispatch_quotas');
 const claim=async()=> (await db.query('select * from harkat_claim_commercial_template_job($1,$2,1)',[id,actor])).rows;
 const rows=await claim();assert.equal(rows.length,1);assert.equal(rows[0].campaign_id,id);assert.equal((await claim()).length,0);
 assert.equal((await db.query('select state from harkat_communication_delivery_jobs where campaign_id=$1',[otherId])).rows[0].state,'queued');
 await db.query("update harkat_communication_delivery_jobs set state='uncertain' where campaign_id=$1",[id]);
 await db.query('delete from harkat_communication_dispatch_quotas');assert.equal((await claim()).length,0);
});
test('queued template is suppressed if consent is revoked or account paused before dispatch',async()=>{
 for(const paused of [false,true]){
  const f=await fixture(),id=await reserve(f);await attach(id);await finalize(id);
  if(paused)await db.query("update crm_accounts set stage='on_hold' where id=$1",[f.account]);
  else await db.query('update harkat_communication_preferences set marketing_opt_out_at=now() where email=$1',[f.email]);
  await db.query('delete from harkat_communication_dispatch_quotas');
  assert.equal((await db.query('select * from harkat_claim_commercial_template_job($1,$2,100)',[id,actor])).rows.length,0);
  assert.equal((await db.query('select state from harkat_communication_delivery_jobs where campaign_id=$1',[id])).rows[0].state,'suppressed');
 }
});
test('anon and authenticated cannot call template RPCs or read ledger',async()=>{
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>db.query('select * from harkat_commercial_template_sends'),/permission denied/);await assert.rejects(()=>db.query('select harkat_commercial_template_campaign(null,null,null,null,null,null)'),/permission denied/);await db.exec('reset role');}
});

test.after(async()=>{await db.close();});
