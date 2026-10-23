import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {isPlatform,validInstallationId} from '../../../../lib/mobile-push';
import {WIDGET_TOKEN_DAYS,hashWidgetToken,mobileWidgetEnabled,newWidgetToken} from '../../../../lib/mobile-widget';
/** M7: emitir (POST) el token del widget privado; se devuelve una sola vez y solo se guarda su hash. */
async function handlePOST(req:Request){
 if(!mobileWidgetEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-widget-token',10);if('error' in r)return r.error;
 const {platform,installationId}=r.body;
 if(!isPlatform(platform)||!validInstallationId(installationId))return reply({error:'INVALID_REQUEST'},400);
 const token=newWidgetToken();
 const {data,error}=await createAdminSupabase().rpc('mobile_issue_widget_token',{p_user:r.session.user.id,p_platform:platform,p_installation:installationId,p_hash:hashWidgetToken(token),p_days:WIDGET_TOKEN_DAYS});
 return error?reply({error:'SAVE_FAILED'},503):reply({token,expiresAt:data});
}
async function handleDELETE(req:Request){
 if(!mobileWidgetEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-widget-token',10);if('error' in r)return r.error;
 if(!validInstallationId(r.body.installationId))return reply({error:'INVALID_REQUEST'},400);
 const {error}=await createAdminSupabase().rpc('mobile_revoke',{p_user:r.session.user.id,p_installation:r.body.installationId,p_scope:'widget'});
 return error?reply({error:'SAVE_FAILED'},503):reply({ok:true});
}
export const POST=observeOperation('session',handlePOST,true);
export const DELETE=observeOperation('session',handleDELETE,true);
