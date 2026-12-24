'use client';

import LocalizedClient from "../localization/client";
import {useMemo,useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {Activity,ArrowRight,BookOpenCheck,BriefcaseBusiness,Building2,CalendarDays,ChartNoAxesCombined,CheckCircle2,ClipboardList,Compass,GitBranch,GraduationCap,Layers3,Network,Search,ShieldCheck,Sparkles,Target,UsersRound} from 'lucide-react';
import {commandSummary,type OrganizationCommand,type CommandPerson} from '../../../lib/organization-command';
import type {EnterpriseIntelligence} from '../../../lib/enterprise-intelligence';
import type {EvidenceTimeline} from '../../../lib/enterprise-evidence-timeline';
import EnterpriseWeightedScorecard from './enterprise-weighted-scorecard';
import EnterpriseCourseOperations from './enterprise-course-operations';
import type {EnterpriseCoursePanel} from '../../../lib/enterprise-course-operations';
import type {DevelopmentPanel} from '../../../lib/enterprise-development-operations';
import EnterpriseDevelopmentOperations from './enterprise-development-operations';
import EnterpriseLiveMissions from './enterprise-live-missions';
type EnterpriseSharedDecision=import('../../../lib/enterprise-shared-decision').EnterpriseSharedDecision;
import styles from './enterprise-suite-360.module.css';
import { Button, Select, Slider, TextField } from "../../ui";

export type EnterpriseSuiteSection='resumen'|'misiones'|'personas'|'competencias'|'red'|'decisiones'|'evolucion'|'estrategia'|'operacion'|'informe';
type Section=EnterpriseSuiteSection;
type Capabilities={prisma:boolean;shared:boolean;growth:boolean;succession:boolean;talent:boolean;business:boolean;performance:boolean};
type Props={data:OrganizationCommand;intelligence:EnterpriseIntelligence;capabilities:Capabilities;currentMonth:string;evidenceTimeline:EvidenceTimeline;initialSection?:EnterpriseSuiteSection;sharedDecision?:EnterpriseSharedDecision|null;quickCourses?:EnterpriseCoursePanel|null;coursesEnabled?:boolean;operationNotice?:{kind:'assigned';count:number}|{kind:'error'}|null;development?:DevelopmentPanel|null;developmentNotice?:{op:'meeting'|'mentor'|'plan';ok:boolean}|null};
const ExistingOrganizationExplorer=dynamic(()=>import('./organization-command-explorer'),{loading:()=> <p role="status">Cargando organigrama autorizado…</p>});
const EnterpriseLiveNetwork=dynamic(()=>import('./enterprise-live-network'),{loading:()=> <p role="status">Conectando registros y evidencias de esta organización…</p>});
const SharedTeamDecisionMap=dynamic(()=>import('../prisma-team-decision-map/team-decision-map'),{loading:()=> <p role="status">Abriendo decisiones realmente compartidas…</p>});
const NAV: {id:Section;name:string;Icon:typeof Building2}[]=[
  {id:'resumen',name:'Suite 360',Icon:Layers3},
  {id:'misiones',name:'Misiones reales',Icon:Compass},
  {id:'personas',name:'Personas y equipos',Icon:UsersRound},
  {id:'competencias',name:'Competencias',Icon:Target},
  {id:'red',name:'Red operativa',Icon:Network},
  {id:'decisiones',name:'Decisiones',Icon:GitBranch},
  {id:'evolucion',name:'Evolución',Icon:Activity},
  {id:'estrategia',name:'Estrategia',Icon:Compass},
  {id:'operacion',name:'Acciones reales',Icon:ClipboardList},
  {id:'informe',name:'Informes',Icon:ChartNoAxesCombined},
];
const normalized=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const value=(n:number|null|undefined,suffix='')=>n===null||n===undefined?'—':n+suffix;
const percent=(n:number)=>Math.min(100,Math.max(0,Math.round(n)));
const ACTIVE_SKILL_MIN=3;
function monthsUntil(current:string){
 const [year,month]=current.split('-').map(Number);
 if(!Number.isInteger(year)||!Number.isInteger(month)||month<1||month>12)return [];
 return Array.from({length:24},(_,i)=>{
   const date=new Date(Date.UTC(year,month-1-(23-i),1));
   const id=date.toISOString().slice(0,7);
   return {id,label:new Intl.DateTimeFormat('es-MX',{month:'short',timeZone:'UTC'}).format(date).replace('.',''),year:date.getUTCFullYear()};
 });
}
function validSkills(person:CommandPerson){
 return (person.skills??[]).filter(skill=>skill.count>=ACTIVE_SKILL_MIN&&Number.isInteger(skill.level)&&skill.level>=1&&skill.level<=4);
}
function learningMatrix(people:CommandPerson[]){
 const eligible=people.flatMap(person=>{
   if(person.percent===null)return [];
   const skills=validSkills(person);
   if(!skills.length)return [];
   const avg=skills.reduce((n,s)=>n+s.level,0)/skills.length;
   return [{x:person.percent<50?0:person.percent<80?1:2,y:avg<2?0:avg<3?1:2}];
 });
 return {total:eligible.length,counts:[2,1,0].map(y=>[0,1,2].map(x=>eligible.filter(p=>p.x===x&&p.y===y).length))};
}
export default function EnterpriseSuite360({data,intelligence,capabilities,currentMonth,evidenceTimeline,initialSection='resumen',sharedDecision=null,quickCourses=null,coursesEnabled=false,operationNotice=null,development=null,developmentNotice=null}:Props){
 const [section,setSection]=useState<Section>(initialSection);
 const [team,setTeam]=useState('');
 const [query,setQuery]=useState('');
 const [personId,setPersonId]=useState<string|null>(null);
 const [showInteractiveMap,setShowInteractiveMap]=useState(false);
 const [month,setMonth]=useState(currentMonth);
 const [unitCost,setUnitCost]=useState('0');
 const [hours,setHours]=useState(16);
 const org=encodeURIComponent(data.organizationId);
 // The authorization boundary is server-side. A null href means no personal drill-down.
 const visible=useMemo(()=>data.people.filter(p=>(!team||p.teamIds.includes(team))&&normalized(p.name+' '+(p.position??'')+' '+(p.targetTitle??'')).includes(normalized(query))),[data.people,team,query]);
 const openable=visible.filter(p=>Boolean(p.href));
 const selected=openable.find(p=>p.id===personId)??openable[0]??null;
 const summary=commandSummary(visible);
 const matrix=learningMatrix(openable);
 const marked=visible.filter(p=>Boolean(p.targetTitle)).length;
 const measured=visible.filter(p=>validSkills(p).length>0).length;
 const errors=data.errors.length>0;
 const months=monthsUntil(currentMonth);
 const evidenceSeries=evidenceTimeline.status==='ready'?evidenceTimeline.buckets[team||'all']??null:null;
 const selectedEvidence=evidenceSeries?.find(item=>item.month===month)??null;
 const totalEvidence=evidenceSeries?.reduce((sum,item)=>sum+item.reviews,0)??null;
 const maxEvidence=Math.max(1,...(evidenceSeries??[]).map(item=>item.reviews));
 const cost=(Number(unitCost)||0)*hours;
 const companyRoot='/teams/'+org;
 const prisma=capabilities.prisma?'/analytics/prisma/equipo?empresa='+org:null;
 const shared=capabilities.shared?'/analytics/prisma/equipo/decisiones?empresa='+org:null;
 const actions=[
   {label:'Asignar formación',detail:'Cursos publicados y progreso real',href:companyRoot+'/courses',Icon:GraduationCap},
   {label:'Planes de desarrollo',detail:'Responsables, actividades y seguimiento',href:companyRoot+'/plans',Icon:ClipboardList},
   {label:'Reuniones 1:1',detail:'Agendas y acuerdos con validación',href:capabilities.growth?companyRoot+'/one-on-ones':null,Icon:UsersRound},
   {label:'Mentoría',detail:'Sesiones y acompañamiento reales',href:capabilities.growth?companyRoot+'/mentoring-sessions':null,Icon:BookOpenCheck},
   {label:'Sucesión de puestos',detail:'Nominaciones y consentimiento humano',href:capabilities.succession?companyRoot+'/succession':null,Icon:Compass},
   {label:'Campañas de formación',detail:'Planificación y asignaciones de equipos',href:capabilities.growth?companyRoot+'/training-campaigns':null,Icon:CalendarDays},
   {label:'Garciloga Talent',detail:'Solicitudes de headhunting empresarial',href:capabilities.talent?'/talent/empresa/'+org:null,Icon:BriefcaseBusiness},
   {label:'Análisis de PRISMA',detail:'Decisiones reales con controles de acceso',href:prisma,Icon:GitBranch},
   {label:'Business Intelligence',detail:'Panel empresarial autorizado',href:capabilities.business?'/bi/'+org:null,Icon:ChartNoAxesCombined},
 ];
 const go=(next:Section)=>{setSection(next);};
 const heroLabel='GARCILOGA · SUITE EMPRESARIAL EN PRODUCCIÓN';
 const sectionTitle=section;
 return <LocalizedClient><div className={styles.shell} aria-label="Suite empresarial 360 real">
   <header className={styles.hero}>
     <div className={styles.identity}><span className={styles.brand}><Building2 size={20}/></span><div>
       <span className={styles.eyebrow}>{heroLabel}</span><h1>Suite empresarial 360</h1>
       <p translate="no">{data.name}</p></div></div>
     <div className={styles.heroMeta}><span><ShieldCheck size={15}/> Alcance autorizado</span><span>Datos de aprendizaje y operación reales</span></div>
   </header>
   <div className={styles.intro}>
     <div><span className={styles.eyebrow}>PERSONAS · DECISIONES · EVIDENCIA · DESARROLLO</span>
       <h2>Una suite conectada, con información verificable.</h2>
       <p>Explora tu equipo y continúa en los módulos reales para analizar, planear, asignar y dar seguimiento. Los indicadores sin evidencia permanecen sin calcular.</p>
     </div><div className={styles.miniNetwork}><span>Organización</span><span>Competencias</span><span>PRISMA</span><span>Desarrollo</span><span>Informes</span></div>
   </div>
   <nav className={styles.nav} aria-label="Secciones de la suite empresarial 360">
     {NAV.map(({id,name,Icon})=><button key={id} type="button" onClick={()=>go(id)} aria-current={section===id?'page':undefined} className={section===id?styles.navSelected:''}><Icon size={16}/>{name}</button>)}
   </nav>
   {errors&&<div role="status" className={styles.notice}>Algunas fuentes de la organización no están disponibles. No se muestran valores inventados para sustituirlas.</div>}
   <div className={styles.filters}><Select label="Equipo" value={String(team)} onChange={e=>{setTeam(e);setPersonId(null);}} options={[{ id: String(""), label: "Todos los equipos autorizados" }, ...data.teams.map((item) => ({ id: String(item.id), label: item.name }))]} />
     <label>Buscar persona o posición
       <span className={styles.search}><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setPersonId(null);}} placeholder="Nombre, puesto, meta…"/></span>
     </label>
     <span className={styles.scope}>Tu vista: {visible.length} personas del alcance permitido</span>
   </div>
   <div className={styles.metrics}>
     <article><span>Personas visibles</span><strong>{visible.length}</strong><small>Sin ampliar permisos</small></article>
     <article><span>Avance académico</span><strong>{value(summary.percent,'%')}</strong><small>Solo datos disponibles</small></article>
     <article><span>Con evidencia revisada</span><strong>{errors?'—':measured}</strong><small>Mínimo {ACTIVE_SKILL_MIN} evidencias por competencia</small></article>
     <article><span>Con objetivo profesional</span><strong>{marked}</strong><small>Metas declaradas; no idoneidad</small></article>
   </div>
   {sectionTitle==='resumen'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>OPERACIÓN DE LA SUITE</span><h2>De la información a una acción real</h2><p>Los botones abren flujos que ya operan con permisos, consentimiento y persistencia propios.</p></div>
     <div className={styles.grid3}>
       {[
         {name:'00 · Misión empresarial real',desc:'Diagnóstico, perfil, decisiones consentidas, acciones persistentes y seguimiento desde un mismo recorrido.',icon:Compass,to:'misiones' as Section},
         {name:'01 · Estructura y personas',desc:'Organigrama, perfiles autorizados y progreso.',icon:UsersRound,to:'personas' as Section},
         {name:'02 · Inteligencia de habilidades',desc:'Evidencias formativas y brechas verificadas.',icon:Target,to:'competencias' as Section},
         {name:'03 · Red operativa conectada',desc:'Organigrama, equipos y competencias documentadas en un mapa navegable y real.',icon:Network,to:'red' as Section},
         {name:'03b · Árboles de decisiones',desc:'Recorridos reales compartidos voluntariamente.',icon:GitBranch,to:'decisiones' as Section},
         {name:'04 · Evolución histórica',desc:'Comparación de periodos con reportes auténticos.',icon:Activity,to:'evolucion' as Section},
         {name:'05 · Movilidad y estrategia',desc:'Sucesión y planificación sin decisiones automáticas.',icon:Compass,to:'estrategia' as Section},
         {name:'06 · Acciones y seguimiento',desc:'Asignaciones, 1:1, mentorías y planes.',icon:ClipboardList,to:'operacion' as Section},
         {name:'07 · Analítica ejecutiva',desc:'Informes y exportaciones del alcance autorizado.',icon:ChartNoAxesCombined,to:'informe' as Section},
         {name:'08 · Academia empresarial',desc:'Formación por posición y cursos para equipos.',icon:GraduationCap,href:companyRoot+'/academy'},
         {name:'09 · Talent y servicios',desc:'Solicitud empresarial, ejecución privada de Garciloga.',icon:BriefcaseBusiness,href:capabilities.talent?'/talent/empresa/'+org:null}
       ].map(item=><article className={styles.actionCard} key={item.name}><div className={styles.cardIcon}><item.icon size={20}/></div>
          <h3>{item.name}</h3><p>{item.desc}</p>{'to' in item&&item.to?<Button variant="secondary" onClick={()=>go(item.to)}>Explorar <ArrowRight size={15}/></Button>:
          'href' in item&&item.href?<Link prefetch={false} href={item.href}>Abrir módulo <ArrowRight size={15}/></Link>:<span className={styles.notAvailable}>No disponible para esta cuenta</span>}
       </article>)}
     </div>
     <div className={styles.infoStrip}><Sparkles size={18}/><p>Los indicadores proceden de la organización seleccionada. Las acciones se guardan en cada módulo de producción, no en este panel.</p></div>
   </div>}
   {sectionTitle==='misiones'&&<EnterpriseLiveMissions
     data={data} people={openable} selected={selected} onSelect={setPersonId} onGo={go}
     timeline={evidenceTimeline} currentMonth={currentMonth} group={team}
     capabilities={capabilities} courses={quickCourses} coursesEnabled={coursesEnabled}
     development={development} developmentNotice={developmentNotice} operationNotice={operationNotice}
   />}
   {sectionTitle==='personas'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>EXPEDIENTES AUTORIZADOS</span><h2>Personas, jerarquías y trayectorias</h2><p>Selecciona una persona autorizada para ver su expediente 360: 24 meses de evidencia formativa, planes, 1:1 y mentorías compartidas contigo.</p></div>
     <div className={styles.split}>
       <div className={styles.panel}><h3>Equipo visible</h3><div className={styles.peopleList}>
         {visible.length===0&&<p className="gds-empty-inline">Sin personas para los filtros seleccionados.</p>}
         {visible.slice(0,120).map(p=><button type="button" key={p.id} className={selected?.id===p.id?styles.activePerson:''} disabled={!p.href} onClick={()=>setPersonId(p.id)}>
           <span className={styles.avatar}>{p.name.split(' ').slice(0,2).map(t=>t.charAt(0)).join('')}</span>
           <span><strong>{p.name}</strong><small>{p.position||'Posición sin definir'} · {p.role}</small></span>
           <span className={styles.personProgress}>{p.href?value(p.percent,'%'):'Acceso restringido'}</span>
         </button>)}
         {visible.length>120&&<p>Se muestran 120 registros. Refina la búsqueda para localizar otras personas.</p>}
       </div></div>
       <div className={styles.panel}>{selected?<><div className={styles.profileHead}><span className={styles.avatarLarge}>{selected.name.split(' ').slice(0,2).map(t=>t.charAt(0)).join('')}</span>
         <div><h3>{selected.name}</h3><p>{selected.position||'Puesto sin definir'}</p></div></div>
         <dl className={styles.facts}><div><dt>Formación</dt><dd>{value(selected.percent,'%')}</dd></div><div><dt>Ruta</dt><dd>{selected.learningRoute??'Sin ruta configurada'}</dd></div>
           <div><dt>Objetivo profesional</dt><dd>{selected.targetTitle??'Sin objetivo declarado'}</dd></div><div><dt>Competencias verificadas</dt><dd>{selected.skills===null?'—':validSkills(selected).length}</dd></div></dl>
         <h4>Competencias con evidencia suficiente</h4><div className={styles.skillList}>{validSkills(selected).map(skill=><div key={skill.key}><div><span>{skill.name}</span><strong>Nivel {skill.level} / 4</strong></div><div className={styles.track}><i style={{width:percent(skill.level/4*100)+'%'}}/></div></div>)}{!validSkills(selected).length&&<p className="gds-empty-inline">Sin evidencia revisada suficiente.</p>}</div>
         <div className={styles.actionRow}><Link href={selected.href!} prefetch={false}>Abrir expediente integral 360 <ArrowRight size={15}/></Link>
           {capabilities.performance&&<Link prefetch={false} href={'/desempeno?'+new URLSearchParams({empresa:data.organizationId})}>Desempeño y planes de carrera <ArrowRight size={15}/></Link>}
           <Link prefetch={false} href={companyRoot+'/suite-360/atlas?'+new URLSearchParams({integrante:selected.id})}>Atlas de evidencias y decisiones <Network size={15}/></Link>
           {capabilities.shared&&<Link prefetch={false} href={companyRoot+'/suite-360/trayectoria?'+new URLSearchParams({integrante:selected.id})}>Trayectoria real por perfil de puesto <GitBranch size={15}/></Link>}
           {capabilities.shared&&<Link prefetch={false} href={'/analytics/prisma/equipo/decisiones?empresa='+org+'&integrante='+encodeURIComponent(selected.id)}>Decisiones que haya compartido <ArrowRight size={15}/></Link>}</div>
         <p className={styles.disclaimer}>El expediente, los accesos y las decisiones compartidas se vuelven a verificar en su página de origen.</p>
       </>:<p>Selecciona una persona con acceso autorizado. No se muestran expedientes de otros equipos.</p>}</div>
     </div>
     <button className={styles.footerLink} type="button" onClick={()=>setShowInteractiveMap(p=>!p)} aria-expanded={showInteractiveMap}>{showInteractiveMap?'Cerrar mapa interactivo':'Explorar organigrama real 2D/3D'} <Network size={16}/></button>
     {showInteractiveMap&&<ExistingOrganizationExplorer data={data}/>}
   </div>}
   {sectionTitle==='competencias'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>INTELIGENCIA CON EVIDENCIA</span><h2>Mapa de competencias y cobertura</h2><p>Una competencia solo se representa cuando tiene al menos tres evidencias revisadas; se muestra su nivel formativo, no desempeño laboral.</p></div>
     <div className={styles.panel}><h3>Mapa de calor · alcance autorizado</h3><div className={styles.tableScroller}><table className={styles.heatTable}><thead><tr><th>Persona</th>
       {[...new Set(openable.flatMap(p=>validSkills(p).map(s=>s.name)))].sort((a,b)=>a.localeCompare(b,'es')).slice(0,12).map(name=><th key={name}>{name}</th>)}</tr></thead>
       <tbody>{openable.slice(0,80).map(p=><tr key={p.id}><th><Link prefetch={false} href={p.href!}>{p.name}</Link></th>
         {[...new Set(openable.flatMap(x=>validSkills(x).map(s=>s.name)))].sort((a,b)=>a.localeCompare(b,'es')).slice(0,12).map(name=>{const skill=validSkills(p).find(x=>x.name===name);return <td key={name}><span className={skill?styles['level'+skill.level]:styles.noSkill} title={skill?'Evidencias: '+skill.count:'Sin evidencia suficiente'}>{skill?skill.level+'/4':'—'}</span></td>})}</tr>)}</tbody>
       </table>{openable.length===0&&<p className="gds-empty-inline">Sin expedientes autorizados que mostrar.</p>}</div>
       <p className={styles.disclaimer}>No se asigna nivel cero a personas sin evidencias. Las comparaciones son educativas y no determinan promoción, despido ni contratación.</p>
     </div>
     <EnterpriseWeightedScorecard value={evidenceTimeline.weighted} group={team} month={month} onMonthChange={setMonth}/>
     <div className={styles.split}><div className={styles.panel}><h3>Brechas sustentadas</h3>
       {intelligence.status!=='ready'||errors?<p>Esta fuente no está disponible; no se calculan brechas.</p>:<><p>{intelligence.development.length} registros de oportunidad formativa entre los perfiles de la vista autorizada.</p>
         <Link href={companyRoot+'/insights'} prefetch={false}>Revisar recomendaciones completas <ArrowRight size={15}/></Link></>}
       </div><div className={styles.panel}><h3>Mapa de necesidades</h3><p>La vista Radar protege agrupaciones pequeñas y usa competencias validadas.</p>
       <Link href={companyRoot+'/radar'} prefetch={false}>Abrir Team Radar <ArrowRight size={15}/></Link></div></div>
   </div>}
   {sectionTitle==='red'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>RED INTERACTIVA · EXPEDIENTES REALES</span><h2>Relaciones y capacidades conectadas</h2><p>Explora vínculos de jefatura, pertenencia a equipo y habilidades con evidencia. Cada persona y competencia procede de los registros que tu rol tiene permiso de consultar.</p></div>
     <EnterpriseLiveNetwork organizationId={data.organizationId} organizationName={data.name} people={openable} teams={data.teams} sharedEnabled={capabilities.shared}/>
     <div className={styles.infoStrip}><ShieldCheck size={18}/><p>Las relaciones de este grafo son registradas y revisables, no causalidad asumida. Para conocer las consecuencias de decisiones, abre el atlas de cada persona y sus decisiones compartidas.</p></div>
   </div>}
   {sectionTitle==='decisiones'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>PRISMA · DECISIONES REALES</span><h2>Historial, decisiones y consecuencias</h2><p>En producción no se crean 84 situaciones ficticias por cada empleado. Se muestran los recorridos reales disponibles y autorizados.</p></div>
     <div className={styles.panel}><h3>Árboles de decisiones · intentos reales y consentidos</h3>
       <p>Elige un integrante autorizado. El servidor verifica que compartió un intento específico con esta empresa antes de cargar el árbol, sus elecciones jugadas y sus consecuencias registradas. No se presentan rutas futuras como resultados.</p>
       {capabilities.shared?<div className={styles.linkList}>{openable.slice(0,35).map(p=>
         <Link key={p.id} prefetch={false} href={companyRoot+'/suite-360?'+new URLSearchParams({vista:'decisiones',integrante:p.id})}>
           {p.name} · Consultar árbol compartido <GitBranch size={14}/>
         </Link>)}</div>:<p className={styles.notAvailable}>La publicación de decisiones individuales no está habilitada en este entorno.</p>}
       {capabilities.shared&&openable.length>0&&<div className={styles.actionRow}><Link prefetch={false}
         href={companyRoot+'/suite-360/trayectoria?'+new URLSearchParams({integrante:openable[0].id})}>
         Examinar trayectoria por puesto y efectos diferidos <ArrowRight size={15}/>
       </Link></div>}
       {sharedDecision&&<div className={styles.realDecision}>
         <h4>{sharedDecision.memberName}</h4>
         {sharedDecision.attempts.length?<><div className={styles.actionRow}>
           {sharedDecision.attempts.map((attempt,index)=><Link key={attempt.id} prefetch={false}
             aria-current={attempt.id===sharedDecision.selectedAttempt?'page':undefined}
             href={companyRoot+'/suite-360?'+new URLSearchParams({vista:'decisiones',integrante:sharedDecision.memberId,intento:attempt.id})}>
               Recorrido {index+1} · {attempt.updatedAt.slice(0,10)}
             </Link>)}
         </div>
         {sharedDecision.snapshot?<div className={styles.decisionFrame}><SharedTeamDecisionMap snapshot={sharedDecision.snapshot}/></div>
           :<p role="status">No hay un intento compartido disponible para representar.</p>}</>
          :<p role="status">Este integrante no ha compartido intentos de PRISMA con la organización. No se muestran decisiones privadas.</p>}
         <div className={styles.actionRow}>
           <Link prefetch={false} href={companyRoot+'/suite-360/atlas?'+new URLSearchParams({integrante:sharedDecision.memberId})}>
              Ver la trazabilidad de sus evidencias <Network size={15}/>
           </Link>
         </div>
       </div>}
       {openable.length>35&&<p className={styles.disclaimer}>Se muestran 35 accesos directos. Filtra por equipo o nombre para localizar otras personas autorizadas.</p>}
     </div>
     <div className={styles.split}><div className={styles.panel}><h3>Mapa de decisiones del equipo</h3><p>Consulta el motor PRISMA y los recorridos que cumplan las condiciones de acceso.</p>
       {shared?<Link href={shared} prefetch={false}>Abrir mapa de decisiones compartidas <GitBranch size={16}/></Link>:
         <p className={styles.notAvailable}>PRISMA compartido no está habilitado en este entorno.</p>}
       {prisma&&<Link href={prisma} prefetch={false}>Analítica del equipo <ArrowRight size={15}/></Link>}
       <p className={styles.disclaimer}>Solo se consultan intentos expresamente compartidos. No se calculan supuestas consecuencias de elecciones aún no realizadas.</p>
     </div><div className={styles.panel}><h3>Atlas individual de trazabilidad</h3>
       <p>Combina metas, evidencias revisadas y decisiones que la persona haya compartido. Muestra vínculos documentados, no consecuencias laborales supuestas.</p>
       {<div className={styles.linkList}>{openable.slice(0,20).map(p=><Link key={p.id} prefetch={false} href={companyRoot+'/suite-360/atlas?'+new URLSearchParams({integrante:p.id})}>{p.name} · Explorar atlas <Network size={14}/></Link>)}</div>}
       {!openable.length&&<p className="gds-empty-inline">No hay expedientes visibles para tu rol.</p>}
     </div></div>
     <div className={styles.infoStrip}><ShieldCheck size={18}/><p>Las conexiones entre decisiones, conocimientos y consecuencias requieren evidencia trazable y consentimiento; una gráfica decorativa no se presenta como causalidad real.</p><Button variant="secondary" onClick={()=>go('red')}>Explorar la red de evidencias reales <Network size={16}/></Button></div>
   </div>}
   {sectionTitle==='evolucion'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>TRAZABILIDAD · 24 MESES</span><h2>Evolución longitudinal con evidencias reales</h2>
       <p>La línea de tiempo cuenta revisiones humanas registradas en la organización. No se interpolan porcentajes ni se extrapola desempeño, causalidad o decisiones privadas de PRISMA.</p></div>
     {evidenceTimeline.status==='unavailable'?<div className={styles.notice} role="status">La fuente de evidencias no está disponible. No se muestran cantidades inventadas.</div>
      :!evidenceSeries?<div className={styles.notice} role="status">El grupo seleccionado tiene menos de cinco personas con acceso autorizado, por lo que no se publica una serie agregada.</div>:
      <>
       <div className={styles.timeline} role="group" aria-label="Histórico de revisiones humanas por mes">
         {evidenceSeries.map(item=><button type="button" key={item.month} aria-pressed={item.month===month} aria-label={item.month+': '+item.reviews+' evidencias revisadas, '+item.participants+' participantes'}
           className={item.month===month?styles.timelineSelected:''} onClick={()=>setMonth(item.month)}>
           <span className={styles.timelineBar}><i style={{height:(item.reviews?Math.max(6,Math.round(item.reviews/maxEvidence*100)):2)+'%'}}/></span>
           <small>{item.month.slice(5,7)}</small><span className={styles.timelineYear}>{item.month.slice(2,4)}</span>
         </button>)}
       </div>
       <div className={styles.timelineStats}>
         <article><span>Revisiones en 24 meses</span><strong>{totalEvidence}</strong></article>
         <article><span>Revisiones del mes</span><strong>{selectedEvidence?.reviews??'—'}</strong></article>
         <article><span>Personas con revisión en el mes</span><strong>{selectedEvidence?.participants??'—'}</strong></article>
         <article><span>Competencias con evidencia en el mes</span><strong>{selectedEvidence?.competencies??'—'}</strong></article>
       </div>
       <div className={styles.panel}><h3>Origen de las evidencias · {month}</h3>
         <div className={styles.typeBreakdown}>
           {([{name:'Ejercicios',count:selectedEvidence?.types.exercise??0},{name:'Entregables',count:selectedEvidence?.types.deliverable??0},
             {name:'Proyectos',count:selectedEvidence?.types.project??0},{name:'Evaluaciones integradoras',count:selectedEvidence?.types.capstone??0}] as const).map(item=>
             <div key={item.name}><span>{item.name}</span><strong>{item.count}</strong></div>)}
         </div>
         <p className={styles.disclaimer}>Fuente: learning_evidence_history · revisiones de manager/admin sin errores críticos. Cifras agrupadas del alcance autorizado; no representan intentos de PRISMA no compartidos.</p>
       </div>
      </>}
     <EnterpriseWeightedScorecard value={evidenceTimeline.weighted} group={team} month={month} onMonthChange={setMonth}/>
     <div className={styles.panel}><label className={styles.monthPicker}>Periodo seleccionado <input type="month" value={month} min={months[0]?.id??'2020-01'} max={currentMonth} onChange={e=>setMonth(e.target.value)}/></label>
       <div className={styles.actionRow}><Link href={companyRoot+'/monthly?'+new URLSearchParams({month,...(team?{team}:{})})} prefetch={false}>Informe mensual de evidencias <ArrowRight size={15}/></Link>
       <Link href={companyRoot+'/insights?'+new URLSearchParams({month,...(team?{team}:{})})} prefetch={false}>Acciones basadas en el periodo <ArrowRight size={15}/></Link></div>
       <p className={styles.disclaimer}>Cada resultado puede contrastarse con su informe mensual autorizado. Una revisión humana es evidencia formativa, no una certificación ni una medición de desempeño.</p>
     </div>
   </div>}

   {sectionTitle==='estrategia'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>MOVILIDAD · ESTRATEGIA</span><h2>Planificación de capacidades con intervención humana</h2><p>Esta matriz resume solamente aprendizaje académico y competencias evaluadas; no clasifica potencial ni desempeño en el empleo.</p></div>
     <div className={styles.split}><div className={styles.panel}><h3>Matriz 3 × 3 de aprendizaje</h3>
       {matrix.total<5||errors?<p>No hay suficientes datos verificados de un grupo de al menos cinco personas para mostrar la matriz.</p>:
         <div className={styles.matrix} role="img" aria-label="Matriz de agrupación académica y evidencias verificadas">{matrix.counts.flatMap((row,r)=>row.map((n,c)=>
           <div className={styles.matrixCell} key={r+'-'+c}><strong>{n>=3?n:'—'}</strong><small>{n>=3?'Participantes':'Grupo pequeño'}</small></div>))}</div>}
       <p className={styles.disclaimer}>No se muestran celdas con menos de tres personas. La matriz no se utiliza para decisiones laborales automáticas.</p>
     </div><div className={styles.panel}><h3>Movilidad y sucesión</h3>
       <p>Revisa puestos críticos, nominaciones, consentimiento y planes de preparación existentes.</p>
       {capabilities.succession?<Link href={companyRoot+'/succession'} prefetch={false}>Abrir sucesión de puestos <ArrowRight size={15}/></Link>:
        <p className={styles.notAvailable}>La gestión de sucesión corresponde al propietario o administrador de la organización.</p>}
       <Link href={companyRoot+'/plans'} prefetch={false}>Abrir planes de formación <ArrowRight size={15}/></Link></div></div>
     <div className={styles.split}><div className={styles.panel}><h3>Presupuesto de horas</h3><p>Calcula un supuesto manual, sin inventar tarifas de Garciloga ni estimar retorno económico.</p>
       <TextField label="Precio por hora (MXN, definido por ti)" inputMode="decimal" value={unitCost} onChange={e=>setUnitCost(e)} />
       <Slider label="Horas de formación" minValue={1} maxValue={240} value={hours} onChange={setHours} />
       <strong className={styles.cost}>{Number.isFinite(cost)?cost.toLocaleString('es-MX',{style:'currency',currency:'MXN'}):'—'}</strong>
       <p className={styles.disclaimer}>Cálculo local no guardado. No implica compra, cotización, ROI ni efecto esperado.</p>
     </div><div className={styles.panel}><h3>Asistencia al desarrollo</h3><p>Las recomendaciones reales se derivan de evidencias que tu rol puede consultar.</p>
       <Link href={companyRoot+'/insights'} prefetch={false}>Abrir sugerencias verificables <ArrowRight size={15}/></Link></div></div>
   </div>}
   {sectionTitle==='operacion'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>EJECUCIÓN CON PERSISTENCIA</span><h2>Convierte el análisis en operaciones reales</h2><p>A diferencia de la demo, cada proceso abre su módulo de producción, sujeto a los permisos y guardado correspondiente.</p></div>
     <EnterpriseDevelopmentOperations org={data.organizationId} data={development} growth={capabilities.growth} notice={developmentNotice}/>
     <EnterpriseCourseOperations org={data.organizationId} data={quickCourses} enabled={coursesEnabled} notice={operationNotice} prefillId={personId??''}/>
     <div className={styles.grid3}>{actions.map(({label,detail,href,Icon})=><article className={styles.actionCard} key={label}><div className={styles.cardIcon}><Icon size={20}/></div>
       <h3>{label}</h3><p>{detail}</p>{href?<Link href={href} prefetch={false}>Abrir operación <ArrowRight size={15}/></Link>:
       <span className={styles.notAvailable}>No habilitado para este rol o entorno</span>}</article>)}</div>
   </div>}
   {sectionTitle==='informe'&&<div className={styles.stack}>
     <div className={styles.sectionHead}><span className={styles.eyebrow}>INFORMACIÓN EJECUTIVA</span><h2>Informe del alcance autorizado</h2><p>Resumen en tiempo de consulta y acceso a reportes reales exportables.</p></div>
     <div className={styles.panel}><div className={styles.reportGrid}>
       <div><span>Personas visibles</span><strong>{summary.people}</strong></div>
       <div><span>Avance formativo</span><strong>{value(summary.percent,'%')}</strong></div>
       <div><span>Actividades completadas</span><strong>{value(summary.completed)}</strong></div>
       <div><span>Competencias con evidencias</span><strong>{value(summary.measuredSkills)}</strong></div>
       </div><p className={styles.disclaimer}>Datos del alcance autorizado. Las brechas requieren niveles esperados válidos y evidencia académica revisada.</p>
       <p><strong>Revisiones humanas del histórico visible:</strong> {totalEvidence===null?'No disponibles para esta cohorte':totalEvidence+' en 24 meses'}.</p>
       <button type="button" className={styles.timelineJump} onClick={()=>setSection('evolucion')}>Examinar origen temporal de la evidencia <ArrowRight size={15}/></button>
     </div>
     <div className={styles.grid3}>
       <article className={styles.actionCard}><ChartNoAxesCombined size={20}/><h3>Reporte mensual</h3><p>Indicadores reales y comparación con el mes anterior.</p><Link href={companyRoot+'/monthly?month='+month} prefetch={false}>Abrir informe <ArrowRight size={15}/></Link></article>
       <article className={styles.actionCard}><Target size={20}/><h3>Inteligencia de equipo</h3><p>Acciones recomendadas derivadas de evidencia.</p><Link href={companyRoot+'/insights?month='+month} prefetch={false}>Ver sugerencias <ArrowRight size={15}/></Link></article>
       <article className={styles.actionCard}><Network size={20}/><h3>Analítica de PRISMA</h3><p>Análisis por organización con grupos protegidos.</p>{capabilities.business&&prisma?<Link href={'/analytics/prisma/empresa?empresa='+org} prefetch={false}>Abrir vista ejecutiva <ArrowRight size={15}/></Link>:<span className={styles.notAvailable}>No habilitado</span>}</article>
     </div>
   </div>}
   <footer className={styles.footer}><CheckCircle2 size={16}/><span>Las asignaciones, reuniones, mentorías y planes utilizan los módulos reales que vuelven a validar sesión, organización, destinatarios, consentimiento y permisos en el servidor.</span></footer>
 </div></LocalizedClient>;
}
