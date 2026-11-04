export const MODULE_KEY=/^[a-z][a-z0-9_]{1,63}$/;
export const FEATURE_KEY=/^[a-z][a-z0-9_.]{1,79}$/;
export const safeModulePath=(path:string)=>/^\/[A-Za-z0-9/_?=&.%-]*$/.test(path)&&path.length<=200&&!path.startsWith('//')&&!path.includes('..');
export type ManagedProduct={key:string;label:string;billing_type:'monthly'|'one_time';entitlement_key:string;status:'active'|'coming_soon';description:string;entry_path:string;audience:'individual'|'organization'|'both';features:string[]};
export function parseManagedProduct(f:FormData):ManagedProduct|null{
 const get=(key:string)=>String(f.get(key)??'').trim(),features=get('features').split(/[\s,]+/).filter(Boolean);
 const p={key:get('key'),label:get('label'),billing_type:get('billing_type'),entitlement_key:get('entitlement_key'),status:get('status'),description:get('description'),entry_path:get('entry_path'),audience:get('audience'),features};
 if(!MODULE_KEY.test(p.key)||!FEATURE_KEY.test(p.entitlement_key)||p.label.length<2||p.label.length>120||p.description.length<3||p.description.length>1200||!safeModulePath(p.entry_path)||!['monthly','one_time'].includes(p.billing_type)||!['active','coming_soon'].includes(p.status)||!['individual','organization','both'].includes(p.audience)||features.length<1||features.length>30||new Set(features).size!==features.length||features.some(key=>!FEATURE_KEY.test(key)))return null;
 return p as ManagedProduct;
}
export function moduleLicenseActive(status:string,until:string|null,source:string,now=Date.now()){
 return status==='active'&&(until===null?source==='legacy':Number.isFinite(Date.parse(until))&&Date.parse(until)>now);
}
