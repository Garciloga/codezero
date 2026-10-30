import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const alice='00000000-0000-4000-8000-000000000001';
const bob='00000000-0000-4000-8000-000000000002';

test('Nara FAQ and support RLS keeps unrelated clients isolated in PostgreSQL',async()=>{
  const db=new PGlite();
  const impersonate=async(actor,fn)=>{
    await db.exec('begin; set local role authenticated;');
    await db.query('select set_config($1,$2,true)', ['request.jwt.claim.sub',actor]);
    try{
      const result=await fn();
      await db.exec('commit;');
      return result;
    }catch(e){await db.exec('rollback;');throw e;}
  };
  try{
    await db.exec(String.raw`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema public,auth to anon,authenticated,service_role;
      insert into auth.users values
        ('00000000-0000-4000-8000-000000000001'),
        ('00000000-0000-4000-8000-000000000002');`);
    await db.exec(read('supabase/migrations/040_add_support_system_s1.sql'));
    await db.exec(read('supabase/migrations/20261007225000_support_backend_only_writes.sql'));
    await db.exec(String.raw`
      insert into public.support_tickets(user_id,subject,description,category)
      values ('00000000-0000-4000-8000-000000000001','Alice case','Alice private support details','tecnico'),
             ('00000000-0000-4000-8000-000000000002','Bob case','Bob private support details','tecnico');
      insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body)
      select id,user_id,'user','Private ticket message' from public.support_tickets;
      insert into public.support_faqs(slug,question,answer,category,status)
      values ('hidden-nara-qa','Sensitive unpublished FAQ','Do not disclose','Cuenta','draft');
    `);
    for(const [actor,own,other] of [[alice,'Alice case','Bob case'],[bob,'Bob case','Alice case']]){
      const rows=await impersonate(actor,async()=>{
        const tickets=(await db.query('select subject from public.support_tickets order by id')).rows;
        const messages=(await db.query('select body from public.support_ticket_messages')).rows;
        const faqs=(await db.query('select slug from public.support_faqs')).rows;
        return {tickets,messages,faqs};
      });
      assert.deepEqual(rows.tickets.map(r=>r.subject),[own]);
      // Even if another ticket ID or owner identity is guessed, RLS must suppress it.
      const hidden=await impersonate(actor,async()=>db.query(
        'select id from public.support_tickets where subject=$1',[other]));
      assert.deepEqual(hidden.rows,[]);
      const ownMessageOwner=await impersonate(actor,async()=>db.query(
        'select m.sender_user_id from public.support_ticket_messages m order by m.id'));
      assert.deepEqual(ownMessageOwner.rows.map(row=>row.sender_user_id),[actor]);
      assert.equal(rows.messages.length,1);
      assert.ok(rows.faqs.length>0);
      assert.ok(!rows.faqs.some(r=>r.slug==='hidden-nara-qa'));
      assert.ok(!rows.tickets.some(r=>r.subject===other));
    }
    await impersonate(alice,async()=>{
      await assert.rejects(db.query(`insert into public.support_tickets(user_id,subject,description)
        values ($1,'Direct client write','Should be blocked by backend-only policy')`,[alice]),/permission denied/i);
    });
    // Authenticated users cannot bypass the server RPC by writing messages directly.
    await impersonate(bob,async()=>{
      await assert.rejects(db.query(
        "insert into public.support_ticket_messages(ticket_id,sender_user_id,sender_role,body) values (1,$1,'user','unauthorized direct message')",
        [bob]),/permission denied/i);
    });
    await impersonate(bob,async()=>{
      await assert.rejects(db.query(
        "update public.support_tickets set subject='Bypassed' where user_id=$1",[bob]),/permission denied/i);
    });
    await db.exec('begin; set local role anon;');
    const faqRows=(await db.query('select slug from public.support_faqs')).rows;
    assert.ok(!faqRows.some(r=>r.slug==='hidden-nara-qa'));
    await assert.rejects(db.query('select id from public.support_tickets'),/permission denied/i);
    // The failed statement aborts the transaction; use a new one for messages.
    await db.exec('rollback; begin; set local role anon;');
    await assert.rejects(db.query('select id from public.support_ticket_messages'),/permission denied/i);
    await db.exec('rollback;');
  }finally{await db.close();}
});
