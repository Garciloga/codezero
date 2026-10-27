import {consumeRateLimit} from '../../../../lib/rate-limit';
import {privateJson} from '../../../../lib/detroid/http';
import {passportExportEnabled} from '../../../../lib/passport-export';
import {servePassportExport} from '../../../../lib/passport-export-server';

export const dynamic='force-dynamic';
/** C3 · Token view. Unknown, expired, revoked and inactive-context tokens all look the
 * same (404). Token travels in a header, not the URL, so it is not logged or indexed. */
export async function GET(req:Request){
 if(!passportExportEnabled())return privateJson({error:'NOT_FOUND'},404);
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
 const rate=await consumeRateLimit('passport-export-view:'+ip,30,600);if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
 try{
  const doc=await servePassportExport(req.headers.get('x-passport-token'));
  return doc?privateJson(doc):privateJson({error:'NOT_FOUND'},404);
 }catch{return privateJson({error:'EXPORT_UNAVAILABLE'},503);}
}
