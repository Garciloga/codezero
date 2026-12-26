/** Kudos: contrato puro. No certifica competencias ni alimenta evaluaciones o compensación. */
import {SKILL_ENDORSEMENT_TAGS} from "./orbit-skill-endorsements.ts";
export const KUDOS_MIN=10,KUDOS_MAX=280,KUDOS_PER_DAY=10,KUDOS_REASON_MIN=5,KUDOS_REASON_MAX=500;
export const KUDOS_ACTIONS=['share','unshare','hide','unhide','report','delete','keep','remove'] as const;
export type KudosAction=typeof KUDOS_ACTIONS[number];
export const isKudosAction=(v:unknown):v is KudosAction=>(KUDOS_ACTIONS as readonly string[]).includes(v as string);
export const isKudosTag=(v:unknown):v is string=>SKILL_ENDORSEMENT_TAGS.some(t=>t.key===v);
/** Texto dentro del rango o null: nunca se recorta en silencio. Los saltos de línea del formulario cuentan como uno. */
function bounded(raw:unknown,min:number,max:number):string|null{
 if(typeof raw!=='string')return null;
 // eslint-disable-next-line no-control-regex
 const clean=raw.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim(),n=[...clean].length;
 return n>=min&&n<=max?clean:null;
}
export const kudosMessage=(raw:unknown)=>bounded(raw,KUDOS_MIN,KUDOS_MAX);
export const kudosReason=(raw:unknown)=>bounded(raw,KUDOS_REASON_MIN,KUDOS_REASON_MAX);
export const KUDOS_STATUS:Record<string,{ok:boolean;text:string}>={
 'kudos-sent':{ok:true,text:'Kudo enviado. Solo lo ven tú y quien lo recibe, salvo que decida compartirlo con su equipo.'},
 'kudos-share':{ok:true,text:'Tu equipo ya puede ver este kudo.'},'kudos-unshare':{ok:true,text:'Tu equipo ya no ve este kudo.'},
 'kudos-hide':{ok:true,text:'Kudo oculto.'},'kudos-unhide':{ok:true,text:'El kudo vuelve a aparecer en tus recibidos.'},
 'kudos-report':{ok:true,text:'Reporte enviado. Lo revisará una persona administradora que no participó en el kudo.'},
 'kudos-delete':{ok:true,text:'Kudo borrado.'},'kudos-keep':{ok:true,text:'Reporte cerrado: el kudo se conserva.'},'kudos-remove':{ok:true,text:'Reporte cerrado: el kudo se eliminó.'},
 KUDOS_DAILY_LIMIT:{ok:false,text:'Llegaste al límite de 10 kudos por hoy. Mañana puedes enviar más.'},
 KUDOS_SELF:{ok:false,text:'No puedes enviarte un kudo.'},
 KUDOS_FORBIDDEN:{ok:false,text:'Esa persona no está activa en tu empresa o no ha aceptado recibir reconocimientos.'},
 KUDOS_INVALID_TRANSITION:{ok:false,text:'Este kudo cambió de estado. Revisa la lista e inténtalo de nuevo.'},
 KUDOS_INVALID:{ok:false,text:'Elige a una persona, una etiqueta y escribe un mensaje de 10 a 280 caracteres.'},
 KUDOS_REASON_REQUIRED:{ok:false,text:'Escribe el motivo del reporte, de 5 a 500 caracteres.'},
 KUDOS_NO_TEAM:{ok:false,text:'Para compartirlo necesitas pertenecer a un equipo dentro de tu empresa.'},
 KUDOS_NOT_FOUND:{ok:false,text:'Ese kudo ya no está disponible.'},
 KUDOS_FAILED:{ok:false,text:'No pudimos guardar el cambio. Inténtalo de nuevo.'},
};
export const kudosErrorCode=(message:string|undefined)=>Object.keys(KUDOS_STATUS).filter(k=>!KUDOS_STATUS[k].ok).sort((a,b)=>b.length-a.length).find(k=>message?.includes(k))??'KUDOS_FAILED';
