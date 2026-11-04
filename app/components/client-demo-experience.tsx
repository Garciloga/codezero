"use client";

import { useState } from "react";
import {
  ArrowRight, BookOpen, Building2, ChartNoAxesCombined, CheckCircle2,
  CreditCard, GraduationCap, LayoutDashboard, Lightbulb, Moon,
  RotateCcw, ShieldCheck, Sun, UsersRound, Workflow, UserRoundPlus,
} from "lucide-react";
import styles from "./client-demo-experience.module.css";
import ClientDemoEnterprise from "./client-demo-enterprise";

type Plan = "Free" | "Starter" | "Pro";
type Section = "liderazgo" | "inicio" | "planes" | "empresa" | "empleados" | "prisma" | "analiticas";
type Candidate = "Ana López" | "Diego Ríos" | "Lucía Vega";
const candidates: Candidate[] = ["Ana López", "Diego Ríos", "Lucía Vega"];
const plans: Plan[] = ["Free", "Starter", "Pro"];

const pages = [
  { key: "liderazgo", label: "Suite Garciloga 360", Icon: Building2 },
  { key: "inicio", label: "Inicio", Icon: LayoutDashboard },
  { key: "planes", label: "Suscripción", Icon: CreditCard },
  { key: "empresa", label: "Mi empresa", Icon: Building2 },
  { key: "empleados", label: "Empleados", Icon: UsersRound },
  { key: "prisma", label: "Prisma", Icon: Workflow },
  { key: "analiticas", label: "Analytics", Icon: ChartNoAxesCombined },
] as const;

export default function ClientDemoExperience({focus="prisma",guided=false}:{focus?:string;guided?:boolean}) {
  const [section, setSection] = useState<Section>(focus==="individual"?"inicio":"liderazgo");
  const [plan, setPlan] = useState<Plan>("Free");
  const [business, setBusiness] = useState(false);
  const [seats, setSeats] = useState(5);
  const [employees, setEmployees] = useState<Candidate[]>([]);
  const [candidate, setCandidate] = useState<Candidate>("Ana López");
  const [decision, setDecision] = useState<"consultar" | "escalar" | "posponer" | null>(null);
  const [dark, setDark] = useState(false);
  const [notice, setNotice] = useState("");

  function reset() {
    setSection("liderazgo"); setPlan("Free"); setBusiness(false); setSeats(5);
    setEmployees([]); setCandidate("Ana López"); setDecision(null); setNotice("");
  }
  function choosePlan(next:Plan) {
    setPlan(next);
    setNotice("Cambio de plan simulado. No se ha realizado ningún cobro.");
  }
  function startBusiness() {
    setBusiness(true);
    if (plan === "Free") setPlan("Starter");
    setNotice("Empresa activada únicamente en esta simulación. No existe una suscripción real.");
  }
  function addEmployee() {
    if (!business || employees.includes(candidate) || employees.length >= seats - 1) return;
    setEmployees(current => [...current, candidate]);
    setNotice("Invitación ficticia añadida. No se envía ningún correo.");
  }
  const nextCandidate = candidates.find(person => !employees.includes(person));
  const decisionOutcome = decision === "consultar"
    ? "Detectas el origen del incidente, solicitas evidencia y reduces el riesgo de afectar a otros clientes."
    : decision === "escalar"
      ? "Recibes ayuda especializada, pero el cliente espera más tiempo antes de conocer los siguientes pasos."
      : decision === "posponer"
        ? "El problema permanece abierto: aumenta el riesgo de insatisfacción y no obtienes evidencias nuevas."
        : null;

  return <main id="main-content" className={styles.demo + (dark ? " " + styles.dark : "")}>
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <div className={styles.wordmark}><span className={styles.mark}>G</span><span>Garciloga</span></div>
        <span className={styles.demoLabel}>PERFIL FICTICIO · DEMO</span>
        <nav className={styles.nav} aria-label="Módulos de demostración">
          {pages.map(({key,label,Icon}) => <button type="button" key={key}
            className={section === key ? styles.active : ""}
            aria-current={section === key ? "page" : undefined}
            onClick={() => { setSection(key); setNotice(""); }}>
            <Icon size={19} aria-hidden="true"/>{label}
          </button>)}
        </nav>
        <div className={styles.sidebarFoot}><ShieldCheck size={17}/> Sin pagos · sin cuentas reales</div>
      </aside>

      <div className={styles.workspace}>
        <div className={styles.topbar}>
          <span className={styles.eyebrow}>VISTA DE CLIENTE · ENTORNO DEMO</span>
          <div className={styles.topActions}>
            <button type="button" onClick={() => setDark(current => !current)} className={styles.iconButton}
              aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
            <button type="button" onClick={reset} className={styles.iconButton} aria-label="Reiniciar demostración"><RotateCcw size={18}/></button>
            <div className={styles.avatar} aria-label="Usuario de prueba ficticio">VH</div>
          </div>
        </div>
        <div className={styles.mobileNav} aria-label="Módulos de demostración">
          {pages.map(({key,label,Icon}) => <button key={key} type="button" aria-current={section===key?"page":undefined}
            className={section===key?styles.active:""} onClick={()=>{setSection(key);setNotice("");}}><Icon size={17}/>{label}</button>)}
        </div>

        {notice && <div className={styles.notice} role="status"><CheckCircle2 size={17}/>{notice}</div>}

        {section==="liderazgo" && <ClientDemoEnterprise initialFocus={focus} guided={guided}/>}

        {section==="inicio" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>MI GARCILOGA</span>
            <h1>Hola, Valeria <span className={styles.wave}>✳</span></h1>
            <p>Tu espacio de aprendizaje, decisiones y crecimiento profesional.</p></div>
            <span className={styles.planTag}>Plan {plan}{business ? " · Empresa" : ""}</span>
          </div>
          <div className={styles.hero}>
            <div><span className={styles.eyebrow}>TU EXPERIENCIA PROFESIONAL</span><h2>Aprende a decidir. Comprende las consecuencias.</h2>
              <p>Explora situaciones del trabajo real mediante simulaciones y desarrolla habilidades medibles.</p>
              <button className={styles.primary} type="button" onClick={()=>setSection("prisma")}>Explorar Prisma <ArrowRight size={16}/></button>
            </div><div className={styles.heroGlyph}><Workflow size={76}/></div>
          </div>
          <div className={styles.statGrid}>
            <div className={styles.panel}><span>Progreso de aprendizaje</span><strong>38%</strong><div className={styles.progress}><i style={{width:"38%"}}/></div></div>
            <div className={styles.panel}><span>Competencias en desarrollo</span><strong>7</strong><small>Customer Success</small></div>
            <div className={styles.panel}><span>Decisiones simuladas</span><strong>12</strong><small>3 escenarios completados</small></div>
          </div>
          <div className={styles.twoCol}>
            <div className={styles.panel}><div className={styles.panelHead}><GraduationCap size={21}/><h3>Tu siguiente paso</h3></div>
              <p>Continúa tu ruta de Customer Success y descubre nuevas consecuencias en Prisma.</p>
              <button type="button" className={styles.secondary} onClick={()=>setSection("prisma")}>Continuar aprendizaje</button></div>
            <div className={styles.panel}><div className={styles.panelHead}><Lightbulb size={21}/><h3>Haz crecer tu cuenta</h3></div>
              <p>{business?"Gestiona empleados, licencias y el progreso de tu equipo.":"¿Quieres más experiencias o empezar a formar un equipo?"}</p>
              <button type="button" className={styles.secondary} onClick={()=>setSection(business?"empleados":"planes")}>{business?"Administrar equipo":"Conocer opciones"} <ArrowRight size={15}/></button></div>
          </div>
        </>}

        {section==="planes" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>MI SUSCRIPCIÓN</span><h1>Crece a tu ritmo</h1><p>Compara planes y simula una mejora sin realizar cargos.</p></div><span className={styles.planTag}>Actual: {plan}</span></div>
          <div className={styles.planGrid}>
            {plans.map(item=><div className={styles.planCard + (item===plan?" "+styles.selected:"")} key={item}>
              <span className={styles.eyebrow}>{item===plan?"TU PLAN ACTUAL":item==="Pro"?"MÁS EXPERIENCIAS":"PARA EMPEZAR"}</span>
              <h2>{item}</h2><p>{item==="Free"?"Descubre la plataforma con un acceso inicial.":item==="Starter"?"Amplía tus rutas y práctica estructurada.":"Intensifica el aprendizaje y seguimiento de competencias."}</p>
              <button type="button" className={item===plan?styles.disabled:styles.primary} disabled={item===plan} onClick={()=>choosePlan(item)}>{item===plan?"Plan seleccionado":"Simular cambio a "+item}</button>
            </div>)}
          </div>
          <div className={styles.panel}><div className={styles.panelHead}><Building2 size={21}/><h3>¿Y si mañana quieres formar un equipo?</h3></div>
            <p>Tu cuenta individual puede convertirse en el punto de partida de una organización. Revisa cómo se vería el proceso de licencias y empleados.</p>
            <button type="button" className={styles.secondary} onClick={()=>setSection("empresa")}>Ver opción empresarial <ArrowRight size={16}/></button></div>
        </>}

        {section==="empresa" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>NÚCLEO EMPRESARIAL</span><h1>Mi organización</h1><p>Convierte tu cuenta en la administración de tu equipo.</p></div><span className={styles.planTag}>{business?"Organización ficticia activa":"Vista previa"}</span></div>
          <div className={styles.hero}>
            <div><span className={styles.eyebrow}>CRECIMIENTO EMPRESARIAL</span><h2>{business?"Horizonte · Equipo de práctica":"De profesional a líder de equipo"}</h2>
              <p>{business?"Administras licencias, invitaciones y habilidades con permisos definidos.":"Conserva tu perfil, aprendizaje y progreso al simular la incorporación de empleados."}</p>
              {!business&&<button className={styles.primary} type="button" onClick={startBusiness}>Simular conversión a empresa <ArrowRight size={16}/></button>}
            </div><div className={styles.heroGlyph}><Building2 size={76}/></div>
          </div>
          <div className={styles.twoCol}>
            <div className={styles.panel}><h3>Licencias para tu equipo</h3>
              <label htmlFor="demo-seats">Usuarios totales (incluida tu cuenta)</label>
              <div className={styles.seatPicker}><input id="demo-seats" type="range" min={5} max={30} step={1} value={seats} onChange={e=>setSeats(Number(e.target.value))}/><strong>{seats}</strong></div>
              <p>Capacidad inicial: 5 usuarios. El importe se revisaría en Stripe antes de un pago real.</p>
              <button type="button" className={styles.secondary} disabled={!business} onClick={()=>setSection("empleados")}>Administrar empleados</button>
            </div>
            <div className={styles.panel}><h3>Control de la organización</h3>
              <ul className={styles.checklist}><li><CheckCircle2 size={17}/>Roles y jerarquías</li><li><CheckCircle2 size={17}/>Progreso individual y por equipo</li><li><CheckCircle2 size={17}/>Permisos de visibilidad</li><li><CheckCircle2 size={17}/>Licencias con cupo controlado</li></ul>
            </div>
          </div>
        </>}

        {section==="empleados" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>GESTIÓN DE TALENTO</span><h1>Personas y equipos</h1><p>Invita colaboradores ficticios, sin enviar correos.</p></div><span className={styles.planTag}>{business?employees.length+1+" de "+seats+" licencias en uso":"Activa una empresa"}</span></div>
          {!business?<div className={styles.panel}><h3>Primero configura tu empresa</h3><p>Esta sección estará disponible cuando simules la contratación de licencias para tu equipo.</p>
            <button type="button" className={styles.primary} onClick={()=>setSection("empresa")}>Ir a Mi empresa <ArrowRight size={16}/></button></div>:<>
          <div className={styles.panel}><div className={styles.panelHead}><UserRoundPlus size={21}/><h3>Simular invitación</h3></div>
            <div className={styles.inviteRow}><label htmlFor="demo-candidate">Colaborador ficticio</label><select id="demo-candidate" value={candidate} onChange={e=>setCandidate(e.target.value as Candidate)}>{candidates.map(person=><option key={person} value={person}>{person}</option>)}</select>
              <button type="button" className={styles.primary} onClick={addEmployee} disabled={employees.includes(candidate)||employees.length>=seats-1}>Agregar en demo</button></div>
            <small>Sin creación de cuentas, invitaciones reales ni acceso a datos de otras empresas.</small>
          </div>
          <div className={styles.panel}><h3>Miembros de Horizonte</h3>
            <div className={styles.person}><div className={styles.personAvatar}>VH</div><div><strong>Valeria Hernández</strong><small>Responsable · Tú</small></div><span>38%</span></div>
            {employees.map((person,i)=><div className={styles.person} key={person}><div className={styles.personAvatar}>{person.split(" ").map(x=>x[0]).join("")}</div><div><strong>{person}</strong><small>Colaborador · Simulado</small></div><span>{[64,42,75][candidates.indexOf(person)]}%</span></div>)}
            {employees.length===0&&<p>Agrega tu primer colaborador ficticio para visualizar su tarjeta de progreso.</p>}
          </div>
          </>}
        </>}

        {section==="prisma" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>GARCILOGA PRISMA</span><h1>Decisiones y consecuencias</h1><p>Explora un caso simulado de Customer Success.</p></div><span className={styles.planTag}>Caso de práctica</span></div>
          <div className={styles.hero}><div><span className={styles.eyebrow}>ESCENARIO 01 · CLIENTE</span><h2>Un cliente reporta que su equipo no puede acceder.</h2>
            <p>Tu objetivo es resolver el incidente con evidencia y evitar consecuencias innecesarias.</p></div><div className={styles.heroGlyph}><Workflow size={76}/></div></div>
          <div className={styles.panel}><h3>¿Qué decides hacer?</h3><div className={styles.choices}>
            {([["consultar","Verificar alcance y evidencias"],["escalar","Escalar de inmediato"],["posponer","Posponer la revisión"]] as const).map(([value,label])=><button type="button" key={value} className={decision===value?styles.selectedChoice:styles.secondary} onClick={()=>setDecision(value)}>{label}</button>)}
          </div>{decisionOutcome&&<div role="status" className={styles.consequence}><strong>Consecuencia simulada</strong><p>{decisionOutcome}</p></div>}</div>
        </>}

        {section==="analiticas" && <>
          <div className={styles.intro}><div><span className={styles.eyebrow}>INTELIGENCIA DE COMPETENCIAS</span><h1>Analytics</h1><p>Indicadores ficticios para visualizar aprendizaje y desarrollo.</p></div><span className={styles.planTag}>Datos de muestra</span></div>
          <div className={styles.statGrid}><div className={styles.panel}><span>Avance medio</span><strong>58%</strong></div>
            <div className={styles.panel}><span>Competencias evaluadas</span><strong>9</strong></div>
            <div className={styles.panel}><span>Casos completados</span><strong>24</strong></div></div>
          <div className={styles.twoCol}><div className={styles.panel}><h3>Mapa de calor de competencias</h3><div className={styles.heatmap} role="img" aria-label="Mapa de calor ilustrativo con tres filas de competencias y cinco columnas de intensidad">
            {[.24,.46,.72,.86,.67,.4,.56,.89,.52,.29,.78,.61,.42,.95,.73].map((v,i)=><span key={i} style={{opacity:0.22+v*0.78}}/>)}
          </div><p>Ejemplo de niveles de habilidad por práctica, no desempeño laboral real.</p></div>
          <div className={styles.panel}><h3>Competencias en evolución</h3>{[["Comunicación",78],["Resolución de problemas",67],["Toma de decisiones",52],["Análisis de riesgos",39]].map(([skill,val])=><div key={skill} className={styles.skill}><div><span>{skill}</span><strong>{val}%</strong></div><div className={styles.progress}><i style={{width:val+"%"}}/></div></div>)}</div></div>
        </>}

        <footer className={styles.footer}><BookOpen size={16}/><span>Demostración visual con persona y datos ficticios. No crea usuarios ni procesa pagos.</span></footer>
      </div>
    </div>
  </main>;
}
