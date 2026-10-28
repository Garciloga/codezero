import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/local_qa_drafts/p0_discount_checkout_reservations.DRAFT.sql',import.meta.url),'utf8');
test('reservation SQL remains unapplied and has no checkout or capture RPC',()=>{
 assert.match(sql,/P0 DRAFT ONLY/);
 assert.match(sql,/DO NOT APPLY TO QA OR PRODUCTION/);
 assert.doesNotMatch(sql,/\bcreate or replace function public\.p0_discount_capture/);
 assert.match(sql,/There is intentionally NO capture function/);
});
test('reservations are private and service-role only',()=>{
 assert.match(sql,/alter table public\.p0_discount_checkout_reservations enable row level security/);
 assert.match(sql,/revoke all on table public\.p0_discount_checkout_reservations from public, anon, authenticated/);
 for(const name of ['reserve','release']){
  assert.match(sql,new RegExp('revoke all on function public\\.p0_discount_'+name+'_checkout'));
  assert.match(sql,new RegExp('grant execute on function public\\.p0_discount_'+name+'_checkout'));
 }
 assert.doesNotMatch(sql,/\bcreate policy\b/i);
});
test('reservation capacity is serialized and accounts for outstanding redemptions',()=>{
 assert.match(sql,/where id=p_grant_id for update/);
 assert.match(sql,/pending_count from public\.p0_discount_checkout_reservations/);
 assert.match(sql,/g\.redemptions \+ pending_count/);
 assert.match(sql,/DISCOUNT_CAPACITY_EXHAUSTED/);
 assert.match(sql,/status='reserved' and expires_at>present_time/);
});
test('reservation requires tenant membership and active organization',()=>{
 assert.match(sql,/m\.user_id=p_actor and m\.active=true and o\.active=true/);
 assert.match(sql,/g\.target_user_id is distinct from p_actor/);
 assert.match(sql,/p\.id=p_actor and p\.status='active' and p\.deleted_at is null/);
});
test('release is scoped, idempotent, and cannot touch captured purchases',()=>{
 assert.match(sql,/known\.user_id is distinct from p_actor/);
 assert.match(sql,/locked\.user_id is distinct from p_actor/);
 assert.match(sql,/if locked\.status='captured'/);
 assert.match(sql,/if locked\.status='released' then return true/);
 assert.match(sql,/where id=known\.grant_id for update/);
});
test('replay requires identical active reservation and request is globally unique',()=>{
 assert.match(sql,/checkout_request_id uuid not null unique/);
 assert.match(sql,/r\.grant_id=p_grant_id and r\.user_id=p_actor and r\.plan_name=p_plan/);
 assert.match(sql,/DISCOUNT_CHECKOUT_REQUEST_CONFLICT/);
});


test('reservation lifetime is capped at both 15 minutes and grant expiry',()=>{
 assert.match(sql,/least\(present_time\+interval '15 minutes',coalesce\(g\.expires_at,'infinity'::timestamptz\)\)/);
 assert.match(sql,/g\.expires_at<=present_time/);
 assert.match(sql,/constraint p0_checkout_reservation_window check \(expires_at > created_at\)/);
});
