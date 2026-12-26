/**
 * Enterprise Modular tax and invoice policy. Intentionally conservative.
 *
 * Proposed prices are PRE-TAX MXN. No hardcoded IVA rate: fiscal treatment
 * depends on customer and tax registrations, and must be verified by a
 * provider / qualified tax workflow before any production entitlement.
 */
export type AnnualTaxInvoice={
 currency:string;
 expectedPretaxCents:number;
 providerSubtotalCents:number;
 providerTotalCents:number;
 providerAmountPaidCents:number;
 providerRemainingCents:number;
 providerTaxCents:number;
 automaticTaxStatus:'complete'|'failed'|'requires_location_inputs'|'not_enabled'|null;
 hasDiscounts:boolean;
 status:'draft'|'open'|'paid'|'uncollectible'|'void';
};
export type AnnualTaxResult={
 pretaxCents:number;taxCents:number;totalCents:number;
 currency:'mxn';paidTestEvidence:true;grantsEntitlements:false;
};
const money=(x:number)=>Number.isSafeInteger(x)&&x>=0;
export function verifyAnnualTestInvoice(
 invoice:AnnualTaxInvoice
):AnnualTaxResult{
 const {expectedPretaxCents:pretax,providerSubtotalCents:subtotal,
  providerTotalCents:total,providerAmountPaidCents:paid,
  providerRemainingCents:remaining,providerTaxCents:tax}=invoice;
 if(invoice.currency!=='mxn')throw Error('ANNUAL_INVOICE_CURRENCY_MISMATCH');
 if(![pretax,subtotal,total,paid,remaining,tax].every(money)||pretax<=0)
  throw Error('ANNUAL_INVOICE_AMOUNT_INVALID');
 if(invoice.hasDiscounts)throw Error('UNAPPROVED_TAX_DISCOUNT');
 if(subtotal!==pretax)throw Error('ANNUAL_INVOICE_SUBTOTAL_MISMATCH');
 if(!money(subtotal+tax)||total!==subtotal+tax)
  throw Error('ANNUAL_INVOICE_TAX_TOTAL_MISMATCH');
 if(tax>0&&invoice.automaticTaxStatus!=='complete')
  throw Error('ANNUAL_INVOICE_TAX_NOT_VERIFIED');
 if(invoice.status!=='paid'||remaining!==0||paid!==total)
  throw Error('ANNUAL_INVOICE_NOT_FULLY_PAID');
 return {pretaxCents:pretax,taxCents:tax,totalCents:total,
  currency:'mxn',paidTestEvidence:true,grantsEntitlements:false};
}

/**
 * Used by future Live intake, never by test-only evidence.
 * A technically successful test invoice is not enough for a fiscal launch.
 */
export function requireFiscalLaunchApproval(args:{
 ownerApprovedPricing:boolean;
 verifiedTaxRegistration:boolean;
 verifiedInvoicePolicy:boolean;
 reviewedMexicanFiscalObligations:boolean;
}):void{
 if(!args.ownerApprovedPricing||!args.verifiedTaxRegistration||
    !args.verifiedInvoicePolicy||!args.reviewedMexicanFiscalObligations)
  throw Error('FISCAL_LAUNCH_NOT_APPROVED');
}
