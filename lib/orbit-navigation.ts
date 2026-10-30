/** Presentation only. Input links must already be filtered by server-supplied permissions. */
export type NavigationGroup = {title:string;items:string[][]};
export const ORBIT_MODULES = ['INICIO','ACADEMIA','PERSONAS','EQUIPOS','PRISMA','ANALÍTICA','OPERACIÓN','ADMINISTRACIÓN'] as const;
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
export function orbitNavigation(groups:NavigationGroup[],extras:string[][]=[]):NavigationGroup[]{
 const buckets=new Map<string,string[][]>(ORBIT_MODULES.map(name=>[name,[]]));
 const seen=new Set<string>();
 for(const group of [...groups,{title:'',items:extras}])for(const item of group.items){
  const href=item[1];if(!href||seen.has(href))continue;seen.add(href);
  const path=navigationPath(href);
  let module:typeof ORBIT_MODULES[number]='ACADEMIA';
  if(path==='/inicio')module='INICIO';
  else if(path.startsWith('/detroid'))module='PRISMA';
  else if(path.startsWith('/analytics')||path.startsWith('/bi/'))module='ANALÍTICA';
  else if(path.startsWith('/admin')||/\/(invite|permissions|billing|modules|continuity)$/.test(path)||['/profile','/modules'].includes(path))module='ADMINISTRACIÓN';
  else if(['/news','/help','/notifications','/descargas','/mobile'].includes(path)||/\/(messages|history|api)$/.test(path))module='OPERACIÓN';
  else if(/\/(people)$/.test(path)||['/pasaporte','/competencies','/oportunidades','/mentoring','/community'].includes(path))module='PERSONAS';
  else if(/\/(playbooks|eco|league|courses)(?:\/|$)/.test(path))module='ACADEMIA';
  else if(path.startsWith('/teams'))module='EQUIPOS';
  buckets.get(module)!.push(item);
 }
 return [...buckets].filter(([,items])=>items.length).map(([title,items])=>({title,items}));
}

/** Icon selection is presentational; routes and authorization remain unchanged. */
export const ORBIT_GROUP_ICONS: Record<string,string> = {
 INICIO:'home', ACADEMIA:'academy', PERSONAS:'person', EQUIPOS:'team',
 PRISMA:'prisma', 'ANALÍTICA':'analytics', 'OPERACIÓN':'operation',
 'ADMINISTRACIÓN':'administration'
};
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
