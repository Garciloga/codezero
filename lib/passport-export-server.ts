import 'server-only';
import {randomUUID} from 'node:crypto';
import {workspaceUser} from './workspace-server';
import {createAdminSupabase} from './admin';
import {readWorkspacePages} from './workspace-pages';
import type {CompetencyEvidence,JobProfile} from './competency-matrix';
import {MAX_EXPORT_DAYS,buildPassportExport,decodeExportScope,exportTokenHash,newExportToken,passportExportEnabled,type ExportScope} from './passport-export';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (code?: string) => Error(code === '42501' ? 'FORBIDDEN' : 'EXPORT_UNAVAILABLE');

/** Holder creates an export with the RLS session; the token is returned ONCE. */
export async function createPassportExport(input: {organizationId: string|null; scope: ExportScope; days: number; requestId: string}) {
  if (!passportExportEnabled()) return null;
  const session = await workspaceUser(); if (!session) return null;
  if (!UUID.test(input.requestId) || !Number.isInteger(input.days) || input.days < 1 || input.days > MAX_EXPORT_DAYS) throw Error('INVALID_REQUEST');
  const {token, hash} = newExportToken(), id = randomUUID();
  const expiresAt = new Date(Date.now() + input.days * 86400000).toISOString();
  const {data, error} = await session.supabase.rpc('create_passport_export', {p_id: id, p_org: input.organizationId, p_scope: input.scope,
    p_format: 'json', p_token_hash: '\\x' + hash.toString('hex'), p_expires: expiresAt, p_request: input.requestId});
  if (error) throw /REQUEST_CONFLICT/.test(error.message ?? '') ? Error('REQUEST_CONFLICT') : fail(error.code);
  // A retried request does not reveal the earlier token again.
  return (data as {applied: boolean}).applied ? {id, token, expiresAt} : {id: (data as {id: string}).id, token: null, expiresAt: null};
}

export async function revokePassportExport(id: string) {
  if (!passportExportEnabled()) return null;
  const session = await workspaceUser(); if (!session) return null;
  if (!UUID.test(id)) throw Error('NOT_FOUND');
  const {error} = await session.supabase.rpc('revoke_passport_export', {p_id: id});
  if (error) throw /NOT_FOUND/.test(error.message ?? '') ? Error('NOT_FOUND') : fail(error.code);
  return {revoked: true};
}

/** Token holder view. Resolution (and its access log) happens in the database; only a
 * served export unlocks a read limited to the holder's own evidence in that context. */
export async function servePassportExport(token: unknown, now = new Date()) {
  if (!passportExportEnabled()) return null;
  const hash = exportTokenHash(token); if (!hash) return null;
  const admin = createAdminSupabase();
  const {data, error} = await admin.rpc('resolve_passport_export', {p_token_hash: '\\x' + hash.toString('hex')});
  if (error) throw fail();
  const r = data as {status: string; userId?: string; organizationId?: string|null; scope?: unknown; expiresAt?: string};
  const scope = decodeExportScope(r.scope);
  if (r.status !== 'served' || !r.userId || !scope || !r.expiresAt) return null;
  const org = r.organizationId ?? null;
  const history = await readWorkspacePages<CompetencyEvidence>((a, b) => {
    let q = admin.from('learning_evidence_history').select('id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at,reevaluation_of,critical_errors')
      .eq('user_id', r.userId!);
    q = org ? q.eq('organization_id', org) : q.is('organization_id', null);
    return q.order('observed_at').order('id').range(a, b);
  });
  const position = org ? await admin.from('organization_memberships').select('learning_position_key').eq('organization_id', org).eq('user_id', r.userId).maybeSingle()
    : await admin.from('profiles').select('learning_position_key').eq('id', r.userId).maybeSingle();
  const profiles = await admin.from('learning_job_profiles').select('position_key,version,weights,expected').order('version', {ascending: false});
  if (history.error || position.error || profiles.error) throw fail();
  const key = (position.data?.learning_position_key as string|null|undefined) ?? null;
  const profile = ((profiles.data ?? []) as JobProfile[]).find(p => p.position_key === key) ?? null;
  return buildPassportExport({userId: r.userId, organizationId: org, evidence: history.data ?? [], profile, scope, expiresAt: r.expiresAt, now});
}
