import 'server-only';
import {createAdminSupabase,requireOwner} from './admin';
import {workspaceUser} from './workspace-server';
import {supportSession} from './support-session';
import {platformInternalOrganizationForOwner} from './platform-internal-server';
import {isUuid,workspaceSandboxEnabled} from './workspace-sandbox';
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';

/**
 * Phase 11. Owner-only, READ-ONLY quote review.
 * Data access is off until a separate sandbox's DB schema was tested.
 * No production read, no invoice, no approval write, no Stripe mutation.
 */
export function enterpriseQuoteReviewEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return workspaceSandboxEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_QUOTE_OWNER_REVIEW==='1';
}

export type ReviewState='draft'|'submitted'|'owner_approved'|'rejected'|'expired'|'superseded';
const states:readonly ReviewState[]=['draft','submitted','owner_approved','rejected','expired','superseded'];
export const reviewState=(value:string):ReviewState|null =>
 states.includes(value as ReviewState)?value as ReviewState:null;

export type ReviewQueueItem={
 quoteId:string;organizationId:string;organizationName:string;
 state:ReviewState;revision:number;updatedAt:string;expiresAt:string;
};
export type ReviewQueue={
 ready:boolean;items:ReviewQueueItem[];truncated:boolean;
};
export type ReviewEvent={
 revision:number;state:ReviewState;eventKind:string;actorKind:string;
 insertedAt:string;customerConsentAt:string|null;ownerApprovedAt:string|null;
 decisionReason:string|null;
};
export type ReviewDetail={
 quote:ReviewQueueItem;
 amountVerified:boolean;annualPrepayCents:number|null;seats:number|null;
 base:string|null;bundle:string|null;modules:string[];
 history:ReviewEvent[];historyTruncated:boolean;
};

async function requireVerifiedPlatformOwner(){
 if(await supportSession())throw Error('REVIEW_FORBIDDEN');
 const session=await workspaceUser();
 if(!session||!isUuid(session.user.id)||session.profile.role!=='owner')
  throw Error('REVIEW_FORBIDDEN');
 // Normalize ALL privilege failures to a single denied result; a platform
 // administrator is not necessarily the verified founder.
 try{
  await requireOwner(session.user.id);
  const internal=await platformInternalOrganizationForOwner(session.user.id);
  if(!internal)throw Error('REVIEW_FORBIDDEN');
 }catch{throw Error('REVIEW_FORBIDDEN');}
 return session.user.id;
}
function assertUuid(id:string){
 if(!isUuid(id))throw Error('INVALID_QUOTE_ID');
}
async function namesFor(admin:ReturnType<typeof createAdminSupabase>,orgIds:string[]){
 if(!orgIds.length)return new Map<string,string>();
 const {data,error}=await admin.from('organizations').select('id,name').in('id',orgIds);
 if(error)throw Error('ORGANIZATION_LOOKUP_UNAVAILABLE');
 return new Map((data??[]).map(x=>[x.id,x.name]));
}

export async function reviewOwnerQueue(state:ReviewState|null=null):Promise<ReviewQueue>{
 await requireVerifiedPlatformOwner();
 if(!enterpriseQuoteReviewEnabled())return {ready:false,items:[],truncated:false};
 const admin=createAdminSupabase();
 let q=admin.from('enterprise_modular_quotes')
  .select('id,organization_id,current_revision,current_state,updated_at,expires_at')
  .order('updated_at',{ascending:false}).limit(26);
 if(state)q=q.eq('current_state',state);
 const {data,error}=await q;
 if(error)throw Error('QUOTES_UNAVAILABLE');
 const rows=(data??[]).slice(0,25);
 const orgs=await namesFor(admin,[...new Set(rows.map(x=>x.organization_id))]);
 const items=rows.flatMap(x=>{
  const state=reviewState(String(x.current_state));
  if(!state||!isUuid(x.id)||!isUuid(x.organization_id)||
     !Number.isSafeInteger(x.current_revision)||x.current_revision<1)return [];
  return [{
   quoteId:x.id,organizationId:x.organization_id,
   organizationName:orgs.get(x.organization_id)??'Organización sin nombre disponible',
   state,revision:x.current_revision,updatedAt:x.updated_at,expiresAt:x.expires_at
  }];
 });
 return {ready:true,items,truncated:(data?.length??0)>25};
}

export async function reviewOwnerDetail(quoteId:string):Promise<ReviewDetail|null>{
 await requireVerifiedPlatformOwner();
 assertUuid(quoteId);
 if(!enterpriseQuoteReviewEnabled())return null;
 const admin=createAdminSupabase();
 const {data:head,error:headError}=await admin.from('enterprise_modular_quotes')
  .select('id,organization_id,current_revision,current_state,updated_at,expires_at')
  .eq('id',quoteId).maybeSingle();
 if(headError)throw Error('QUOTES_UNAVAILABLE');
 if(!head)return null;
 const state=reviewState(String(head.current_state));
 if(!state||!isUuid(head.organization_id))throw Error('QUOTE_CORRUPT');
 const [{data:revision,error:revisionError},{data:events,error:eventsError}]=await Promise.all([
  admin.from('enterprise_modular_quote_revisions')
   .select('revision,state,organization_id,request_snapshot,quote_snapshot')
   .eq('quote_id',quoteId).eq('organization_id',head.organization_id)
   .eq('revision',head.current_revision).maybeSingle(),
  admin.from('enterprise_modular_quote_revisions')
   .select('revision,state,event_kind,actor_kind,inserted_at,customer_consent_at,owner_approved_at,decision_reason')
   .eq('quote_id',quoteId).eq('organization_id',head.organization_id)
   .order('revision',{ascending:false}).limit(26)
 ]);
 if(revisionError||eventsError||!revision)throw Error('QUOTE_HISTORY_UNAVAILABLE');
 if(revision.organization_id!==head.organization_id||revision.revision!==head.current_revision||
    revision.state!==head.current_state)throw Error('QUOTE_REVISION_MISMATCH');
 const orgs=await namesFor(admin,[head.organization_id]);
 let amountVerified=false,annualPrepayCents:null|number=null,seats:null|number=null;
 let base:string|null=null,bundle:string|null=null,modules:string[]=[];
 try{
  const proposed=quoteEnterpriseProposal(revision.request_snapshot as EnterpriseQuoteRequest);
  const stored=revision.quote_snapshot as typeof proposed;
  amountVerified=stored.proposalVersion===proposed.proposalVersion &&
    stored.status===proposed.status &&
    stored.currency===proposed.currency &&
    stored.billingInterval===proposed.billingInterval &&
    stored.excludesTax===true &&
    stored.annualPrepayCents===proposed.annualPrepayCents &&
    stored.monthlyEquivalentCents===proposed.monthlyEquivalentCents &&
    stored.monthlyPerSeatCents===proposed.monthlyPerSeatCents &&
    stored.seats===proposed.seats &&
    stored.base===proposed.base && stored.bundle===proposed.bundle &&
    Array.isArray(stored.moduleKeys) && stored.moduleKeys.length===proposed.moduleKeys.length &&
    proposed.moduleKeys.every(k=>stored.moduleKeys.includes(k)) &&
    stored.grantsEntitlements===false && stored.requiresOwnerApproval===true;
  if(amountVerified){
   annualPrepayCents=proposed.annualPrepayCents;seats=proposed.seats;
   base=proposed.base;bundle=proposed.bundle;modules=[...proposed.moduleKeys];
  }
 }catch{/* Invalid/stale snapshot is never displayed as an approved monetary value. */}
 const history=(events??[]).slice(0,25).flatMap(x=>{
  const state=reviewState(String(x.state));
  if(!state)return [];
  return [{revision:x.revision,state,eventKind:x.event_kind,actorKind:x.actor_kind,
   insertedAt:x.inserted_at,customerConsentAt:x.customer_consent_at,
   ownerApprovedAt:x.owner_approved_at,decisionReason:x.decision_reason}];
 });
 return {
  quote:{quoteId:head.id,organizationId:head.organization_id,
   organizationName:orgs.get(head.organization_id)??'Organización sin nombre disponible',
   state,revision:head.current_revision,updatedAt:head.updated_at,expiresAt:head.expires_at},
  amountVerified,annualPrepayCents,seats,base,bundle,modules,
  history,historyTruncated:(events?.length??0)>25
 };
}

/**
 * Read back one previously committed owner decision to resolve a lost HTTP
 * response without a second write. This NEVER creates an approval.
 */
export async function reviewOwnerDecisionReplay(args:{
 quoteId:string;organizationId:string;requestKey:string;
 expectedRevision:number;decision:'approve'|'reject';reason?:string;
}):Promise<{state:'owner_approved'|'rejected';revision:number}|null>{
 const ownerId=await requireVerifiedPlatformOwner();
 if(!enterpriseQuoteReviewEnabled())return null;
 if(!isUuid(args.quoteId)||!isUuid(args.organizationId)||!isUuid(args.requestKey)||
    !Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1)
   throw Error('INVALID_REPLAY_IDENTITY');
 const expectedState=args.decision==='approve'?'owner_approved':'rejected';
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('enterprise_modular_quote_revisions')
  .select('revision,state,event_kind,actor_id,decision_reason')
  .eq('quote_id',args.quoteId).eq('organization_id',args.organizationId)
  .eq('request_key',args.requestKey).eq('revision',args.expectedRevision+1).maybeSingle();
 if(error)throw Error('DECISION_REPLAY_UNAVAILABLE');
 if(!data)return null;
 if(data.actor_id!==ownerId||data.event_kind!==args.decision||
    data.state!==expectedState||data.revision!==args.expectedRevision+1||
    (args.decision==='reject'&&data.decision_reason!==args.reason?.trim()))
   throw Error('DECISION_REPLAY_CONFLICT');
 return {state:expectedState,revision:data.revision};
}
