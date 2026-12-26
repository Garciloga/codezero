/**
 * Strict client-selection parser for proposal-only annual enterprise quotes.
 * No customer input can set the price, tax, actor, entitlement or approval.
 */
import {
 ENTERPRISE_BASE_PLANS,ENTERPRISE_BUNDLES,ENTERPRISE_MODULES,
 quoteEnterpriseProposal,
 type EnterpriseBaseKey,type EnterpriseBundleKey,type EnterpriseModuleKey,
 type EnterpriseQuoteRequest
} from './enterprise-modular-pricing-proposal.ts';

export const MAX_ENTERPRISE_QUOTE_SEATS=100000;
export function parseEnterpriseQuoteSelection(form:FormData):EnterpriseQuoteRequest{
 const rawBase=form.get('base'),rawSeats=form.get('seats');
 const rawBundle=form.get('bundle'),rawModules=form.get('modules');
 if(typeof rawBase!=='string'||!ENTERPRISE_BASE_PLANS.some(p=>p.key===rawBase))
  throw Error('INVALID_BASE');
 if(typeof rawSeats!=='string'||!/^[1-9][0-9]{0,5}$/.test(rawSeats))
  throw Error('INVALID_SEATS');
 const seats=Number(rawSeats);
 if(!Number.isSafeInteger(seats)||seats<5||seats>MAX_ENTERPRISE_QUOTE_SEATS)
  throw Error('INVALID_SEATS');
 if(rawBundle!==null&&(typeof rawBundle!=='string'||
   (rawBundle!==''&&!ENTERPRISE_BUNDLES.some(b=>b.key===rawBundle))))
  throw Error('INVALID_BUNDLE');
 if(rawModules!==null&&typeof rawModules!=='string')throw Error('INVALID_MODULES');
 let parsed:unknown;
 try{parsed=JSON.parse(typeof rawModules==='string'?rawModules:'[]');}
 catch{throw Error('INVALID_MODULES');}
 if(!Array.isArray(parsed)||parsed.length>ENTERPRISE_MODULES.length||
   !parsed.every(x=>typeof x==='string'&&ENTERPRISE_MODULES.some(m=>m.key===x))||
   new Set(parsed).size!==parsed.length)throw Error('INVALID_MODULES');
 const request:EnterpriseQuoteRequest={
   base:rawBase as EnterpriseBaseKey,seats,
   bundle:(rawBundle||null) as EnterpriseBundleKey|null,
   modules:parsed as EnterpriseModuleKey[]
 };
 // Reject bundle / module combinations not available with the chosen base.
 quoteEnterpriseProposal(request);
 return request;
}
