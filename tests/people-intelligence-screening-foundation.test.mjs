import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const performance=readFileSync(new URL('../supabase/migrations/20261118183000_perf_external_feedback_foundation.sql',import.meta.url),'utf8');
const screening=readFileSync(new URL('../supabase/migrations/20261118184000_screening_background_foundation.sql',import.meta.url),'utf8');
const spec=readFileSync(new URL('../docs/product/people-intelligence-screening-background.md',import.meta.url),'utf8');

test('guest invitations are token-scoped, expiring and single-submit',()=>{
 assert.match(performance,/sha256\(convert_to\(v_token,'UTF8'\)\)/);
 assert.match(performance,/status='pending' and expires_at>now\(\)/);
 assert.match(performance,/for update;/);
 assert.match(performance,/insert into public\.perf_external_submissions/);
 assert.match(performance,/update public\.perf_external_invitations set status='submitted'/);
 assert.match(performance,/grant execute on function public\.perf_external_submit\(text,jsonb,text\) to anon,authenticated/);
 assert.match(performance,/revoke all on public\.perf_external_invitations, public\.perf_external_submissions from public,anon,authenticated/);
});
test('no individual guest scores are directly exposed to app users',()=>{
 assert.doesNotMatch(performance,/grant select on public\.perf_external_submissions to (?:anon|authenticated)/);
 assert.match(performance,/if v_count<3 then return jsonb_build_object\('visible',false,'minimum',3\)/);
 assert.match(performance,/codezero_private\.perf_is_org_admin\(c\.organization_id\)/);
});
test('screening requires candidate consent before any check updates',()=>{
 assert.match(screening,/consent_state text not null default 'pending'/);
 assert.match(screening,/c\.consent_state<>'granted'/);
 assert.match(screening,/p_action not in \('grant','decline','withdraw'\)/);
 assert.match(screening,/status='cancelled',updated_at=now\(\)/);
 assert.match(screening,/SCREENING_CHECKS_UNRESOLVED/);
});
test('screening data is tenant-gated and no direct guest table access',()=>{
 assert.match(screening,/screening_is_admin\(organization_id\)/);
 assert.match(screening,/revoke all on public\.screening_cases,public\.screening_checks,public\.screening_audit_events from public,anon,authenticated/);
 assert.match(screening,/grant select on public\.screening_cases,public\.screening_checks,public\.screening_audit_events to authenticated/);
 assert.match(screening,/grant execute on function public\.screening_candidate_consent\(text,text\) to anon,authenticated/);
 assert.doesNotMatch(screening,/grant (?:insert|update|delete) on public\.screening_/);
});
test('product spec warns about government links and employment privacy',()=>{
 for (const value of ['www.gob.mx/curp','www.imss.gob.mx','siurp.sep.gob.mx','No investigar familiares','antecedentes penales']) {
  assert.ok(spec.includes(value),value);
 }
});
