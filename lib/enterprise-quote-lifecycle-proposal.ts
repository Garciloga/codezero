/**
 * Enterprise modular quote lifecycle (phase 7, proposal).
 *
 * Deterministic policy functions only. Persistence, authentication, audit
 * storage, RLS and Stripe confirmation MUST be provided by a trusted server.
 * No method grants entitlements, writes a contract or creates a payment.
 */
import {
  ENTERPRISE_PROPOSAL_VERSION, quoteEnterpriseProposal,
  type EnterpriseQuoteRequest, type EnterpriseQuote
} from './enterprise-modular-pricing-proposal.ts';

export type QuoteState='draft'|'submitted'|'owner_approved'|'rejected'|'expired'|'superseded';
export type QuoteActorRole='company_manager'|'platform_owner';
export type QuoteActor={userId:string;organizationId:string|null;role:QuoteActorRole;verifiedByServer:true};
export type QuoteRevision={
 quoteId:string;
 organizationId:string;
 revision:number;
 createdAtEpochMs:number;
 expiresAtEpochMs:number;
 state:QuoteState;
 request:EnterpriseQuoteRequest;
 quote:EnterpriseQuote;
 customerConsentAtEpochMs:number|null;
 customerConsentBy:string|null;
 submittedAtEpochMs:number|null;
 ownerApprovedAtEpochMs:number|null;
 ownerApprovedBy:string|null;
 decisionReason:string|null;
 updatedAtEpochMs:number;
};
export type QuoteAction=
 | {kind:'revise';request:EnterpriseQuoteRequest}
 | {kind:'submit';customerConsent:true}
 | {kind:'approve'}
 | {kind:'reject';reason:string}
 | {kind:'expire'}
 | {kind:'supersede'};

const DAY=24*60*60*1000;
export const ENTERPRISE_QUOTE_TTL_MS=14*DAY;

function validId(value:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);}
function requireActor(actor:QuoteActor,org:string,role:QuoteActorRole){
 if(actor.verifiedByServer!==true||!validId(actor.userId)||actor.role!==role)throw Error('ACTOR_NOT_AUTHORIZED');
 if(role==='company_manager'&&actor.organizationId!==org)throw Error('ACTOR_TENANT_MISMATCH');
}
function checkTime(now:number){if(!Number.isSafeInteger(now)||now<0)throw Error('INVALID_TIMESTAMP');}
function assertRevision(r:QuoteRevision){
 if(!validId(r.quoteId)||!validId(r.organizationId)||!Number.isSafeInteger(r.revision)||r.revision<1)
   throw Error('INVALID_QUOTE');
 const expected=quoteEnterpriseProposal(r.request);
 const sameModules=r.quote.moduleKeys.length===expected.moduleKeys.length &&
   expected.moduleKeys.every(k=>r.quote.moduleKeys.includes(k));
 if((r.state==='rejected'&&
     (typeof r.decisionReason!=='string'||r.decisionReason.trim().length<10||
      r.decisionReason.length>500))||
    (r.state!=='rejected'&&r.decisionReason!==null))
   throw Error('STALE_OR_TAMPERED_QUOTE');
 if(r.quote.proposalVersion!==ENTERPRISE_PROPOSAL_VERSION ||
    r.quote.status!==expected.status ||r.quote.currency!==expected.currency ||
    r.quote.billingInterval!==expected.billingInterval ||r.quote.seats!==expected.seats ||
    r.quote.base!==expected.base||r.quote.bundle!==expected.bundle||!sameModules||
    r.quote.monthlyPerSeatCents!==expected.monthlyPerSeatCents||
    r.quote.monthlyEquivalentCents!==expected.monthlyEquivalentCents||
    r.quote.annualPrepayCents!==expected.annualPrepayCents||
    r.quote.excludesTax!==true||r.quote.requiresOwnerApproval!==true||
    r.quote.grantsEntitlements!==false)
   throw Error('STALE_OR_TAMPERED_QUOTE');
}

export function createQuoteDraft(args:{
 quoteId:string;organizationId:string;request:EnterpriseQuoteRequest;
 actor:QuoteActor;nowEpochMs:number;
}):QuoteRevision{
 checkTime(args.nowEpochMs);
 if(!validId(args.quoteId)||!validId(args.organizationId))throw Error('INVALID_QUOTE');
 requireActor(args.actor,args.organizationId,'company_manager');
 return {
  quoteId:args.quoteId,organizationId:args.organizationId,revision:1,
  createdAtEpochMs:args.nowEpochMs,expiresAtEpochMs:args.nowEpochMs+ENTERPRISE_QUOTE_TTL_MS,
  state:'draft',request:args.request,quote:quoteEnterpriseProposal(args.request),
  customerConsentAtEpochMs:null,customerConsentBy:null,submittedAtEpochMs:null,
  ownerApprovedAtEpochMs:null,ownerApprovedBy:null,decisionReason:null,updatedAtEpochMs:args.nowEpochMs
 };
}

/**
 * Every transition creates a new immutable snapshot. Caller must atomically
 * enforce an expected revision on write (CAS) to prevent double approval.
 * Approved proposals are NOT approved Stripe charges or active entitlements.
 */
export function transitionQuote(args:{
 current:QuoteRevision;expectedRevision:number;actor:QuoteActor;
 action:QuoteAction;nowEpochMs:number;
}):QuoteRevision{
 const {current,expectedRevision,actor,action,nowEpochMs:now}=args;
 checkTime(now);assertRevision(current);
 if(expectedRevision!==current.revision)throw Error('QUOTE_REVISION_CONFLICT');
 if(now<current.updatedAtEpochMs)throw Error('NON_MONOTONIC_TIMESTAMP');
 if(now>=current.expiresAtEpochMs&&action.kind!=='expire')throw Error('QUOTE_EXPIRED');
 const next:QuoteRevision={...current,revision:current.revision+1,updatedAtEpochMs:now};
 switch(action.kind){
  case 'revise':
   requireActor(actor,current.organizationId,'company_manager');
   if(current.state!=='draft')throw Error('QUOTE_NOT_EDITABLE');
   next.request=action.request;next.quote=quoteEnterpriseProposal(action.request);
   next.customerConsentAtEpochMs=null;next.customerConsentBy=null;
   return next;
  case 'submit':
   requireActor(actor,current.organizationId,'company_manager');
   if(current.state!=='draft'||action.customerConsent!==true)throw Error('CUSTOMER_CONSENT_REQUIRED');
   next.state='submitted';next.submittedAtEpochMs=now;
   next.customerConsentBy=actor.userId;next.customerConsentAtEpochMs=now;
   return next;
  case 'approve':
   requireActor(actor,current.organizationId,'platform_owner');
   if(current.state!=='submitted'||current.customerConsentAtEpochMs===null||!current.customerConsentBy)
     throw Error('UNSUBMITTED_OR_UNCONSENTED_QUOTE');
   next.state='owner_approved';next.ownerApprovedAtEpochMs=now;next.ownerApprovedBy=actor.userId;
   return next;
  case 'reject':
   requireActor(actor,current.organizationId,'platform_owner');
   if(current.state!=='submitted')throw Error('QUOTE_NOT_SUBMITTED');
   const reason=typeof action.reason==='string'?action.reason.trim():'';
   if(reason.length<10||reason.length>500||/[\\u0000-\\u001f]/.test(reason))
     throw Error('REJECTION_REASON_REQUIRED');
   next.state='rejected';next.decisionReason=reason;return next;
  case 'expire':
   requireActor(actor,current.organizationId,'platform_owner');
   if(now<current.expiresAtEpochMs)throw Error('QUOTE_NOT_EXPIRED');
   if(current.state==='expired'||current.state==='superseded')throw Error('QUOTE_FINAL');
   next.state='expired';return next;
  case 'supersede':
   requireActor(actor,current.organizationId,'platform_owner');
   if(!['submitted','owner_approved'].includes(current.state))throw Error('QUOTE_CANNOT_SUPERSEDE');
   next.state='superseded';return next;
 }
}
