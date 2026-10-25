import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {isPlatform,isPushCategory,mobilePushEnabled,validInstallationId,validPushToken,PUSH_CATEGORIES} from '../../../../lib/mobile-push';
/** M2: registrar (POST) o retirar (DELETE) el token push de este teléfono, con consentimiento por categoría. */
async function handlePOST(req:Request){
 if(!mobilePushEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-push',20);if('error' in r)return r.error;
 const {platform,installationId,token,categories,preserveCategories}=r.body;
 if(!isPlatform(platform)||!validInstallationId(installationId)||!validPushToken(token)||!Array.isArray(categories)||categories.length>PUSH_CATEGORIES.length||!categories.every(isPushCategory))return reply({error:'INVALID_REQUEST'},400);
 if(!categories.length)return reply({error:'CONSENT_REQUIRED'},400);
 if(preserveCategories!==undefined&&preserveCategories!==true)return reply({error:'INVALID_REQUEST'},400);
 // Native study opt-in must preserve other categories already chosen for this installation.
 let previous:string[]=[];
 if(preserveCategories){
  if(platform!=='android'||categories.length!==1||categories[0]!=='study')return reply({error:'INVALID_REQUEST'},400);
  const existing=await r.session.supabase.from('mobile_devices').select('push_categories').eq('installation_id',installationId).is('revoked_at',null).maybeSingle();
  if(existing.error)return reply({error:'SAVE_FAILED'},503);
  previous=existing.data?.push_categories??[];
 }
 const {error}=await createAdminSupabase().rpc('mobile_register_push',{p_user:r.session.user.id,p_platform:platform,p_installation:installationId,p_token:token,p_categories:[...new Set([...previous,...categories])]});
 return error?reply({error:'SAVE_FAILED'},503):reply({ok:true});
}
async function handleDELETE(req:Request){
 if(!mobilePushEnabled())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-push',20);if('error' in r)return r.error;
 if(!validInstallationId(r.body.installationId))return reply({error:'INVALID_REQUEST'},400);
 const {error}=await createAdminSupabase().rpc('mobile_revoke',{p_user:r.session.user.id,p_installation:r.body.installationId,p_scope:'push'});
 return error?reply({error:'SAVE_FAILED'},503):reply({ok:true});
}
export const POST=observeOperation('session',handlePOST,true);
export const DELETE=observeOperation('session',handleDELETE,true);
