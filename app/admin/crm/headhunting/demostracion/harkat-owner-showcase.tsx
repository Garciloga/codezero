"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowRight,BarChart3,BriefcaseBusiness,Building2,CalendarDays,CheckCheck,ChevronRight,Clock3,Compass,FileText,GitBranch,GraduationCap,LayoutDashboard,LockKeyhole,Network,RotateCcw,Search,ShieldCheck,Sparkles,Target,TrendingUp,UsersRound,Wallet} from "lucide-react";
import ClientDemoExperience from "../../../../components/client-demo-experience";
import {HARKAT_MODULES,SHOWCASE_COMPANY,SHOWCASE_CASES,SHOWCASE_CANDIDATES,SHOWCASE_SKILLS,SHOWCASE_AGENDA,SHOWCASE_POSTHIRE,SHOWCASE_DEMAND,type HarkatCase} from "../../../../../lib/harkat/demo-showcase";
import styles from "./showcase.module.css";
import { Button } from "../../../../ui";

type Choice="interview"|"clarify"|"advance"|"reject"|null;
const tracks=[
 {title:"P0 · Preparación",keys:["brief","order","crm","match"]},
 {title:"P0 · Selección",keys:["agenda","score","lab","shortlist","decision"]},
 {title:"P1/P2 · Seguimiento",keys:["offer","sla","guarantee","posthire","profit","radar"]},
];
const sequence=HARKAT_MODULES.map(x=>x.key);
const money=(n:number)=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:0}).format(n);
const heatClass=(n:number)=>n>=87?styles.high:n>=78?styles.mid:styles.low;
const options=[
 {id:"interview" as const,name:"Solicitar entrevista",detail:"Validar una conducta observable con el cliente."},
 {id:"clarify" as const,name:"Pedir aclaración",detail:"Solicitar evidencia concreta antes de decidir."},
 {id:"advance" as const,name:"Avanzar a oferta",detail:"Continuar negociación, sujeta a aceptación."},
 {id:"reject" as const,name:"Descartar perfil",detail:"Documentar razones y abrir otras opciones."}
];
const effects={
 interview:"La agenda necesitaría una entrevista adicional; cambian el SLA, la fecha de decisión y el seguimiento.",
 clarify:"El cliente solicita más evidencia y Garciloga prepara una aclaración antes de presentar la siguiente recomendación.",
 advance:"Se prepara una oferta y una fecha de ingreso. El cliente y candidato todavía deben aceptar por separado.",
 reject:"Esta persona deja de avanzar en el escenario, pero sigue disponible la búsqueda humana de otros perfiles."
};
function Meter({value}:{value:number}){return <div className={styles.meter}><span style={{width:Math.min(100,Math.max(0,value))+"%"}}/></div>;}
function Tag({children,warning=false}:{children:React.ReactNode;warning?:boolean}){return <span className={warning?styles.warning:styles.tag}>{children}</span>;}
function Heading({over,title,detail}:{over:string;title:string;detail?:string}){return <div className={styles.sectionHeading}><span>{over}</span><h3>{title}</h3>{detail&&<p>{detail}</p>}</div>;}
export default function HarkatOwnerShowcase(){
 const [tab,setTab]=useState("overview");
 const [caseId,setCaseId]=useState("cs");
 const [candidateId,setCandidateId]=useState("elena");
 const [choice,setChoice]=useState<Choice>(null);
 const [filter,setFilter]=useState("");
 const [day,setDay]=useState(30);
 const [guided,setGuided]=useState(false);
 const current=SHOWCASE_CASES.find(x=>x.id===caseId)??SHOWCASE_CASES[0];
 const candidates=useMemo(()=>SHOWCASE_CANDIDATES.filter(x=>current.candidateIds.includes(x.id)),[current]);
 const person=candidates.find(x=>x.id===candidateId)??candidates[0];
 const module=HARKAT_MODULES.find(x=>x.key===tab);
 const index=sequence.indexOf(tab);
 const costs=current.costs.reduce((a,c)=>a+c.amount,0);
 const changeCase=(id:string)=>{const target=SHOWCASE_CASES.find(x=>x.id===id)??SHOWCASE_CASES[0];setCaseId(target.id);setCandidateId(target.candidateIds[0]);setChoice(null);};
 const jump=(key:string)=>setTab(key);
 const next=()=>setTab(index===sequence.length-1?"client":index<0?sequence[0]:sequence[index+1]);
 const reset=()=>{setTab("overview");setCaseId("cs");setCandidateId("elena");setChoice(null);setFilter("");setDay(30);setGuided(false);};
 const otherCases=SHOWCASE_CASES.filter(x=>x.id!==current.id);
 return <main className={"wrap crm-x crm-owner-ui harkat-headhunter "+styles.root}>
  <div className={styles.notice} role="note"><LockKeyhole size={18}/><div><strong>LABORATORIO PRIVADO · SOLO DEMOSTRACIÓN</strong><span>Empresa, perfiles, permisos y dinero ficticios. Ningún botón modifica clientes, candidatos, correos, Stripe o expedientes reales.</span></div><Tag warning>SIMULACIÓN</Tag></div>
  <header className={styles.hero}><div><span className={styles.eyebrow}>GARCILOGA · HARKAT · EXPERIENCE CENTER</span><h1>Headhunting con toda la profundidad de la demo</h1>
   <p>Una empresa y tres búsquedas conectadas: desde el briefing y la evaluación hasta las decisiones, la rentabilidad y los 90 días posteriores. Explora cada pantalla con información realista, pero enteramente ficticia.</p>
   <div className={styles.actions}><button type="button" className={styles.primary} onClick={()=>{setGuided(true);jump("brief");}}>Recorrer los 15 módulos <ArrowRight size={16}/></button>
    <button type="button" className={styles.secondary} onClick={()=>jump("client")}>Ver demo empresarial original <Network size={16}/></button>
    <Link href="/admin/crm/headhunting" className={styles.secondary}><ArrowLeft size={16}/> Volver a Harkat real</Link></div></div>
   <div className={styles.bigCount}><Sparkles size={27}/><strong>15/15</strong><span>módulos conectados</span><small>Sin datos productivos</small></div></header>
  <section className={styles.kpis} aria-label="Indicadores de demostración">{[
   {name:"Encargos empresariales",value:String(SHOWCASE_CASES.length),small:"3 búsquedas ficticias",Icon:BriefcaseBusiness},
   {name:"Perfiles del Talent Network",value:String(SHOWCASE_CANDIDATES.length),small:"Personas ficticias",Icon:UsersRound},
   {name:"Entrevistas y compromisos",value:String(SHOWCASE_AGENDA.length),small:"Agenda simulada",Icon:CalendarDays},
   {name:"Costos de operación",value:money(SHOWCASE_CASES.reduce((sum,x)=>sum+x.costs.reduce((a,c)=>a+c.amount,0),0)),small:"Montos hipotéticos sin IVA",Icon:Wallet}
  ].map(k=><article className={styles.kpi} key={k.name}><k.Icon size={21}/><strong>{k.value}</strong><span>{k.name}</span><small>{k.small}</small></article>)}</section>
  <div className={tab==="client"?styles.fullShell:styles.shell}><aside className={styles.sidebar} aria-label="Navegación de la demostración">
   <div className={styles.company}><span>EMPRESA FICTICIA</span><strong>{SHOWCASE_COMPANY.name}</strong><small>{SHOWCASE_COMPANY.industry} · {SHOWCASE_COMPANY.size}</small></div>
   <label className={styles.selector}>Seleccionar búsqueda<select value={caseId} onChange={e=>changeCase(e.target.value)}>{SHOWCASE_CASES.map(x=><option value={x.id} key={x.id}>{x.position}</option>)}</select></label>
   <nav className={styles.nav}><button type="button" className={tab==="overview"?styles.navActive:styles.navButton} onClick={()=>jump("overview")}><LayoutDashboard size={17}/> Visión general</button>
    {tracks.map(group=><div key={group.title} className={styles.navGroup}><strong>{group.title}</strong>{group.keys.map(key=>{const item=HARKAT_MODULES.find(x=>x.key===key)!;return <button type="button" key={key} aria-current={tab===key?"page":undefined} className={tab===key?styles.navActive:styles.navButton} onClick={()=>jump(key)}>
     <span className={styles.navIndex}>{String(item.id).padStart(2,"0")}</span>{item.label}<ChevronRight size={14}/></button>;})}</div>)}
    <button type="button" className={tab==="client"?styles.navActive:styles.navButton} onClick={()=>jump("client")}><Network size={17}/> Demo cliente · 360°</button>
   </nav><div className={styles.sideHelp}><ShieldCheck size={20}/><span>Acceso propietario. Todos los efectos son locales a esta sesión y se pierden al reiniciar.</span></div>
  </aside>
  <div className={styles.content}>
   <div className={styles.contentHead}><div><span className={styles.eyebrow}>{tab==="overview"?"CENTRO DE MANDO":tab==="client"?"MISMA EXPERIENCIA QUE LA DEMO CLIENTE":"MÓDULO "+String(module?.id??"").padStart(2,"0")+" · "+module?.priority}</span>
    <h2>{tab==="overview"?"Tu operación de selección, de extremo a extremo":tab==="client"?"Experiencia empresarial original":module?.label}</h2>
    <p>{tab==="overview"?"Elige un expediente, conoce el recorrido y abre cada módulo. Las vistas comparten las mismas personas, fechas y evidencias.":tab==="client"?"Mismo componente visual que los clientes ven con el enlace privado; la experiencia se ejecuta en modo demostración.":module?.summary}</p></div>
    <div className={styles.headerControls}>{tab==="client"&&<button type="button" className={styles.reset} onClick={()=>jump("overview")}><ArrowLeft size={16}/> Regresar a Harkat</button>}<button type="button" className={styles.reset} onClick={reset}><RotateCcw size={16}/> Reiniciar</button></div></div>
   {tab!=="client"&&<div className={styles.caseBar}><div><Building2 size={20}/><span><strong>{SHOWCASE_COMPANY.name}</strong><small>{current.position} · {current.department}</small></span></div><div><Tag>{current.status}</Tag><Tag warning>{current.priority}</Tag></div></div>}
   {guided&&index>=0&&<div className={styles.guide} role="status"><Compass size={18}/><div><strong>Recorrido guiado · {index+1} de 15</strong><small>{module?.deliverable}. Revisa cómo esta etapa afecta al expediente.</small></div><Button variant="secondary" onClick={next}>Siguiente <ArrowRight size={15}/></Button></div>}

   {tab==="overview"&&<>
    <section className={styles.panel}><Heading over="MAPA DE SERVICIO" title="Un mismo expediente, quince perspectivas" detail="Cada etapa es interactiva. La ruta mantiene el escenario seleccionado y propaga las decisiones que simules."/>
     <div className={styles.flow}>{HARKAT_MODULES.map(item=><Button variant="secondary" key={item.id} onClick={()=>jump(item.key)}><small>{String(item.id).padStart(2,"0")} · {item.priority}</small><b>{item.label}</b><ChevronRight size={15}/></Button>)}</div></section>
    <div className={styles.two}><section className={styles.panel}><Heading over="CARTERA DE CLIENTE" title={SHOWCASE_COMPANY.name} detail="Un solo cliente de ejemplo con tres solicitudes y diferentes etapas comerciales."/>
      <div className={styles.caseList}>{SHOWCASE_CASES.map(x=><button key={x.id} type="button" className={caseId===x.id?styles.caseOn:styles.caseOff} onClick={()=>changeCase(x.id)}><span><strong>{x.position}</strong><small>{x.status} · {x.openings} plaza(s)</small></span><ChevronRight size={17}/></button>)}</div>
      <div className={styles.callout}>Servicio privado de Garciloga. No existe registro público ni bolsa de empleo.</div></section>
     <section className={styles.panel}><Heading over="EXPEDIENTE SELECCIONADO" title={current.position}/><div className={styles.info}>
      <span>Presupuesto salarial<strong>{current.salary}</strong></span><span>Fecha objetivo<strong>{current.deadline}</strong></span><span>Modalidad<strong>{current.modality}</strong></span><span>Responsable<strong>{current.hiringManager}</strong></span></div>
      <p><b>Éxito esperado:</b> {current.success}</p><div className={styles.callout}><Clock3 size={16}/> {current.alerts[0]}</div></section></div>
    <section className={styles.panel}><Heading over="HISTORIAL DE LA BÚSQUEDA" title="Cada decisión afecta otras etapas"/><div className={styles.timeline}>{current.timeline.map((x,i)=><Button variant="secondary" key={i} onClick={()=>jump(x.kind)}><span className={styles.date}>{x.date}</span><span className={styles.lineDot}/><span><strong>{x.title}</strong><small>{x.detail}</small></span></Button>)}</div>
     {choice&&<div role="status" className={styles.callout}><b>Decisión del escenario:</b> {effects[choice]}</div>}</section>
    <div className={styles.two}><section className={styles.panel}><Heading over="PERFILES" title={candidates.length+" perfiles asociados"}/>
      <div className={styles.people}>{candidates.map(x=><Button variant="secondary" key={x.id} onClick={()=>{setCandidateId(x.id);jump("score");}}><span className={styles.avatar}>{x.avatar}</span><span><strong>{x.name}</strong><small>{x.stage} · {x.experience}</small></span><ArrowRight size={15}/></Button>)}</div></section>
      <section className={styles.panel}><Heading over="FINANZAS DEL ESCENARIO" title="Costos, tiempo y margen"/><div className={styles.ledger}>
       <span>Honorarios <b>{money(current.fee)}</b></span><span>Ingresos pagados ficticios <b>{money(current.paid)}</b></span><span>Costos capturados <b>{money(costs)}</b></span><span>Horas de trabajo <b>{current.hours} h</b></span>
       <span className={styles.total}>Margen ilustrativo <b>{current.paid?money(current.paid-costs):"No calculable"}</b></span></div></section></div>
   </>}

   {tab==="brief"&&<section className={styles.panel}><Heading over="01 · BRIEFING CONSULTIVO · VERSIÓN 3" title="Requisitos, presupuesto y objetivos" detail="La entrevista al cliente alimenta las decisiones posteriores. Los datos ya vienen simulados para mostrar la pantalla completa."/>
    <div className={styles.info}><span>Posición<strong>{current.position}</strong></span><span>Plazas<strong>{current.openings}</strong></span><span>Presupuesto<strong>{current.salary}</strong></span>
     <span>Ubicación<strong>{current.location}</strong></span><span>Modalidad<strong>{current.modality}</strong></span><span>Hiring manager<strong>{current.hiringManager}</strong></span>
     <span>Decisor del cliente<strong>{current.decisionMaker}</strong></span><span>Ventanas<strong>{current.windows}</strong></span></div>
    <div className={styles.two}><div><h4>Competencias imprescindibles</h4><ul className={styles.checks}>{current.must.map(x=><li key={x}><CheckCheck size={16}/>{x}</li>)}</ul></div>
     <div><h4>Competencias deseables</h4><ul className={styles.checks}>{current.nice.map(x=><li key={x}><CheckCheck size={16}/>{x}</li>)}</ul></div></div><div className={styles.callout}>Objetivo 90 días: {current.success}</div></section>}

   {tab==="order"&&<section className={styles.panel}><Heading over="02 · ORDEN DE BÚSQUEDA" title="Expediente comercial único"/><div className={styles.info}>
    <span>Referencia ficticia<strong>{"HA-DEMO-"+current.id.toUpperCase()+"-026"}</strong></span><span>Responsable<strong>{current.owner}</strong></span><span>Inicio<strong>{current.started}</strong></span><span>Entrega<strong>{current.deadline}</strong></span>
    <span>Honorarios hipotéticos<strong>{money(current.fee)}</strong></span><span>Condición del SLA<strong>{current.serviceLevel}</strong></span></div>
    <div className={styles.steps}>{["Brief","Prospección","Evaluación","Shortlist","Decisión","Oferta","30/60/90"].map((x,i)=><div key={x}><span className={i<4?styles.done:styles.nextStep}>{i+1}</span><b>{x}</b></div>)}</div></section>}

   {tab==="crm"&&<section className={styles.panel}><Heading over="03 · CRM DE CANDIDATOS" title="Sourcing privado y contactos" detail="Las personas se incorporan manualmente por Garciloga; no hay autopostulación ni creación de cuentas."/>
    <label className={styles.search}><Search size={17}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Buscar nombre, puesto o etapa ficticia"/></label>
    <div className={styles.cards}>{candidates.filter(x=>(x.name+x.title+x.stage).toLowerCase().includes(filter.toLowerCase())).map(x=><button type="button" className={styles.profile} key={x.id} onClick={()=>{setCandidateId(x.id);jump("match");}}>
     <div className={styles.profileTop}><span className={styles.avatar}>{x.avatar}</span><span><strong>{x.name}</strong><small>{x.title}</small></span></div><Tag>{x.stage}</Tag>
     <small>{x.experience}</small><small>{x.source}</small><small>{x.contact}</small><span className={styles.profileAction}>Abrir análisis <ArrowRight size={16}/></span></button>)}</div>
    <div className={styles.callout}><ShieldCheck size={17}/> Historial, consentimiento y actividades se validan realmente en Talent; aquí se muestran ejemplos sin conexión a la base de datos.</div></section>}

   {tab==="match"&&<section className={styles.panel}><Heading over="04 · MAPA DE COMPATIBILIDAD" title="Mapa de calor por capacidad" detail="Indicadores exclusivamente ilustrativos de habilidades declaradas. No equivalen a empleabilidad ni generan un ranking."/>
    <div className={styles.legend}><span><i className={styles.legendHigh}/> Fuerte: 87+</span><span><i className={styles.legendMid}/> Media: 78–86</span><span><i className={styles.legendLow}/> Por investigar</span></div>
    <div className={styles.scroll}><table className={styles.heatTable}><thead><tr><th>Perfil ficticio</th>{SHOWCASE_SKILLS.map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
    {candidates.map(x=><tr key={x.id}><th><Button variant="secondary" onClick={()=>setCandidateId(x.id)}>{x.name}</Button></th>{x.skills.map((v,i)=><td key={i}><span className={heatClass(v)} title={x.name+" · "+SHOWCASE_SKILLS[i]+" · "+v+" (hipotético)"}>{v}</span></td>)}</tr>)}</tbody></table></div>
    <div className={styles.two}><div><h4>Requisitos del encargo</h4><ul className={styles.checks}>{current.must.map(x=><li key={x}><Target size={16}/>{x}</li>)}</ul></div>
     <div><h4>Evidencias de {person?.name}</h4><ul className={styles.checks}>{person?.evidence.map(x=><li key={x}><FileText size={16}/>{x}</li>)}</ul></div></div></section>}

   {tab==="agenda"&&<section className={styles.panel}><Heading over="05 · AGENDA Y RECORDATORIOS" title="Entrevistas y disponibilidad" detail="Horas CDMX ficticias. No se envía ningún correo, invitación ni notificación externa."/>
    <div className={styles.agenda}>{SHOWCASE_AGENDA.map((x,i)=><article key={i}><div><CalendarDays size={18}/><strong>{x.date}</strong><b>{x.time}</b><small>CDMX</small></div><div><b>{x.activity}</b><p>{x.person} · {x.position}</p></div><Tag warning={i===0}>{x.status}</Tag></article>)}</div>
    {choice==="interview"&&<div role="status" className={styles.callout}>Tu decisión simulada de entrevistar añadiría una coordinación adicional antes de presentar una oferta.</div>}
    <p className={styles.callout}>Disponibilidad declarada: {current.windows}. Próximo paso: {current.alerts[0]}.</p></section>}

   {tab==="score"&&<section className={styles.panel}><Heading over="06 · SCORECARDS DE ENTREVISTA" title={"Rúbrica de "+person?.name} detail="Valoraciones ficticias por criterio, evidencia y limitación. Todos los dictámenes requieren revisión humana."/>
    <div className={styles.chips}>{candidates.map(x=><button type="button" className={person?.id===x.id?styles.chipOn:styles.chip} key={x.id} onClick={()=>setCandidateId(x.id)}>{x.name}</button>)}</div>
    <div className={styles.scores}>{person?.scorecard.map((x,i)=><div key={i}><div><b>{x.criterion}</b><small>{x.observation}</small></div><div className={styles.dots}>{[1,2,3,4,5].map(n=><span className={n<=x.rating?styles.dotFilled:styles.dot} key={n}/>)}<strong>{x.rating}/5</strong></div></div>)}</div><div className={styles.callout}>Limitaciones: {person?.notes}</div></section>}

   {tab==="lab"&&<section className={styles.panel}><Heading over="07 · LABORATORIO DE CASOS Y ROLEPLAYS" title={person?.roleplay.title??"Caso práctico"} detail="Evidencia revisada y conectada a la evaluación de cada persona."/>
    <div className={styles.chips}>{candidates.map(x=><button type="button" className={person?.id===x.id?styles.chipOn:styles.chip} key={x.id} onClick={()=>setCandidateId(x.id)}>{x.name}</button>)}</div>
    <div className={styles.lab}><div><GraduationCap size={36}/><h3>{person?.roleplay.title}</h3><p>{person?.roleplay.outcome}</p></div></div>
    <div className={styles.metrics}>{[["Claridad",person?.roleplay.clarity??0],["Criterio",person?.roleplay.judgement??0],["Ejecución",person?.roleplay.execution??0]].map(([label,v])=><div key={label}><b>{label}</b><strong>{v}%</strong><Meter value={Number(v)}/></div>)}</div>
    <p className={styles.callout}>El caso demuestra el tipo de evidencia que produce Talent; no ejecuta una evaluación de una persona real.</p></section>}

   {tab==="shortlist"&&<section className={styles.panel}><Heading over="08 · SHORTLIST EMPRESARIAL" title={candidates.length+" perfiles presentados en el escenario"} detail="Carpeta curada de 2–5 perfiles ficticios. La publicación real exige consentimiento vigente y autorización de Garciloga."/>
    <div className={styles.cards}>{candidates.map(x=><article className={styles.profile} key={x.id}><div className={styles.profileTop}><span className={styles.avatar}>{x.avatar}</span><span><strong>{x.name}</strong><small>{x.title}</small></span></div>
     <Tag>Consentimiento ficticio</Tag><small>{x.experience}</small><small>{x.evidence[0]}</small><div>{x.skills.slice(0,3).map((s,i)=><div className={styles.miniMeter} key={i}><small>{SHOWCASE_SKILLS[i]}</small><Meter value={s}/></div>)}</div>
     <button type="button" className={styles.miniAction} onClick={()=>{setCandidateId(x.id);jump("decision");}}>Consultar decisión <ArrowRight size={15}/></button></article>)}</div>
    <p className={styles.callout}><LockKeyhole size={17}/> Esta carpeta no es accesible por ninguna empresa real ni genera avisos.</p></section>}

   {tab==="decision"&&<section className={styles.panel}><Heading over="09 · ÁRBOL DE DECISIONES" title="De la evidencia a consecuencias posteriores" detail="Elige una acción de la empresa: el escenario recalcula el siguiente paso, sus alertas y su ruta comercial."/>
    <div className={styles.chips}>{candidates.map(x=><button type="button" className={person?.id===x.id?styles.chipOn:styles.chip} onClick={()=>{setCandidateId(x.id);setChoice(null);}} key={x.id}>{x.name}</button>)}</div>
    <div className={styles.decisionTree}><div className={styles.node}><small>01 · EVIDENCIA</small><b>{person?.name}</b><span>{person?.roleplay.outcome}</span></div><div className={styles.arrow}><GitBranch size={23}/></div>
     <div className={styles.branches}>{options.map(o=><button type="button" key={o.id} aria-pressed={choice===o.id} onClick={()=>setChoice(o.id)} className={choice===o.id?styles.branchOn:styles.branch}><b>{o.name}</b><small>{o.detail}</small></button>)}</div>
     <div className={styles.arrow}><ArrowRight size={23}/></div><div className={styles.node}><small>02 · CONSECUENCIA</small><b>{choice?"Ruta actualizada":"Esperando decisión"}</b><span>{choice?effects[choice]:"Selecciona una opción para revelar sus consecuencias."}</span></div>
     <div className={styles.arrow}><ArrowRight size={23}/></div><div className={styles.node}><small>03 · RESULTADO DIFERIDO</small><b>{choice==="advance"?"Oferta":choice==="reject"?"Retorno a sourcing":choice==="clarify"?"Evidencia adicional":choice==="interview"?"Entrevista adicional":"Pendiente"}</b><span>Las decisiones afectan el seguimiento; no existe contratación automática.</span></div></div>
    {choice&&<div className={styles.callout} role="status"><b>{effects[choice]}</b><button type="button" className={styles.miniAction} onClick={()=>jump(choice==="advance"?"offer":choice==="interview"?"agenda":choice==="reject"?"crm":"score")}>Ver efecto en otro módulo <ArrowRight size={15}/></button>
      <button type="button" className={styles.miniAction} onClick={()=>setChoice(null)}>Deshacer simulación</button></div>}</section>}

   {tab==="offer"&&<section className={styles.panel}><Heading over="10 · SEGUIMIENTO DE OFERTAS" title={current.offerStatus} detail="Negociación, condiciones y fecha de ingreso, sin automatizar aceptación o firma."/>
    <div className={styles.info}><span>Persona propuesta<strong>{SHOWCASE_CANDIDATES.find(x=>x.id===current.offerCandidate)?.name??"No se ha seleccionado"}</strong></span>
     <span>Salario del escenario<strong>{current.salary}</strong></span><span>Decisor del cliente<strong>{current.decisionMaker}</strong></span><span>Fecha de ingreso<strong>Por confirmar</strong></span><span>Garantía<strong>{current.guaranteeDays} días ilustrativos</strong></span></div>
    <div className={styles.steps}>{["Preparar oferta","Autorizar condiciones","Candidato responde","Ingreso"].map((x,i)=><div key={x}><span className={i===0?styles.done:styles.nextStep}>{i+1}</span><b>{x}</b></div>)}</div>
    {choice==="advance"&&<div className={styles.callout} role="status">El cliente pidió avanzar en esta simulación; quedan pendientes autorización comercial y aceptación humana.</div>}</section>}

   {tab==="sla"&&<section className={styles.panel}><Heading over="11 · ALERTAS Y SLA" title="Intervenciones que requieren seguimiento" detail="Alertas internas basadas en eventos hipotéticos. La demo no envía notificaciones."/>
    <div className={styles.cards}>{SHOWCASE_CASES.map(x=><article className={styles.profile} key={x.id}><b>{x.position}</b><Tag warning={x.id==="cs"}>{x.status}</Tag>
     <small>Fecha objetivo: {x.deadline}</small><ul>{x.alerts.map(a=><li key={a}>{a}</li>)}</ul>
     <button type="button" className={styles.miniAction} onClick={()=>{changeCase(x.id);jump("order");}}>Abrir expediente <ArrowRight size={15}/></button></article>)}</div>
    {choice==="interview"&&<div className={styles.callout}>Nueva entrevista ficticia: el SLA debe ajustarse tras confirmar disponibilidad.</div>}</section>}

   {tab==="guarantee"&&<section className={styles.panel}><Heading over="12 · GARANTÍA DE REEMPLAZO" title="Cobertura, incidencia y nueva búsqueda" detail="En la operación real, solo un contrato vigente y una incidencia elegible pueden activar el reemplazo."/>
    <div className={styles.info}><span>Duración ilustrativa<strong>{current.guaranteeDays} días</strong></span><span>Contrato<strong>Condiciones específicas</strong></span><span>Estado<strong>Sin activación</strong></span><span>Posición<strong>{current.position}</strong></span></div>
    <div className={styles.steps}>{["Verificar contrato","Documentar incidencia","Validar cobertura","Iniciar reemplazo","Cerrar caso"].map((x,i)=><div key={x}><span className={i===0?styles.done:styles.nextStep}>{i+1}</span><b>{x}</b></div>)}</div></section>}

   {tab==="posthire"&&<section className={styles.panel}><Heading over="13 · INCORPORACIÓN 30 / 60 / 90" title="Evolución posterior a la contratación" detail="Estos hitos son ejemplos narrativos, no evaluaciones ejecutadas ni datos de una contratación real."/>
    <div className={styles.chips}>{SHOWCASE_POSTHIRE.map(x=><button key={x.day} type="button" className={day===x.day?styles.chipOn:styles.chip} onClick={()=>setDay(x.day)}>Día {x.day}</button>)}</div>
    {SHOWCASE_POSTHIRE.filter(x=>x.day===day).map(x=><div className={styles.review} key={x.day}><span>{x.label}</span><h3>{x.outcome}</h3><p>{x.note}</p><small>Responsable previsto: {x.owner}</small>
    <div className={styles.callout}>Una revisión real solo se considera hecha cuando existe observación documentada, responsable y fecha registrada. No basta con el paso de los días.</div></div>)}</section>}

   {tab==="profit"&&<section className={styles.panel}><Heading over="14 · RENTABILIDAD POR ENCARGO" title="Ingresos, costos, horas y margen" detail="Montos ficticios sin IVA. No se crearon facturas ni cobros Stripe; no es utilidad contable."/>
    <div className={styles.finance}>{[
     ["Honorarios pactados",money(current.fee)],["Ingresos pagados en la historia",money(current.paid)],["Costos documentados",money(costs)],
     ["Margen operativo ilustrativo",current.paid?money(current.paid-costs):"No calculable"]
    ].map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div>
    <div className={styles.two}><div><h4>Desglose de gastos</h4><div className={styles.ledger}>{current.costs.map(x=><span key={x.name}>{x.name}<b>{money(x.amount)}</b></span>)}</div></div>
     <div><h4>Tiempo invertido</h4><div className={styles.hours}><Clock3 size={30}/><strong>{current.hours} horas</strong></div><p>El tiempo registrado se informa por separado; no es un costo monetario sin una tarifa documentada.</p></div></div></section>}

   {tab==="radar"&&<section className={styles.panel}><Heading over="15 · RADAR DE DEMANDA" title="Posiciones solicitadas y habilidades escasas" detail="Demanda y cobertura 100% inventadas para demostrar señales descriptivas, nunca decisiones automáticas sobre personas."/>
    <div className={styles.radar}>{SHOWCASE_DEMAND.map(x=><article key={x.role}><div><strong>{x.role}</strong><small>{x.requests} solicitudes ficticias · {x.available} perfiles con habilidad declarada</small></div><div><Meter value={x.available/x.requests*100}/><small>Cobertura declarada ilustrativa</small></div>
     <div className={styles.skillTags}>{x.skills.map(s=><span key={s}>{s}</span>)}</div></article>)}</div>
    <div className={styles.callout}><TrendingUp size={18}/> Oportunidad ficticia: ampliar sourcing, desarrollar rutas de formación y profundizar la investigación de capacidades escasas.</div></section>}

   {tab==="client"&&<section className={styles.demoFrame} aria-label="Experiencia original de demostración empresarial"><div className={styles.callout}><Network size={18}/><div><b>Se reutiliza el componente de la demo empresarial.</b><p>Organigrama, líderes, mapa de competencias, Detroid, red de decisiones, evolución y misiones. Igual experiencia de muestra; sin datos reales.</p></div></div>
    <ClientDemoExperience focus="talent" guided={false}/></section>}
   {index>=0&&<footer className={styles.footer}><button type="button" className={styles.secondary} onClick={()=>jump(index>0?sequence[index-1]:"overview")}><ArrowLeft size={16}/> Anterior</button>
    <span>Etapa {index+1} / 15 <Meter value={(index+1)/15*100}/></span><button type="button" className={styles.primary} onClick={next}>Siguiente etapa <ArrowRight size={16}/></button></footer>}
   <p className={styles.disclaimer}><LockKeyhole size={16}/> Muestra aislada · Las acciones solo modifican el estado de esta pantalla. Ninguna operación se comunica al CRM. Para casos reales usa <Link href="/admin/crm/headhunting">Harkat</Link>.</p>
  </div></div>
 </main>;
}
