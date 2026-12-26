import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const sql=await readFile(new URL('../supabase/migrations/20261028090238_p0_support_ticket_plan_snapshot.sql',import.meta.url),'utf8');
test('existing support table captures trusted creation plan, preserves history and forbids reassignment',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;
   create table profiles(id text primary key,plan_name text);
   create table support_tickets(id integer primary key,user_id text references profiles(id),created_at timestamptz default now());
   insert into profiles values('u','starter'),('other','pro');
   insert into support_tickets(id,user_id) values(1,'u');`);
  await db.exec(sql);
  await db.exec(`insert into support_tickets(id,user_id,plan_at_creation) values(2,'u','enterprise');update profiles set plan_name='pro' where id='u'`);
  const {rows}=await db.query('select id,plan_at_creation from support_tickets order by id');
  assert.deepEqual(rows,[{id:1,plan_at_creation:null},{id:2,plan_at_creation:'starter'}]);
  for(const change of ["plan_at_creation='pro'","user_id='other'","created_at=created_at+interval '1 day'"])await assert.rejects(db.exec('update support_tickets set '+change+' where id=2'),/TICKET_HISTORY_IMMUTABLE/);
  await db.exec('set role authenticated');
  await assert.rejects(db.exec("insert into support_tickets(id,user_id) values(3,'u')"),/permission denied/);
 }finally{await db.close();}
});
