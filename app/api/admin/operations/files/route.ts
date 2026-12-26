import {NextResponse} from 'next/server';
import {recordOperationEvent} from '../../../../../lib/operation-observability';
import {observeOperation} from '../../../../../lib/operation-observability';
import {getServerUser} from '../../../../../lib/supabase-server';
import {requireOwner} from '../../../../../lib/admin';
import {trustedWorkspaceMutation,isUuid} from '../../../../../lib/workspace-sandbox';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {backupPrivateFiles,restorePrivateFile} from '../../../../../lib/private-file-recovery';
async function run(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401});
 try{await requireOwner(user.id)}catch{return new Response(null,{status:403})}
 const rate=await consumeRateLimit('private-file-recovery:'+user.id,10,600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,2000)}catch{return new Response(null,{status:413})}
 if(form.get('confirm')!=='1')return new Response(null,{status:400});
 try{
  if(form.get('action')==='backup'){const result=await backupPrivateFiles(20);return NextResponse.redirect(new URL('/admin/operations/files?result=backup&copied='+result.copied+'&failed='+result.failed,req.url),303)}
  const id=String(form.get('id'));if(form.get('action')!=='restore'||!isUuid(id))return new Response(null,{status:400});
  await restorePrivateFile(id,user.id);return NextResponse.redirect(new URL('/admin/operations/files?result=restored',req.url),303);
 }catch(error){if(error instanceof Error&&error.message.includes('CHECKSUM'))await recordOperationEvent('integrity',503);return NextResponse.redirect(new URL('/admin/operations/files?result=rejected',req.url),303)}
}

export const POST=observeOperation('integrity',run,true);
