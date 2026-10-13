/**
 * Mexican CFDI 4.0 preflight validation only; never a SAT verification,
 * timbrado service, accounting determination or replacement for a contador.
 */
export type FiscalReceiver={
 rfc:string;legalName:string;postalCode:string;taxRegime:string;cfdiUse:string;
};
export type CfdiEvidence={
 uuid:string;issuerRfc:string;receiver:FiscalReceiver;
 issuedOn:string;currency:'MXN'|'USD';subtotalMinor:number;taxMinor:number;totalMinor:number;
 externalVerification:'unverified'|'sat_verified'|'sat_cancelled';
};
const rfcPattern=/^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/;
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function validateFiscalReceiver(profile:FiscalReceiver){
 const issues:string[]=[];
 if(!rfcPattern.test(profile.rfc.trim().toUpperCase()))issues.push('RFC_FORMAT');
 if(profile.legalName.trim().length<2||profile.legalName.trim().length>250)issues.push('LEGAL_NAME');
 if(!/^\d{5}$/.test(profile.postalCode))issues.push('POSTAL_CODE');
 if(!/^\d{3}$/.test(profile.taxRegime))issues.push('TAX_REGIME');
 if(!/^[A-Z0-9]{3,4}$/.test(profile.cfdiUse))issues.push('CFDI_USE');
 return {valid:issues.length===0,issues};
}
export function reviewCfdiEvidence(invoice:CfdiEvidence){
 const issues=[...validateFiscalReceiver(invoice.receiver).issues];
 if(!rfcPattern.test(invoice.issuerRfc.trim().toUpperCase()))issues.push('ISSUER_RFC');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(invoice.uuid))issues.push('CFDI_UUID');
 if(!validDate(invoice.issuedOn))issues.push('DATE');
 if(!['MXN','USD'].includes(invoice.currency))issues.push('CURRENCY');
 const amounts=[invoice.subtotalMinor,invoice.taxMinor,invoice.totalMinor];
 if(amounts.some(n=>!Number.isSafeInteger(n)||n<0||n>999_999_999_999)||
  invoice.subtotalMinor+invoice.taxMinor!==invoice.totalMinor||
  invoice.totalMinor<=0)issues.push('TOTAL_MISMATCH');
 if(!['unverified','sat_verified','sat_cancelled'].includes(invoice.externalVerification))issues.push('UNKNOWN_VERIFICATION');
 return {syntacticallyValid:issues.length===0,issues,
  requiresOfficialSATVerification:invoice.externalVerification!=='sat_verified',
  // External verification status is a claim, not evidence that this function authenticated.
  certifiedByThisFunction:false as const,
  mayIssueFiscalDocument:false as const};
}
