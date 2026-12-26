'use client';

import LocalizedClient from "../localization/client";
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {Activity,ArrowLeft,ArrowRight,BookOpenCheck,BriefcaseBusiness,CalendarClock,CheckCircle2,ClipboardList,Compass,FileCheck2,GitBranch,Network,SearchCheck,ShieldCheck,Target,UsersRound} from 'lucide-react';
import {commandSummary,type OrganizationCommand,type CommandPerson} from '../../../lib/organization-command';
import type {EvidenceTimeline} from '../../../lib/enterprise-evidence-timeline';
import type {EnterpriseCoursePanel} from '../../../lib/enterprise-course-operations';
import type {DevelopmentPanel} from '../../../lib/enterprise-development-operations';
import EnterpriseCourseOperations from './enterprise-course-operations';
import EnterpriseDevelopmentOperations from './enterprise-development-operations';
import styles from './enterprise-live-missions.module.css';
import { Button } from "../../ui";

type Section='personas'|'competencias'|'red'|'decisiones'|'evolucion'|'operacion'|'informe';
type Capabilities={shared:boolean;growth:boolean;prisma:boolean};
type Props={
  data:OrganizationCommand;
  people:CommandPerson[];
  selected:CommandPerson|null;
  onSelect:(id:string)=>void;
  onGo:(section:Section)=>void;
  timeline:EvidenceTimeline;
  currentMonth:string;
  group:string;
  capabilities:Capabilities;
  courses:EnterpriseCoursePanel|null;
  coursesEnabled:boolean;
  development:DevelopmentPanel|null;
  developmentNotice:{op:'meeting'|'mentor'|'plan';ok:boolean}|null;
  operationNotice:{kind:'assigned';count:number}|{kind:'error'}|null;
};
const STEPS=[
 {title:'Diagnosticar',caption:'Datos y necesidades',Icon:SearchCheck},
 {title:'Conocer',caption:'Perfil y relaciones',Icon:UsersRound},
 {title:'Decidir',caption:'Evidencia y PRISMA',Icon:GitBranch},
 {title:'Actuar',caption:'Acciones que se guardan',Icon:ClipboardList},
 {title:'Medir',caption:'Seguimiento y resultados',Icon:Activity},
] as const;
const getSkills=(p:CommandPerson|null)=>p?.skills?.filter(s=>s.count>=3&&Number.isInteger(s.level)&&s.level>=1&&s.level<=4)??[];
const show=(n:number|null|undefined,suffix='')=>n===null||n===undefined?'Sin dato disponible':n+suffix;
const nameTag=(s:string)=>s.trim().split(/\s+/).slice(0,2).map(x=>x.charAt(0)).join('').toUpperCase();

export default function EnterpriseLiveMissions({data,people,selected,onSelect,onGo,timeline,currentMonth,group,capabilities,courses,coursesEnabled,development,developmentNotice,operationNotice}:Props){
 const [step,setStep]=useState(0);
 const summary=useMemo(()=>commandSummary(people),[people]);
 const evidence=timeline.status==='ready'?timeline.buckets[group||'all']??null:null;
 const lastMonths=evidence?.slice(-6)??null;
 const latest=lastMonths?.find(x=>x.month===currentMonth)??null;
 const skills=getSkills(selected);
 const org=encodeURIComponent(data.organizationId);
 const home='/teams/'+org;
 const hasEvidence=data.errors.length===0&&summary.measuredSkills!==null;
 const parent=selected?.parentId?people.find(p=>p.id===selected.parentId&&p.href):null;
 const teams=selected?.teamIds.map(id=>data.teams.find(t=>t.id===id)?.name).filter((x):x is string=>Boolean(x))??[];
 const atlas=selected?home+'/suite-360/atlas?'+new URLSearchParams({integrante:selected.id}):null;
 const positionTrace=selected?home+'/suite-360/trayectoria?'+new URLSearchParams({integrante:selected.id}):null;
 const shared=selected?home+'/suite-360?'+new URLSearchParams({vista:'decisiones',integrante:selected.id}):null;
 const change=(next:number)=>setStep(Math.min(STEPS.length-1,Math.max(0,next)));
 return <LocalizedClient><section className={styles.root} aria-label="Centro de misiones empresariales con datos reales">
   <header className={styles.head}>
     <div><span className={styles.eyebrow}>GARCILOGA · MISIÓN EMPRESARIAL · PRODUCCIÓN</span>
       <h2>De una necesidad real a un resultado verificable</h2>
       <p>El recorrido usa exclusivamente personas de tu alcance y registros existentes. La demo enseñaba escenarios inventados; aquí las decisiones, asignaciones y seguimientos dependen de datos y permisos reales.</p>
     </div>
     <div className={styles.live}><ShieldCheck size={19}/><span>Datos reales, sin simulaciones</span></div>
   </header>
   <nav className={styles.steps} aria-label="Etapas de la misión">
     {STEPS.map((item,index)=><button type="button" key={item.title} aria-current={step===index?'step':undefined}
       onClick={()=>change(index)} className={step===index?styles.activeStep:styles.step}>
       <span className={styles.stepNumber}>{index+1}</span>
       <span className={styles.stepCopy}><strong>{item.title}</strong><small>{item.caption}</small></span>
       <item.Icon size={17} aria-hidden="true"/>
     </button>)}
   </nav>
   <div className={styles.surface}>
     <div className={styles.stageHead}><div><span className={styles.eyebrow}>ETAPA {String(step+1).padStart(2,'0')} DE {STEPS.length}</span><h3>{STEPS[step].title}</h3></div>
       <span className={styles.readAt}>Consulta: {data.readAt?new Date(data.readAt).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}):'Hora no disponible'}</span></div>

     {step===0&&<div className={styles.stack}>
       <p>Diagnóstico con las personas que puedes consultar. El avance representa aprendizaje registrado y las competencias requieren evidencia revisada; no se atribuye rendimiento laboral.</p>
       <div className={styles.kpis}>
         <article><span>Personas con expediente autorizado</span><strong>{people.length}</strong><small>Alcance de la sesión y filtro actual</small></article>
         <article><span>Avance formativo</span><strong>{show(summary.percent,'%')}</strong><small>Si falta información no se estima</small></article>
         <article><span>Competencias con evidencia</span><strong>{hasEvidence?show(summary.measuredSkills):'No disponible'}</strong><small>Al menos tres revisiones por competencia</small></article>
         <article><span>Actividades completadas</span><strong>{show(summary.completed)}</strong><small>Registros de formación, no predicción</small></article>
       </div>
       {data.errors.length>0&&<p className={styles.warning} role="status">Algunas fuentes de esta organización no están disponibles. No se calculan valores estimados.</p>}
       {!people.length&&<p className={styles.warning} role="status">No hay expedientes autorizados con los filtros actuales. Prueba otro equipo o limpia la búsqueda de la suite.</p>}
       <div className={styles.actions}><Button variant="secondary" onClick={()=>onGo('competencias')}>Abrir mapa de calor real <Target size={16}/></Button>
         <Button variant="secondary" onClick={()=>onGo('red')}>Explorar red de relaciones <Network size={16}/></Button></div>
     </div>}

     {step===1&&<div className={styles.stack}>
       <p>Selecciona un integrante cuyo expediente puedas abrir. La jefatura, los equipos, la formación y las habilidades proceden de registros autorizados, no de personajes de demostración.</p>
       <div className={styles.profileLayout}>
         <div className={styles.roster}>
           <h4>Expedientes disponibles · {people.length}</h4>
           {people.length===0?<p>No hay personas visibles para tu rol.</p>:
             people.slice(0,80).map(p=><button key={p.id} type="button" aria-pressed={selected?.id===p.id} onClick={()=>onSelect(p.id)}
               className={selected?.id===p.id?styles.personActive:styles.person}>
                 <span className={styles.avatar}>{nameTag(p.name)}</span>
                 <span><strong>{p.name}</strong><small>{p.position??'Puesto sin definir'}</small></span>
                 <span>{p.percent===null?'—':p.percent+'%'}</span>
               </button>)}
           {people.length>80&&<p className={styles.footnote}>Se muestran 80 personas. Usa los filtros de empresa para acotar la lista.</p>}
         </div>
         <article className={styles.profile}>
           {selected?<><div className={styles.profileHead}><span className={styles.avatarLarge}>{nameTag(selected.name)}</span>
             <div><h4>{selected.name}</h4><p>{selected.position??'Puesto sin definir'}</p></div></div>
             <dl className={styles.details}>
               <div><dt>Formación completada</dt><dd>{show(selected.percent,'%')}</dd></div>
               <div><dt>Jefatura visible</dt><dd>{parent?.name??(selected.outsideParent?'Fuera de tu alcance':'No registrada en el alcance')}</dd></div>
               <div><dt>Equipo(s)</dt><dd>{teams.length?teams.join(', '):'Sin equipo visible'}</dd></div>
               <div><dt>Objetivo de desarrollo</dt><dd>{selected.targetTitle??'No declarado'}</dd></div>
             </dl>
             <h5>Competencias con evidencia suficiente</h5>
             {skills.length?<div className={styles.skills}>{skills.slice(0,10).map(s=><div key={s.key}>
               <span>{s.name} · nivel {s.level}/4 · {s.count} evidencias</span>
               <div className={styles.meter}><i style={{width:s.level/4*100+'%'}}/></div>
             </div>)}</div>:<p role="status">Sin competencias revisadas suficientes. No se asigna puntuación cero por ausencia de evidencia.</p>}
             <div className={styles.actions}><Link href={selected.href!} prefetch={false}>Abrir expediente integral <ArrowRight size={16}/></Link>
               <Link href={atlas!} prefetch={false}>Atlas de procedencia <Network size={16}/></Link></div>
           </>:<p>Selecciona a alguien con expediente autorizado para continuar.</p>}
         </article>
       </div>
     </div>}

     {step===2&&<div className={styles.stack}>
       <p>El árbol de la demo contenía elecciones predefinidas. En producción se muestran únicamente intentos jugados y compartidos voluntariamente, con sus efectos registrados y vínculos a evidencia verificable.</p>
       {!selected?<p className={styles.warning}>Selecciona primero una persona autorizada en la etapa anterior.</p>:
         <div className={styles.decisionMap} aria-label="Ruta real de decisión con protección de privacidad">
           <div className={styles.decisionNode}><span className={styles.eyebrow}>01 · PERFIL AUTORIZADO</span><strong>{selected.name}</strong>
             <small>{skills.length} competencias con evidencia suficiente</small></div>
           <div className={styles.connector}><GitBranch size={20}/></div>
           <div className={styles.decisionNode}><span className={styles.eyebrow}>02 · DECISIONES CON CONSENTIMIENTO</span>
             <strong>{capabilities.prisma&&capabilities.shared?'Consultar historial compartido':'No habilitado para consulta'}</strong>
             <small>{capabilities.shared?'La autorización y el intento se verifican en el servidor al abrir.':'No se muestran elecciones privadas ni futuras.'}</small>
             {capabilities.prisma&&capabilities.shared&&<Link href={shared!} prefetch={false}>Abrir árboles y consecuencias registradas <ArrowRight size={15}/></Link>}
           </div>
           <div className={styles.connector}><ArrowRight size={20}/></div>
           <div className={styles.decisionNode}><span className={styles.eyebrow}>03 · RELACIONES DOCUMENTADAS</span>
             <strong>Atlas de evidencias y resultados</strong>
             <small>Solo muestra relaciones que se pueden demostrar y expedientes que tu rol puede abrir.</small>
             <Link href={atlas!} prefetch={false}>Inspeccionar trazabilidad real <Network size={15}/></Link>
             {capabilities.prisma&&capabilities.shared&&positionTrace&&<Link href={positionTrace} prefetch={false}>Trayectoria por puesto y efectos diferidos <GitBranch size={15}/></Link>}
           </div>
         </div>}
       <p className={styles.footnote}>Las decisiones de PRISMA no equivalen a métricas de desempeño laboral ni pueden sustituir una decisión humana de empleo.</p>
     </div>}

     {step===3&&<div className={styles.stack}>
       <p>Esta etapa utiliza los formularios operativos de Suite 360: sus acciones llegan a los módulos de producción y el servidor valida empresa, destinatario y permisos antes de guardar. No hay botones de simulación.</p>
       <EnterpriseCourseOperations org={data.organizationId} data={courses} enabled={coursesEnabled} notice={operationNotice} prefillId={selected?.id??''}/>
       <EnterpriseDevelopmentOperations org={data.organizationId} data={development} growth={capabilities.growth} notice={developmentNotice}/>
       <div className={styles.actions}>
         <Link href={home+'/plans'} prefetch={false}>Gestionar planes <ClipboardList size={16}/></Link>
         <Link href={home+'/academy'} prefetch={false}>Academia empresarial <BookOpenCheck size={16}/></Link>
       </div>
       <p className={styles.footnote}>Después de guardar, el módulo puede redirigir a «Acciones reales» para confirmar el registro persistido. El guardado no se considera exitoso hasta que el servidor lo confirma.</p>
     </div>}

     {step===4&&<div className={styles.stack}>
       <p>Analiza revisiones humanas y seguimiento existentes. Los historiales grupales solo se publican cuando cumplen el umbral de privacidad configurado.</p>
       {timeline.status!=='ready'?<p className={styles.warning} role="status">No se pudo consultar el histórico de evidencias. No se muestran datos inventados.</p>:
         !evidence?<p className={styles.warning} role="status">La cohorte seleccionada no cumple el umbral mínimo para mostrar una serie histórica agregada.</p>:
           <><div className={styles.kpis}>
             <article><span>Revisiones en los seis últimos meses</span><strong>{lastMonths!.reduce((n,b)=>n+b.reviews,0)}</strong><small>Revisiones registradas</small></article>
             <article><span>Revisiones del mes actual</span><strong>{latest?.reviews??'—'}</strong><small>Mes {currentMonth}</small></article>
             <article><span>Personas con revisión este mes</span><strong>{latest?.participants??'—'}</strong><small>Agregado protegido</small></article>
           </div><div className={styles.history} aria-label="Histórico real de evidencias en seis meses">
             {lastMonths!.map(m=><div key={m.month}><span>{m.month}</span>
               <div className={styles.meter}><i style={{width:(m.reviews>0?Math.max(3,m.reviews/Math.max(1,...lastMonths!.map(x=>x.reviews))*100):0)+'%'}}/></div>
               <strong>{m.reviews}</strong></div>)}
           </div></>}
       <div className={styles.actions}>
         <Button variant="secondary" onClick={()=>onGo('evolucion')}>Explorar 24 meses <CalendarClock size={16}/></Button>
         <Button variant="secondary" onClick={()=>onGo('informe')}>Informe ejecutivo <FileCheck2 size={16}/></Button>
         <Link href={home+'/insights'} prefetch={false}>Recomendaciones basadas en evidencia <Compass size={16}/></Link>
       </div>
       <p className={styles.footnote}>Las evidencias formativas no demuestran por sí solas impactos económicos, resultados laborales o causalidad entre decisiones.</p>
     </div>}
   </div>
   <footer className={styles.footer}>
     <Button variant="secondary" onClick={()=>change(step-1)} disabled={step===0}><ArrowLeft size={16}/> Etapa anterior</Button>
     <span>{step+1} de {STEPS.length} · {STEPS[step].title}</span>
     {step<STEPS.length-1?<Button variant="secondary" onClick={()=>change(step+1)}>Continuar misión <ArrowRight size={16}/></Button>:
       <Button variant="secondary" onClick={()=>change(0)}><CheckCircle2 size={16}/> Revisar desde el inicio</Button>}
   </footer>
 </section></LocalizedClient>;
}
