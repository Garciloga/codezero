import {NextResponse} from 'next/server';
import {clientScope,clientOperator,clientRpc} from '../../../../lib/client-core-server';
import {isTrustedBrowserRequest} from '../../../../lib/security';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedForm} from '../../../../lib/bounded-form';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {DATA_REQUEST_KINDS,parseContinuity} from '../../../../lib/client-core';
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 let form:FormData;try{form=await boundedForm(req,24000);}catch{return new Response(null,{status:413});}
 const text=(k:string)=>String(form.get(k)??''),org=text('organization_id');
 if(!isUuid(org))return new Response(null,{status:400});
 const scope=await clientScope(org);if(!scope)return new Response(null,{status:404});
 const rate=await consumeRateLimit('client-core:'+scope.user.id,90,3600);if(!rate.allowed)return new Response(null,{status:429});
 const actor=scope.user.id,action=text('action'),args={p_actor:actor,p_org:org};let saved=false;
 try{
 if(action==='request'){
 if(!Object.hasOwn(DATA_REQUEST_KINDS,text('kind'))||text('detail').trim().length<10||text('detail').length>2000)return new Response(null,{status:400});
 await clientRpc('client_core_request',{...args,p_kind:text('kind'),p_detail:text('detail')});
 }else if(action==='process'){
 const data=parseContinuity(form),id=text('process_id');
 if(!data||!isUuid(data.owner)||!isUuid(data.backup)||(id&&!isUuid(id)))return new Response(null,{status:400});
 await clientRpc('client_core_process',{...args,p_id:id||null,p_version:Number(text('version'))||1,p_data:data});
 }else if(action==='review'){
 if(!isUuid(text('process_id')))return new Response(null,{status:400});
 await clientRpc('client_core_review',{...args,p_id:text('process_id'),p_version:Number(text('version'))});
 }else if(action==='resolve'||action==='organization'){
 if(!await clientOperator())return new Response(null,{status:404});
 if(action==='resolve'){
 if(!isUuid(text('request_id'))||!['in_review','fulfilled','rejected'].includes(text('status'))||text('resolution').length>2000)return new Response(null,{status:400});
 await clientRpc('client_core_resolve',{...args,p_request:text('request_id'),p_status:text('status'),p_resolution:text('resolution')||null});
 }else{
 if(!['0','1'].includes(text('active')))return new Response(null,{status:400});
 await clientRpc('client_core_organization',{...args,p_name:text('name'),p_active:text('active')==='1',p_reason:text('reason')});
 }
 }else return new Response(null,{status:400});
 saved=true;
 }catch{/* UI offers reload on conflict and never exposes database messages. */}
 const target=text('return_to')==='admin'?'/admin/clients/'+org:'/teams/'+org+'/continuity';
 return NextResponse.redirect(new URL(target+'?result='+(saved?'saved':'failed'),req.url),303);
}
