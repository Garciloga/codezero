import {PGlite} from '@electric-sql/pglite';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite(),a='b10cb000-0000-4000-8000-000000000001',b='b10cb000-0000-4000-8000-000000000002';let checks=0;
async function reject(q){await assert.rejects(()=>db.exec(q));checks++;}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key,status text);create table public.courses(id bigint primary key,status text);create table public.levels(id bigint primary key,course_id bigint,status text);create table public.lessons(id bigint primary key,level_id bigint,status text);
 grant usage on schema auth to authenticated,service_role;grant select on public.profiles,public.lessons,public.levels,public.courses to service_role,authenticated;
 insert into auth.users values('${a}'),('${b}');insert into public.profiles values('${a}','active'),('${b}','active');insert into public.courses values(1,'published');insert into public.levels values(1,1,'published');insert into public.lessons values(1,1,'published'),(2,1,'draft');`);
 await db.exec(readFileSync('supabase/migrations/20261021200000_academic_lesson_checkpoints.sql','utf8'));
 await db.exec('set role service_role');
 for(const percent of [75,25,75,0]){assert.equal((await db.query('select public.record_academic_lesson_checkpoint($1,1,$2) n',[a,percent])).rows[0].n,75);checks++;}
 await reject(`select public.record_academic_lesson_checkpoint('${a}',1,100)`);await reject(`select public.record_academic_lesson_checkpoint('${a}',2,50)`);
 await db.exec(`select public.record_academic_lesson_checkpoint('${b}',1,50);reset role;set role authenticated;select set_config('request.jwt.claim.sub','${a}',false)`);
 assert.equal((await db.query('select * from public.academic_lesson_checkpoints')).rows.length,1);checks++;
 await reject(`select public.record_academic_lesson_checkpoint('${b}',1,99)`);await reject(`update public.academic_lesson_checkpoints set reading_percent=99`);
 await db.exec(`reset role;update public.profiles set status='inactive' where id='${a}';set role authenticated`);
 assert.equal((await db.query('select * from public.academic_lesson_checkpoints')).rows.length,0);checks++;
 await db.exec('reset role;set role service_role');await reject(`select public.record_academic_lesson_checkpoint('${a}',1,99)`);
 console.log(`READING_CHECKPOINT_DB PASS ${checks} checks`);
}finally{await db.close();}
