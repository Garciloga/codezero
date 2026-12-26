import 'server-only';
import {createAdminSupabase} from './admin';
import {companyContext} from './company-server';
import {workspaceUser} from './workspace-server';
import {isPlatformInternalOrganization,platformInternalOrganizationForOwner} from './platform-internal-server';
import {isUuid,workspaceSandboxEnabled} from './workspace-sandbox';
import {
 createQuoteDraft,transitionQuote,
 type QuoteActor,type QuoteAction,type QuoteRevision
} from './enterprise-quote-lifecycle-proposal.ts';
import {type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';

/**
 * Phase 10: dormant, sandbox-only persistence adapter for a FUTURE
 * transactional RPC. No public route calls these functions.
 *
 * The SQL contract has NOT been deployed; enabling this flag alone cannot
 * create tables or bypass authorisation. LIVE writes explicitly prohibited.
 */
export const enterpriseQuotePersistenceEnabled=(env:Record<string,string|undefined>=process.env)=>
 workspaceSandboxEnabled(env) &&
 env.GARCILOGA_ENTERPRISE_QUOTE_WRITES==='1' &&
 env.GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED==='1';

function requireSandbox(){
 if(!enterpriseQuotePersistenceEnabled())throw Error('ENTERPRISE_QUOTE_PERSISTENCE_DISABLED');
}
function requireIdentifiers(org:string,quoteId:string,requestKey:string){
 if(!isUuid(org)||!isUuid(quoteId)||!isUuid(requestKey))
  throw Error('INVALID_QUOTE_IDENTIFIERS');
}
async function authenticatedActor(org:string,action:'company'|'owner'):Promise<QuoteActor>{
 const session=await workspaceUser();
 if(!session||!isUuid(session.user.id))throw Error('UNAUTHENTICATED');
 if(action==='company'){
  const ctx=await companyContext(org);
  if(!ctx||!ctx.manager||ctx.user.id!==session.user.id)throw Error('COMPANY_MANAGER_REQUIRED');
  if(await isPlatformInternalOrganization(org))throw Error('INTERNAL_ORG_NO_CHARGE');
  return {userId:session.user.id,organizationId:org,role:'company_manager',verifiedByServer:true};
 }
 const internal=await platformInternalOrganizationForOwner(session.user.id);
 if(!internal||session.profile.role!=='owner')throw Error('PLATFORM_OWNER_REQUIRED');
 if(await isPlatformInternalOrganization(org))throw Error('INTERNAL_ORG_NO_CHARGE');
 return {userId:session.user.id,organizationId:null,role:'platform_owner',verifiedByServer:true};
}

/** A SQL RPC must perform header+revision writes within ONE locked transaction. */
async function commit(args:{
 organizationId:string;quoteId:string;requestKey:string;
 expectedRevision:number;action:QuoteAction['kind']|'create';actor:QuoteActor;
 snapshot:QuoteRevision;
}){
 const admin=createAdminSupabase();
 const {data,error}=await admin.rpc('enterprise_quote_commit',{
  p_org:args.organizationId,p_quote:args.quoteId,p_request_key:args.requestKey,
  p_actor:args.actor.userId,p_expected_revision:args.expectedRevision,
  p_action:args.action,p_snapshot:args.snapshot
 });
 if(error)throw Error('QUOTE_PERSISTENCE_UNAVAILABLE');
 if(!data||typeof data!=='object')throw Error('INVALID_COMMIT_RESPONSE');
 const written=data as unknown as QuoteRevision;
 if(written.quoteId!==args.quoteId||written.organizationId!==args.organizationId||
    written.revision!==args.snapshot.revision||written.state!==args.snapshot.state)
  throw Error('QUOTE_COMMIT_MISMATCH');
 return written;
}

export async function createEnterpriseQuoteDraft(args:{
 organizationId:string;quoteId:string;requestKey:string;request:EnterpriseQuoteRequest;
}):Promise<QuoteRevision>{
 requireSandbox();requireIdentifiers(args.organizationId,args.quoteId,args.requestKey);
 const actor=await authenticatedActor(args.organizationId,'company');
 const snapshot=createQuoteDraft({...args,actor,nowEpochMs:Date.now()});
 return commit({organizationId:args.organizationId,quoteId:args.quoteId,
  requestKey:args.requestKey,expectedRevision:0,action:'create',actor,snapshot});
}

export async function changeEnterpriseQuote(args:{
 organizationId:string;quoteId:string;requestKey:string;
 expectedRevision:number;action:QuoteAction;
}):Promise<QuoteRevision>{
 requireSandbox();requireIdentifiers(args.organizationId,args.quoteId,args.requestKey);
 if(!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1)
  throw Error('INVALID_EXPECTED_REVISION');
 const ownerActions=new Set<QuoteAction['kind']>(['approve','reject','expire','supersede']);
 const actor=await authenticatedActor(args.organizationId,ownerActions.has(args.action.kind)?'owner':'company');
 const admin=createAdminSupabase();
 // This read is scoped by verified organization and actor. The RPC repeats
 // the check atomically, locking the header and comparing expectedRevision.
 const {data,error}=await admin.from('enterprise_modular_quote_revisions')
  .select('snapshot').eq('organization_id',args.organizationId).eq('quote_id',args.quoteId)
  .eq('revision',args.expectedRevision).maybeSingle();
 if(error||!data)throw Error('QUOTE_NOT_FOUND_OR_STALE');
 const current=data.snapshot as QuoteRevision;
 if(current.organizationId!==args.organizationId||current.quoteId!==args.quoteId||
    current.revision!==args.expectedRevision)throw Error('QUOTE_SNAPSHOT_MISMATCH');
 const next=transitionQuote({current,expectedRevision:args.expectedRevision,
  actor,action:args.action,nowEpochMs:Date.now()});
 return commit({organizationId:args.organizationId,quoteId:args.quoteId,
  requestKey:args.requestKey,expectedRevision:args.expectedRevision,
  action:args.action.kind,actor,snapshot:next});
}
