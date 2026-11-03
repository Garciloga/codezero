// Pure proposal contract; inputs MUST be loaded and authorized on the server.
// No browser input, Stripe calls, ledger writes or default commercial approval here.
const fail = code => { throw Error(code); };
const cents = n => Number.isSafeInteger(n) && n >= 0;
export function estimateFee(annualGrossCents, agreement) {
  if (!cents(annualGrossCents) || !agreement?.id || !Number.isSafeInteger(agreement.version) || agreement.version < 1 ||
      agreement.currency !== 'MXN' || !['success','retained'].includes(agreement.model) ||
      !Number.isInteger(agreement.rateBps) || agreement.rateBps < 0 || agreement.rateBps > 10000 || !cents(agreement.minimumCents)) fail('INVALID_AGREEMENT');
  const proportional = (BigInt(annualGrossCents)*BigInt(agreement.rateBps)+5000n)/10000n;
  const fee = proportional > BigInt(agreement.minimumCents) ? proportional : BigInt(agreement.minimumCents);
  if (fee > BigInt(Number.MAX_SAFE_INTEGER)) fail('AMOUNT_OVERFLOW');
  const amountCents = Number(fee);
  // Residual belongs to final milestone: sum is exactly one fee, even for odd cents.
  const first = Number(fee*30n/100n), second = Number(fee*40n/100n);
  return {agreementId:agreement.id,agreementVersion:agreement.version,currency:'MXN',amountCents,
    installments:agreement.model === 'retained' ? [first,second,amountCents-first-second] : [amountCents],
    approval:agreement.approved === true ? 'approved' : 'proposal', taxCents:null,fiscalStatus:'pending_review'};
}
export function placementHandoff(placement, application, offer) {
  if (placement.organization_id !== application.organization_id || placement.organization_id !== offer.organization_id ||
      placement.application_id !== application.id || placement.offer_id !== offer.id || offer.application_id !== application.id ||
      offer.status !== 'accepted' || application.stage !== 'hired' || placement.status !== 'active') fail('INVALID_HANDOFF');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(placement.start_date) ||
      !Number.isFinite(Date.parse(placement.start_date+'T00:00:00Z')) ||
      new Date(placement.start_date+'T00:00:00Z').toISOString().slice(0,10)!==placement.start_date) fail('INVALID_DATE');
  return {contract:'talent.placement.confirmed.v1',key:`placement:${placement.id}:confirmed:v1`,
    organizationId:placement.organization_id,placementId:placement.id,applicationId:application.id,startDate:placement.start_date};
}
export function warrantyEligibility({startDate,days,conditionsVersion,approved}, today) {
  const date = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('INVALID_DATE');
    const ms=Date.parse(value+'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10)!==value) fail('INVALID_DATE');
    return ms;
  };
  if (!approved || !conditionsVersion || !Number.isInteger(days) || days < 1 || days > 366) fail('UNAPPROVED_WARRANTY');
  const start=date(startDate), current=date(today), end=start+days*86400000;
  return {state:current<start?'not_started':current>=end?'expired':'eligible_for_human_review',
    endsExclusive:new Date(end).toISOString().slice(0,10),conditionsVersion};
}
