import 'server-only';
import {liveBillingEnabled} from './live';
import { createHash } from 'node:crypto';
import { createAdminSupabase } from '../../admin';
import { createServerSupabase } from '../../supabase-server';
import { requireTalent } from '../server/authz';
import { isUuid } from '../../workspace-sandbox';
import { accept, quote, due, workCost, claimWarranty, cfdiDraft, type Project, type QuoteInput, type Work, type Fiscal } from './domain.ts';
import { testStripe, draftInvoice, testCustomer } from './stripe-adapter.ts';
import { integer } from './catalog.ts';
import {hiringQueue} from '../integration/server';

export const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)).digest('hex');
export async function session(org: string, write = false) {
  if (!isUuid(org)) throw Error('INVALID_ORGANIZATION');
  const actor = await requireTalent(org, write ? 'billing.write' : 'billing.read', 'talent.billing');
  return { actor, db: createAdminSupabase() };
}
export async function readFinance(org: string) {
  await session(org);
  const db = await createServerSupabase();
  const names = ['projects', 'invoices', 'receipts', 'subscriptions', 'audit', 'customers', 'fiscal'] as const;
  const out: Record<string, unknown> = {};
  for (const name of names) {
    const r = await db.from(`talent_finance_${name}`).select('*').eq('organization_id', org).limit(1000);
    if (r.error) throw Error('FINANCE_READ_FAILED');
    // Never display a silently truncated financial total.
    if (r.data.length >= 1000) throw Error('FINANCE_PAGINATION_REQUIRED');
    out[name] = r.data;
  }
  const [clients, vacancies] = await Promise.all([db.from('talent_clients').select('id,name').eq('organization_id', org), db.from('talent_vacancies').select('id,client_id,title').eq('organization_id', org)]);
  if (clients.error || vacancies.error) throw Error('CLIENT_READ_FAILED');
  return { ...out, clients: clients.data, vacancies: vacancies.data, hiringQueue:await hiringQueue(org),billingMode:liveBillingEnabled()?'live':'test' };
}
/** Uses the session-bound client so a platform owner cannot bypass per-client grants. */
export async function assertFinanceClient(org:string,clientId:string){
 const db=await createServerSupabase();
 const r=await db.from('talent_clients').select('id').eq('organization_id',org).eq('id',clientId).maybeSingle();
 if(r.error||!r.data)throw Error('TALENT_FORBIDDEN');
}
type Command = { requestId: string; projectId: string; version: number; action: string; clientId?: string; vacancyId?: string; input?: QuoteInput; termsText?: string; termsVersion?: string; expiresAt?: string; signerName?: string; authority?: boolean; trigger?: string; evidence?: string; work?: Work; commission?: { beneficiary: string; bps: number }; commissionId?: string; reason?: string; replacementId?: string };
export async function command(org: string, c: Command) {
  const { actor, db } = await session(org, true);
  if (!isUuid(c.requestId) || !isUuid(c.projectId) || !Number.isInteger(c.version) || c.version < 0) throw Error('INVALID_COMMAND');
  const fingerprint = digest(c);
  const scope=await db.from('talent_finance_projects').select('client_id').eq('organization_id',org).eq('id',c.projectId).maybeSingle();
  if(scope.error)throw Error('PROJECT_LOOKUP_FAILED');
  await assertFinanceClient(org,scope.data?.client_id??c.clientId??'');
  const replay = await db.from('talent_finance_requests').select('*').eq('organization_id', org).eq('request_id', c.requestId).maybeSingle();
  if (replay.error) throw Error('REQUEST_LOOKUP_FAILED');
  if (replay.data) {
    if (replay.data.fingerprint !== fingerprint) throw Error('IDEMPOTENCY_CONFLICT');
    return { version: replay.data.result_version, replay: true };
  }
  const previous = await db.from('talent_finance_projects').select('*').eq('organization_id', org).eq('id', c.projectId).maybeSingle();
  if (previous.error) throw Error('PROJECT_LOOKUP_FAILED');
  const row = previous.data;
  if (c.action !== 'create' && (!row || row.version !== c.version)) throw Error('VERSION_CONFLICT');
  let state = row?.state as Project | undefined;
  let client = row?.client_id as string | undefined, vacancy = row?.vacancy_id as string | undefined;
  if (c.action === 'create' || c.action === 'revise') {
    if ((c.action === 'create' && (row || c.version !== 0)) || (c.action === 'revise' && state?.status !== 'draft')) throw Error('QUOTE_IMMUTABLE');
    if (!c.input || !c.termsText?.trim() || c.termsText.length > 30000 || !c.termsVersion?.trim() || !c.expiresAt || !Number.isFinite(Date.parse(c.expiresAt)) || Date.parse(c.expiresAt) <= Date.now()) throw Error('INVALID_QUOTE');
    client = row?.client_id ?? c.clientId; vacancy = row?.vacancy_id ?? c.vacancyId ?? null;
    if (!client || !isUuid(client) || (vacancy && !isUuid(vacancy))) throw Error('INVALID_CLIENT');
    const found = await db.from('talent_clients').select('id').eq('organization_id', org).eq('id', client).maybeSingle();
    if (!found.data || found.error) throw Error('CLIENT_NOT_FOUND');
    if (vacancy) {
      const v = await db.from('talent_vacancies').select('id').eq('organization_id', org).eq('client_id', client).eq('id', vacancy).maybeSingle();
      if (!v.data || v.error) throw Error('VACANCY_NOT_FOUND');
    }
    state = { quote: quote(c.input), termsText: c.termsText, termsVersion: c.termsVersion, expiresAt: c.expiresAt, status: 'draft', work: [], commissions: [], evidence: {} };
  } else {
    if (!state) throw Error('PROJECT_NOT_FOUND');
    if (c.action === 'send') {
      if (state.status !== 'draft') throw Error('INVALID_TRANSITION'); state = { ...state, status: 'sent' };
    } else if (c.action === 'accept') {
      if (c.authority !== true) throw Error('SIGNER_AUTHORITY_REQUIRED');
      state = accept(state, digest(state.quote), actor.userId, c.signerName ?? '', new Date());
    } else if (c.action === 'cancel') {
      const outstanding = await db.from('talent_finance_invoices').select('id').eq('organization_id', org).eq('project_id', c.projectId).in('status', ['reserved', 'draft', 'open', 'review']);
      if (outstanding.error || outstanding.data?.length) throw Error('VOID_OUTSTANDING_INVOICES_FIRST');
      state = { ...state, status: 'canceled' };
    } else if (c.action === 'evidence') {
      if (state.status !== 'accepted' || !['shortlist', 'effective_start', ...Array.from({ length: 12 }, (_, n) => `month_${n + 1}`)].includes(c.trigger ?? '') || !c.evidence?.trim() || c.evidence.length > 2000) throw Error('INVALID_EVIDENCE');
      if (c.trigger === 'effective_start') {
        if (!isUuid(c.evidence) || !vacancy) throw Error('PLACEMENT_ID_REQUIRED');
        const placement = await db.from('talent_placements').select('id,application_id,offer_id,start_date,status').eq('organization_id', org).eq('id', c.evidence).single();
        if (placement.error || placement.data.status !== 'active' || Date.parse(placement.data.start_date) > Date.now()) throw Error('EFFECTIVE_START_REQUIRED');
        const application = await db.from('talent_applications').select('vacancy_id').eq('organization_id', org).eq('id', placement.data.application_id).single();
        if (application.error || application.data.vacancy_id !== vacancy) throw Error('PLACEMENT_VACANCY_MISMATCH');
        const replacement = await db.from('talent_finance_projects').select('id').eq('organization_id', org).contains('state', { warranty: { replacementId: c.evidence } }).limit(1);
        if (replacement.error || replacement.data?.length) throw Error('REPLACEMENT_HAS_NO_NEW_FEE');
      }
      state = { ...state, evidence: { ...state.evidence, [c.trigger!]: c.evidence } };
    } else if (c.action === 'work') {
      if (!c.work || !isUuid(c.work.id) || state.work.some(w => w.id === c.work!.id)) throw Error('INVALID_WORK');
      workCost(c.work); state = { ...state, work: [...state.work, c.work] };
    } else if (c.action === 'commission') {
      if (!c.commission?.beneficiary.trim() || c.commission.beneficiary.length > 160) throw Error('INVALID_COMMISSION');
      integer(c.commission.bps, 10000);
      if (state.commissions.reduce((s, x) => s + x.bps, 0) + c.commission.bps > 10000) throw Error('COMMISSION_LIMIT');
      state = { ...state, commissions: [...state.commissions, { ...c.commission, id: c.requestId, approvedBy: actor.userId }] };
    } else if (c.action === 'commission_paid') {
      const commission = state.commissions.find(x => x.id === c.commissionId);
      if (!commission || commission.paidAt || !c.evidence?.trim()) throw Error('COMMISSION_NOT_PAYABLE');
      const receipts = await db.from('talent_finance_receipts').select('net_cents,refunded_net_cents').eq('organization_id', org).eq('project_id', c.projectId);
      if (receipts.error || !receipts.data?.some(x => Number(x.net_cents) > Number(x.refunded_net_cents))) throw Error('COLLECTED_REVENUE_REQUIRED');
      state = { ...state, commissions: state.commissions.map(x => x.id === c.commissionId ? { ...x, paidAt: new Date().toISOString() } : x) };
      state.evidence = { ...state.evidence, [`commission_${c.commissionId}`]: c.evidence };
    } else if (c.action === 'warranty_start') {
      if (state.status !== 'accepted' || state.warranty || !state.quote.warrantyDays || !state.evidence.effective_start || !c.evidence || !/^\d{4}-\d{2}-\d{2}$/.test(c.evidence) || !Number.isFinite(Date.parse(c.evidence))) throw Error('INVALID_WARRANTY_START');
      const invoices = await db.from('talent_finance_invoices').select('*').eq('organization_id', org).eq('project_id', c.projectId);
      if (invoices.error || !invoices.data?.length || invoices.data.some(i => i.status !== 'paid')) throw Error('PAID_INVOICES_REQUIRED');
      // Operator records eligibility after reviewing actual payment dates; never grants refunds.
      state = { ...state, warranty: { start: c.evidence, paidOnTime: c.authority === true } };
    } else if (c.action === 'warranty_claim') state = claimWarranty(state, c.reason ?? '', new Date());
    else if (c.action === 'replacement') {
      if (!state.warranty?.claimedAt || state.warranty.replacementId || !c.replacementId || !isUuid(c.replacementId)) throw Error('INVALID_REPLACEMENT');
      const replacement = await db.from('talent_placements').select('id').eq('organization_id', org).eq('id', c.replacementId).maybeSingle();
      if (replacement.error || !replacement.data) throw Error('REPLACEMENT_NOT_FOUND');
      state = { ...state, warranty: { ...state.warranty, replacementId: c.replacementId } };
    } else throw Error('INVALID_ACTION');
  }
  const saved = await db.rpc('talent_finance_save_v1', { p_org: org, p_id: c.projectId, p_client: client, p_vacancy: vacancy ?? null, p_actor: actor.userId, p_version: c.version, p_state: state, p_hash: digest(state.quote), p_request: c.requestId, p_fingerprint: fingerprint, p_action: c.action });
  if (saved.error) throw Error(saved.error.message.includes('VERSION_CONFLICT') ? 'VERSION_CONFLICT' : 'FINANCE_SAVE_FAILED');
  return { version: saved.data, replay: false };
}
export async function bindCustomer(org: string, clientId: string, customerId: string) {
  if(liveBillingEnabled())throw Error('LIVE_CUSTOMER_BINDING_SERVER_ONLY');
  const { db, actor } = await session(org, true);
  await assertFinanceClient(org,clientId);
  if (!isUuid(clientId)) throw Error('INVALID_CLIENT');
  await testCustomer(testStripe(), customerId);
  const r = await db.from('talent_finance_customers').insert({ organization_id: org, client_id: clientId, stripe_customer_id: customerId });
  if (r.error) throw Error('CUSTOMER_BIND_FAILED');
  const a = await db.from('talent_finance_audit').insert({ organization_id: org, actor_id: actor.userId, action: 'customer_bound', request_id: customerId });
  if (a.error) throw Error('AUDIT_FAILED');
}
export async function issueInvoice(org: string, projectId: string, milestone: string) {
  if(liveBillingEnabled())throw Error('LIVE_PROJECT_INVOICING_NOT_ENABLED');
  const { db } = await session(org, true), stripe = testStripe();
  const r = await db.from('talent_finance_projects').select('*').eq('organization_id', org).eq('id', projectId).single();
  if (r.error) throw Error('PROJECT_NOT_FOUND');
  await assertFinanceClient(org,r.data.client_id);
  const state = r.data.state as Project, part = due(state, milestone);
  const customer = await db.from('talent_finance_customers').select('stripe_customer_id').eq('organization_id', org).eq('client_id', r.data.client_id).single();
  if (customer.error) throw Error('TEST_CUSTOMER_REQUIRED');
  const reserve = await db.rpc('talent_finance_reserve_invoice_v1', { p_org: org, p_project: projectId, p_milestone: milestone, p_net: part.net, p_tax: part.tax, p_customer: customer.data.stripe_customer_id, p_version: r.data.version });
  if (reserve.error) throw Error('INVOICE_RESERVE_FAILED');
  const saved = await db.from('talent_finance_invoices').select('*').eq('organization_id', org).eq('project_id', projectId).eq('milestone', milestone).single();
  if (saved.error) throw Error('INVOICE_RESERVE_FAILED'); const invoice = saved.data;
  if (invoice.stripe_invoice_id) return { id: invoice.stripe_invoice_id, status: invoice.status };
  // Never silently retry beyond Stripe's idempotency retention after an ambiguous failure.
  if (Date.now() - Date.parse(invoice.started_at) > 23 * 3600000) throw Error('INVOICE_MANUAL_RECOVERY_REQUIRED');
  const draft = await draftInvoice(stripe, { customer: customer.data.stripe_customer_id, key: `talent:${invoice.id}`, net: part.net, taxBps: state.quote.input.taxBps, taxCents: part.tax, description: `Talent ${milestone} · ${projectId}` });
  if (draft.total !== part.total) throw Error('INVOICE_TOTAL_REVIEW');
  const update = await db.from('talent_finance_invoices').update({ stripe_invoice_id: draft.id, status: 'draft' }).eq('id', invoice.id).eq('organization_id', org);
  if (update.error) throw Error('INVOICE_SAVE_FAILED');
  return { id: draft.id, status: 'draft' };
}
export async function invoiceAction(org: string, id: string, action: 'finalize' | 'void') {
  if(liveBillingEnabled())throw Error('LIVE_PROJECT_INVOICING_NOT_ENABLED');
  const { db } = await session(org, true), stripe = testStripe();
  const row = await db.from('talent_finance_invoices').select('*').eq('organization_id', org).eq('stripe_invoice_id', id).single();
  if (row.error) throw Error('INVOICE_NOT_FOUND');
  const scope=await db.from('talent_finance_projects').select('client_id').eq('organization_id',org).eq('id',row.data.project_id).single();
  if(scope.error)throw Error('TALENT_FORBIDDEN');
  await assertFinanceClient(org,scope.data.client_id);
  if (row.data.status === 'void' && action === 'void') return { id, status: 'void' };
  const current = await stripe.invoices.retrieve(id);
  if (current.livemode !== false) throw Error('LIVE_RESOURCE_REJECTED');
  const customer = typeof current.customer === 'string' ? current.customer : current.customer?.id;
  if (current.total !== Number(row.data.net_cents) + Number(row.data.tax_cents) || current.currency !== 'mxn' || customer !== row.data.stripe_customer_id) throw Error('INVOICE_TOTAL_REVIEW');
  if (action === 'finalize' && current.status !== 'draft') return { id, status: current.status };
  const result = action === 'finalize' ? await stripe.invoices.finalizeInvoice(id, { auto_advance: false }, { idempotencyKey: `talent:${row.data.id}:finalize` }) : current.status === 'draft' ? await stripe.invoices.del(id) : await stripe.invoices.voidInvoice(id, {}, { idempotencyKey: `talent:${row.data.id}:void` });
  const status = action === 'void' ? 'void' : 'open';
  const update = await db.from('talent_finance_invoices').update({ status }).eq('organization_id', org).eq('id', row.data.id);
  if (update.error) throw Error('INVOICE_SAVE_FAILED'); return { id: result.id, status };
}
export async function fiscal(org: string, clientId: string, data: Fiscal, projectId: string) {
  const { db } = await session(org, true);
  await assertFinanceClient(org,clientId);
  const p = await db.from('talent_finance_projects').select('state').eq('organization_id', org).eq('client_id', clientId).eq('id', projectId).single();
  if (p.error) throw Error('PROJECT_NOT_FOUND'); const draft = cfdiDraft(data, (p.data.state as Project).quote);
  const r = await db.from('talent_finance_fiscal').upsert({ organization_id: org, client_id: clientId, data });
  if (r.error) throw Error('FISCAL_SAVE_FAILED'); return draft;
}
