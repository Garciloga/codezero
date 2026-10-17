/**
 * Read-only standard IVA guard for a TEST paid seat renewal.
 * A trusted server-side tax policy loader (not a browser or a webhook)
 * must independently approve whether this sale is ordinary MX 16% IVA.
 * Zero-rate, exemption, retention, cross-border and exceptional treatment
 * MUST go through separate reviewed flows; this function cannot certify CFDI.
 */
export type StandardMxRenewalTaxPolicy={
 kind:'mx_standard_iva_16';
 organizationId:string;
 subscriptionId:string;
 periodStart:string;
 currency:'mxn';
 rateBasisPoints:1600;
 approvedByBackend:boolean;
 validFrom:string;
 validUntil:string;
};
export type VerifiedPaidRenewalTax={
 organizationId:string;subscriptionId:string;periodStart:string;
 paidBaseCents:number;paidTaxCents:number;
 verifiedAt:string;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUB=/^sub_[A-Za-z0-9_]{5,}$/;
const PERIOD=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
function validPeriod(s:string){
 return typeof s==='string'&&PERIOD.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
}
export function verifyStandardMxRenewalTax(
 policy:StandardMxRenewalTaxPolicy|null,
 paid:VerifiedPaidRenewalTax
){
 if(!policy||policy.kind!=='mx_standard_iva_16'||policy.rateBasisPoints!==1600||
    policy.currency!=='mxn'||policy.approvedByBackend!==true)
  throw Error('BILLING_TAX_POLICY_REVIEW_REQUIRED');
 if(!UUID.test(policy.organizationId)||!SUB.test(policy.subscriptionId)||
    !validPeriod(policy.periodStart)||!paid||
    paid.organizationId!==policy.organizationId||
    paid.subscriptionId!==policy.subscriptionId||
    paid.periodStart!==policy.periodStart)
  throw Error('BILLING_TAX_POLICY_OWNER_MISMATCH');
 // A previous tax approval must still be effective both for the billed
 // service period and for the re-fetch performed by the trusted backend.
 // Half-open intervals [validFrom, validUntil) prevent boundary reuse.
 if(!validPeriod(policy.validFrom)||!validPeriod(policy.validUntil)||
    !validPeriod(paid.verifiedAt)||
    policy.validFrom>=policy.validUntil||
    paid.periodStart<policy.validFrom||paid.periodStart>=policy.validUntil||
    paid.verifiedAt<policy.validFrom||paid.verifiedAt>=policy.validUntil)
  throw Error('BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE');
 if(!Number.isSafeInteger(paid.paidBaseCents)||paid.paidBaseCents<=0||
    !Number.isSafeInteger(paid.paidTaxCents)||paid.paidTaxCents<0)
  throw Error('BILLING_TAX_AMOUNT_INVALID');
 const expected=Math.round(paid.paidBaseCents*1600/10000);
 if(!Number.isSafeInteger(expected)||paid.paidTaxCents!==expected)
  throw Error('BILLING_PAID_IVA_MISMATCH');
 return Object.freeze({
  taxKind:'mx_standard_iva_16' as const,
  taxRateBasisPoints:1600 as const,
  expectedIvaCents:expected,
  taxableBaseCents:paid.paidBaseCents,
  taxPolicyValidUntil:policy.validUntil,
  requiresCfdiVerification:true as const,
  mayIssueCfdi:false as const
 });
}
