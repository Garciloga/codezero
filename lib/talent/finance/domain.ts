import { CATALOG_VERSION, HEADHUNTING, SERVICES, RPO, PLANS, MODULES, integer, ratio, subscriptionPrice, type Tier, type Service, type Plan, type Channel } from './catalog.ts';

export type Line = { key: string; label: string; cents: number; quantity: number; included: boolean };
export type QuoteInput = {
  kind: 'success' | 'exclusive' | 'services' | 'rpo'; tier?: Tier; monthlyFixedSalary?: number;
  exclusiveBps?: number; contractualMinimum?: number; rpo?: keyof typeof RPO; negotiatedMonthly?: number;
  negotiatedSuccessBps?: number; negotiatedCapacity?: number;
  modules?: { module: typeof MODULES[number]; monthlyCents: number; months: number; scope: string }[];
  services?: { service: Service; quantity: number; included?: boolean; agreedCents?: number }[];
  includedServices?: Service[]; discountBps?: number; discountReason?: string; taxBps: number;
};
export type Quote = { catalog: string; input: QuoteInput; annualFixedSalary: number; feeBps: number; minimum: number;
  lines: Line[]; subtotal: number; discount: number; net: number; tax: number; total: number; warrantyDays: number };
export function quote(input: QuoteInput): Quote {
  integer(input.taxBps, 10000);
  if (!['success', 'exclusive', 'services', 'rpo'].includes(input.kind)) throw Error('INVALID_KIND');
  const salary = integer(input.monthlyFixedSalary ?? 0);
  const annualFixedSalary = integer(salary * 12);
  let minimum = 0, feeBps = 0, warrantyDays = 0;
  const lines: Line[] = [];
  if (input.kind === 'success' || input.kind === 'exclusive' || input.kind === 'rpo') {
    if (!salary) throw Error('FIXED_SALARY_REQUIRED');
    if (input.kind === 'success') {
      const tier = input.tier && HEADHUNTING[input.tier];
      if (!tier) throw Error('INVALID_TIER');
      feeBps = tier.bps; minimum = tier.minimum; warrantyDays = tier.warrantyDays;
    } else if (input.kind === 'exclusive') {
      feeBps = integer(input.exclusiveBps ?? 0, 3000);
      if (feeBps < 2500) throw Error('EXCLUSIVE_RATE');
      minimum = 7500000; warrantyDays = 90;
    } else {
      const rpo = input.rpo && RPO[input.rpo];
      if (!rpo) throw Error('INVALID_RPO');
      if (input.contractualMinimum === undefined) throw Error('NEGOTIATED_MINIMUM_REQUIRED');
      minimum = integer(input.contractualMinimum);
      if (rpo.successBps === null && (input.negotiatedMonthly === undefined || input.negotiatedSuccessBps === undefined || !input.negotiatedCapacity)) throw Error('ENTERPRISE_RPO_REQUIRES_CUSTOM_CONTRACT');
      feeBps = rpo.successBps ?? integer(input.negotiatedSuccessBps!, 3000);
      const monthly = rpo.monthly ?? integer(input.negotiatedMonthly!);
      if (!monthly) throw Error('NEGOTIATED_RETAINER_REQUIRED');
      if (input.negotiatedCapacity !== undefined) integer(input.negotiatedCapacity, 500);
      lines.push({ key: 'rpo_retainer', label: 'Retainer RPO (mensual, mínimo 3 meses)', cents: monthly, quantity: 3, included: false });
    }
    minimum = Math.max(minimum, integer(input.contractualMinimum ?? minimum));
    lines.push({ key: 'fee', label: 'Honorario sobre salario bruto fijo anual', cents: Math.max(ratio(annualFixedSalary, feeBps), minimum), quantity: 1, included: false });
  }
  const moduleKeys = new Set<string>();
  for (const m of input.modules ?? []) {
    if (!(MODULES as readonly string[]).includes(m.module) || moduleKeys.has(m.module) || !m.scope.trim() || m.scope.length > 2000) throw Error('INVALID_MODULE_ADDON');
    moduleKeys.add(m.module); integer(m.monthlyCents); integer(m.months, 12);
    if (!m.months || !m.monthlyCents) throw Error('NEGOTIATED_MODULE_PRICE_REQUIRED');
    lines.push({ key: `module_${m.module}`, label: `Módulo ${m.module}: ${m.scope}`, cents: m.monthlyCents, quantity: m.months, included: false });
  }
  const seen = new Set<string>();
  for (const s of input.services ?? []) {
    if (!SERVICES[s.service] || seen.has(s.service)) throw Error('DUPLICATE_OR_INVALID_SERVICE');
    seen.add(s.service); integer(s.quantity, 10000); if (!s.quantity) throw Error('INVALID_QUANTITY');
    const product = SERVICES[s.service];
    const included = input.includedServices?.includes(s.service) === true;
    // Inclusion comes from the package snapshot, never a second billable line.
    if (s.included && !included) throw Error('INCLUSION_NOT_IN_PACKAGE');
    const cents = s.agreedCents ?? product.cents;
    integer(cents); if (cents < product.cents) throw Error('USE_AUTHORIZED_DISCOUNT');
    lines.push({ key: s.service, label: product.name, cents: included ? 0 : cents, quantity: s.quantity, included });
  }
  const subtotal = integer(lines.reduce((sum, l) => sum + l.cents * l.quantity, 0));
  if (!subtotal) throw Error('EMPTY_QUOTE');
  const discountBps = integer(input.discountBps ?? 0, 10000);
  if (discountBps && !input.discountReason?.trim()) throw Error('DISCOUNT_REASON_REQUIRED');
  // Contractual minimum survives discounts on the placement component.
  const fee = lines.find(l => l.key === 'fee')?.cents ?? 0;
  const maxDiscount = subtotal - minimum;
  const discount = ratio(subtotal, discountBps);
  if (discount > maxDiscount || (fee && fee - ratio(fee, discountBps) < minimum)) throw Error('BELOW_CONTRACTUAL_MINIMUM');
  const net = subtotal - discount, tax = ratio(net, input.taxBps);
  return { catalog: CATALOG_VERSION, input: structuredClone(input), annualFixedSalary, feeBps, minimum, warrantyDays,
    lines, subtotal, discount, net, tax, total: integer(net + tax) };
}
export type Milestone = { key: string; net: number; tax: number; total: number; trigger: string };
export function schedule(q: Quote): Milestone[] {
  const modules = (q.input.modules ?? []).flatMap(m => Array.from({ length: m.months }, (_, i) => ({ key: `module_${m.module}_${i + 1}`, net: m.monthlyCents, trigger: `month_${i + 1}` })));
  const baseNet = q.subtotal - modules.reduce((s, m) => s + m.net, 0);
  let parts: { key: string; net: number; trigger: string }[];
  if (q.input.kind === 'exclusive') {
    const first = ratio(baseNet, 3000), second = ratio(baseNet, 4000);
    parts = [{ key: 'advance', net: first, trigger: 'contract' }, { key: 'shortlist', net: second, trigger: 'shortlist' }, { key: 'close', net: baseNet - first - second, trigger: 'effective_start' }];
  } else if (q.input.kind === 'rpo') {
    const monthly = q.lines.find(l => l.key === 'rpo_retainer')!.cents;
    const retention = monthly;
    parts = [1, 2, 3].map(n => ({ key: `retainer_${n}`, net: retention, trigger: `month_${n}` }));
    parts.push({ key: 'success', net: baseNet - retention * 3, trigger: 'effective_start' });
  } else parts = [{ key: q.input.kind === 'success' ? 'success' : 'project', net: baseNet, trigger: q.input.kind === 'success' ? 'effective_start' : 'contract' }];
  parts = [...parts, ...modules].filter(p => p.net > 0);
  // Cumulative apportionment preserves all totals without negative final pennies.
  let grossSoFar = 0, netSoFar = 0, taxSoFar = 0;
  return parts.map(p => {
    grossSoFar += p.net;
    const cumulativeNet = ratio(q.net, grossSoFar, q.subtotal), net = cumulativeNet - netSoFar;
    const cumulativeTax = q.net ? ratio(q.tax, cumulativeNet, q.net) : 0, tax = cumulativeTax - taxSoFar;
    netSoFar = cumulativeNet; taxSoFar = cumulativeTax;
    return { ...p, net, tax, total: net + tax };
  }).filter(p => p.total > 0);
}
export type Contract = { quoteHash: string; termsVersion: string; termsText: string; acceptedBy: string; acceptedAt: string; expiresAt: string; signerName: string; authority: true };
export type Work = { id: string; minutes: number; hourlyCost: number; externalCost: number; description: string };
export type Commission = { id: string; beneficiary: string; bps: number; approvedBy: string; paidAt?: string };
export type Project = { quote: Quote; termsText: string; termsVersion: string; expiresAt: string; status: 'draft' | 'sent' | 'accepted' | 'canceled'; contract?: Contract; work: Work[]; commissions: Commission[]; evidence: Record<string, string>; warranty?: { start: string; paidOnTime: boolean; claimedAt?: string; reason?: string; replacementId?: string } };
export function accept(p: Project, hash: string, actor: string, signerName: string, now: Date): Project {
  if (p.status !== 'sent' || Date.parse(p.expiresAt) <= now.getTime() || !Number.isFinite(Date.parse(p.expiresAt))) throw Error('QUOTE_NOT_ACCEPTABLE');
  if (!p.termsText.trim() || !p.termsVersion.trim() || !signerName.trim()) throw Error('TERMS_REQUIRED');
  return { ...p, status: 'accepted', contract: { quoteHash: hash, termsVersion: p.termsVersion, termsText: p.termsText, acceptedBy: actor, acceptedAt: now.toISOString(), expiresAt: p.expiresAt, signerName, authority: true } };
}
export function due(p: Project, key: string) {
  if (p.status !== 'accepted' || !p.contract) throw Error('ACCEPTED_CONTRACT_REQUIRED');
  const part = schedule(p.quote).find(s => s.key === key);
  if (!part) throw Error('INVALID_MILESTONE');
  if (part.trigger !== 'contract' && !p.evidence[part.trigger]) throw Error('MILESTONE_EVIDENCE_REQUIRED');
  return part;
}
export function workCost(w: Work) { integer(w.minutes, 1000000); integer(w.hourlyCost); integer(w.externalCost); if (!w.description.trim()) throw Error('DESCRIPTION_REQUIRED'); return integer(ratio(w.hourlyCost, w.minutes, 60) + w.externalCost); }
export function profitability(p: Project, receipts: { net: number; gross: number; stripeFee: number; refundedNet: number }[]) {
  const revenue = receipts.reduce((s, r) => s + r.net - r.refundedNet, 0);
  const costs = p.work.reduce((s, w) => s + workCost(w), 0) + receipts.reduce((s, r) => s + r.stripeFee, 0);
  const commissions = p.commissions.reduce((s, c) => s + ratio(Math.max(0, revenue), c.bps), 0);
  return { revenue, costs, commissions, margin: revenue - costs - commissions, marginBps: revenue ? Math.round((revenue - costs - commissions) * 10000 / revenue) : null, minutes: p.work.reduce((s, w) => s + w.minutes, 0), cash: receipts.reduce((s, r) => s + r.gross, 0) };
}
export function claimWarranty(p: Project, reason: string, now: Date) {
  const w = p.warranty;
  if (!w || !w.paidOnTime || w.claimedAt || !['resignation', 'performance'].includes(reason) || now.getTime() < Date.parse(w.start) || now.getTime() > Date.parse(w.start) + p.quote.warrantyDays * 86400000) throw Error('WARRANTY_INELIGIBLE');
  return { ...p, warranty: { ...w, claimedAt: now.toISOString(), reason } };
}
/** Preview only; Stripe's invoice preview is authoritative for subscription changes. */
export function proration(oldPrice: number, newPrice: number, remaining: number, period: number) {
  integer(oldPrice); integer(newPrice); integer(remaining); integer(period); if (!period || remaining > period) throw Error('INVALID_PERIOD');
  return ratio(newPrice, remaining, period) - ratio(oldPrice, remaining, period);
}
export function limits(plan: Plan, usage: { users: number; vacancies: number; profiles: number; scorecards: number }) {
  if (!PLANS[plan]) throw Error('INVALID_PLAN');
  return (Object.keys(usage) as (keyof typeof usage)[]).every(k => integer(usage[k]) <= PLANS[plan][k]);
}
export function subscriptionQuote(plan: Plan, channel: Channel, interval: 'month' | 'year', enterpriseActive: boolean) {
  if (channel === 'enterprise' && !enterpriseActive) throw Error('ENTERPRISE_REQUIRED');
  return { plan, channel, interval, cents: subscriptionPrice(plan, channel, interval), entitlements: PLANS[plan] };
}
export type Fiscal = { rfc: string; legalName: string; postalCode: string; taxRegime: string; cfdiUse: string; email: string; paymentMethod: string; paymentForm: string; productCode: string; unitCode: string };
/** Data preparation only; never represents a stamped CFDI or infers a fiscal regime. */
export function cfdiDraft(f: Fiscal, q: Quote) {
  if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(f.rfc) || !f.legalName.trim() || !/^\d{5}$/.test(f.postalCode) || !/^\d{3}$/.test(f.taxRegime) || !/^[A-Z]{1,2}\d{2}$/.test(f.cfdiUse) || !/^\S+@\S+\.\S+$/.test(f.email) || !['PUE', 'PPD'].includes(f.paymentMethod) || !/^\d{2}$/.test(f.paymentForm) || !/^\d{8}$/.test(f.productCode) || !/^[A-Z0-9]{2,3}$/.test(f.unitCode)) throw Error('INVALID_FISCAL_DATA');
  return { status: 'draft_not_stamped', currency: 'MXN', receiver: f, lines: q.lines, subtotal: q.subtotal, discount: q.discount, net: q.net, tax: q.tax, total: q.total, taxBps: q.input.taxBps };
}
