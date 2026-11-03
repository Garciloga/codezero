import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {inviteNetwork} from '../../../../../lib/talent/integration/server';
import {profileActive} from '../../../../../lib/talent/directory/model';
import {hasConsent} from '../../../../../lib/talent/network/consent.ts';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();if(!staff)return new Response(null,{status:404});
 const rate=await consumeRateLimit('talent-directory-review:'+staff.user.id,30,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 const back=(result:string)=>NextResponse.redirect(new URL('/admin/talent/directorio?result='+result,req.url),303);
 let form:FormData;try{form=await req.formData();}catch{return back('invalid');}
 const id=String(form.get('request_id')??'');
 if(!isUuid(id)||[...form.keys()].some(k=>k!=='request_id'))return back('invalid');
 const db=createAdminSupabase();
 const r=await db.from('talent_directory_requests')
  .select('id,organization_id,client_id,vacancy_id,network_id,profile_id,cancelled_at,program_key').eq('id',id).maybeSingle();
 if(r.error||!r.data||r.data.cancelled_at)return back('blocked');
 const item=r.data;
 const [p,n,v,b,previous]=await Promise.all([
  db.from('talent_directory_profiles').select('id,program_key,discoverable,revoked_at,consent_at,consent_expires_at').eq('id',item.profile_id).maybeSingle(),
  db.from('talent_network_candidates').select('status,consents').eq('id',item.network_id).maybeSingle(),
  db.from('talent_vacancies').select('id,status,client_id').eq('organization_id',item.organization_id).eq('id',item.vacancy_id).maybeSingle(),
  db.from('talent02_briefs').select('program_key,phase').eq('organization_id',item.organization_id).eq('vacancy_id',item.vacancy_id).maybeSingle(),
  db.from('talent12_network_invitations').select('token_hash').eq('organization_id',item.organization_id).eq('request_id',id).maybeSingle()
 ]);
 if([p,n,v,b,previous].some(x=>x.error)||previous.data||!p.data||!n.data||!v.data||!b.data
 ||!profileActive(p.data)||p.data.program_key!==item.program_key
 ||b.data.program_key!==item.program_key||b.data.phase!=='published'
 ||v.data.status!=='open'||v.data.client_id!==item.client_id
 ||!hasConsent(n.data as never,'contact')||!hasConsent(n.data as never,'talent_pool'))return back('blocked');
 try{
  // The reusable existing Talent 1.2 invite RPC checks tenant roles,
  // source consent, customer/vacancy scope and token idempotency in SQL.
  await inviteNetwork(item.organization_id,item.network_id,item.vacancy_id,item.id);
  return back('invited');
 }catch{return back('blocked');}
}
