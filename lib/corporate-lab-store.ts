import {LAB_CASE_TEMPLATES,templateCompetencies} from './corporate-lab.ts';

/** C4 · Thin adapter over the DRAFT lab RPCs (signed-in RLS client; identity is
 * auth.uid() in the database). Validates against the approved template catalog first.
 * Off by default (GARCILOGA_CORPORATE_LAB). Never creates assignments or evidence. */
export const corporateLabEnabled = (env: Record<string, string|undefined> = process.env) => env.GARCILOGA_CORPORATE_LAB === '1';
type Rpc = {rpc(name: string, args: Record<string, unknown>): PromiseLike<{data: unknown; error: {code?: string; message?: string}|null}>};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KNOWN = ['FORBIDDEN','NOT_FOUND','REQUEST_CONFLICT','PROPOSAL_EXISTS','ALREADY_DECIDED','REVISION_CONFLICT','RUN_CLOSED','UNKNOWN_CRITERION','UNKNOWN_TEMPLATE','OUTCOME_EXISTS'];
async function call(client: Rpc, name: string, args: Record<string, unknown>) {
  const {data, error} = await client.rpc(name, args);
  if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : KNOWN.find(k => (error.message ?? '').includes(k)) ?? 'LAB_UNAVAILABLE');
  return data as Record<string, unknown>;
}
const template = (key: string, version: number) => {
  const t = LAB_CASE_TEMPLATES.find(x => x.templateKey === key && x.version === version);
  if (!t) throw Error('UNKNOWN_TEMPLATE');
  return t;
};
const ids = (...v: unknown[]) => { if (v.some(x => typeof x !== 'string' || !UUID.test(x))) throw Error('INVALID_REQUEST'); };

export async function proposeLabAssignment(client: Rpc, p: {id: string; organizationId: string; userId: string; templateKey: string; templateVersion: number; competencies: string[]; requestId: string}) {
  ids(p.id, p.organizationId, p.userId, p.requestId);
  const allowed = templateCompetencies(template(p.templateKey, p.templateVersion)) as string[];
  if (!p.competencies.length || p.competencies.some(k => !allowed.includes(k)) || new Set(p.competencies).size !== p.competencies.length) throw Error('INVALID_REQUEST');
  return call(client, 'propose_lab_assignment', {p_id: p.id, p_org: p.organizationId, p_user: p.userId, p_template: p.templateKey,
    p_version: p.templateVersion, p_competencies: p.competencies, p_request: p.requestId});
}
export async function decideLabProposal(client: Rpc, id: string, decision: 'accepted'|'discarded') {
  ids(id); if (decision !== 'accepted' && decision !== 'discarded') throw Error('INVALID_REQUEST');
  return call(client, 'decide_lab_proposal', {p_id: id, p_decision: decision});
}
export async function openLabRun(client: Rpc, r: {id: string; organizationId: string; templateKey: string; templateVersion: number; participants: string[]}) {
  ids(r.id, r.organizationId, ...r.participants); template(r.templateKey, r.templateVersion);
  if (!r.participants.length || r.participants.length > 50) throw Error('INVALID_REQUEST');
  return call(client, 'open_lab_run', {p_id: r.id, p_org: r.organizationId, p_template: r.templateKey, p_version: r.templateVersion, p_participants: r.participants});
}
export async function recordLabReview(client: Rpc, r: {runId: string; userId: string; criterionKey: string; decision: 'meets'|'partially'|'not_yet'; feedback: string; expectedRevision: number}) {
  ids(r.runId, r.userId);
  if (!['meets','partially','not_yet'].includes(r.decision) || !r.feedback.trim() || r.feedback.length > 2000 || !Number.isInteger(r.expectedRevision) || r.expectedRevision < 0) throw Error('INVALID_REQUEST');
  return call(client, 'record_lab_review', {p_run: r.runId, p_user: r.userId, p_criterion: r.criterionKey, p_decision: r.decision, p_feedback: r.feedback, p_expected: r.expectedRevision});
}
export async function recordLabSharedOutcome(client: Rpc, runId: string, summary: string) {
  ids(runId); if (!summary.trim() || summary.length > 2000) throw Error('INVALID_REQUEST');
  return call(client, 'record_lab_shared_outcome', {p_run: runId, p_summary: summary});
}
