"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight, BadgeCheck, BookOpen, BriefcaseBusiness, Building2, ChartNoAxesCombined,
  CheckCircle2, ClipboardList, Compass, Layers3, Search,
  ShieldCheck, Sparkles, Target, UsersRound, Workflow,
} from "lucide-react";
import { SUITE_SOLUTIONS, TALENT_SERVICES } from "../../lib/public-suite";
import styles from "./client-demo-suite-showcase.module.css";
import { Button } from "../ui";

type Destination = "organigrama"|"equipo"|"competencias"|"decisiones"|"evolucion"|"estrategia"|"acciones"|"reporte";
type Perspective = "leader"|"employee"|"admin";
type Capability = { id:string; title:string; audience:string; benefit:string; modules: {name:string;detail:string}[]; dest:Destination; Icon:typeof BookOpen; tag:string };
type Story = { id:string; title:string; persona:string; challenge:string; steps: {title:string;detail:string;solution:string;dest:Destination}[] };

const destinations:Destination[]=["acciones","decisiones","competencias","acciones","reporte","evolucion","acciones"];
const Icons=[BookOpen,Workflow,Target,ClipboardList,ChartNoAxesCombined,Compass,Sparkles];
const suite:Capability[] = [
  ...SUITE_SOLUTIONS.map((solution,index)=>({
    id:solution.id,title:solution.title,audience:solution.audience,benefit:solution.benefit,
    modules:solution.modules.map(item=>({name:item.name,detail:item.detail})),
    dest:destinations[index],Icon:Icons[index]??Layers3,tag:["FORMACIÓN","SIMULACIÓN","EVIDENCIA","DESARROLLO","INTELIGENCIA","CARRERA","ASISTENCIA"][index],
  })),
  {id:"talent",title:"Garciloga Talent",audience:"Empresas · búsqueda gestionada por Garciloga",
    benefit:"Un servicio empresarial especializado: Garciloga identifica prospectos, realiza filtros y presenta únicamente candidatos autorizados.",
    modules:TALENT_SERVICES.map(item=>({name:item.name,detail:item.detail})),
    dest:"estrategia",Icon:BriefcaseBusiness,tag:"HEADHUNTING"},
  {id:"harkat",title:"Harkat · operaciones comerciales",audience:"Gestión interna de Garciloga · no es un portal de cliente",
    benefit:"Seguimiento propietario de cotizaciones, contratos, candidatos, facturas y rentabilidad asociados al servicio de headhunting.",
    modules:[
      {name:"Circuito de solicitudes",detail:"Vacante empresarial, alcance de la búsqueda y cotización aprobada."},
      {name:"Expediente comercial",detail:"Contratos, facturación, seguimiento y hitos de servicio."},
      {name:"Control de entregables",detail:"Presentación de candidatos con consentimiento y cierre documentado."},
    ],dest:"reporte",Icon:Building2,tag:"OPERACIÓN INTERNA"},
];

const journeys: Story[]=[
  {id:"onboarding",title:"Incorporación de un equipo",persona:"Team Leader",challenge:"Ocho personas ingresan a Customer Success. Hay que coordinar su formación y medir el avance.",
    steps:[
      {title:"Identificar posiciones",detail:"Definir responsabilidades, competencias y resultados de aprendizaje por puesto.",solution:"Academia por puesto",dest:"organigrama"},
      {title:"Asignar rutas",detail:"Preparar capítulos, prácticas y evaluaciones a un grupo ficticio.",solution:"Suite de desarrollo",dest:"acciones"},
      {title:"Resolver casos",detail:"Probar decisiones que afectan al equipo y al cliente.",solution:"Garciloga Prisma",dest:"decisiones"},
      {title:"Revisar brechas",detail:"Comparar habilidades sin sustituir una evaluación humana.",solution:"Inteligencia de habilidades",dest:"competencias"},
      {title:"Reportar avance",detail:"Observar 24 meses de evolución individual y plantear acciones 1:1.",solution:"Analítica organizacional",dest:"evolucion"},
    ]},
  {id:"mobility",title:"Promoción Customer Success → Account Manager",persona:"Líder y colaborador",challenge:"Mariana quiere cambiar de posición y demostrar con evidencias las competencias que debe desarrollar.",
    steps:[
      {title:"Revisar expediente",detail:"Comparar su situación profesional con el perfil de destino.",solution:"Skills Intelligence",dest:"equipo"},
      {title:"Detectar habilidades clave",detail:"Investigar negociación, comunicación y gestión de clientes.",solution:"Matriz de competencias",dest:"competencias"},
      {title:"Entrenar criterio",detail:"Resolver una red de situaciones interconectadas con efectos posteriores.",solution:"Garciloga Prisma",dest:"decisiones"},
      {title:"Definir plan 90 días",detail:"Programar mentoría, práctica supervisada y revisiones.",solution:"Growth Suite",dest:"acciones"},
      {title:"Evaluar movilidad",detail:"Revisar evidencia y alternativas con un comité humano.",solution:"Comité de talento",dest:"estrategia"},
    ]},
  {id:"critical",title:"Rescate de un cliente estratégico",persona:"Dirección y líderes",challenge:"Una incidencia escala entre Soporte, Comercial y Customer Success. Se requiere coordinación y seguimiento.",
    steps:[
      {title:"Ver responsables",detail:"Localizar equipos y dependencias de cada departamento.",solution:"Organigrama",dest:"organigrama"},
      {title:"Analizar capacidad",detail:"Comparar la cobertura de habilidades y prioridades.",solution:"Orbit Analytics",dest:"competencias"},
      {title:"Elegir la intervención",detail:"Simular consecuencias inmediatas y diferidas entre áreas.",solution:"Prisma",dest:"decisiones"},
      {title:"Acompañar ejecución",detail:"Registrar acciones, compromisos y revisión 1:1.",solution:"Growth Suite",dest:"acciones"},
      {title:"Preparar el informe",detail:"Mostrar resultados del escenario y límites de la evidencia.",solution:"Inteligencia empresarial",dest:"reporte"},
    ]},
  {id:"headhunting",title:"Solicitud empresarial de headhunting",persona:"Cliente empresarial · Garciloga ejecuta",challenge:"Una empresa necesita cubrir una posición con talento evaluado; Garciloga realiza la búsqueda personalmente.",
    steps:[
      {title:"Definir la posición",detail:"Acordar competencias, requisitos y condiciones de la vacante.",solution:"Catálogo de posiciones",dest:"estrategia"},
      {title:"Evaluar brechas del equipo",detail:"Identificar la cobertura antes de iniciar búsqueda.",solution:"Skills Intelligence",dest:"competencias"},
      {title:"Servicio de búsqueda",detail:"Garciloga identifica y filtra candidatos de manera privada; sin bolsa de trabajo.",solution:"Garciloga Talent",dest:"estrategia"},
      {title:"Entrevistas y casos",detail:"Comparar evidencias autorizadas y roleplays con revisión humana.",solution:"Talent Assessment",dest:"decisiones"},
      {title:"Contrato y seguimiento",detail:"Mostrar cómo se organiza el servicio desde el centro comercial interno Harkat.",solution:"Harkat (gestión interna)",dest:"reporte"},
    ]},
  {id:"future",title:"Planeación de capacidades futuras",persona:"Administrador empresarial",challenge:"La empresa quiere anticipar las competencias que necesitará durante el año próximo.",
    steps:[
      {title:"Explorar estructura",detail:"Identificar dependencias y puestos presentes por área.",solution:"Organigrama",dest:"organigrama"},
      {title:"Diagnosticar evidencia",detail:"Observar cobertura actual y brechas de habilidades.",solution:"Skills Intelligence",dest:"competencias"},
      {title:"Contrastar movilidad",detail:"Examinar escenarios de sucesión y desarrollo sin decisiones automatizadas.",solution:"Radar y Talent",dest:"estrategia"},
      {title:"Preparar intervenciones",detail:"Crear planes de 90 días y prácticas dirigidas.",solution:"Growth Suite",dest:"acciones"},
      {title:"Comparar períodos",detail:"Revisar la evolución de competencias con un histórico ficticio.",solution:"Orbit Analytics",dest:"evolucion"},
    ]},
];

type Props={perspective:Perspective;onNavigate:(destination:Destination)=>void};
export default function ClientDemoSuiteShowcase({perspective,onNavigate}:Props){
  const [selected,setSelected]=useState("prisma");
  const [story,setStory]=useState("mobility");
  const [stage,setStage]=useState(0);
  const [filter,setFilter]=useState("");
  const current=suite.find(item=>item.id===selected)??suite[0];
  const currentJourney=journeys.find(item=>item.id===story)??journeys[0];
  const currentStep=currentJourney.steps[stage]??currentJourney.steps[0];
  const filtered=useMemo(()=>suite.filter(item=>(
    [item.title,item.benefit,item.audience,...item.modules.map(mod=>mod.name)].join(" ").toLocaleLowerCase("es")
      .includes(filter.trim().toLocaleLowerCase("es"))
  )),[filter]);
  const selectStory=(id:string)=>{setStory(id);setStage(0);};
  const moduleCount=suite.reduce((count,item)=>count+item.modules.length,0);
  return <section className={styles.root} aria-label="Catálogo interactivo de soluciones Garciloga">
    <div className={styles.lead}>
      <div><span className={styles.kicker}><Layers3 size={15}/> WORKFORCE DEVELOPMENT & SKILLS INTELLIGENCE SUITE</span>
        <h2>Mucho más que un dashboard. Una suite conectada.</h2>
        <p>Recorre formación, árboles de decisiones, inteligencia de habilidades, acompañamiento, analítica, carrera, Nara, Talent y la operación de servicios Harkat.</p>
        <div className={styles.pitchActions}>
          <button type="button" className={styles.primary} onClick={()=>onNavigate("decisiones")}><Workflow size={16}/> Explorar red causal avanzada <ArrowRight size={15}/></button>
          <button type="button" className={styles.secondary} onClick={()=>onNavigate("organigrama")}><UsersRound size={16}/> Entrar como Team Leader</button>
        </div>
      </div>
      <div className={styles.miniMap} aria-label="Resumen de servicios conectados">
        <span className={styles.logoBadge}>G</span>
        <div className={styles.miniMapGrid}>{["ACADEMIA","PRISMA","SKILLS","GROWTH","ANALYTICS","TALENT"].map((label,index)=>
          <span key={label} style={{animationDelay:String(index*60)+"ms"}}>{label}</span>)}</div>
        <small>Personas → Competencias → Decisiones → Evidencia → Dirección</small>
      </div>
    </div>

    <div className={styles.highlights}>
      <div><strong>9</strong><span>Áreas de solución y operación</span></div>
      <div><strong>{moduleCount}</strong><span>Capacidades descritas</span></div>
      <div><strong>5</strong><span>Historias empresariales</span></div>
      <div><strong>120</strong><span>Personas ficticias para explorar</span></div>
    </div>

    <div className={styles.sectionHead}><div><span className={styles.kicker}>EXPERIENCIAS CONECTADAS</span><h3>¿Qué puede encontrar un cliente en Garciloga?</h3>
      <p>Selecciona cada solución para conocer sus herramientas y abrir la vista simulada relacionada.</p></div>
      <label className={styles.search}><Search size={15}/><span className={styles.srOnly}>Buscar soluciones</span>
        <input type="search" placeholder="Buscar solución o competencia" value={filter} onChange={event=>setFilter(event.target.value)}/></label>
    </div>

    <div className={styles.solutionGrid}>
      {filtered.map((item)=>{const Icon=item.Icon;return <button type="button" key={item.id} aria-pressed={current.id===item.id}
        onClick={()=>setSelected(item.id)} className={styles.solutionCard}>
        <span className={styles.cardIcon}><Icon size={21}/></span><span className={styles.cardCopy}>
          <small>{item.tag}</small><strong>{item.title}</strong><span>{item.benefit}</span>
          <em>{item.modules.length} capacidades para explorar</em>
        </span><ArrowRight size={16} className={styles.cardArrow}/></button>;})}
      {filtered.length===0&&<p className={styles.empty}>No encontramos una solución con esos términos.</p>}
    </div>
    <div className={styles.showcase}>
      <div className={styles.detail}>
        <span className={styles.kicker}><BadgeCheck size={15}/> EXPLORADOR DE SOLUCIONES</span>
        <h3>{current.title}</h3><p>{current.benefit}</p><span className={styles.audience}><Target size={15}/> {current.audience}</span>
        <button type="button" className={styles.primary} onClick={()=>onNavigate(current.dest)}>
          Explorar experiencia relacionada <ArrowRight size={15}/>
        </button>
      </div>
      <div className={styles.moduleList}><h4>Capacidades que mostramos</h4>{current.modules.map(item=><div key={item.name} className={styles.moduleRow}>
        <CheckCircle2 size={17}/><span><strong>{item.name}</strong><small>{item.detail}</small></span></div>)}</div>
    </div>

    <div className={styles.sectionHead}><div><span className={styles.kicker}>DEL PROBLEMA AL RESULTADO</span><h3>Cinco historias que puede vivir el prospecto</h3>
      <p>Cada historia enlaza varios módulos: deja de ser una exhibición de pantallas sueltas.</p></div></div>
    <div className={styles.journeys} role="group" aria-label="Historias empresariales">
      {journeys.map(item=><Button variant="secondary" key={item.id} aria-pressed={story===item.id} onClick={()=>selectStory(item.id)}>{item.title}</Button>)}
    </div>
    <div className={styles.story}>
      <div className={styles.storyHead}>
        <div><span className={styles.kicker}><Compass size={15}/> RECORRIDO INTERACTIVO · {currentJourney.persona.toUpperCase()}</span>
          <h4>{currentJourney.title}</h4><p>{currentJourney.challenge}</p></div>
        <span className={styles.storyIndex}>Etapa {stage+1}/5</span>
      </div>
      <div className={styles.steps}>{currentJourney.steps.map((item,index)=><Button variant="secondary" key={item.title} aria-current={stage===index?"step":undefined} onClick={()=>setStage(index)}><span>{String(index+1).padStart(2,"0")}</span><strong>{item.title}</strong><small>{item.solution}</small></Button>)}</div>
      <div className={styles.activeStep}><div><span className={styles.kicker}><ClipboardList size={15}/> {currentStep.solution}</span>
        <h4>{currentStep.title}</h4><p>{currentStep.detail}</p></div>
        <div className={styles.stepActions}>
          <button type="button" className={styles.secondary} onClick={()=>onNavigate(currentStep.dest)}>Abrir módulo simulado <ArrowRight size={15}/></button>
          <button type="button" className={styles.primary} onClick={()=>setStage(prev=>(prev+1)%currentJourney.steps.length)}>Siguiente etapa <ArrowRight size={15}/></button>
        </div></div>
    </div>

    <div className={styles.outro}>
      <div><Sparkles size={22}/><strong>En esta demostración el visitante participa, no solo observa.</strong>
        <p>Puede investigar personas, simular una decisión, revisar sus consecuencias meses después, crear acciones de práctica y consultar un informe.</p></div>
      <Button variant="secondary" onClick={()=>onNavigate(perspective==="employee"?"equipo":"reporte")}>Ver la evidencia simulada <ArrowRight size={15}/></Button>
    </div>
    <p className={styles.disclaimer}><ShieldCheck size={15}/> Todas las historias, cifras y personas de esta experiencia son ficticias. La disponibilidad real de funciones depende del plan, permisos, configuración y servicio contratado. Harkat es un sistema interno de Garciloga, no un portal para prospectos ni empleados.</p>
  </section>;
}
