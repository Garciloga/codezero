import type {NavGroup} from './navigation-workspaces';

/** Presentation policy only: never use the viewport as an authorization check. */
export const MOBILE_OPERATIONAL_QUERY = "(max-width:900px), ((pointer:coarse) and (hover:none) and (max-width:1250px))";
const WEB_ROOTS = [
 '/admin','/analytics','/modules','/suite-desarrollo','/organizations/free','/descargas',
 '/talent/operaciones','/talent/finance','/talent/inteligencia','/talent/planes',
 '/asistencia/configuracion','/asistencia/rotaciones','/asistencia/personal-sin-correo',
 '/asistencia/cumplimiento','/asistencia/auditoria','/asistencia/reportes',
 '/time-off/configuracion','/time-off/auditoria','/time-off/operacion','/time-off/operaciones',
 '/asistencia/ausencias/configuracion','/asistencia/ausencias/auditoria','/asistencia/ausencias/operacion','/asistencia/ausencias/operaciones',
 '/detroid/academia','/desempeno/analitica','/desempeno/360','/desempeno/externos','/teams/seats',
] as const;
const TEAM_WEB = new Set([
 'organization','permissions','settings','billing','licenses','recontratacion','rotacion','invite',
 'modules','capabilities','mi-plan','history','continuity','impact','radar','readiness','succession',
 'monthly','training-campaigns','assign','courses','growth-plan','onboarding',
]);
const under=(path:string,root:string)=>path===root||path.startsWith(root+'/');

export function isWebOnlyMobileDestination(href:string):boolean {
 let url:URL;
 try{url=new URL(href,'https://garciloga.invalid');}catch{return false;}
 if(url.origin!=='https://garciloga.invalid')return false;
 const path=url.pathname.replace(/\/+$/,'')||'/';
 if(WEB_ROOTS.some(root=>under(path,root)))return true;
 if(path==='/inicio'&&url.searchParams.get('vista')==='admin')return true;
 if(path==='/ajustes'&&(url.searchParams.has('empresa')||url.searchParams.get('vista')==='admin'))return true;
 const team=path.match(/^\/teams\/[^/]+\/([^/]+)(?:\/|$)/);
 return Boolean(team&&TEAM_WEB.has(team[1]));
}
export function mobileOperationalGroups(groups:NavGroup[]):NavGroup[]{
 return groups.map(group=>({...group,items:group.items.filter(item=>!isWebOnlyMobileDestination(item[1]??''))})).filter(group=>group.items.length>0);
}
