import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {enterpriseModularQuoteViewerEnabled} from '../../../../lib/enterprise-modular-preview-server';
import {
  ENTERPRISE_MODULES,ENTERPRISE_BUNDLES,ENTERPRISE_BASE_PLANS,
  quoteEnterpriseProposal,
  type EnterpriseModuleKey,type EnterpriseBaseKey,type EnterpriseBundleKey
} from '../../../../lib/enterprise-modular-pricing-proposal.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(code:string,status:number)=>Response.json({error:code},{status,headers:noStore});

/**
 * Manager-scoped, read-only quote preview. Never trusts a tenant from the
 * client without checking authenticated, active membership via companyContext.
 * No Stripe keys, service-role reads, inserts, RPC writes or user entitlements.
 */
export async function POST(req:Request){
 if(!enterpriseModularQuoteViewerEnabled())return fail('PREVIEW_NOT_AVAILABLE',404);
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return fail('UNTRUSTED_ORIGIN',403);
 let form:FormData;
 try{form=await boundedForm(req,4096);}catch{return fail('INVALID_REQUEST',400);}
 const organizationId=form.get('organization_id');
 if(typeof organizationId!=='string'||!isUuid(organizationId))return fail('INVALID_ORGANIZATION',400);
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)return fail('FORBIDDEN',403);
 if(await isPlatformInternalOrganization(organizationId))return fail('INTERNAL_ORG_NO_CHARGE',403);
 try{
  const rate=await consumeRateLimit('enterprise-preview:'+ctx.user.id+':'+organizationId,20,600);
  if(!rate.allowed)return fail('RATE_LIMITED',429);
 }catch{return fail('RATE_LIMIT_UNAVAILABLE',503);}
 const rawBase=form.get('base');
 const rawBundle=form.get('bundle');
 const rawSeats=form.get('seats');
 const rawModules=form.get('modules');
 if(typeof rawBase!=='string'||!ENTERPRISE_BASE_PLANS.some(p=>p.key===rawBase))
   return fail('INVALID_BASE',400);
 if(typeof rawSeats!=='string'||!/^[1-9][0-9]{0,5}$/.test(rawSeats))
   return fail('INVALID_SEATS',400);
 if(rawBundle!==null&&(typeof rawBundle!=='string'||(rawBundle!==''&&!ENTERPRISE_BUNDLES.some(b=>b.key===rawBundle))))
   return fail('INVALID_BUNDLE',400);
 if(rawModules!==null&&typeof rawModules!=='string')return fail('INVALID_MODULES',400);
 let modules:unknown=[];
 try{modules=JSON.parse(typeof rawModules==='string'?rawModules:'[]');}
 catch{return fail('INVALID_MODULES',400);}
 if(!Array.isArray(modules)||modules.length>ENTERPRISE_MODULES.length||
   !modules.every(x=>typeof x==='string'&&ENTERPRISE_MODULES.some(m=>m.key===x))||
   new Set(modules).size!==modules.length)return fail('INVALID_MODULES',400);
 try{
  const quote=quoteEnterpriseProposal({
   base:rawBase as EnterpriseBaseKey,seats:Number(rawSeats),
   bundle:(rawBundle||null) as EnterpriseBundleKey|null,
   modules:modules as EnterpriseModuleKey[]
  });
  return Response.json({
   type:'enterprise_modular_quote_preview',organizationId,
   quote,status:'simulation_only',canPurchase:false,requiresOwnerApproval:true,
   persisted:false,grantsEntitlements:false
  },{headers:noStore});
 }catch{return fail('INVALID_COMBINATION',400);}
}
