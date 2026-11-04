import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';

export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();
 if(!session)return new Response(null,{status:401});
 const rate=await consumeRateLimit('free-org-accept:'+session.user.id,10,600);
 if(!rate.allowed)return NextResponse.redirect(new URL('/organizations/free?result=RATE_LIMITED',req.url),303);
 let form:FormData;
 try{form=await boundedForm(req,2000);}catch{return new Response(null,{status:400});}
 const id=String(form.get('invitation_id')??'');
 if(!isUuid(id))return new Response(null,{status:400});
 const {data,error}=await createAdminSupabase().rpc('free_org_accept',{p_actor:session.user.id,p_invite:id});
 if(!error&&isUuid(data))return NextResponse.redirect(new URL('/organizations/free/'+data+'?result=JOINED',req.url),303);
 const code=error?.message?.includes('EMAIL_MISMATCH')?'EMAIL_MISMATCH':
   error?.message?.includes('ALREADY_MEMBER')?'ALREADY_MEMBER':
   error?.message?.includes('FREE_SEAT_LIMIT')?'FREE_SEAT_LIMIT':'INVITATION_UNAVAILABLE';
 return NextResponse.redirect(new URL('/organizations/free/join?id='+encodeURIComponent(id)+'&result='+code,req.url),303);
}
