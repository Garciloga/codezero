"use client";
import LocalizedClient from "../../components/localization/client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {Layers,Settings2,Users,Clock3,GitBranch,FileCheck2,CalendarDays,BookOpen,UserRoundCog,ChevronRight,ArrowLeft,Info} from "lucide-react";
import {LeavePolicyConfigurator} from "./policy-configurator";
import {LeaveAdminPanel} from "./admin-panel";
import g from "./guided-management.module.css";

type PolicyTask="catalog"|"editor"|"assignments"|"accrual";
type OperationTask="reconciliation"|"holidays"|"shifts"|"reassignment";
type Task=PolicyTask|OperationTask;
const policyTasks=[
 {key:"catalog" as const,title:"Tipos de ausencia",description:"Consulta y agrega las vacaciones y permisos que ofrece tu empresa.",icon:Layers,anchor:"absence-types-heading"},
 {key:"editor" as const,title:"Crear o personalizar política",description:"Define los días, condiciones y quién debe aprobar.",icon:Settings2,anchor:"policy-editor"},
 {key:"assignments" as const,title:"Asignar a colaboradores",description:"Selecciona quién recibe cada beneficio y desde cuándo.",icon:Users,anchor:"leave-assignments"},
 {key:"accrual" as const,title:"Actualizar saldos",description:"Registra los días u horas que ya corresponden según las reglas.",icon:Clock3,anchor:"leave-accrual"},
];
const operationTasks=[
 {key:"reconciliation" as const,title:"Revisar asistencia y permisos",description:"Comprueba que los permisos parciales y los registros de asistencia coincidan.",icon:FileCheck2,anchor:"leave-reconciliation"},
 {key:"holidays" as const,title:"Calendarios de días festivos",description:"Consulta o publica días festivos por país y región.",icon:CalendarDays,anchor:"leave-holidays"},
 {key:"shifts" as const,title:"Cambios de horario",description:"Propón o revisa ajustes de turno con permisos aprobados.",icon:BookOpen,anchor:"leave-shift-changes"},
 {key:"reassignment" as const,title:"Cambios de responsable",description:"Reenvía una solicitud detenida al supervisor vigente.",icon:UserRoundCog,anchor:"leave-reassignment"},
];
export function LeaveGuidedManagement({organizationId,area}:{organizationId:string;area:"policies"|"operations"}){
 const tasks=area==="policies"?policyTasks:operationTasks;
 const [active,setActive]=useState<Task>(area==="policies"?"catalog":"reconciliation");
 const [visited,setVisited]=useState<Task[]>([area==="policies"?"catalog":"reconciliation"]);
 const choose=(task:Task)=>{setActive(task);setVisited(old=>old.includes(task)?old:[...old,task]);requestAnimationFrame(()=>{const heading=document.getElementById("leave-task-title");heading?.focus({preventScroll:true});heading?.scrollIntoView({block:"start",behavior:"instant"});});};
 useEffect(()=>{
  const readHash=()=>{const hash=window.location.hash.slice(1);const match=tasks.find(t=>t.anchor===hash);if(match){setActive(match.key);setVisited(old=>old.includes(match.key)?old:[...old,match.key]);}};
  readHash();window.addEventListener("hashchange",readHash);return ()=>window.removeEventListener("hashchange",readHash);
 },[tasks]);
 const current=tasks.find(t=>t.key===active)??tasks[0];
 const index=tasks.findIndex(t=>t.key===current.key);
 const policyVisible=active==="catalog"||active==="editor";
 return <LocalizedClient><div className={g.shell}>
  <aside className={g.navigation} aria-label={area==="policies"?"Pasos de configuración":"Tareas de operación"}>
   <div className={g.navIntro}><strong>{area==="policies"?"Configura paso a paso":"¿Qué necesitas hacer?"}</strong><small>{area==="policies"?"Puedes volver a cualquier paso.":"Selecciona una tarea para ver solo sus herramientas."}</small></div>
   {tasks.map((t,i)=><button type="button" key={t.key} aria-current={current.key===t.key?"step":undefined} aria-controls="leave-task-content" className={g.navButton} onClick={()=>choose(t.key)}><span className={g.navIcon}><t.icon size={21} aria-hidden="true"/></span><span><strong>{area==="policies"?`${i+1}. `:""}{t.title}</strong><small>{t.description}</small></span><ChevronRight size={16} aria-hidden="true"/></button>)}
   {area==="policies"&&<Link className={g.navLink} href={"/asistencia/configuracion?empresa="+encodeURIComponent(organizationId)+"#aprobaciones"}><GitBranch size={19} aria-hidden="true"/> Configurar responsables de aprobación <ChevronRight size={15}/></Link>}
  </aside>
  <section id="leave-task-content" className={g.content} aria-labelledby="leave-task-title">
   <header className={g.taskHead}><span className={g.taskIcon}><current.icon size={28} aria-hidden="true"/></span><div><p>{area==="policies"?`PASO ${index+1} DE ${tasks.length}`:"ESPACIO DE TRABAJO"}</p><h2 id="leave-task-title" tabIndex={-1}>{current.title}</h2><small>{current.description}</small></div></header>
   {area==="policies"&&<div className={g.progress} aria-label={`Paso ${index+1} de ${tasks.length}`}>{tasks.map((t,i)=><span key={t.key} data-active={i===index}/>)}</div>}
   {area==="policies"?<>
    <div hidden={!policyVisible} className={g.taskBody}><LeavePolicyConfigurator organizationId={organizationId} guidedView={active==="editor"?"editor":"catalog"} onOpenEditor={()=>choose("editor")}/></div>
    {(visited.includes("assignments")||visited.includes("accrual"))&&<div hidden={policyVisible} className={g.taskBody}><LeaveAdminPanel organizationId={organizationId} mode="policies" task={active==="accrual"?"accrual":"assignments"}/></div>}
   </>:visited.map(t=><div key={t} hidden={t!==active} className={g.taskBody}><LeaveAdminPanel organizationId={organizationId} mode="operations" task={t as OperationTask}/></div>)}
   <footer className={g.footer}><span><Info size={16} aria-hidden="true"/> {area==="policies"?"Avanzar no guarda ni aplica cambios automáticamente.":"Las revisiones conservan el historial y no modifican fichajes automáticamente."}</span>{area==="policies"&&<div>{index>0&&<button type="button" onClick={()=>choose(tasks[index-1].key)}><ArrowLeft size={16}/> Anterior</button>}{index<tasks.length-1&&<button type="button" className={g.next} onClick={()=>choose(tasks[index+1].key)}>Siguiente paso <ChevronRight size={16}/></button>}</div>}</footer>
  </section>
 </div></LocalizedClient>
}
