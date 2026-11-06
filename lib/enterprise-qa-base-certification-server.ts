import 'server-only';
import {createAdminSupabase,requireOwner} from './admin';
import {workspaceSandboxEnabled,isUuid} from './workspace-sandbox';
import {enterpriseQuoteOwnerActionsEnabled} from './enterprise-quote-owner-actions-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {platformInternalOrganizationForOwner} from './platform-internal-server';
import {ENTERPRISE_PROPOSAL_VERSION} from './enterprise-modular-pricing-proposal.ts';

const baseKey='plan_enterprise';
const note='QA-only pilot: the existing Enterprise contract grants plan_enterprise and company_workspace, but not the proposed add-on modules or live commercial prices.';
const expectedKeys=['company_workspace','plan_enterprise'];

/** Manual certification must be independently enabled; never infer from an approved quote. */
export function enterpriseQaBaseCertificationEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env) &&
  enterpriseQuoteOwnerActionsEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_QA_ACTIVATION_SCHEMA_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_QA_BASE_CERTIFICATION==='1';
}

export type QaBaseCertificationStatus={
 state:'uncertified'|'certified'|'invalid';
 catalogKey:'plan_enterprise';
 qaOnly:true;
 enablesLiveSales:false;
};
async function requireScopedBaseQuote(quoteId:string){
 if(!isUuid(quoteId))throw Error('QA_BASE_CERT_INVALID_QUOTE');
 const detail=await reviewOwnerDetail(quoteId);
 if(!detail||!detail.amountVerified||detail.quote.state!=='owner_approved'||
    detail.base!=='enterprise'||detail.bundle!==null||detail.modules.length!==0||
    !Number.isFinite(Date.parse(detail.quote.expiresAt))||
    Date.parse(detail.quote.expiresAt)<=Date.now())
  throw Error('QA_BASE_CERT_REQUIRES_ENTERPRISE_BASE_ONLY');
 return detail;
}
async function requireCanonicalBaseCatalog(){
 const {data,error}=await createAdminSupabase().from('commercial_modules')
  .select('key,flow,active,entitlement_keys,catalog_version')
  .eq('key',baseKey).maybeSingle();
 if(error||!data||data.key!==baseKey||!data.active||
    data.flow!=='legacy:organization-contract'||
    !Array.isArray(data.entitlement_keys)||
    JSON.stringify([...data.entitlement_keys].sort())!==JSON.stringify(expectedKeys)||
    typeof data.catalog_version!=='string'||!data.catalog_version)
  throw Error('QA_BASE_CERT_CATALOG_MISMATCH');
 return data as {key:string;catalog_version:string;entitlement_keys:string[]};
}
export async function readEnterpriseQaBaseCertification(
 quoteId:string
):Promise<QaBaseCertificationStatus>{
 if(!enterpriseQaBaseCertificationEnabled())throw Error('QA_BASE_CERT_DISABLED');
 await requireScopedBaseQuote(quoteId);
 const catalog=await requireCanonicalBaseCatalog();
 const {data,error}=await createAdminSupabase()
  .from('enterprise_modular_qa_certifications')
  .select('proposal_version,proposal_key,catalog_key,catalog_version,entitlement_keys,certified,certified_by,certified_at')
  .eq('proposal_version',ENTERPRISE_PROPOSAL_VERSION)
  .eq('proposal_key','base:enterprise').maybeSingle();
 if(error)throw Error('QA_BASE_CERT_READ_UNAVAILABLE');
 if(!data)return {state:'uncertified',catalogKey:baseKey,qaOnly:true,enablesLiveSales:false};
 const valid=data.certified===true&&data.certified_by&&data.certified_at&&
  data.catalog_key===catalog.key&&data.catalog_version===catalog.catalog_version&&
  Array.isArray(data.entitlement_keys)&&
  JSON.stringify([...data.entitlement_keys].sort())===JSON.stringify(expectedKeys);
 return {state:valid?'certified':'invalid',
  catalogKey:baseKey,qaOnly:true,enablesLiveSales:false};
}

export async function certifyEnterpriseQaBase(args:{
 quoteId:string;ownerId:string;
}):Promise<QaBaseCertificationStatus>{
 if(!enterpriseQaBaseCertificationEnabled())throw Error('QA_BASE_CERT_DISABLED');
 if(!isUuid(args.ownerId))throw Error('QA_BASE_CERT_OWNER_INVALID');
 await requireScopedBaseQuote(args.quoteId);
 // Do not trust the ownerId supplied to the RPC without independent server
 // validation, even though reviewOwnerDetail checks the current session.
 await requireOwner(args.ownerId);
 const internal=await platformInternalOrganizationForOwner(args.ownerId);
 if(!internal)throw Error('QA_BASE_CERT_OWNER_FORBIDDEN');
 const catalog=await requireCanonicalBaseCatalog();
 const admin=createAdminSupabase();
 const record={
  proposal_version:ENTERPRISE_PROPOSAL_VERSION,proposal_key:'base:enterprise',
  catalog_key:baseKey,catalog_version:catalog.catalog_version,
  entitlement_keys:expectedKeys,certified:true,
  certified_by:args.ownerId,certified_at:new Date().toISOString(),
  certification_note:note
 };
 const {error}=await admin.from('enterprise_modular_qa_certifications').insert(record);
 if(error&&error.code!=='23505')throw Error('QA_BASE_CERT_WRITE_UNAVAILABLE');
 if(error?.code==='23505'){
  // Another owner may already have certified this proposal key. Never
  // represent their certificate as this actor's successful approval.
  const {data:prior,error:priorError}=await admin
   .from('enterprise_modular_qa_certifications')
   .select('certified_by,catalog_key,catalog_version,entitlement_keys,certified')
   .eq('proposal_version',ENTERPRISE_PROPOSAL_VERSION)
   .eq('proposal_key','base:enterprise').maybeSingle();
  if(priorError||!prior||prior.certified_by!==args.ownerId||
     prior.certified!==true||prior.catalog_key!==catalog.key||
     prior.catalog_version!==catalog.catalog_version||
     JSON.stringify([...(prior.entitlement_keys??[])].sort())!==JSON.stringify(expectedKeys))
   throw Error('QA_BASE_CERT_CONFLICT');
 }
 const read=await readEnterpriseQaBaseCertification(args.quoteId);
 if(read.state!=='certified')throw Error('QA_BASE_CERT_CONFLICT');
 return read;
}
