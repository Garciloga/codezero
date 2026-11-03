// Self-contained talent contract certification (PGlite). No network, no QA secrets, no production writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(900);
const A=id(1),B=id(2);
const rejects=async(sql,params,reason)=>assert.rejects(db.query(sql,params),e=>reason.split('|').some(r=>String(e?.message??e).includes(r)),'expected '+reason);
const pipeline=JSON.stringify([{key:'sourced',label:'Identificado',sla_days:3},{key:'offer',label:'Oferta',sla_days:5}]);
const vacancy=(vid,acc,extra='')=>db.query(`insert into public.talent_vacancies(id,account_id,title,operational_problem,seniority,work_mode,requirements,pipeline,updated_by${extra?','+extra.split('=')[0]:''})
 values($1,$2,'Jefe de almacén','Mermas del 8% en inventario mensual','Senior','onsite','{"skills":[]}',$3,$4${extra?','+extra.split('=')[1]:''})`,[vid,acc,pipeline,actor]);
try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon,authenticated,service_role;`);
 await db.exec(readFileSync('supabase/migrations/20261105120000_talent_crm_vacancies.sql','utf8'));
 const tables=['talent_accounts','talent_diagnoses','talent_service_contracts','talent_vacancies','talent_candidates','talent_work_logs','talent_timeline','talent_account_members'];
 for(const t of tables){
  const p=(await db.query(`select has_table_privilege('anon','public.${t}','SELECT') a,has_table_privilege('authenticated','public.${t}','SELECT') m,
   has_table_privilege('service_role','public.${t}','SELECT') s,(select relrowsecurity from pg_class where oid='public.${t}'::regclass) rls`)).rows[0];
  assert.deepEqual(p,{a:false,m:false,s:true,rls:true},t);
 }
 console.log('PASS RLS on and no client grants on '+tables.length+' tables');

 await db.exec('set role service_role');
 for(const [acc,name] of [[A,'Cliente A'],[B,'Cliente B']])
  await db.query(`insert into public.talent_accounts(id,account_id,name,owner_id,updated_by) values($1,$1,$2,$3,$3)`,[acc,name,actor]);
 await rejects(`insert into public.talent_accounts(id,account_id,name,owner_id,updated_by) values($1,$2,'X',$3,$3)`,[id(3),A,actor],'check');
 await db.query(`insert into public.talent_service_contracts(id,account_id,tier,exclusive,max_active_vacancies,starts_on,updated_by) values($1,$2,'professional',true,3,'2026-11-01',$3)`,[id(20),A,actor]);
 await rejects(`insert into public.talent_service_contracts(id,account_id,tier,exclusive,max_active_vacancies,starts_on,updated_by) values($1,$2,'essential',true,1,'2026-11-01',$3)`,[id(21),B,actor],'check');
 await rejects(`insert into public.talent_service_contracts(id,account_id,tier,exclusive,max_active_vacancies,starts_on,updated_by) values($1,$2,'professional',false,3,'2026-11-01',$3)`,[id(22),A,actor],'duplicate');
 await vacancy(id(30),A);
 // Cross-client links are rejected by composite foreign keys.
 await rejects(`insert into public.talent_vacancies(id,account_id,contract_id,title,operational_problem,seniority,work_mode,requirements,pipeline,updated_by)
  values($1,$2,$3,'Analista','Problema operativo de prueba','Mid','remote','{}',$4,$5)`,[id(31),B,id(20),pipeline,actor],'foreign key');
 await rejects(`insert into public.talent_candidates(id,account_id,vacancy_id,display_name,stage,stage_entered_at,updated_by) values($1,$2,$3,'Ana','sourced',now(),$4)`,[id(40),B,id(30),actor],'foreign key');
 await rejects(`insert into public.talent_work_logs(id,account_id,vacancy_id,kind,minutes,logged_on,updated_by) values($1,$2,$3,'sourcing',30,'2026-11-03',$4)`,[id(41),B,id(30),actor],'foreign key');
 await rejects(`update public.talent_vacancies set account_id=$1,version=version+1 where id=$2`,[B,id(30)],'');
 console.log('PASS composite foreign keys reject cross-client references');

 await rejects(`update public.talent_vacancies set title='Otro' where id=$1`,[id(30)],'VERSION_CONFLICT');
 await rejects(`update public.talent_vacancies set status='sourcing',version=2 where id=$1`,[id(30)],'INVALID_TRANSITION');
 await db.query(`update public.talent_vacancies set status='cancelled',status_reason='Cliente pospone',closed_at=now(),version=2,updated_by=$2 where id=$1`,[id(30),actor]);
 await rejects(`update public.talent_vacancies set status='archived',version=3 where id=$1`,[id(30)],'check');
 await db.query(`update public.talent_vacancies set status='archived',archived_at=now(),version=3,updated_by=$2 where id=$1`,[id(30),actor]);
 await rejects(`update public.talent_vacancies set title='Cambio',version=4 where id=$1`,[id(30)],'ARCHIVED_IMMUTABLE');
 await rejects(`delete from public.talent_vacancies where id=$1`,[id(30)],'permission denied|NO_DELETE');
 console.log('PASS versioning, state machine and safe archive');

 const tl=(await db.query(`select action,data from public.talent_timeline where account_id=$1 and entity_id=$2 order by at,action`,[A,id(30)])).rows;
 assert.deepEqual(tl.map(r=>r.action).sort(),['vacancy.created','vacancy.status','vacancy.status']);
 assert.ok(tl.some(r=>r.data.to==='cancelled'&&r.data.reason==='Cliente pospone'));
 assert.equal((await db.query(`select count(*)::int n from public.talent_timeline where account_id=$1`,[B])).rows[0].n,1);
 await rejects(`update public.talent_timeline set action='x'`,[],'permission denied|TIMELINE_APPEND_ONLY');
 await rejects(`delete from public.talent_timeline`,[],'permission denied|TIMELINE_APPEND_ONLY');
 console.log('PASS atomic, per-client, append-only timeline');
 await db.exec('reset role');
 // Even the table owner cannot rewrite history: triggers block it below the grant layer.
 await rejects(`update public.talent_timeline set action='x'`,[],'TIMELINE_APPEND_ONLY');
 await rejects(`delete from public.talent_vacancies`,[],'NO_DELETE');
 console.log('PASS owner-level append-only and no-delete triggers');
}finally{await db.close();}
