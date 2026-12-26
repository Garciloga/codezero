import 'server-only';
import {formToken} from './talent/commercial/intake';
export function suiteLeadConfig(){
 const secret=process.env.GARCILOGA_COMMERCIAL_FORM_SECRET,actor=process.env.GARCILOGA_COMMERCIAL_CRM_ACTOR_ID,origin=process.env.NEXT_PUBLIC_APP_URL;
 if(process.env.GARCILOGA_OPERATIONS_ENABLED!=='1'||!secret||secret.length<32||!actor||!/^[0-9a-f-]{36}$/i.test(actor)||!origin)return null;
 try{const url=new URL(origin);if(!['http:','https:'].includes(url.protocol))return null;return {secret,actor,origin:url.origin};}catch{return null;}
}
export const suiteLeadToken=()=>{const config=suiteLeadConfig();return config?formToken(config.secret):null;};
