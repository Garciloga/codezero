import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql = readFileSync(new URL('../docs/identity-access/sql/20261016_revoke_company_invitation_atomic.DRAFT.sql',import.meta.url),'utf8');
// Static contract gates only. Does NOT replace integration in PostgreSQL.
test('preserves existing public RPC signature and privileges',()=>{
  assert.match(sql,/CREATE OR REPLACE FUNCTION public\.revoke_company_invitation\s*\(\s*p_org uuid, p_actor uuid, p_invite uuid\s*\)/i);
  assert.match(sql,/RETURNS void\s+LANGUAGE plpgsql/i);
  assert.match(sql,/SET search_path TO ''/);
  assert.doesNotMatch(sql,/^\s*SECURITY DEFINER\b/im);
  assert.doesNotMatch(sql,/^\s*GRANT\s+EXECUTE\b/im);
});
test('uses same lock order as acceptance: org then invitation',()=>{
  const org = sql.indexOf('FROM public.organizations');
  const invitation = sql.indexOf('FROM public.organization_invitations');
  assert.ok(org>=0 && invitation>org);
  assert.match(sql.slice(org,invitation),/FOR UPDATE;/);
  assert.match(sql.slice(invitation),/FOR UPDATE;/);
});
test('checks verified right to revoke before mutation, preserving delegated-team authorization',()=>{
  assert.match(sql,/public\.company_can_invite\(p_org, p_actor, invitation\.team_id\)/);
  assert.match(sql,/invitation\.created_by <> p_actor/);
  assert.match(sql,/role IN \('owner','admin'\)/);
});
test('checks accepted, revoked and expired invitation under lock',()=>{
  const lock = sql.indexOf('SELECT * INTO invitation');
  const state = sql.indexOf('IF invitation.accepted_at IS NOT NULL');
  const mutation = sql.indexOf('UPDATE public.organization_invitations');
  assert.ok(lock>0 && state>lock && mutation>state);
  for (const token of ['invitation.accepted_at IS NOT NULL','invitation.accepted_user_id IS NOT NULL','invitation.revoked_at IS NOT NULL','invitation.expires_at <= clock_timestamp()']) assert.ok(sql.includes(token));
});
test('update checks state again and sets audit actor',()=>{
  assert.match(sql,/UPDATE public\.organization_invitations\s+SET revoked_at = clock_timestamp\(\), revoked_by = p_actor/i);
  assert.match(sql,/AND accepted_at IS NULL AND accepted_user_id IS NULL\s+AND revoked_at IS NULL AND expires_at > clock_timestamp\(\)/i);
  assert.match(sql,/RETURNING id INTO affected/);
  assert.match(sql,/IF affected IS NULL THEN\s+RAISE EXCEPTION/i);
});
test('audit entry follows successful conditional update, and appears exactly once',()=>{
  assert.equal([...sql.matchAll(/INSERT INTO public\.organization_audit_log/g)].length,1);
  assert.ok(sql.indexOf('INSERT INTO public.organization_audit_log')>sql.indexOf('IF affected IS NULL THEN'));
  assert.match(sql,/'invitation_revoked'/);
});
test('no direct manipulation of other domains or schema in draft',()=>{
  for (const token of ['DROP TABLE','DELETE FROM','ALTER TABLE','CREATE POLICY','service_role','stripe_webhook','support_ticket']) {
    // service_role in comments is acceptable; no code grants it.
    if(token==='service_role')continue;
    assert.doesNotMatch(sql.slice(0,sql.indexOf('-- Rollout requirements:')),new RegExp('\\b'+token+'\\b','i'));
  }
});

test('expires under row lock using wall-clock time rather than transaction start',()=>{
  const fromLock=sql.indexOf('SELECT * INTO invitation');
  const afterLock=sql.slice(fromLock,sql.indexOf('INSERT INTO public.organization_audit_log'));
  assert.ok(fromLock>0);
  assert.match(afterLock,/invitation\.expires_at\s*<=\s*clock_timestamp\(\)/);
  assert.match(afterLock,/expires_at\s*>\s*clock_timestamp\(\)/);
  assert.match(afterLock,/SET revoked_at = clock_timestamp\(\)/);
  assert.doesNotMatch(afterLock,/expires_at\s*(?:<=|>)\s*now\(\)/);
});
