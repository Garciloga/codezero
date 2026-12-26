import {clientScope,clientRpc} from '../../../../lib/client-core-server';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {isUuid} from '../../../../lib/workspace-sandbox';
export async function GET(req:Request){
 const org=new URL(req.url).searchParams.get('organization_id')??'';
 if(!isUuid(org))return new Response(null,{status:400});
 const scope=await clientScope(org);if(!scope)return new Response(null,{status:404});
 const rate=await consumeRateLimit('client-export:'+scope.user.id,10,3600);if(!rate.allowed)return new Response(null,{status:429});
 const data=await clientRpc('client_core_detail',{p_actor:scope.user.id,p_org:org,p_export:true});
 return Response.json({schema_version:1,scope:'organization',generated_at:new Date().toISOString(),...data},{headers:{'Cache-Control':'private, no-store','Content-Disposition':`attachment; filename="cliente-${org}.json"`,'X-Content-Type-Options':'nosniff'}});
}
