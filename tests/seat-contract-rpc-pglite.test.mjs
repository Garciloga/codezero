import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Disposable in-memory PostgreSQL, not an external Supabase database.
// Executes the exact DRAFT function + permissions, with the minimal fixture
// tables/services needed for the existing-organization branch only.
// This does NOT validate Stripe, RLS with real JWTs, or cross-service races.
test("RPC fences delayed enterprise subscription events in disposable PostgreSQL",async()=>{
  const db=new PGlite();
  const org="11111111-1111-4111-8111-111111111111";
  const owner="22222222-2222-4222-8222-222222222222";
  const order="33333333-3333-4333-8333-333333333333";
  try{
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema codezero_private;
      create table public.profiles(id uuid primary key,role text,status text);
      create table public.organizations(id uuid primary key,name text);
      create table public.company_seat_orders(
        id uuid primary key,requester_id uuid,organization_id uuid,
        stripe_subscription_id text,stripe_customer_id text,
        plan_name text,requested_seats integer,status text,updated_at timestamptz
      );
      create table public.organization_contracts(
        organization_id uuid primary key,reference text unique,seat_limit integer,
        plan_name text,valid_until timestamptz,active boolean,recorded_by uuid,
        updated_at timestamptz default now()
      );
      create function codezero_private.company_verified_email(uuid)
        returns text language sql as $$ select 'qa-verified@example.test'::text $$;
      create function public.company_seat_usage(uuid)
        returns integer language sql as $$ select 0::integer $$;
    `);
    const draft=fs.readFileSync(
      "supabase/local_qa_drafts/20261013_seat_contract_reference_fence.DRAFT.sql","utf8"
    );
    assert.match(draft,/create or replace function public\.sync_company_seat_subscription/);
    assert.match(draft,/where organization_id=org for update/);
    assert.match(draft,/SEAT_CONTRACT_SUBSCRIPTION_MISMATCH/);
    await db.exec(draft);
    // All identifiers and subscriptions in this fixture are fictitious.
    await db.query("insert into public.profiles values ($1,'student','active')",[owner]);
    await db.query("insert into public.organizations values ($1,'Fixture enterprise')",[org]);
    await db.query(
      `insert into public.company_seat_orders
        (id,requester_id,organization_id,stripe_subscription_id,stripe_customer_id,
         plan_name,requested_seats,status,updated_at)
        values($1,$2,$3,'sub_old_fixture','cus_fixture','starter',5,'active',now())`,
      [order,owner,org]
    );
    await db.query(
      `insert into public.organization_contracts
        (organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by)
        values ($1,'sub_old_fixture',5,'starter',now()+interval '30 days',true,$2)`,
      [org,owner]
    );

    const same=await db.query(
      `select public.sync_company_seat_subscription
      ($1,'sub_old_fixture','cus_fixture','starter',5,
       now()+interval '30 days',true,true) as organization_id`,
      [order]
    );
    assert.equal(same.rows[0].organization_id,org);

    // An external audited relink, represented as a QA fixture, has replaced
    // the contract while the old Stripe subscription still sends events.
    await db.query(
      `update public.organization_contracts set reference='sub_new_fixture',
       seat_limit=12,plan_name='pro',active=true,
       valid_until=now()+interval '90 days' where organization_id=$1`,[org]
    );
    await assert.rejects(
      ()=>db.query(
        `select public.sync_company_seat_subscription
        ($1,'sub_old_fixture','cus_fixture','starter',5,
         now()+interval '30 days',false,true)`,[order]
      ),
      /SEAT_CONTRACT_SUBSCRIPTION_MISMATCH/
    );
    const after=await db.query(
      "select reference,seat_limit,plan_name,active from public.organization_contracts where organization_id=$1",
      [org]
    );
    assert.deepEqual(after.rows[0],{
      reference:"sub_new_fixture",seat_limit:12,plan_name:"pro",active:true
    });
    // The old order cannot silently claim the new subscription; re-linking
    // requires an explicit audited procedure outside this webhook.
    await assert.rejects(
      ()=>db.query(
        `select public.sync_company_seat_subscription
        ($1,'sub_new_fixture','cus_fixture','pro',12,
         now()+interval '90 days',true,true)`,[order]
      ),/INVALID_ORDER/
    );
    await db.query(
      "update public.company_seat_orders set stripe_subscription_id='sub_new_fixture' where id=$1",
      [order]
    );
    const linked=await db.query(
      `select public.sync_company_seat_subscription
      ($1,'sub_new_fixture','cus_fixture','pro',12,
       now()+interval '90 days',true,true) as organization_id`,[order]
    );
    assert.equal(linked.rows[0].organization_id,org);
    const updated=await db.query(
      "select reference,seat_limit,plan_name,active from public.organization_contracts where organization_id=$1",
      [org]
    );
    assert.deepEqual(updated.rows[0],{
      reference:"sub_new_fixture",seat_limit:12,plan_name:"pro",active:true
    });
    // Permission boundary on the DRAFT replacement stays service-only.
    const permissions=await db.query(`
      select has_function_privilege('anon',
        'public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)',
        'execute') as anonymous_allowed,
       has_function_privilege('authenticated',
        'public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)',
        'execute') as user_allowed,
       has_function_privilege('service_role',
        'public.sync_company_seat_subscription(uuid,text,text,text,integer,timestamptz,boolean,boolean)',
        'execute') as service_allowed
    `);
    assert.equal(permissions.rows[0].anonymous_allowed,false);
    assert.equal(permissions.rows[0].user_allowed,false);
    assert.equal(permissions.rows[0].service_allowed,true);
  }finally{
    await db.close();
  }
});
