import {organizeSuiteNavigation} from './suite-navigation.ts';
/** Presentation-only workspace navigation. Source authorization remains in each server loader.
 * Do not infer permissions from a selected workspace or from a URL.
 */
export type WorkspaceId='personal'|'team'|'company'|'platform';
export type WorkspaceOption={id:WorkspaceId;href:string};
export type NavGroup={title:string;items:string[][]};
export type WorkspaceConfig={
 organizationId:string|null;role:string|null;canViewTeams:boolean;operatorRole:string|null;
 talent?:boolean;locale?:string;
 courses:boolean;workshops:boolean;courseAssignments:boolean;playbooks:boolean;league:boolean;ecosystem:boolean;
 roleTraining:boolean;prisma:boolean;prismaExperience:boolean;prismaAcademy:boolean;advanced:boolean;performance?:boolean;timeTracking?:boolean;inventoryAssets?:boolean;inventoryOperations?:boolean;
};
const leaders=new Set(['owner','admin','manager','supervisor']);
const owners=new Set(['owner','admin']);
const item=(label:string,href:string,icon:string):string[]=>[label,href,icon];
const group=(title:string,items:string[][]):NavGroup=>({title,items});
const nonempty=(sections:NavGroup[])=>sections.filter(s=>s.items.length>0);
const unique=(items:string[][]):string[][]=>{
 const seen=new Set<string>();
 return items.filter((x)=>{if(!x[1]||seen.has(x[1]))return false;seen.add(x[1]);return true;});
};
export function availableWorkspaces(c:Pick<WorkspaceConfig,'organizationId'|'role'|'canViewTeams'|'operatorRole'>):WorkspaceOption[]{
 const org=c.organizationId;
 const role=c.role;
 const options:WorkspaceOption[]=[{id:'personal',href:'/inicio?vista=alumno'}];
 if(org&&(leaders.has(role??'')||c.canViewTeams))options.push({id:'team',href:'/teams/'+encodeURIComponent(org??'')});
 if(org&&owners.has(role??''))options.push({id:'company',href:'/inicio?vista=empresa'});
 if(owners.has(c.operatorRole??''))options.push({id:'platform',href:'/inicio?vista=admin'});
 return options;
}
/** Public Talent keeps the public header; authorized tools use the Garciloga shell. */
export function publicTalentRoute(path:string):boolean {
 return path==='/talent'||path==='/talent/planes'||path==='/talent/privacy'||path.startsWith('/talent/services/')||path.startsWith('/talent/roles/');
}
export function workspaceOrganizationFromRoute(path:string):string|undefined {
 return path.match(/^\/teams\/([0-9a-f-]{36})(?:\/|$)/i)?.[1]
  ??path.match(/^\/talent\/(?:operaciones|candidate|candidato)\/([0-9a-f-]{36})(?:\/|$)/i)?.[1]
  ??path.match(/^\/talent\/([0-9a-f-]{36})\/(?:assessment|hiring)(?:\/|$)/i)?.[1];
}
/** Return null for ordinary personal pages; direct URLs never grant access. */
export function workspaceFromRoute(path:string,query:string=''):WorkspaceId|null{
 if(path.startsWith('/admin'))return 'platform';
 if(/^\/talent\/(?:operaciones|finance|inteligencia)(?:\/|$)/.test(path))return 'company';
 if(/^\/talent\/[0-9a-f-]{36}\/(?:assessment|hiring)(?:\/|$)/i.test(path))return 'team';
 if(path==='/ajustes'){
  const params=new URLSearchParams(query.startsWith('?')?query.slice(1):query);
  if(params.get('vista')==='admin')return 'platform';
  if(params.has('empresa'))return 'company';
  return null;
 }
 if(path==='/inicio'){
  const view=new URLSearchParams(query.startsWith('?')?query.slice(1):query).get('vista');
  if(view==='admin')return 'platform';
  if(view==='empresa')return 'company';
  if(view==='manager')return 'team';
  if(view==='alumno')return 'personal';
  return null;
 }
 if(/^\/teams\/[0-9a-f-]{36}(?:\/|$)/i.test(path)){
  // These destinations are shared by employees and leaders; keep the chosen context.
  if(/\/(?:mentor-match|mentoring-sessions|my-onboarding|one-on-ones|enterprise-projects)(?:\/|$)/.test(path))return null;
  if(/\/(?:impact|radar|readiness|succession|billing|permissions|continuity|history|modules|licenses)(?:\/|$)/.test(path))return 'company';
  return 'team';
 }
 return null;
}
export function permittedWorkspace(requested:WorkspaceId|null,options:WorkspaceOption[]):WorkspaceId{
 return (requested&&options.some(o=>o.id===requested)?requested:'personal');
}
export function navigationForWorkspace(c:WorkspaceConfig,workspace:WorkspaceId):NavGroup[]{
 const org=c.organizationId,base=org?'/teams/'+encodeURIComponent(org??''):'';
 const manager=Boolean(org&&leaders.has(c.role??''));
 const company=Boolean(org&&owners.has(c.role??''));
 const platform=owners.has(c.operatorRole??'');
 const talentCopy=({
  es:['Servicios Talent','Planes Talent','Operaciones Talent','Sourcing y Talent Network'],
  en:['Talent services','Talent plans','Talent operations','Sourcing and Talent Network'],
  pt:['Serviços Talent','Planos Talent','Operações Talent','Sourcing e Talent Network'],
  fr:['Services Talent','Offres Talent','Opérations Talent','Sourcing et Talent Network'],
 } as Record<string,string[]>)[c.locale??'es']??['Servicios Talent','Planes Talent','Operaciones Talent','Sourcing y Talent Network'];
 const talentGroup=group('GARCILOGA TALENT',c.talent?[
  item(talentCopy[0],'/talent','company'),
  item(talentCopy[2],'/talent/operaciones','team'),
  ...(workspace==='platform'&&platform?[item(talentCopy[3],'/admin/talent/sourcing','person')]:[]),
  item(talentCopy[1],'/talent/planes','billing'),
 ]:[]);
 const help=[
  item('Conoce Garciloga','/overview','help'),
  item('Cómo funciona','/como-funciona','help'),
  item('Notificaciones','/notifications','bell'),
  item('Novedades','/news','help'),item('Recursos','/resources','help'),item('Descargas móviles','/descargas','help'),item('Soporte','/help','help'),
  item('Mi perfil','/profile','person'),
  item('Ajustes','/ajustes','settings')
 ];
 if(workspace==='platform'){
  if(!platform)return [];
  return organizeSuiteNavigation(nonempty([
   group('PLATAFORMA',[
    item('Panel Garciloga','/inicio?vista=admin','dashboard'),
    item('Operación interna','/admin','settings'),
    item('Ajustes de plataforma','/ajustes?vista=admin#plataforma','settings'),
    item('Clientes','/admin/clients','company'),
    item('Harkat','/admin/crm','company'),
    item('Soporte y tickets','/admin#support-tickets','support'),
    ...(c.operatorRole==='owner'?[
      item('Uso por persona','/admin/usage','analytics'),
      item('Enlaces de demo','/admin/demo-links','invite'),
      item('Descuentos comerciales','/admin/p0-discounts','billing')
    ]:[])
   ]),
   group('ASISTENCIA DE MI EMPRESA',org&&company&&c.timeTracking?[
    item('Time Off · Vacaciones y ausencias','/time-off?empresa='+encodeURIComponent(org),'clock'),
    item('Configurar políticas de Time Off','/time-off/configuracion?empresa='+encodeURIComponent(org),'settings')
   ]:[]),
   talentGroup,
   group('CUENTA',help)
  ]));
 }
 if(workspace==='company'){
  if(!company)return [];
  return organizeSuiteNavigation(nonempty([
   group('EMPRESA',[
    item('Panel ejecutivo','/inicio?vista=empresa','dashboard'),
    item('Espacio de organización',base,'team'),
    item('Personas y organigrama',base+'/organization','hierarchy'),
    item('Puestos y permisos',base+'/permissions','permissions')
   ]),
   group('ACADEMIA CORPORATIVA',unique([
    item('Academia de la empresa',base+'/academy','academy'),
    ...(c.courseAssignments?[item('Cursos y asignaciones',base+'/courses','course')]:[]),
    ...(c.playbooks?[item('Playbooks',base+'/playbooks','bookmarked')]:[]),
    ...(c.ecosystem?[item('Academia 360°',base+'/eco','academy')]:[]),
    ...(c.advanced&&c.courseAssignments?[item('Campañas de formación',base+'/training-campaigns','assignment')]:[])
   ])),
   group('INTELIGENCIA Y TALENTO',[
    item('Learning ROI',base+'/impact','analytics'),
    item('Radar de talento',base+'/radar','analytics'),
    ...(c.performance?[item('Desempeño y carrera','/desempeno','competency')]:[]),
    item('Preparación organizacional',base+'/readiness','analytics'),
    item('Sucesión y movilidad',base+'/succession','hierarchy'),
    item('Reporte mensual',base+'/monthly','analytics')
   ]),
   group('ASISTENCIA Y TIEMPO',org&&c.timeTracking?[
    item('Clock In · Mi asistencia','/asistencia?empresa='+encodeURIComponent(org??''),'clock'),
    item('Time Tracking · Equipo','/asistencia/equipo?empresa='+encodeURIComponent(org??''),'clock'),
    item('Time Off · Vacaciones y ausencias','/time-off?empresa='+encodeURIComponent(org??''),'clock'),
    item('Configurar Time Off','/time-off/configuracion?empresa='+encodeURIComponent(org??''),'settings'),
    item('Configurar asistencia','/ajustes?empresa='+encodeURIComponent(org??'')+'#asistencia','settings')
   ]:[]),
   group('INVENTARIO',org&&(c.inventoryAssets||c.inventoryOperations)?[
    item('Inventory 360°','/inventario?empresa='+encodeURIComponent(org??''),'database'),
    ...(c.inventoryAssets?[item('Mis activos','/inventario/mis-activos?empresa='+encodeURIComponent(org??''),'passport')]:[])
   ]:[]),
   group('GASTOS Y VIAJES',org?[
    item('Gastos de la empresa','/gastos?empresa='+encodeURIComponent(org)+'&vista=empresa','billing'),
    item('Gastos por aprobar','/gastos?empresa='+encodeURIComponent(org)+'&vista=aprobar','approval'),
    item('Viajes de la empresa','/viajes?empresa='+encodeURIComponent(org)+'&vista=empresa','map'),
    item('Viajes por aprobar','/viajes?empresa='+encodeURIComponent(org)+'&vista=aprobar','approval')
   ]:[]),
   group('OPERACIÓN',[
    item('Comunicación',base+'/messages','messages'),
    item('Ajustes de empresa','/ajustes?empresa='+encodeURIComponent(org??''),'settings'),
    item('Módulos',base+'/modules','modules'),
    item('Catálogo de capacidades',base+'/capabilities','modules'),
    item('Mi plan y módulos',base+'/mi-plan','billing'),
    item('Historial de cambios',base+'/history','history'),
    item('Datos y continuidad',base+'/continuity','database')
   ]),
   group('ADMINISTRACIÓN',[
    item('Invitar personas',base+'/invite','invite'),
    ...(c.role==='owner'?[item('Facturación',base+'/billing','billing')]:[])
   ]),
   talentGroup,
   group('AYUDA',help)
  ]));
 }
 if(workspace==='team'){
  if(!org||!availableWorkspaces(c).some(w=>w.id==='team'))return [];
  return organizeSuiteNavigation(nonempty([
   group('MI EQUIPO',[
    item('Panel del equipo',base,'team'),
    item('Personas autorizadas',base+'/people','person'),
    item('Organigrama',base+'/organization','hierarchy'),
    item('Progreso',base+'/progress','progress'),
    item('Competencias',base+'/skills','competency')
   ]),
   group('FORMACIÓN',manager?[
    item('Asignar aprendizaje',base+'/assign','assignment'),
    ...(c.courseAssignments?[item('Asignar cursos',base+'/courses','course')]:[]),
    ...(c.advanced&&c.courseAssignments?[item('Campañas de formación',base+'/training-campaigns','assignment')]:[]),
    ...(c.playbooks?[item('Playbooks del equipo',base+'/playbooks','bookmarked')]:[]),
    ...(c.roleTraining?[item('Aprobación de proyectos','/role-training/approval-flow?organization_id='+encodeURIComponent(org??''),'approval')]:[])
   ]:[]),
   group('DESARROLLO Y PERSONAS',manager?[
    ...(c.advanced?[item('Planes GrowthPlan',base+'/growth-plan','route')]:[]),
    item('Incorporación 30/60/90',base+'/onboarding','person'),
    ...(c.performance?[item('Evaluación 360°','/desempeno','review')]:[]),
    ...(c.timeTracking?[item('Time Tracking · Equipo','/asistencia/equipo?empresa='+encodeURIComponent(org??''),'clock'),item('Clock In · Mi asistencia','/asistencia?empresa='+encodeURIComponent(org??''),'clock'),item('Time Off · Vacaciones y ausencias','/time-off?empresa='+encodeURIComponent(org??''),'clock')]:[]),
    ...(org?[item('Documentos del equipo','/documentos/equipo?empresa='+encodeURIComponent(org),'review')]:[]),
    ...(org?[item('Gastos por aprobar','/gastos?empresa='+encodeURIComponent(org)+'&vista=aprobar','approval'),item('Viajes por aprobar','/viajes?empresa='+encodeURIComponent(org)+'&vista=aprobar','approval')]:[]),
    ...(org&&(c.inventoryAssets||c.inventoryOperations)?[item('Inventory 360°','/inventario?empresa='+encodeURIComponent(org),'database')]:[]),
    ...(org?[item('Firmas y acuses del equipo','/documentos/firmas?empresa='+encodeURIComponent(org),'review'),item('Checklist de salida','/offboarding?empresa='+encodeURIComponent(org),'person')]:[]),
    ...(c.advanced?[
      item('Reuniones One-on-One',base+'/one-on-ones','messages'),
      item('Proyectos empresariales',base+'/enterprise-projects','approval'),
      item('Revisión ProjectProof',base+'/project-proof','review')
    ]:[])
   ]:[]),
   group('ANALÍTICA DEL EQUIPO',[
    item('Avance y reportes',base+'/monthly','analytics'),
    item('Centro de análisis','/analytics','analytics')
   ]),
   talentGroup,
   group('AYUDA',help)
  ]));
 }
 return organizeSuiteNavigation(nonempty([
  group('INICIO',[item('Mi inicio','/inicio?vista=alumno','home'),
   item('Organización gratuita','/organizations/free','company'),
   ...(org?[item('Mis tareas',base+'/tasks','task')]:[])
  ]),
  group('APRENDER Y PRACTICAR',[
   ...(c.courses?[item('Cursos publicados','/courses','library')]:[]),
   item('Practicar','/practicar','task'),
   item('Reto semanal','/weekly-cases','trophy'),
   ...(org&&c.league?[item('Reto semanal y liga',base+'/league','trophy')]:[]),
   ...(org?[item('Academia de mi empresa',base+'/academy','academy')]:[]),
   item('Mi ruta',c.roleTraining?'/positions'+(org?'?organization_id='+encodeURIComponent(org??''):''):'/dashboard?view=learning#my-learning-path','route'),
   ...(c.roleTraining?[item('Formación por puesto','/role-training'+(org?'?organization_id='+encodeURIComponent(org??''):''),'academy')]:[]),
   ...(c.workshops?[item('Talleres guiados','/workshops','presentation')]:[]),
   ...(org&&c.ecosystem?[item('Academia 360°',base+'/eco','academy')]:[]),
   ...(org&&c.playbooks?[item('Recursos de mi empresa',base+'/playbooks','bookmarked')]:[])
  ]),
  group('PRISMA',c.prisma?[
   item('Panel Prisma','/detroid','prisma'),
   item('Capítulos y escenarios','/detroid/capitulos','chapters'),
   ...(c.prismaExperience?[item('Decisiones y consecuencias','/detroid/experiencia','decision')]:[]),
   item('Conversation Lab','/detroid/conversaciones','messages'),
   ...(c.prismaAcademy?[item('Evidencia Prisma','/detroid/academia','certificate')]:[])
  ]:[]),
  group('MI DESARROLLO',[
   item('GrowthPlan 90 días','/plan-90','route'),
   item('Preparar One-on-One','/one-on-one','messages'),
   ...(org&&c.advanced?[item('Mis reuniones',base+'/one-on-ones','messages'),
     item('MentorMatch',base+'/mentor-match','mentoring'),
     item('Sesiones de mentoría',base+'/mentoring-sessions','mentoring'),
     item('Mi incorporación',base+'/my-onboarding','person')]:[]),
   item('Mentorías','/mentoring','mentoring'),
   item('Mis proyectos','/project-proof','approval'),
   ...(org&&c.advanced?[item('Mis entregables',base+'/enterprise-projects','review')]:[])
  ]),
  group('MI CARRERA',[
   item('Mis competencias','/competencies','competency'),
   ...(org&&c.performance?[item('Mi desempeño y carrera','/desempeno','competency')]:[]),
   ...(org&&c.timeTracking?[item('Mi asistencia · Clock In','/asistencia?empresa='+encodeURIComponent(org??''),'clock'),item('Time Off · Mis vacaciones','/time-off?empresa='+encodeURIComponent(org??''),'clock')]:[]),
   ...(org?[item('Mis documentos','/documentos?empresa='+encodeURIComponent(org),'passport')]:[]),
   ...(org?[item('Mis gastos','/gastos?empresa='+encodeURIComponent(org),'billing'),item('Mis viajes','/viajes?empresa='+encodeURIComponent(org),'map')]:[]),
   ...(org&&c.inventoryAssets?[item('Mis activos','/inventario/mis-activos?empresa='+encodeURIComponent(org),'passport')]:[]),
   ...(org?[item('Mis firmas y acuses','/documentos/firmas?empresa='+encodeURIComponent(org),'passport')]:[]),
   ...(c.roleTraining?[item('Mapa de carrera','/role-training/career-map'+(org?'?organization_id='+encodeURIComponent(org??''):''),'map')]:[]),
   ...(org&&c.roleTraining?[item('Movilidad profesional','/growth/mobility','map')]:[]),
   item('Mi pasaporte','/pasaporte','passport'),
   item('Mis certificados','/certificates','certificate')
  ]),
  group('COMUNIDAD Y OPCIONES',[
   item('Comunidad','/community','community'),
   item('Mis oportunidades','/oportunidades','opportunities'),
   item('Programación · ruta técnica','/technical-addon','code'),
   item('Módulos opcionales','/modules','modules'),
   item('Catálogo de desarrollo','/suite-desarrollo','modules')
  ]),
  talentGroup,
  group('AYUDA',help)
 ]));
}
