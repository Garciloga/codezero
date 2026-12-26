import 'server-only';
import {companyContext} from './company-server';
import {isPlatformInternalOrganization} from './platform-internal-server';
import {supportSession} from './support-session';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseModularPreviewEnabled} from './enterprise-modular-preview-server';
import {enterpriseQuotePersistenceEnabled} from './enterprise-quote-persistence-server';
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';
import {type QuoteRevision,type QuoteState} from './enterprise-quote-lifecycle-proposal.ts';

/** Sandbox-only, explicitly opted-in customer persistence and reads. */
export function enterpriseQuoteCustomerActionsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseModularPreviewEnabled(env) &&
   enterpriseQuotePersistenceEnabled(env) &&
   env.GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS==='1';
}

const states=new Set<QuoteState>(['draft','submitted','owner_approved','rejected','expired','superseded']);
export type CustomerQuoteSummary={
 quoteId:string;organizationId:string;state:QuoteState;
 revision:number;updatedAt:string;expiresAt:string;
};
export type CustomerQuoteDetail=CustomerQuoteSummary&{
 request:EnterpriseQuoteRequest;annualPrepayCents:number;
 currency:'MXN';amountVerified:true;
};
export type CustomerQuoteList={items:CustomerQuoteSummary[];truncated:boolean;ready:true};

export async function requireCustomerQuoteManager(organizationId:string){
 if(!enterpriseQuoteCustomerActionsEnabled())throw Error('CUSTOMER_QUOTES_DISABLED');
 if(!isUuid(organizationId))throw Error('INVALID_ORGANIZATION');
 if(await supportSession())throw Error('CUSTOMER_QUOTE_FORBIDDEN');
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)throw Error('CUSTOMER_QUOTE_FORBIDDEN');
 if(await isPlatformInternalOrganization(organizationId))throw Error('INTERNAL_ORG_NO_CHARGE');
 return ctx;
}

function safeHead(row:{
 id:string;organization_id:string;current_state:string;current_revision:number;
 updated_at:string;expires_at:string;
}):CustomerQuoteSummary{
 if(!isUuid(row.id)||!isUuid(row.organization_id)||
   !states.has(row.current_state as QuoteState)||
   !Number.isSafeInteger(row.current_revision)||row.current_revision<1)
  throw Error('QUOTE_DATA_INVALID');
 return {
  quoteId:row.id,organizationId:row.organization_id,
  state:row.current_state as QuoteState,revision:row.current_revision,
  updatedAt:row.updated_at,expiresAt:row.expires_at
 };
}

export async function listCustomerQuotes(organizationId:string):Promise<CustomerQuoteList>{
 await requireCustomerQuoteManager(organizationId);
 const {data,error}=await createAdminSupabase().from('enterprise_modular_quotes')
  .select('id,organization_id,current_state,current_revision,updated_at,expires_at')
  .eq('organization_id',organizationId)
  .order('updated_at',{ascending:false}).limit(16);
 if(error)throw Error('CUSTOMER_QUOTES_UNAVAILABLE');
 return {ready:true,items:(data??[]).slice(0,15).map(safeHead),truncated:(data?.length??0)>15};
}

/** All privileged data access is scoped to the user's verified organization. */
export async function readCustomerQuote(organizationId:string,quoteId:string):Promise<CustomerQuoteDetail|null>{
 await requireCustomerQuoteManager(organizationId);
 if(!isUuid(quoteId))throw Error('INVALID_QUOTE_ID');
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('enterprise_modular_quotes')
  .select('id,organization_id,current_state,current_revision,updated_at,expires_at')
  .eq('organization_id',organizationId).eq('id',quoteId).maybeSingle();
 if(error)throw Error('CUSTOMER_QUOTE_UNAVAILABLE');
 if(!data)return null;
 const summary=safeHead(data);
 const {data:rev,error:revisionError}=await admin.from('enterprise_modular_quote_revisions')
  .select('revision,organization_id,state,snapshot')
  .eq('organization_id',organizationId).eq('quote_id',quoteId)
  .eq('revision',summary.revision).maybeSingle();
 if(revisionError||!rev)throw Error('CUSTOMER_QUOTE_HISTORY_MISSING');
 const snapshot=rev.snapshot as QuoteRevision;
 if(rev.organization_id!==organizationId||rev.revision!==summary.revision||
   rev.state!==summary.state||snapshot.quoteId!==quoteId||
   snapshot.organizationId!==organizationId||snapshot.revision!==summary.revision||
   snapshot.state!==summary.state)throw Error('CUSTOMER_QUOTE_CORRUPT');
 let expected:ReturnType<typeof quoteEnterpriseProposal>;
 try{expected=quoteEnterpriseProposal(snapshot.request);}catch{throw Error('CUSTOMER_QUOTE_CORRUPT');}
 const stored=snapshot.quote;
 if(stored.proposalVersion!==expected.proposalVersion||
    stored.status!==expected.status||stored.currency!=='MXN'||
    stored.billingInterval!=='year'||stored.excludesTax!==true||
    stored.seats!==expected.seats||stored.base!==expected.base||
    stored.bundle!==expected.bundle||
    stored.monthlyPerSeatCents!==expected.monthlyPerSeatCents||
    stored.monthlyEquivalentCents!==expected.monthlyEquivalentCents||
    stored.annualPrepayCents!==expected.annualPrepayCents||
    !Array.isArray(stored.moduleKeys)||
    stored.moduleKeys.length!==expected.moduleKeys.length||
    !expected.moduleKeys.every(m=>stored.moduleKeys.includes(m))||
    stored.grantsEntitlements!==false||stored.requiresOwnerApproval!==true)
  throw Error('CUSTOMER_QUOTE_CORRUPT');
 return {...summary,request:snapshot.request,annualPrepayCents:expected.annualPrepayCents,
   currency:'MXN',amountVerified:true};
}
