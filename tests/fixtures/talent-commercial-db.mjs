import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
export const ACTOR='00000000-0000-4000-8000-000000000011';
export const ADMIN2='00000000-0000-4000-8000-000000000012',LEARNER='00000000-0000-4000-8000-000000000013';
/** Existing CRM and rate-limit SQL, minimal baseline; not a certified Supabase schema. */
export async function commercialDb(){
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema codezero_private;
    create function auth.role() returns text language sql as $$select current_setting('request.jwt.claim.role',true)$$;
    create table auth.users(id uuid primary key);create table public.organizations(id uuid primary key);
    create table public.profiles(id uuid primary key references auth.users(id),role text,status text);
    insert into auth.users values('${ACTOR}'),('${ADMIN2}'),('${LEARNER}');insert into public.profiles values('${ACTOR}','owner','active'),('${ADMIN2}','admin','active'),('${LEARNER}','learner','active');
    grant usage on schema auth,codezero_private,public to service_role;
    grant select on public.profiles to service_role;`);
  const sql=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
  await db.exec(sql.slice(sql.indexOf('create function codezero_private.is_platform_staff'),sql.indexOf('-- ───────────── ENT-IMPORT')));
  await db.exec(readFileSync('supabase/migrations/034_add_api_rate_limits.sql','utf8'));
  // CRM-03: real in-app notification SQL + prospect capture migration.
  const notices=readFileSync('supabase/migrations/20261022120000_integrations_notifications.sql','utf8');
  await db.exec(`create table public.notice_preferences(user_id uuid primary key,disabled_types text[] not null default '{}');
    create table public.notice_read_states(user_id uuid not null,event_key text not null,read_at timestamptz not null default now(),primary key(user_id,event_key));`);
  await db.exec(notices.slice(notices.indexOf('-- In-app channel'),notices.indexOf('-- Email:')));
  await db.exec(notices.slice(notices.indexOf('create function public.notify_in_app'),notices.indexOf('create function public.notify_claim')));
  await db.exec(readFileSync('supabase/migrations/20261107090000_crm_lead_notifications.sql','utf8'));
  await db.exec(`alter table public.crm_accounts enable row level security;
    alter table public.crm_contacts enable row level security;alter table public.crm_activities enable row level security;
    revoke all on public.crm_accounts,public.crm_contacts,public.crm_activities from public,anon,authenticated;
    grant all on public.crm_accounts,public.crm_contacts,public.crm_activities,public.user_inbox_notifications,public.notice_read_states,public.notice_preferences to service_role;
    revoke all on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz) from public,anon,authenticated;
    grant execute on function public.crm_create_account(uuid,text,text,text,text,text,integer,bigint,text,timestamptz) to service_role;
    select set_config('request.jwt.claim.role','service_role',false); set role service_role;`);
  const consume=async(key,limit,seconds)=>{
    const {rows}=await db.query('select public.consume_api_rate_limit($1,$2,$3) as result',[key,limit,seconds]);return rows[0].result.allowed;
  };
  const save=async(args)=>{
    const {rows}=await db.query('select public.crm_create_account($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as id',[
      args.p_actor,args.p_name,args.p_source,args.p_contact_name,args.p_contact_email,args.p_contact_phone,
      args.p_seats,args.p_cents,args.p_next_step,args.p_next_at]);return rows[0].id;
  };
  const capture=async(args)=>{
    const {rows}=await db.query('select * from public.crm_capture_lead($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[
      args.p_actor,args.p_dedupe,args.p_channel,args.p_origin,args.p_company,args.p_name,args.p_email,args.p_phone,args.p_product,args.p_detail]);return rows;
  };
  return {db,consume,save,capture};
}
