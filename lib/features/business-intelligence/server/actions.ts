import 'server-only';
import {randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../../../admin';
import {can, buildEvent, type BusinessContext, type Capability, OWN_EVENT_TYPES} from '../domain/contract';
import {str, num, oneOf, date, uuid, json, ValidationError} from '../domain/validate';
import {validateTemplate, scoreAudit, type CriterionScore, type Criterion} from '../domain/quality';
import {healthScore, RELATIONSHIP, DEFAULT_INDICATORS} from '../domain/health';
import {validateRequirements, matchProfile, REVIEW_DECISIONS, COMPETENCIES} from '../domain/talent';
import {parseMetricImport} from '../domain/process';
import {classify, FEEDBACK_KINDS, FEEDBACK_STATES, type VoiceRule} from '../domain/voice';
import {findService, buildQuote, canMove, REQUEST_STATES, type RequestState} from '../domain/services';

export class ActionError extends Error { status: number; constructor(status: number, code: string) { super(code); this.status = status; } }
type Src = {get(k: string): unknown};
type Handler = {cap: Capability; run(ctx: BusinessContext, f: Src, db: ReturnType<typeof createAdminSupabase>): Promise<{id?: string; module: string}>};

const ok = <T>(r: {data: T; error: unknown}) => { if (r.error) throw new ActionError(503, 'DB'); return r.data; };
async function owned(db: any, table: string, id: string, org: string, cols = '*') {
 const r = await db.from(table).select(cols).eq('id', id).eq('organization_id', org).maybeSingle();
 if (r.error) throw new ActionError(503, 'DB'); if (!r.data) throw new ActionError(404, 'NOT_FOUND'); return r.data;
}
async function isMember(db: any, org: string, user: string) {
 const r = await db.from('organization_memberships').select('user_id').eq('organization_id', org).eq('user_id', user).eq('active', true).maybeSingle();
 if (r.error) throw new ActionError(503, 'DB'); return Boolean(r.data);
}
async function emit(db: any, ctx: BusinessContext, type: typeof OWN_EVENT_TYPES[number], rtype: string, rid: string, payload: Record<string, unknown>) {
 const e = buildEvent(randomUUID(), type, ctx.organizationId, rtype, rid, payload);
 ok(await db.from('business_intel_events').insert({id: e.id, organization_id: e.organizationId, event_type: e.eventType, resource_type: e.resourceType, resource_id: e.resourceId, occurred_at: e.occurredAt, payload: e.payload}));
}
const today = () => new Date().toISOString().slice(0, 10);

export const HANDLERS: Record<string, Handler> = {
 // ---- shared actions
 'action.create': {cap: 'bi.read', async run(ctx, f, db) {
  const module = oneOf(f, 'module', ['quality','health','process','voice','services'] as const);
  const needed: Record<string, Capability> = {quality: 'quality.write', health: 'health.write', process: 'process.write', voice: 'voice.write', services: 'services.manage'};
  if (!can(ctx, needed[module])) throw new ActionError(403, 'FORBIDDEN');
  const owner = uuid(f, 'owner_id', true); if (owner && !(await isMember(db, ctx.organizationId, owner))) throw new ValidationError('owner_id');
  const row = ok(await db.from('business_intel_actions').insert({organization_id: ctx.organizationId, module, resource_id: uuid(f, 'resource_id', true), title: str(f, 'title', 3, 160), detail: str(f, 'detail', 0, 2000, true), owner_id: owner ?? ctx.actorId, due_on: date(f, 'due_on', true), metric: str(f, 'metric', 2, 60, true) || null, baseline: num(f, 'baseline', -1e9, 1e9, true), created_by: ctx.actorId}).select('id').single()) as any;
  return {id: row.id, module};
 }},
 'action.update': {cap: 'bi.read', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const a = await owned(db, 'business_intel_actions', id, ctx.organizationId);
  const needed: Record<string, Capability> = {quality: 'quality.write', health: 'health.write', process: 'process.write', voice: 'voice.write', services: 'services.manage'};
  if (!can(ctx, needed[a.module]) && a.owner_id !== ctx.actorId) throw new ActionError(403, 'FORBIDDEN');
  const status = oneOf(f, 'status', ['open','in_progress','done','cancelled'] as const);
  const result = num(f, 'result', -1e9, 1e9, true);
  ok(await db.from('business_intel_actions').update({status, result, outcome: str(f, 'outcome', 0, 2000, true), updated_at: new Date().toISOString()}).eq('id', id).eq('organization_id', ctx.organizationId));
  if (status === 'done' && a.module === 'process') await emit(db, ctx, 'process.improvement.completed', 'business_intel_action', id, {metric: a.metric, baseline: a.baseline, result});
  return {id, module: a.module};
 }},
 // ---- F2.1 Quality
 'quality.template.create': {cap: 'quality.write', async run(ctx, f, db) {
  const criteria = validateTemplate(json(f, 'criteria', 8000));
  const r = ok(await db.from('business_intel_quality_templates').insert({organization_id: ctx.organizationId, name: str(f, 'name', 3, 120), criteria, created_by: ctx.actorId}).select('id').single()) as any;
  return {id: r.id, module: 'quality'};
 }},
 'quality.audit.create': {cap: 'quality.write', async run(ctx, f, db) {
  const t = await owned(db, 'business_intel_quality_templates', uuid(f, 'template_id')!, ctx.organizationId);
  if (!t.active) throw new ValidationError('template_id');
  const subject_type = oneOf(f, 'subject_type', ['ticket','conversation','service'] as const);
  const consent = String(f.get('consent_confirmed') ?? '') === 'on';
  if (subject_type === 'conversation' && !consent) throw new ValidationError('consent_confirmed');
  const criteria = t.criteria as Criterion[];
  const scores: CriterionScore[] = criteria.map(c => ({key: c.key, score: num(f, 'score_' + c.key, -1, 100)!}));
  const result = scoreAudit(criteria, scores);
  const agent = uuid(f, 'agent_id', true); if (agent && !(await isMember(db, ctx.organizationId, agent))) throw new ValidationError('agent_id');
  const r = ok(await db.from('business_intel_quality_audits').insert({organization_id: ctx.organizationId, template_id: t.id, subject_type, subject_ref: str(f, 'subject_ref', 1, 120), consent_confirmed: consent, agent_id: agent, team: str(f, 'team', 0, 80, true), scores, score: result.score, critical_failed: result.criticalFailed, evidence: str(f, 'evidence', 0, 4000, true), auditor_id: ctx.actorId}).select('id').single()) as any;
  await emit(db, ctx, 'quality.audit.completed', 'business_intel_quality_audit', r.id, {score: result.score, criticalFailed: result.criticalFailed.length});
  return {id: r.id, module: 'quality'};
 }},
 'quality.audit.appeal': {cap: 'quality.appeal', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const a = await owned(db, 'business_intel_quality_audits', id, ctx.organizationId);
  if (a.state !== 'completed') throw new ActionError(409, 'STATE');
  if (a.agent_id !== ctx.actorId && !can(ctx, 'quality.write')) throw new ActionError(403, 'FORBIDDEN');
  ok(await db.from('business_intel_quality_audits').update({state: 'appealed', appeal_reason: str(f, 'appeal_reason', 10, 2000)}).eq('id', id).eq('state', 'completed'));
  return {id, module: 'quality'};
 }},
 'quality.audit.review': {cap: 'quality.review', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const a = await owned(db, 'business_intel_quality_audits', id, ctx.organizationId);
  if (a.state !== 'appealed') throw new ActionError(409, 'STATE');
  if (a.auditor_id === ctx.actorId) throw new ActionError(403, 'REVIEWER_MUST_DIFFER');
  const score = num(f, 'revised_score', 0, 100, true);
  ok(await db.from('business_intel_quality_audits').update({state: 'reviewed', review_note: str(f, 'review_note', 5, 2000), ...(score === null ? {} : {score})}).eq('id', id).eq('state', 'appealed'));
  return {id, module: 'quality'};
 }},
 // ---- F2.2 Customer Health
 'health.account.create': {cap: 'health.write', async run(ctx, f, db) {
  const am = uuid(f, 'account_manager_id', true); if (am && !(await isMember(db, ctx.organizationId, am))) throw new ValidationError('account_manager_id');
  const r = ok(await db.from('business_intel_accounts').insert({organization_id: ctx.organizationId, name: str(f, 'name', 2, 160), segment: str(f, 'segment', 0, 60, true), account_manager_id: am ?? ctx.actorId, renewal_on: date(f, 'renewal_on', true), relationship: oneOf(f, 'relationship', RELATIONSHIP, 'stable'), satisfaction: num(f, 'satisfaction', 1, 5, true)}).select('id').single()) as any;
  await recomputeHealth(ctx, db, r.id); return {id: r.id, module: 'health'};
 }},
 'health.account.update': {cap: 'health.write', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; await owned(db, 'business_intel_accounts', id, ctx.organizationId, 'id');
  ok(await db.from('business_intel_accounts').update({relationship: oneOf(f, 'relationship', RELATIONSHIP), satisfaction: num(f, 'satisfaction', 1, 5, true), renewal_on: date(f, 'renewal_on', true), updated_at: new Date().toISOString()}).eq('id', id).eq('organization_id', ctx.organizationId));
  await recomputeHealth(ctx, db, id); return {id, module: 'health'};
 }},
 'health.event.create': {cap: 'health.write', async run(ctx, f, db) {
  const account = uuid(f, 'account_id')!; await owned(db, 'business_intel_accounts', account, ctx.organizationId, 'id');
  const r = ok(await db.from('business_intel_account_events').insert({organization_id: ctx.organizationId, account_id: account, kind: oneOf(f, 'kind', ['incident','commitment','note'] as const), title: str(f, 'title', 3, 160), severity: oneOf(f, 'severity', ['low','medium','high'] as const, 'low'), due_on: date(f, 'due_on', true), created_by: ctx.actorId}).select('id').single()) as any;
  await recomputeHealth(ctx, db, account); return {id: r.id, module: 'health'};
 }},
 'health.event.close': {cap: 'health.write', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const e = await owned(db, 'business_intel_account_events', id, ctx.organizationId, 'id,account_id');
  ok(await db.from('business_intel_account_events').update({status: 'done'}).eq('id', id));
  await recomputeHealth(ctx, db, e.account_id); return {id, module: 'health'};
 }},
 // ---- F2.3 Talent
 'talent.position.create': {cap: 'talent.write', async run(ctx, f, db) {
  const requirements = validateRequirements(json(f, 'requirements', 4000));
  const r = ok(await db.from('business_intel_positions').insert({organization_id: ctx.organizationId, title: str(f, 'title', 2, 120), kind: oneOf(f, 'kind', ['position','project'] as const, 'position'), requirements, created_by: ctx.actorId}).select('id').single()) as any;
  return {id: r.id, module: 'talent'};
 }},
 'talent.profile.save': {cap: 'talent.self', async run(ctx, f, db) {
  // People maintain their own profile; leads may record demonstrated levels for members.
  const target = uuid(f, 'user_id', true) ?? ctx.actorId;
  if (target !== ctx.actorId && !can(ctx, 'talent.write')) throw new ActionError(403, 'FORBIDDEN');
  if (!(await isMember(db, ctx.organizationId, target))) throw new ValidationError('user_id');
  const comps: Record<string, number> = {};
  for (const k of Object.keys(COMPETENCIES)) { const v = num(f, 'level_' + k, 0, 4, true); if (v !== null) { if (!Number.isInteger(v)) throw new ValidationError('level_' + k); comps[k] = v; } }
  const pos = uuid(f, 'target_position_id', true); if (pos) await owned(db, 'business_intel_positions', pos, ctx.organizationId, 'id');
  ok(await db.from('business_intel_talent_profiles').upsert({organization_id: ctx.organizationId, user_id: target, current_title: str(f, 'current_title', 0, 120, true), target_position_id: pos, competencies: comps, mobility_consent: String(f.get('mobility_consent') ?? '') === 'on', updated_at: new Date().toISOString()}, {onConflict: 'organization_id,user_id'}));
  return {id: target, module: 'talent'};
 }},
 'talent.match.review': {cap: 'talent.write', async run(ctx, f, db) {
  const user = uuid(f, 'user_id')!, posId = uuid(f, 'position_id')!;
  const pos = await owned(db, 'business_intel_positions', posId, ctx.organizationId);
  const p = ok(await db.from('business_intel_talent_profiles').select('competencies,mobility_consent').eq('organization_id', ctx.organizationId).eq('user_id', user).maybeSingle()) as any;
  if (!p) throw new ActionError(404, 'PROFILE');
  if (!p.mobility_consent) throw new ActionError(409, 'NO_MOBILITY_CONSENT');
  const m = matchProfile(p.competencies, pos.requirements);
  const r = ok(await db.from('business_intel_talent_reviews').insert({organization_id: ctx.organizationId, user_id: user, position_id: posId, fit: m.fit, gaps: m.gaps, decision: oneOf(f, 'decision', REVIEW_DECISIONS), note: str(f, 'note', 0, 2000, true), reviewer_id: ctx.actorId}).select('id').single()) as any;
  await emit(db, ctx, 'talent.match.reviewed', 'business_intel_talent_review', r.id, {fit: m.fit});
  return {id: r.id, module: 'talent'};
 }},
 // ---- F2.4 Process
 'process.create': {cap: 'process.write', async run(ctx, f, db) {
  const r = ok(await db.from('business_intel_processes').insert({organization_id: ctx.organizationId, name: str(f, 'name', 3, 120), owner_id: ctx.actorId, lower_is_better: String(f.get('lower_is_better') ?? 'on') === 'on'}).select('id').single()) as any;
  return {id: r.id, module: 'process'};
 }},
 'process.metric.add': {cap: 'process.write', async run(ctx, f, db) {
  const pid = uuid(f, 'process_id')!; await owned(db, 'business_intel_processes', pid, ctx.organizationId, 'id');
  const metric = str(f, 'metric', 2, 60); if (!/^[a-z0-9_]+$/.test(metric)) throw new ValidationError('metric');
  ok(await db.from('business_intel_process_metrics').insert({organization_id: ctx.organizationId, process_id: pid, metric, value: num(f, 'value', -1e9, 1e9), period_start: date(f, 'period_start'), stage: str(f, 'stage', 0, 60, true), source: 'manual', created_by: ctx.actorId}));
  return {id: pid, module: 'process'};
 }},
 'process.metric.import': {cap: 'process.write', async run(ctx, f, db) {
  const pid = uuid(f, 'process_id')!; await owned(db, 'business_intel_processes', pid, ctx.organizationId, 'id');
  let rows; try { rows = parseMetricImport(str(f, 'csv', 10, 200_000)); } catch (e) { throw new ValidationError('csv', (e as Error).message); }
  ok(await db.from('business_intel_process_metrics').insert(rows.map(r => ({...r, organization_id: ctx.organizationId, process_id: pid, source: 'import', created_by: ctx.actorId}))));
  return {id: pid, module: 'process'};
 }},
 'process.rootcause.add': {cap: 'process.write', async run(ctx, f, db) {
  const pid = uuid(f, 'process_id')!; await owned(db, 'business_intel_processes', pid, ctx.organizationId, 'id');
  const r = ok(await db.from('business_intel_root_causes').insert({organization_id: ctx.organizationId, process_id: pid, category: str(f, 'category', 2, 80), description: str(f, 'description', 3, 2000), root_cause: str(f, 'root_cause', 0, 2000, true), created_by: ctx.actorId}).select('id').single()) as any;
  return {id: r.id, module: 'process'};
 }},
 // ---- F2.5 Voice
 'voice.rule.save': {cap: 'voice.write', async run(ctx, f, db) {
  const theme = str(f, 'theme', 2, 40); if (!/^[a-z0-9_]+$/.test(theme)) throw new ValidationError('theme');
  const keywords = str(f, 'keywords', 2, 800).split(',').map(s => s.trim()).filter(Boolean).slice(0, 20);
  if (!keywords.length || keywords.some(k => k.length > 40)) throw new ValidationError('keywords');
  ok(await db.from('business_intel_voice_rules').upsert({organization_id: ctx.organizationId, theme, keywords, active: true}, {onConflict: 'organization_id,theme'}));
  return {module: 'voice'};
 }},
 'voice.feedback.submit': {cap: 'voice.submit', async run(ctx, f, db) {
  const body = str(f, 'body', 3, 4000);
  const rules = ok(await db.from('business_intel_voice_rules').select('theme,keywords,active').eq('organization_id', ctx.organizationId)) as VoiceRule[];
  const manual = can(ctx, 'voice.write') ? str(f, 'theme', 0, 40, true) : '';
  const auto = classify(body, rules);
  const account = uuid(f, 'account_id', true); if (account) await owned(db, 'business_intel_accounts', account, ctx.organizationId, 'id');
  const r = ok(await db.from('business_intel_feedback').insert({organization_id: ctx.organizationId, kind: oneOf(f, 'kind', FEEDBACK_KINDS), body, rating: num(f, 'rating', 1, 5, true), theme: manual || auto.theme, theme_source: manual ? 'manual' : auto.theme ? 'rule' : 'none', impact: num(f, 'impact', 1, 5, true) ?? 3, account_id: account, ticket_ref: str(f, 'ticket_ref', 0, 120, true), submitted_by: ctx.actorId}).select('id').single()) as any;
  await emit(db, ctx, 'voice.feedback.submitted', 'business_intel_feedback', r.id, {theme: manual || auto.theme});
  return {id: r.id, module: 'voice'};
 }},
 'voice.feedback.triage': {cap: 'voice.write', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; await owned(db, 'business_intel_feedback', id, ctx.organizationId, 'id');
  const theme = str(f, 'theme', 0, 40, true);
  ok(await db.from('business_intel_feedback').update({status: oneOf(f, 'status', FEEDBACK_STATES), ...(theme ? {theme, theme_source: 'manual'} : {}), impact: num(f, 'impact', 1, 5, true) ?? 3}).eq('id', id));
  return {id, module: 'voice'};
 }},
 // ---- F2.6 Services
 'services.request': {cap: 'services.request', async run(ctx, f, db) {
  const svc = findService(str(f, 'service_key', 2, 60)); if (!svc) throw new ValidationError('service_key');
  const diagnostic: Record<string, string> = {}; svc.diagnostic.forEach((q, i) => { diagnostic[q] = str(f, 'diag_' + i, 1, 500); });
  const r = ok(await db.from('business_intel_service_requests').insert({organization_id: ctx.organizationId, service_key: svc.key, diagnostic, notes: str(f, 'notes', 0, 2000, true), requested_by: ctx.actorId}).select('id').single()) as any;
  await emit(db, ctx, 'business.service.requested', 'business_intel_service_request', r.id, {serviceKey: svc.key});
  return {id: r.id, module: 'services'};
 }},
 'services.move': {cap: 'services.manage', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const req = await owned(db, 'business_intel_service_requests', id, ctx.organizationId);
  const to = oneOf(f, 'state', REQUEST_STATES);
  if (['quoted','approved','rejected'].includes(to) || !canMove(req.state, to)) throw new ActionError(409, 'STATE');
  ok(await db.from('business_intel_service_requests').update({state: to, updated_at: new Date().toISOString()}).eq('id', id).eq('state', req.state));
  return {id, module: 'services'};
 }},
 'services.quote': {cap: 'services.manage', async run(ctx, f, db) {
  const id = uuid(f, 'request_id')!; const req = await owned(db, 'business_intel_service_requests', id, ctx.organizationId);
  if (!canMove(req.state as RequestState, 'quoted')) throw new ActionError(409, 'STATE');
  let q; try { q = buildQuote(findService(req.service_key)!, {scopeMultiplier: num(f, 'scope', 0.5, 5)!, discountPct: num(f, 'discount', 0, 30, true) ?? 0}); } catch { throw new ValidationError('scope'); }
  ok(await db.from('business_intel_quotes').update({status: 'superseded'}).eq('request_id', id).eq('status', 'proposed'));
  const r = ok(await db.from('business_intel_quotes').insert({organization_id: ctx.organizationId, request_id: id, ...q, created_by: ctx.actorId}).select('id').single()) as any;
  ok(await db.from('business_intel_service_requests').update({state: 'quoted', updated_at: new Date().toISOString()}).eq('id', id));
  return {id: r.id, module: 'services'};
 }},
 'services.quote.decide': {cap: 'services.approve', async run(ctx, f, db) {
  const id = uuid(f, 'quote_id')!; const q = await owned(db, 'business_intel_quotes', id, ctx.organizationId);
  if (q.status !== 'proposed') throw new ActionError(409, 'STATE');
  if (q.created_by === ctx.actorId) throw new ActionError(403, 'APPROVER_MUST_DIFFER');
  const decision = oneOf(f, 'decision', ['approved','rejected'] as const);
  ok(await db.from('business_intel_quotes').update({status: decision, decided_by: ctx.actorId}).eq('id', id).eq('status', 'proposed'));
  ok(await db.from('business_intel_service_requests').update({state: decision, updated_at: new Date().toISOString()}).eq('id', q.request_id));
  return {id, module: 'services'};
 }},
 'services.milestone.add': {cap: 'services.manage', async run(ctx, f, db) {
  const id = uuid(f, 'request_id')!; await owned(db, 'business_intel_service_requests', id, ctx.organizationId, 'id');
  const url = str(f, 'document_url', 0, 500, true); if (url && !/^https:\/\/[^\s]+$/.test(url)) throw new ValidationError('document_url');
  ok(await db.from('business_intel_service_milestones').insert({organization_id: ctx.organizationId, request_id: id, title: str(f, 'title', 3, 160), kind: oneOf(f, 'kind', ['milestone','deliverable','report'] as const, 'milestone'), owner_id: ctx.actorId, due_on: date(f, 'due_on', true), document_url: url || null}));
  return {id, module: 'services'};
 }},
 'services.milestone.done': {cap: 'services.manage', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; await owned(db, 'business_intel_service_milestones', id, ctx.organizationId, 'id');
  ok(await db.from('business_intel_service_milestones').update({status: 'done'}).eq('id', id)); return {id, module: 'services'};
 }},
 'services.feedback': {cap: 'services.request', async run(ctx, f, db) {
  const id = uuid(f, 'id')!; const req = await owned(db, 'business_intel_service_requests', id, ctx.organizationId);
  if (!['delivered','closed'].includes(req.state)) throw new ActionError(409, 'STATE');
  ok(await db.from('business_intel_service_requests').update({satisfaction: num(f, 'satisfaction', 1, 5), satisfaction_note: str(f, 'satisfaction_note', 0, 2000, true), renewal_requested: String(f.get('renewal') ?? '') === 'on', updated_at: new Date().toISOString()}).eq('id', id));
  return {id, module: 'services'};
 }},
 // ---- settings
 'settings.save': {cap: 'bi.settings', async run(ctx, f, db) {
  const roles = ['owner','admin','manager','supervisor'].filter(r => String(f.get('export_' + r) ?? '') === 'on' || r === 'owner');
  ok(await db.from('business_intel_settings').upsert({organization_id: ctx.organizationId, retention_days: num(f, 'retention_days', 90, 3650), export_roles: roles, updated_by: ctx.actorId, updated_at: new Date().toISOString()}));
  return {module: 'settings'};
 }},
};

async function recomputeHealth(ctx: BusinessContext, db: any, accountId: string) {
 const a = await owned(db, 'business_intel_accounts', accountId, ctx.organizationId);
 const ev = ok(await db.from('business_intel_account_events').select('kind,severity,status,due_on').eq('account_id', accountId)) as any[];
 const open = ev.filter(e => e.status === 'open'); const t = today();
 const facts = {satisfaction: a.satisfaction === null ? null : Number(a.satisfaction), openIncidents: open.filter(e => e.kind === 'incident').length,
  highSeverityOpen: open.filter(e => e.kind === 'incident' && e.severity === 'high').length,
  overdueCommitments: open.filter(e => e.kind === 'commitment' && e.due_on && e.due_on < t).length,
  daysToRenewal: a.renewal_on ? Math.round((Date.parse(a.renewal_on) - Date.parse(t)) / 864e5) : null, relationship: a.relationship};
 const s = healthScore(facts, DEFAULT_INDICATORS);
 ok(await db.from('business_intel_health_snapshots').insert({organization_id: ctx.organizationId, account_id: accountId, risk: s.risk, level: s.level, coverage: s.coverage, factors: {factors: s.factors, missing: s.missing, facts}}));
 await emit(db, ctx, 'customer.health.updated', 'business_intel_account', accountId, {level: s.level, risk: s.risk});
}

export async function runAction(ctx: BusinessContext, action: string, f: Src) {
 const h = Object.hasOwn(HANDLERS, action) ? HANDLERS[action] : null;
 if (!h) throw new ActionError(400, 'UNKNOWN_ACTION');
 if (!can(ctx, h.cap)) throw new ActionError(403, 'FORBIDDEN');
 const db = createAdminSupabase();
 const out = await h.run(ctx, f, db);
 await db.from('business_intel_audit_log').insert({organization_id: ctx.organizationId, actor_id: ctx.actorId, correlation_id: ctx.correlationId, action, resource_type: out.module, resource_id: out.id ?? null, detail: {}});
 return out;
}
