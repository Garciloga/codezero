import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {noStore,reply} from '../../../../lib/mobile-api';
import {bearer,hashWidgetToken,mobileWidgetEnabled,widgetSummary} from '../../../../lib/mobile-widget';
export const dynamic='force-dynamic';
/** M7: resumen del widget con su propio token (sin cookies). Solo conteos y una fecha. */
async function handleGET(req:Request){
 if(!mobileWidgetEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const token=bearer(req.headers.get('authorization'));if(!token)return reply({error:'UNAUTHENTICATED'},401);
 const hash=hashWidgetToken(token);
 const rate=await consumeRateLimit('mobile-widget:'+hash.slice(0,32),30,3600);if(!rate.allowed)return reply({error:'RATE_LIMITED'},429);
 const {data,error}=await createAdminSupabase().rpc('mobile_widget_summary',{p_hash:hash});
 if(error)return error.message?.includes('INVALID_TOKEN')?reply({error:'UNAUTHENTICATED'},401):reply({error:'UNAVAILABLE'},503);
 return Response.json(widgetSummary(Array.isArray(data)?data[0]:data),{headers:noStore});
}
export const GET=observeOperation('session',handleGET);
