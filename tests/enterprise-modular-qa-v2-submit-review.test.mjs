import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_SUBMIT_REVIEW_QA_ONLY_20261106.sql');
test('sequential v2 manager submit is scoped by signed annual and last paid increase',()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.enterprise_qa_seat_v2_submit\(/);
 assert.match(sql,/m\.organization_id=p_org AND m\.user_id=p_manager/);
 assert.match(sql,/q\.current_revision=p_revision/);
 assert.match(sql,/enterprise_modular_test_paid_terms t/);
 assert.match(sql,/t\.paid_through=p_paid_through/);
 assert.match(sql,/t\.stripe_price_id=p_price/);
 assert.match(sql,/a\.annual_invoice_id=p_annual_invoice/);
 assert.match(sql,/a\.requested_seats,a\.stripe_invoice_id/);
 assert.match(sql,/r\.sequence_no=p_sequence-1/);
 assert.match(sql,/QA_SEAT_V2_PREDECESSOR_NOT_SIGNED/);
 assert.match(sql,/QA_SEAT_V2_PENDING_RESERVATION/);
});
test('manager cannot double-submit, forge a different invoice or silently raise seats',()=>{
 assert.match(sql,/pg_catalog\.pg_advisory_xact_lock/);
 assert.match(sql,/QA_SEAT_V2_SUBMIT_IDEMPOTENCY_CONFLICT/);
 assert.match(sql,/QA_SEAT_V2_COMPETING_REQUEST/);
 assert.match(sql,/v_old\.approved_maximum_cents=p_approved_maximum/);
 assert.match(sql,/p_new_seats<=p_old_seats/);
 assert.match(sql,/p_annual_invoice=p_predecessor_invoice/);
 assert.match(sql,/p_approved_maximum IS NULL OR p_approved_maximum<=0/);
});
test('only a separate platform owner may approve a fresh quote in QA',()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.enterprise_qa_seat_v2_decide\(/);
 assert.match(sql,/i\.platform_owner_id=p_owner AND i\.enabled/);
 assert.match(sql,/v_req\.consent_by=p_owner/);
 assert.match(sql,/v_req\.submitted_at<clock_timestamp\(\)-interval '15 days'/);
 assert.match(sql,/q\.current_revision=v_req\.quote_revision/);
 assert.match(sql,/QA_SEAT_V2_REVIEW_CONFLICT/);
 assert.match(sql,/QA_SEAT_V2_REVIEW_REQUEST_UNAVAILABLE/);
});
test('functions are service-only and return no billing or grant permission',()=>{
 assert.match(sql,/SECURITY INVOKER/g);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.enterprise_qa_seat_v2_submit/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.enterprise_qa_seat_v2_decide/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.enterprise_qa_seat_v2_submit/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.enterprise_qa_seat_v2_decide/);
 assert.equal((sql.match(/'mayCallStripe',false/g)??[]).length>=4,true);
 assert.equal((sql.match(/'grantsEntitlements',false/g)??[]).length>=4,true);
 assert.doesNotMatch(sql,/stripe\.subscriptions\.update|organization_module_entitlements|DROP TABLE|TRUNCATE|refunds\.create/);
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(runner,/enterprise-modular-qa-v2-submit-review\.test\.mjs/);
});
