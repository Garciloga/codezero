import {organizeSuiteNavigation,SUITE_CATALOG,SUITE_GROUP_ICONS} from './suite-navigation.ts';
/** Presentation only. Input links must already be filtered by server-supplied permissions. */
export type NavigationGroup = {title:string;items:string[][]};
export const ORBIT_MODULES = SUITE_CATALOG.map(s=>s.title);
export function navigationPath(href:string){return href.split(/[?#]/)[0];}
export function navigationMatch(path:string,href:string){
 const target=navigationPath(href);
 return target!=='/'&&(path===target||path.startsWith(target+'/'));
}
export function activeDestination(groups:NavigationGroup[],path:string){
 return groups.flatMap(group=>group.items.map(item=>({group:group.title,item})))
  .filter(({item})=>navigationMatch(path,item[1]))
  .sort((a,b)=>navigationPath(b.item[1]).length-navigationPath(a.item[1]).length)[0]??null;
}
/** Legacy entry point; delegates to the same taxonomy as the active workspace shell. */
export function orbitNavigation(groups:NavigationGroup[],extras:string[][]=[]):NavigationGroup[]{
 return organizeSuiteNavigation([...groups,{title:'',items:extras}]);
}

/** Icon selection is presentational; routes and authorization remain unchanged. */
export const ORBIT_GROUP_ICONS: Record<string,string> = {...SUITE_GROUP_ICONS};
export function orbitGroupIcon(title:string):string {
 return ORBIT_GROUP_ICONS[title]??'compass';
}
const ORBIT_DESTINATION_ICONS:Record<string,string>={
 'Inicio':'home','Practicar':'task','Mi ruta':'route',
 'Mapa de carrera':'map','Formación por puesto':'academy',
 'Cursos publicados':'library','Talleres guiados':'presentation',
 'Mis certificados':'certificate','Programación · ruta técnica':'code',
 'Recursos':'help','Mi pasaporte':'passport','Mis competencias':'competency',
 'Panel de equipos':'team','Personas':'person','Organigrama':'hierarchy',
 'Avance':'progress','Fortalezas y áreas de mejora':'competency',
 'Asignar aprendizaje':'assignment','Asignar cursos':'course',
 'Aprobación de proyectos':'approval','Invitar personas':'invite',
 'Puestos y permisos':'permissions','Datos y continuidad':'database',
 'Módulos':'modules','Historial de cambios':'history',
 'Facturación':'billing','Novedades':'news','Soporte':'support',
 'Ajustes':'settings','Comunicador':'messages','Compañía y equipos':'company',
 'Mis oportunidades':'opportunities','Módulos opcionales':'modules',
 'Panel de control':'dashboard','Clientes':'company','Uso por persona':'analytics','Enlaces de demo':'invite','Descuentos comerciales':'billing',
 'Playbooks de la empresa':'bookmarked','Academia 360°':'academy',
 'Reto semanal y liga':'trophy','Comunidad':'community','Mentorías':'mentoring',
 'Mis tareas':'task','Revisar proyectos':'review',
 'Centro de análisis':'analytics','Notificaciones':'bell','Descargas móviles':'download',
 'Panel Prisma':'prisma','Capítulos y escenarios':'chapters',
 'Árbol, retrospectivas y comparador':'decision','Evidencia académica Prisma':'certificate'
};
export function orbitItemIcon(label:string,fallback:string):string {
 return ORBIT_DESTINATION_ICONS[label]??fallback;
}
