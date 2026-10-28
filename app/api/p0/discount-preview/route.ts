import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceSandboxEnabled} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {selectCheckoutDiscount} from '../../../../lib/p0/commercial-policy.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';

const error=(code:string,status:number)=>NextResponse.json({error:code},{status,headers:{'Cache-Control':'no-store'}});
/** Read-only preview. NO Stripe call, coupon exposure, redemption or checkout side-effects.
 * Never use this endpoint as purchase authorization; checkout needs its own atomic grant claim.
 */
export async function GET(req:Request){
 if(!workspaceSandboxEnabled()||process.env.GARCILOGA_P0_DISCOUNT_PREVIEW!=='1')return error('NOT_FOUND',404);
 const plan=new URL(req.url).searchParams.get('plan');
 if(plan!=='starter'&&plan!=='pro')return error('INVALID_PLAN',400);
 const supabase=await createServerSupabase();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return error('UNAUTHENTICATED',401);
 const rate=await consumeRateLimit('p0-discount-preview:'+user.id,20,300);
 if(!rate.allowed)return error('RATE_LIMITED',429);
 const admin=createAdminSupabase();
 const [profile,memberships]=await Promise.all([
  admin.from('profiles').select('id,status,deleted_at').eq('id',user.id).maybeSingle(),
  supabase.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).limit(101)
 ]);
 if(profile.error||!profile.data||profile.data.status!=='active'||profile.data.deleted_at)return error('ACCOUNT_INACTIVE',403);
 if(memberships.error||!memberships.data||memberships.data.length>100)return error('MEMBERSHIP_UNAVAILABLE',503);
 const candidateOrgs=[...new Set(memberships.data.map(m=>m.organization_id).filter(Boolean))];
 // Membership alone must never permit a discount for a suspended company.
 const {data:activeOrgs,error:orgError}=candidateOrgs.length
  ?await admin.from('organizations').select('id').in('id',candidateOrgs).eq('active',true).limit(101)
  :{data:[],error:null};
 if(orgError)return error('ORGANIZATION_STATUS_UNAVAILABLE',503);
 const orgs=(activeOrgs??[]).map(o=>o.id);
 const columns='id,scope,target_user_id,organization_id,plan_name,percent_off,active,starts_at,expires_at,redemptions,max_redemptions,stripe_coupon_id';
 const queries=[
  admin.from('p0_discount_grants').select(columns).eq('target_user_id',user.id).eq('plan_name',plan).eq('active',true).limit(101)
 ];
 if(orgs.length)queries.push(admin.from('p0_discount_grants').select(columns).in('organization_id',orgs).eq('plan_name',plan).eq('active',true).limit(101));
 const grants=await Promise.all(queries);
 if(grants.some(r=>r.error||!r.data||r.data.length>100))return error('DISCOUNT_PREVIEW_UNAVAILABLE',503);
 let selected;
 try{
  selected=selectCheckoutDiscount(grants.flatMap(g=>g.data??[]),{userId:user.id,organizationIds:orgs,plan,at:new Date().toISOString()});
 }catch{return error('DISCOUNT_CONFIGURATION_INVALID',503);}
 return NextResponse.json({plan,eligible:Boolean(selected),percentOff:selected?.percentOff??null,scope:selected?.scope??null,subjectToCheckoutValidation:true,appliesTo:'first_invoice_only'},{
  headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'}
 });
}
