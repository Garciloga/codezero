import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {mobileJson,reply} from '../../../../lib/mobile-api';
import {validInstallationId} from '../../../../lib/mobile-push';
/** Cerrar sesión o «olvidar este teléfono»: retira push y widget de una instalación, o de todas. */
async function handleDELETE(req:Request){
 const r=await mobileJson(req,'mobile-devices',20);if('error' in r)return r.error;
 const installation=r.body.installationId??null;
 if(installation!==null&&!validInstallationId(installation))return reply({error:'INVALID_REQUEST'},400);
 const {error}=await createAdminSupabase().rpc('mobile_revoke',{p_user:r.session.user.id,p_installation:installation,p_scope:'all'});
 return error?reply({error:'SAVE_FAILED'},503):reply({ok:true});
}
export const DELETE=observeOperation('session',handleDELETE,true);
