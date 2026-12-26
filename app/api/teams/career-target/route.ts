import {NextResponse} from 'next/server';
import {boundedForm} from '../../../../lib/bounded-form';
import {createAdminSupabase} from '../../../../lib/admin';
import {organizationView} from '../../../../lib/organization-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';

export async function POST(req:Request){
  if(!trustedWorkspaceMutation(req))return new Response(null,{status:403});
  let body:FormData;
  try{body=await boundedForm(req,4096);}catch{return new Response(null,{status:413});}
  const org=String(body.get('organization_id')??'');
  const target=String(body.get('user_id')??'');
  const goal=String(body.get('career_target_title')??'').trim();
  const jobTitle=String(body.get('job_title')??'').trim();
  if(!isUuid(org)||!isUuid(target)||jobTitle.length<2||jobTitle.length>120||goal.length>120||(goal.length>0&&goal.length<2))
    return new Response(null,{status:400});
  const context=await organizationView(org,['owner','admin','manager','supervisor']);
  if(!context||!context.people.some(person=>person.user_id===target)||context.user.id===target)
    return new Response(null,{status:403});
  // The RPC enforces organization_access.can_manage and audits every change;
  // client-supplied team membership and role are never trusted.
  const {error}=await createAdminSupabase().rpc('set_organization_talent_profile',{
    p_org:org,p_actor:context.user.id,p_target:target,p_job_title:jobTitle,p_goal:goal,
  });
  if(error)return Response.json({error:'TALENT_PROFILE_UNAVAILABLE',detail:'Revisa permisos y la migración del organigrama.'},{status:409});
  return NextResponse.redirect(new URL('/teams/'+encodeURIComponent(org)+'/organization?career=saved',req.url),303);
}
