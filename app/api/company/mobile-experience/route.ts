import {NextResponse} from 'next/server';
import {companyContext} from '../../../../lib/company-server';
import {boundedForm} from '../../../../lib/bounded-form';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';

function afterUpdate(req:Request,org:string,result:'saved'|'error',returnTo:'profile'|'settings'){
 const url=new URL(returnTo==='profile'?'/profile':'/teams/'+encodeURIComponent(org)+'/settings',process.env.NEXT_PUBLIC_APP_URL??req.url);
 url.searchParams.set('mobile',result);
 url.searchParams.set('mobile_org',org);
 url.hash=returnTo==='profile'?'preferencias-moviles':'experiencia-movil';
 return NextResponse.redirect(url,303);
}
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))
  return Response.json({error:'FORBIDDEN_ORIGIN'},{status:403});
 let form:FormData;
 try{form=await boundedForm(req,2500);}
 catch{return Response.json({error:'INVALID_FORM'},{status:400});}
 const org=String(form.get('organization_id')??'');
 const mode=String(form.get('experience')??'');
 const returnTo=form.get('return_to')==='profile'?'profile':'settings';
 if(!isUuid(org)||!['classic','pocket'].includes(mode))
  return Response.json({error:'INVALID_SELECTION'},{status:400});
 const ctx=await companyContext(org);
 if(!ctx)return Response.json({error:'UNAUTHENTICATED_OR_UNAUTHORIZED'},{status:403});
 // Only company owner/admin may change the presentation for their employees.
 // Team leaders, brand editors, platform profile roles and strangers are excluded.
 if(!ctx.manager||ctx.profile.status!=='active')
  return Response.json({error:'COMPANY_ADMIN_REQUIRED'},{status:403});
 const rate=await consumeRateLimit('mobile-experience:'+ctx.user.id+':'+org,12,3600);
 if(!rate.allowed)return Response.json({error:'RATE_LIMITED'},{status:429});
 // The request uses the user's own authenticated Supabase client, NOT a
 // service-role override. RLS also checks tenant, owner/admin, and updated_by.
 const {error}=await ctx.supabase.from('organization_mobile_experience').upsert({
  organization_id:org,experience:mode,updated_by:ctx.user.id
 },{onConflict:'organization_id'});
 if(error)return afterUpdate(req,org,'error',returnTo);
 return afterUpdate(req,org,'saved',returnTo);
}
