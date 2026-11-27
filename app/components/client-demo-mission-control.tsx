"use client";

import {useState} from "react";
import {ArrowRight, BriefcaseBusiness, CheckCircle2, Compass, Layers, Link2, Sparkles, Target} from "lucide-react";
import {DEMO_GROUPS, DEMO_MISSIONS, DEMO_PEOPLE, DEMO_SUITE,
  demoMean, demoProgressAt, demoSkillAt, type DemoAssignment} from "../../lib/prisma-demo-v2";
import type {Command} from "../../lib/detroid/engine";
import styles from "./client-demo-mission-control.module.css";
import { Button } from "../ui";

const journey=[
 {name:"Diagnosticar",module:"Inteligencia empresarial",task:"Contrastar las brechas de competencias y la cobertura antes de intervenir.",jump:"competencias"},
 {name:"Investigar personas",module:"Organigrama y expedientes",task:"Consultar capacidades, equipos y evidencia individual con el alcance simulado.",jump:"equipo"},
 {name:"Decidir",module:"Detroid · PRISMA",task:"Recorrer el árbol real de práctica, comparar una alternativa y registrar consecuencias diferidas.",jump:"decisiones"},
 {name:"Desarrollar",module:"Academia y Plan 90",task:"Preparar mentoría, formación y evaluación sin enviar operaciones reales.",jump:"acciones"},
 {name:"Revisar",module:"Dirección y Nara",task:"Observar resultados del escenario, indicadores y seguimiento para la siguiente decisión.",jump:"reporte"},
] as const;

type Props={
  missionIndex:number; setMissionIndex:(n:number)=>void; missionStep:number;setMissionStep:(n:number)=>void;
  month:number;commands:Command[];assignments:DemoAssignment[];jump:(section:string)=>void;
  onTeam:(team:number)=>void;role:"leader"|"employee"|"admin";
};
export default function ClientDemoMissionControl({missionIndex,setMissionIndex,missionStep,setMissionStep,month,commands,assignments,jump,onTeam,role}:Props){
 const [filter,setFilter]=useState("");
 const mission=DEMO_MISSIONS[missionIndex];
 const group=DEMO_GROUPS[mission.team];
 const members=DEMO_PEOPLE.filter(p=>p.team===mission.team);
 const skills=demoMean(members.map(p=>demoSkillAt(p,2,month,commands,assignments)));
 const training=demoMean(members.map(p=>demoProgressAt(p,month,assignments)));
 const shown=DEMO_MISSIONS.map((m,index)=>({...m,index})).filter(m=>(m.title+" "+m.module+" "+m.department).toLocaleLowerCase("es").includes(filter.toLocaleLowerCase("es")));
 function choose(index:number){setMissionIndex(index);setMissionStep(0);}
 return <section className={styles.root} aria-label="Misiones empresariales interactivas">
  <div className={styles.header}><div><span className={styles.eyebrow}>CENTRO DE MISIONES · 15 RETOS EMPRESARIALES</span><h3>Una empresa, muchas decisiones relacionadas</h3>
    <p>Elige una misión, investiga a las personas involucradas y observa los mismos datos sintéticos en cinco módulos de la suite.</p></div>
    <span className={styles.count}>{DEMO_MISSIONS.length} misiones ficticias</span></div>
  <div className={styles.layout}>
   <aside className={styles.catalog}><label htmlFor="prisma2-mission-search">Buscar una misión</label>
    <input id="prisma2-mission-search" value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Cliente, talento, academia..."/>
    <div className={styles.missionList}>{shown.map(item=><button type="button" key={item.id} className={missionIndex===item.index?styles.missionActive:styles.missionButton}
      onClick={()=>choose(item.index)}><strong>{item.index+1}. {item.title}</strong><small>{item.department} · {item.module}</small></button>)}</div>
    {shown.length===0&&<p className="gds-empty-inline">No hay coincidencias para esta búsqueda.</p>}
   </aside>
   <div className={styles.workArea}>
    <div className={styles.hero}><div><span className={styles.eyebrow}>MISIÓN {String(missionIndex+1).padStart(2,"0")} · PRIORIDAD {mission.priority.toUpperCase()}</span>
      <h3>{mission.title}</h3><p>{mission.situation}</p>
      <div className={styles.chips}><span>{mission.department}</span><span>{mission.competence}</span><span>{group.name}</span></div>
    </div><Target size={40}/></div>
    <div className={styles.metrics}>
      <div><span>Equipo involucrado</span><strong>{members.length} personas</strong></div>
      <div><span>Práctica de análisis</span><strong>{skills}%</strong></div>
      <div><span>Avance de formación</span><strong>{training}%</strong></div>
      <div><span>Decisiones exploradas</span><strong>{commands.length}</strong></div>
    </div>
    <nav className={styles.steps} aria-label="Etapas de misión">
     {journey.map((item,index)=><button key={item.name} type="button" className={missionStep===index?styles.stepActive:styles.step}
       aria-current={missionStep===index?"step":undefined} onClick={()=>setMissionStep(index)}><span>{index+1}</span>{item.name}</button>)}
    </nav>
    <div className={styles.stage}><span className={styles.eyebrow}>ETAPA {missionStep+1} / {journey.length}</span><h4>{journey[missionStep].name}</h4>
      <p>{journey[missionStep].task}</p><p><strong>Objetivo del caso:</strong> {mission.expected}.</p>
      <div className={styles.nara}><Sparkles size={17}/><span>Nara · ejemplo guiado: {missionStep===0?"Busca causas y evidencia antes de decidir.":missionStep===1?"Consulta competencias del equipo, no supongas aptitud por un porcentaje.":missionStep===2?"Contrasta otra rama y observa sus consecuencias diferidas.":missionStep===3?"Diseña una práctica y solicita revisión humana.":"Verifica qué cambió realmente dentro del supuesto antes de recomendar próximos pasos."}</span></div>
      <div className={styles.actions}>
       <button className={styles.secondary} type="button" onClick={()=>{onTeam(mission.team);jump(journey[missionStep].jump);}}><Compass size={15}/> Explorar {journey[missionStep].module}</button>
       <button className={styles.primary} type="button" onClick={()=>setMissionStep((missionStep+1)%journey.length)}>Siguiente etapa <ArrowRight size={15}/></button>
      </div>
      {role==="employee"&&<p className={styles.fine}>Esta perspectiva solo muestra su expediente ficticio. Las acciones sobre equipos corresponden a una simulación y no habilitan acceso empresarial.</p>}
    </div><div className={styles.timeline}>{journey.map((s,index)=><span key={s.name} className={index<=missionStep?styles.completed:""}><CheckCircle2 size={14}/>{s.module}</span>)}</div>
   </div>
  </div>
 </section>;
}

type SuiteProps={month:number;commands:Command[];assignments:DemoAssignment[];role:"leader"|"employee"|"admin";jump:(section:string)=>void;};
export function ClientDemoSuite({month,commands,assignments,role,jump}:SuiteProps){
 const progress=demoMean(DEMO_PEOPLE.map(p=>demoProgressAt(p,month,assignments)));
 return <section className={styles.root} aria-label="Ecosistema de módulos de Garciloga">
  <div className={styles.header}><div><span className={styles.eyebrow}>LA SUITE EN UNA SOLA HISTORIA</span>
    <h3>Diez capacidades, un escenario compartido</h3>
    <p>Los ejemplos enlazan navegación y estados ficticios. Las herramientas operativas reales requieren autenticación y autorización independiente.</p></div><Layers size={30}/></div>
  <div className={styles.suiteStats}><span><BriefcaseBusiness size={16}/> 120 personas sintéticas</span>
    <span><Target size={16}/> {commands.length} decisiones de ejemplo</span><span><CheckCircle2 size={16}/> {assignments.length} planes locales</span><span><Sparkles size={16}/> {progress}% avance ficticio</span></div>
  <div className={styles.moduleGrid}>{DEMO_SUITE.filter(item=>role!=="employee"||!["Harkat · Negocios"].includes(item.name)).map(module=><article className={styles.module} key={module.name}>
    <span className={styles.moduleHead}><Link2 size={16}/>{module.signal}</span><h4>{module.name}</h4><p>{module.description}</p>
    <Button variant="secondary" onClick={()=>jump(role==="employee"&&!["equipo","competencias","decisiones","evolucion","suite"].includes(module.focus)?"equipo":module.focus)}>Ver su aportación en PRISMA <ArrowRight size={14}/></Button>
    <small>Ejemplo integrado · Ruta real: {module.href}</small>
  </article>)}</div>
  <p className={styles.fine}>No se intercambian registros empresariales con los módulos reales. Talent se muestra como búsqueda privada dirigida por Garciloga, nunca como bolsa de empleo ni registro de candidatos.</p>
 </section>;
}
