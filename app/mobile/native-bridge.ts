/**
 * PR #220 · Puente nativo → web. Las apps responden a enlaces garciloga:// (tocados por la persona)
 * despachando un CustomEvent «garciloga-native» en la página. Solo se aceptan formas exactas.
 */
export type NativeEvent=
 |{type:"device";platform:"android"|"ios";installationId:string}
 |{type:"push-token";platform:"android"|"ios";installationId:string;token:string}
 |{type:"push-error";reason:string}
 |{type:"widget-saved"}|{type:"widget-cleared"};
const INSTALL=/^[A-Za-z0-9_-]{16,64}$/;
export function parseNativeEvent(detail:unknown):NativeEvent|null{
 if(!detail||typeof detail!=="object")return null;
 const d=detail as Record<string,unknown>,platform=d.platform==="android"||d.platform==="ios"?d.platform:null;
 if(d.type==="device"&&platform&&typeof d.installationId==="string"&&INSTALL.test(d.installationId))return {type:"device",platform,installationId:d.installationId};
 if(d.type==="push-token"&&platform&&typeof d.installationId==="string"&&INSTALL.test(d.installationId)&&typeof d.token==="string"&&d.token.length>=32&&d.token.length<=4096)return {type:"push-token",platform,installationId:d.installationId,token:d.token};
 if(d.type==="push-error"&&typeof d.reason==="string")return {type:"push-error",reason:d.reason.slice(0,60)};
 if(d.type==="widget-saved"||d.type==="widget-cleared")return {type:d.type};
 return null;
}
export function onNative(handler:(e:NativeEvent)=>void){
 const listener=(ev:Event)=>{const e=parseNativeEvent((ev as CustomEvent).detail);if(e)handler(e);};
 window.addEventListener("garciloga-native",listener);
 return ()=>window.removeEventListener("garciloga-native",listener);
}
export const isNativeApp=()=>typeof navigator!=="undefined"&&/GarcilogaAndroid\/1\.|GarcilogaiOS\/0\./.test(navigator.userAgent);
