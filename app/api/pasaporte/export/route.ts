import {accountNavigation} from '../../../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../../../lib/role-training-server';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {supportSession} from '../../../../lib/support-session';
import {passportExport} from '../../../../lib/passport-timeline';

/** Private, opt-in download of the person's own passport. Company evidence only when explicitly chosen
 * and only for the organization of the current session; nothing is published or linked. */
export async function POST(req:Request){
 const headers={'Cache-Control':'private, no-store'};
 if(!roleTrainingEnabled())return new Response(null,{status:404,headers});
 if(!trustedWorkspaceMutation(req)||await supportSession())return new Response(null,{status:403,headers});
 const account=await accountNavigation();if(!account)return new Response(null,{status:401,headers});
 if(!(await consumeRateLimit('passport-export:'+account.user.id,10,3600)).allowed)return new Response(null,{status:429,headers});
 let f:FormData;try{f=await boundedForm(req,2000);}catch{return new Response(null,{status:413,headers});}
 if(f.get('consent')!=='1')return new Response(null,{status:400,headers});
 const org=account.organization?.organization_id??null,includeCompany=f.get('include_company')==='1'&&org!==null;
 try{
  const [personal,company,certificates]=await Promise.all([trainingPerson(account.user.id,null),includeCompany?trainingPerson(account.user.id,org):Promise.resolve(null),
   (await createServerSupabase()).from('certificates').select('title,issued_at').eq('user_id',account.user.id).limit(200)]);
  if(!personal||(includeCompany&&!company)||certificates.error)return new Response(null,{status:503,headers});
  const evidence=[...personal.evidence,...(company?.evidence??[])].filter(e=>e.user_id===account.user.id);
  const body=passportExport({name:account.profile?.full_name||'Titular',consent:true,includeCompany,now:new Date(),
   competencies:(company??personal).summary.competencies,evidence,certificates:certificates.data??[]});
  return new Response(JSON.stringify(body,null,2),{status:200,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="pasaporte-garciloga.json"','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response(null,{status:503,headers});}
}
