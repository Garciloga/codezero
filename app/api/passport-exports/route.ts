import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {boundedJson} from '../../../lib/bounded-json';
import {privateJson} from '../../../lib/detroid/http';
import {workspaceUser} from '../../../lib/workspace-server';
import {decodeExportScope,passportExportEnabled} from '../../../lib/passport-export';
import {createPassportExport,revokePassportExport} from '../../../lib/passport-export-server';

export const dynamic='force-dynamic';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** C3 · Holder-only create/revoke. Off by default (GARCILOGA_PASSPORT_EXPORT). */
export async function POST(req:Request){
 if(!passportExportEnabled())return privateJson({error:'NOT_FOUND'},404);
 if(!trustedWorkspaceMutation(req))return privateJson({error:'FORBIDDEN'},403);
 if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return privateJson({error:'INVALID_CONTENT_TYPE'},415);
 const session=await workspaceUser();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
 const rate=await consumeRateLimit('passport-export:'+session.user.id,10,3600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
 let body:Record<string,unknown>;try{const raw=await boundedJson(req,4000);if(!raw||typeof raw!=='object'||Array.isArray(raw))throw 0;body=raw as Record<string,unknown>;}catch{return privateJson({error:'INVALID_BODY'},400);}
 try{
  if(body.action==='revoke'&&Object.keys(body).length===2&&typeof body.id==='string')return privateJson(await revokePassportExport(body.id));
  const scope=decodeExportScope(body.scope);
  if(body.action!=='create'||Object.keys(body).length!==5||!scope||!(body.organizationId===null||(typeof body.organizationId==='string'&&UUID.test(body.organizationId)))
   ||typeof body.days!=='number'||typeof body.requestId!=='string')return privateJson({error:'INVALID_REQUEST'},400);
  return privateJson(await createPassportExport({organizationId:body.organizationId as string|null,scope,days:body.days,requestId:body.requestId}),201);
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status:Record<string,number>={FORBIDDEN:403,NOT_FOUND:404,REQUEST_CONFLICT:409,INVALID_REQUEST:400};
  return privateJson({error:status[code]?code:'EXPORT_UNAVAILABLE'},status[code]??503);
 }
}
