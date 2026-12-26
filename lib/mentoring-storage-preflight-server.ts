import 'server-only';
import type {companyContext} from './company-server.ts';
import {createAdminSupabase} from './admin.ts';

type CompanyContext=NonNullable<Awaited<ReturnType<typeof companyContext>>>;

/** Mirrors the existing mentoring page's server-only reader, but reads no rows.
 * This is a structural readiness check, never an entitlement or booking claim.
 */
export async function personalMentoringStoragePreflight(
 ctx:CompanyContext, organizationId:string
):Promise<boolean|null>{
 if(ctx.company.id!==organizationId||ctx.profile.status!=='active')return null;
 try{
  const admin=createAdminSupabase();
  const results=await Promise.all([
   admin.from('mentoring_profiles').select('user_id',{head:true}).limit(1),
   admin.from('mentoring_slots').select('id',{head:true}).limit(1),
   admin.from('mentoring_requests').select('id',{head:true}).limit(1)
  ]);
  return results.every(result=>!result.error)?true:null;
 }catch{
  return null;
 }
}
