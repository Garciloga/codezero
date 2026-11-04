"use client";

import { useState } from "react";
import {
  Activity, ArrowRight, BookOpen, Building2, CalendarDays, CheckCircle2,
  ChevronRight, ClipboardList, GitBranch, GraduationCap, Layers,
  Network, RotateCcw, ShieldCheck, Sparkles, Target, UsersRound,
} from "lucide-react";
import styles from "./client-demo-enterprise.module.css";

type Perspective = "leader" | "employee" | "admin";
type Section = "organigrama" | "equipo" | "competencias" | "decisiones" | "evolucion" | "estrategia" | "acciones" | "reporte";
type DemoPerson = { id: string; name: string; team: number; department: string; position: string; isLeader: boolean; seed: number };
type Assignment = { personId: string; skill: string; kind: string };

const competencies = ["Comunicación", "Gestión de clientes", "Análisis", "Resolución", "Negociación", "Liderazgo"];
const groups = [
  { name: "Customer Success A", department: "Customer Success", position: "Customer Success Specialist", names: ["Alejandro Ruiz", "Mariana Vega", "Daniel Ortega", "Sofía Luna", "Paola Navarro", "Bruno Salas", "Nadia Flores", "Ernesto Díaz"] },
  { name: "Customer Success B", department: "Customer Success", position: "Customer Success Specialist", names: ["Elena Vargas", "Julia Moreno", "Carlos Rivera", "Gina Torres", "Luis Campos", "Violeta Prado", "Samuel Ponce", "Ángela Soto"] },
  { name: "Cuentas comerciales", department: "Comercial", position: "Account Manager", names: ["Lucía Romero", "Iván Paredes", "Sara Jiménez", "Andrés Molina", "Teresa Vega", "David Rivas", "Celia Rojas", "Mario Fuentes"] },
  { name: "Soporte especializado", department: "Soporte", position: "Support Specialist", names: ["Pablo Ortega", "Raquel Serrano", "Diego López", "Adriana Cruz", "Noé González", "Isabel Luna", "Hugo Arias", "Diana Reyes"] },
  { name: "Producto y datos", department: "Producto", position: "Product Analyst", names: ["Gabriela Cortés", "Álvaro Pérez", "Marina Solís", "Tomás León", "Silvia Carrillo", "Mateo Gil", "Renata Ruiz", "Jorge Castillo"] },
  { name: "Operaciones", department: "Operaciones", position: "Operations Analyst", names: ["Valeria Hernández", "Fernanda Neri", "Ricardo Mora", "Karla Medina", "Emilio Castro", "Andrea Vidal", "Fabián Lara", "Patricia Rosales"] },
] as const;

const people: DemoPerson[] = groups.flatMap((group, team) =>
  group.names.map((name, index) => ({
    id: "p" + (team * 8 + index + 1),
    name,
    team,
    department: group.department,
    position: index === 0 ? "Team Leader" : group.position,
    isLeader: index === 0,
    seed: team * 8 + index,
  }))
);

const scenarios = [
  {
    title: "Sobrecarga de casos", issue: "Customer Success concentra casos difíciles en una sola persona. El equipo requiere mayor cobertura de resolución y negociación.",
    choices: [
      ["train", "Capacitar y redistribuir", "Se amplía la cobertura de habilidades progresivamente. Hay esfuerzo de formación y acompañamiento.", "+8 pts de cobertura simulada", "Academia + competencias"],
      ["hire", "Solicitar refuerzo", "Aumenta la capacidad operativa estimada, pero se incorporan costos y tiempo de adaptación.", "+2 puestos propuestos", "Talent + Harkat"],
      ["wait", "Mantener la asignación", "No se agrega inversión, pero se mantiene la dependencia de especialistas y la carga pendiente.", "Riesgo operativo sostenido", "Inteligencia empresarial"],
    ],
  },
  {
    title: "Promoción interna", issue: "Mariana busca transicionar de Customer Success a Account Manager. Sus evidencias muestran fortalezas y brechas concretas.",
    choices: [
      ["train", "Crear una ruta de transición", "Se asignan casos, mentoría y capítulos para fortalecer negociación antes de una nueva evaluación.", "+3 hitos de desarrollo", "Radar + Academia"],
      ["hire", "Abrir una búsqueda externa", "Se compara el perfil requerido con expedientes internos de búsqueda; no se crea una bolsa de trabajo.", "Evaluación comparativa", "Talent + Evaluaciones"],
      ["wait", "Postergar la vacante", "Se conserva la estructura actual y se da seguimiento a las competencias todavía no cubiertas.", "Cobertura pendiente", "Plan 90 días"],
    ],
  },
  {
    title: "Cliente estratégico en riesgo", issue: "Un cliente requiere coordinación entre Soporte, Comercial y Customer Success para resolver un incidente crítico.",
    choices: [
      ["train", "Plan interdepartamental", "Se asignan responsables y prácticas conjuntas; el seguimiento registra evidencia de las decisiones.", "+3 áreas coordinadas", "Árbol de decisiones"],
      ["hire", "Escalar a dirección", "Se crea un punto de decisión ejecutivo, conservando los antecedentes para revisar el resultado.", "Escalamiento formal", "Comité de talento"],
      ["wait", "Resolver solo desde el equipo", "El equipo conserva el caso, pero asume mayor concentración de carga y riesgo.", "Mayor dependencia", "Mapa de calor"],
    ],
  },
] as const;

const tour: { section: Section; label: string }[] = [
  { section: "organigrama", label: "Explora la estructura y elige un equipo" },
  { section: "equipo", label: "Abre el expediente de un colaborador" },
  { section: "competencias", label: "Compara habilidades y detecta brechas" },
  { section: "decisiones", label: "Toma una decisión y analiza sus efectos" },
  { section: "evolucion", label: "Viaja por doce meses de progreso" },
  { section: "estrategia", label: "Analiza movilidad, sucesión y capacidad" },
  { section: "acciones", label: "Asigna un plan de formación simulado" },
  { section: "reporte", label: "Presenta una lectura ejecutiva" },
];

function clamp(value: number) { return Math.max(12, Math.min(98, Math.round(value))); }
function skillAt(person: DemoPerson, skill: number, month: number) {
  return clamp(46 + (person.seed * 7 + skill * 13 + person.team * 5) % 37 + (month - 6) * 2);
}
function progressAt(person: DemoPerson, month: number) {
  return clamp(37 + ((person.seed * 11 + 19) % 39) + (month - 6) * 3);
}
function mean(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}
function initials(name: string) { return name.split(" ").slice(0, 2).map(word => word[0]).join(""); }

export default function ClientDemoEnterprise() {
  const [perspective, setPerspective] = useState<Perspective>("leader");
  const [team, setTeam] = useState(0);
  const [section, setSection] = useState<Section>("organigrama");
  const [selectedId, setSelectedId] = useState("p2");
  const [month, setMonth] = useState(11);
  const [scenario, setScenario] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [skill, setSkill] = useState("Negociación");
  const [actionKind, setActionKind] = useState("Ruta de formación");
  const [trainingHours, setTrainingHours] = useState(16);
  const [step, setStep] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const visiblePeople = perspective === "admin" ? people :
    perspective === "employee" ? people.filter(person => person.id === "p2") :
    people.filter(person => person.team === team);
  const current = visiblePeople.find(person => person.id === selectedId) ?? visiblePeople[0];
  const activeTeam = groups[team];
  const skills = competencies.map((name, index) => ({
    name, score: mean(visiblePeople.map(person => skillAt(person, index, month))),
  }));
  const progress = mean(visiblePeople.map(person => progressAt(person, month)));
  const skillMean = mean(skills.map(item => item.score));
  const missing = skills.filter(item => item.score < 75);
  const areas = new Set(visiblePeople.map(person => person.department)).size;
  const allowedSections: Section[] = perspective === "employee"
    ? ["equipo", "competencias", "decisiones", "evolucion"]
    : ["organigrama", "equipo", "competencias", "decisiones", "evolucion", "estrategia", "acciones", "reporte"];
  const tabs = [
    { key: "organigrama" as const, title: "Organigrama", Icon: Network },
    { key: "equipo" as const, title: perspective === "employee" ? "Mi expediente" : "Mi equipo", Icon: UsersRound },
    { key: "competencias" as const, title: "Competencias", Icon: Target },
    { key: "decisiones" as const, title: "Decisiones", Icon: GitBranch },
    { key: "evolucion" as const, title: "Evolución", Icon: Activity },
    { key: "estrategia" as const, title: "Estrategia", Icon: Layers },
    { key: "acciones" as const, title: "Acciones", Icon: ClipboardList },
    { key: "reporte" as const, title: "Reporte", Icon: GraduationCap },
  ].filter(tab => allowedSections.includes(tab.key));

  function setView(value: Perspective) {
    setPerspective(value);
    setSelectedId(value === "employee" ? "p2" : value === "leader" ? "p2" : "p1");
    setSection(value === "employee" ? "equipo" : "organigrama");
    setStep(null); setMessage("");
  }
  function changeTeam(value: number) {
    setTeam(value); setSelectedId(people[value * 8 + 1].id); setMessage("");
  }
  function reset() {
    setPerspective("leader"); setTeam(0); setSection("organigrama");
    setSelectedId("p2"); setMonth(11); setScenario(0); setChoice(null);
    setAssignments([]); setTrainingHours(16); setStep(null); setMessage("Escenario restablecido. Los datos ficticios originales no cambian.");
  }
  function guideNext() {
    const next = step === null ? 0 : (step + 1) % tour.length;
    setPerspective("leader"); setTeam(0); setSection(tour[next].section);
    setSelectedId("p2"); setStep(next); setMessage("");
  }
  function assign() {
    if (perspective === "employee") return;
    if (!current) return;
    setAssignments(existing => [...existing, { personId: current.id, skill, kind: actionKind }]);
    setMessage(actionKind + " simulada para " + current.name + " · " + skill + ". No se modificaron datos ni se notificó a nadie.");
  }
  const selectedChoice = scenarios[scenario].choices.find(item => item[0] === choice);
  const monthlySeries = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    progress: mean(visiblePeople.map(person => progressAt(person, index))),
    skill: mean(visiblePeople.map(person => mean(competencies.map((_, competency) => skillAt(person, competency, index))))),
  }));

  return <section className={styles.root} aria-label="Empresa de demostración PRISMA">
    <div className={styles.masthead}>
      <div><span className={styles.kicker}><Building2 size={15}/> PRISMA TECHNOLOGIES · GEMELO EMPRESARIAL FICTICIO</span>
        <h1>Centro de inteligencia y desarrollo</h1>
        <p>Explora 48 personas ficticias, seis equipos y doce meses de evidencia simulada. Todas las vistas comparten el mismo escenario.</p>
      </div>
      <button type="button" className={styles.outline} onClick={reset}><RotateCcw size={16}/> Reiniciar experiencia</button>
    </div>

    <div className={styles.accessNote}><ShieldCheck size={18}/>
      <span>Solo demostración visual. Cambiar de perspectiva no concede permisos reales. Sin escritura, mensajes, cobros ni acceso a datos de clientes.</span>
    </div>

    <div className={styles.toolbar}>
      <div className={styles.field}><label htmlFor="enterprise-perspective">Explorar como</label>
        <select id="enterprise-perspective" value={perspective} onChange={event => setView(event.target.value as Perspective)}>
          <option value="leader">Team Leader</option><option value="employee">Colaborador</option><option value="admin">Administrador empresarial</option>
        </select></div>
      {perspective === "leader" && <div className={styles.field}><label htmlFor="enterprise-team">Equipo a dirigir</label>
        <select id="enterprise-team" value={team} onChange={event => changeTeam(Number(event.target.value))}>
          {groups.map((group, index) => <option key={group.name} value={index}>{group.name}</option>)}
        </select></div>}
      <div className={styles.field}><label htmlFor="enterprise-month">Histórico simulado · mes {month + 1}</label>
        <input id="enterprise-month" aria-label="Mes de evolución" type="range" min={0} max={11} value={month} onChange={event => setMonth(Number(event.target.value))}/></div>
      <button className={styles.guideButton} type="button" onClick={guideNext}><Sparkles size={16}/>{step === null ? "Iniciar recorrido" : "Siguiente parada"}</button>
    </div>
    {step !== null && <div className={styles.tour} role="status"><strong>Paso {step + 1} / {tour.length}</strong><span>{tour[step].label}</span><button type="button" onClick={() => setStep(null)}>Salir del recorrido</button></div>}

    <div className={styles.statGrid}>
      <div className={styles.stat}><span>Personas visibles</span><strong>{visiblePeople.length}</strong><small>{areas} área{areas === 1 ? "" : "s"} · alcance simulado</small></div>
      <div className={styles.stat}><span>Progreso formativo medio</span><strong>{progress}%</strong><small>Mes {month + 1} de 12</small></div>
      <div className={styles.stat}><span>Competencias promedio</span><strong>{skillMean}%</strong><small>Escala orientativa, no laboral</small></div>
      <div className={styles.stat}><span>Brechas frente a 75%</span><strong>{missing.length}</strong><small>Áreas de práctica prioritarias</small></div>
    </div>

    <nav className={styles.tabs} aria-label="Áreas de la demostración empresarial">
      {tabs.map(({ key, title, Icon }) => <button type="button" key={key} aria-current={section === key ? "page" : undefined}
        className={section === key ? styles.active : ""} onClick={() => { setSection(key); setMessage(""); }}>
        <Icon size={17}/>{title}</button>)}
    </nav>

    {message && <div className={styles.feedback} role="status"><CheckCircle2 size={17}/>{message}</div>}

    {section === "organigrama" && perspective !== "employee" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Organigrama navegable</h2><p>Selecciona un Team Leader para explorar sus reportes directos y responsabilidades.</p></div><span className={styles.tag}>5 departamentos · 6 equipos</span></div>
      <div className={styles.orgRoot}><div className={styles.ceo}><span>Dirección general</span><strong>Beatriz Mendoza</strong><small>Perfil ejecutivo sintético</small></div><div className={styles.orgStem}/></div>
      <div className={styles.orgGrid}>
        {groups.map((group, index) => {
          const lead = people[index * 8];
          const teamAverage = mean(people.filter(person => person.team === index).map(person => progressAt(person, month)));
          return <button key={group.name} type="button" className={styles.orgCard + (team === index ? " " + styles.orgActive : "")}
            onClick={() => { changeTeam(index); setPerspective("leader"); setSection("equipo"); }}>
            <span className={styles.groupType}>{group.department}</span><strong>{lead.name}</strong>
            <span>{group.name} · 8 personas</span><div className={styles.progress}><i style={{width: String(teamAverage) + "%"}}/></div>
            <small>{teamAverage}% avance del equipo <ChevronRight size={15}/></small>
          </button>;
        })}
      </div>
      <div className={styles.card}><h3>Cómo se conectan las áreas</h3>
        <p>Dirección general → departamentos → Team Leaders → colaboradores → expedientes → competencias → decisiones y evidencias. Cada tarjeta permite profundizar hasta el historial de una persona.</p>
        <div className={styles.pillRow}>{["Customer Success", "Comercial", "Soporte", "Producto", "Operaciones"].map(area => <span key={area} className={styles.pill}>{area}</span>)}</div>
      </div>
    </div>}

    {section === "equipo" && current && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>{perspective === "employee" ? "Mi desarrollo profesional" : perspective === "admin" ? "Directorio empresarial" : "Personas de " + activeTeam.name}</h2>
        <p>Selecciona una persona para abrir su expediente conectado al período, competencias y decisiones.</p></div></div>
      <div className={styles.peopleLayout}>
        {perspective !== "employee" && <div className={styles.directory} aria-label="Colaboradores del escenario">
          {visiblePeople.map(person => <button type="button" key={person.id} onClick={() => setSelectedId(person.id)}
            className={styles.personButton + (current.id === person.id ? " " + styles.personSelected : "")}>
            <span className={styles.initials}>{initials(person.name)}</span><span><strong>{person.name}</strong><small>{person.position} · {person.department}</small></span>
            <b>{progressAt(person, month)}%</b></button>)}
        </div>}
        <article className={styles.profile}>
          <div className={styles.profileTop}><span className={styles.bigAvatar}>{initials(current.name)}</span>
            <div><span className={styles.kicker}>EXPEDIENTE SINTÉTICO</span><h3>{current.name}</h3>
              <p>{current.position} · {current.department}</p></div></div>
          <div className={styles.profileKpis}>
            <div><strong>{progressAt(current, month)}%</strong><span>Avance académico</span></div>
            <div><strong>{mean(competencies.map((_, index) => skillAt(current, index, month)))}%</strong><span>Competencias</span></div>
            <div><strong>{1 + current.seed % 4}</strong><span>Certificaciones ficticias</span></div>
          </div>
          <h4>Competencias por posición · mes {month + 1}</h4>
          {competencies.map((name, index) => <div className={styles.skillRow} key={name}>
            <div><span>{name}</span><strong>{skillAt(current, index, month)}% / 85%</strong></div>
            <div className={styles.progress}><i style={{width:String(skillAt(current,index,month))+"%"}}/></div>
          </div>)}
          <div className={styles.profileActions}>
            <button type="button" className={styles.outline} onClick={() => setSection("decisiones")}><GitBranch size={15}/> Ver árbol de decisiones</button>
            <button type="button" className={styles.outline} onClick={() => setSection("evolucion")}><Activity size={15}/> Ver evolución</button>
            {perspective !== "employee" && <button type="button" className={styles.primary} onClick={() => setSection("acciones")}><BookOpen size={15}/> Plan de desarrollo</button>}
          </div>
          <p className={styles.footnote}>Los porcentajes son ficticios, no predicen rendimiento ni implican una valoración laboral. El perfil real solo se muestra bajo sus permisos correspondientes.</p>
        </article>
      </div>
    </div>}

    {section === "competencias" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Inteligencia de competencias</h2><p>Mapa de calor conectado al equipo y al mes seleccionados. Los valores representan práctica ficticia.</p></div></div>
      <div className={styles.split}>
        <div className={styles.card}><h3>Mapa de calor por persona</h3>
          <div className={styles.heatScroll}><table className={styles.heatTable}>
            <thead><tr><th scope="col">Colaborador</th>{competencies.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead>
            <tbody>{visiblePeople.map(person => <tr key={person.id}><th scope="row"><button type="button" onClick={() => { setSelectedId(person.id); setSection("equipo"); }}>{person.name}</button></th>
              {competencies.map((name, index) => { const value = skillAt(person,index,month); return <td key={name}>
                <span className={styles.heatCell} style={{backgroundColor: value >= 80 ? "#217e65" : value >= 65 ? "#b28231" : "#a64d36"}} aria-label={name + ": " + value + " por ciento"}>{value}</span>
              </td>; })}</tr>)}</tbody>
          </table></div>
          <p className={styles.footnote}>Verde ≥80, ámbar 65–79, terracota menor de 65. Son intensidades de muestra, no clasificaciones de personas.</p>
        </div>
        <div className={styles.card}><h3>Cobertura y brechas</h3>
          {skills.map(item => <div className={styles.skillRow} key={item.name}><div><span>{item.name}</span><strong>{item.score}%</strong></div>
            <div className={styles.progress}><i style={{width:String(item.score)+"%"}}/></div></div>)}
          <div className={styles.summary}><strong>{missing.length} competencias prioritarias</strong><p>La cobertura baja indica dónde convendría investigar evidencias y preparar prácticas, no una decisión automática sobre personal.</p></div>
          {perspective !== "employee" && <button type="button" className={styles.primary} onClick={() => setSection("acciones")}>Preparar acciones <ArrowRight size={16}/></button>}
        </div>
      </div>
    </div>}

    {section === "decisiones" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Laboratorio de decisiones y consecuencias</h2><p>Las rutas ramificadas afectan el escenario hipotético; nunca se ejecutan operaciones empresariales.</p></div></div>
      <div className={styles.split}>
        <div className={styles.card}><label className={styles.fieldLabel} htmlFor="enterprise-scenario">Escenario de negocio</label>
          <select id="enterprise-scenario" value={scenario} onChange={event=>{setScenario(Number(event.target.value));setChoice(null);}}>{scenarios.map((item,index)=><option key={item.title} value={index}>{item.title}</option>)}</select>
          <h3>{scenarios[scenario].title}</h3><p>{scenarios[scenario].issue}</p>
          <div className={styles.choiceList}>{scenarios[scenario].choices.map(item => <button key={item[0]} type="button" className={choice === item[0] ? styles.choiceActive : styles.choice}
            onClick={()=>setChoice(item[0])}>{item[1]}<ChevronRight size={17}/></button>)}</div>
        </div>
        <div className={styles.card}><h3>Árbol causal del escenario</h3>
          <div className={styles.treeRoot}>Situación inicial</div><div className={styles.treeLine}/>
          <div className={styles.treeBranches}>{scenarios[scenario].choices.map(item=><div key={item[0]} className={styles.treeBranch + (choice===item[0]?" "+styles.branchActive:"")}>
            <strong>{item[1]}</strong><small>{item[4]}</small></div>)}</div>
          {selectedChoice ? <div className={styles.outcome} role="status"><span className={styles.kicker}>CONSECUENCIA HIPOTÉTICA</span><h4>{selectedChoice[3]}</h4>
            <p>{selectedChoice[2]}</p><span className={styles.pill}>{selectedChoice[4]}</span>
            <p className={styles.footnote}>La acción únicamente modifica esta vista. Regresa y elige otra alternativa para comparar.</p></div>
            : <p className={styles.footnote}>Selecciona una alternativa para recorrer una rama y conocer su efecto probable dentro de esta historia ficticia.</p>}
        </div>
      </div>
    </div>}

    {section === "evolucion" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Doce meses de evolución</h2><p>Mueve el control superior para observar cómo cambian métricas, expedientes y mapas de calor de forma consistente.</p></div><span className={styles.tag}>Mes {month + 1} / 12</span></div>
      <div className={styles.card}><h3>Historia de formación y habilidades</h3>
        <div className={styles.monthChart} aria-label="Gráfico de doce meses con progreso y competencias simuladas" role="img">
          {monthlySeries.map(item => <button key={item.month} type="button" aria-label={"Ir al mes "+item.month} aria-current={month+1===item.month?"true":undefined}
            onClick={()=>setMonth(item.month-1)} className={styles.monthColumn}>
            <div className={styles.monthBars}><span style={{height:String(item.progress)+"%"}} title={"Formación "+item.progress+"%"}/><i style={{height:String(item.skill)+"%"}} title={"Competencias "+item.skill+"%"}/></div>
            <small>M{item.month}</small></button>)}
        </div>
        <div className={styles.legend}><span><b className={styles.legendProgress}/> Formación</span><span><b className={styles.legendSkill}/> Competencias</span></div>
      </div>
      <div className={styles.split}><div className={styles.card}><h3>Foto del período</h3><p>Mes {month+1}: promedio de formación {progress}% y competencias {skillMean}%. El organigrama mantiene 48 perfiles ficticios y seis líderes.</p>
        <button className={styles.outline} type="button" onClick={()=>setSection("competencias")}>Abrir mapa de calor <ArrowRight size={15}/></button></div>
        <div className={styles.card}><h3>Trayectoria y evidencia</h3><p>Los datos cambian a lo largo del tiempo para demostrar seguimiento longitudinal, sin afirmar causalidad real ni resultados comerciales comprobados.</p>
          <button className={styles.outline} type="button" onClick={()=>setSection("equipo")}>Examinar expediente <ArrowRight size={15}/></button></div></div>
    </div>}

    {section === "estrategia" && perspective !== "employee" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Estrategia y comité de talento</h2>
        <p>Explora cobertura de habilidades, sucesión, movilidad interna y necesidades de desarrollo. Todo es ficticio y sujeto a juicio humano.</p></div></div>
      <div className={styles.split}>
        <div className={styles.card}><h3>Matriz 3 × 3 de aprendizaje</h3>
          <p>Ejes: progreso formativo horizontal y práctica de competencias vertical. No mide desempeño ni potencial laboral.</p>
          <div className={styles.matrixGrid} aria-label="Matriz orientativa de formación y competencias">
            {[2,1,0].flatMap(row => [0,1,2].map(col => {
              const count = visiblePeople.filter(person => {
                const x = progressAt(person, month) < 60 ? 0 : progressAt(person, month) < 80 ? 1 : 2;
                const yScore = mean(competencies.map((_,skillIndex)=>skillAt(person,skillIndex,month)));
                const y = yScore < 60 ? 0 : yScore < 80 ? 1 : 2;
                return x === col && y === row;
              }).length;
              return <div key={String(row)+"-"+String(col)} className={styles.matrixCell}>
                <strong>{count}</strong><small>{["Baja","Media","Alta"][row]} práctica · {["Inicial","Medio","Avanzado"][col]} avance</small>
              </div>;
            }))}
          </div>
          <p className={styles.footnote}>No se generan recomendaciones automáticas de promoción o despido con esta matriz.</p>
        </div>
        <div className={styles.card}><h3>Movilidad y sucesión interna</h3>
          <p>Perfiles ficticios que el comité podría revisar con evidencia y entrevistas para una futura transición de posición.</p>
          <ul className={styles.strategyList}>{[...visiblePeople].filter(person=>!person.isLeader)
            .sort((a,b)=>mean(competencies.map((_,i)=>skillAt(b,i,month)))-mean(competencies.map((_,i)=>skillAt(a,i,month))))
            .slice(0,3).map(person=><li key={person.id}>
            <span className={styles.initials}>{initials(person.name)}</span><span><strong>{person.name}</strong><small>{person.position} · {mean(competencies.map((_,i)=>skillAt(person,i,month)))}% práctica ficticia</small></span>
            <button type="button" aria-label={"Examinar "+person.name} onClick={()=>{setSelectedId(person.id);setSection("equipo");}}><ChevronRight size={16}/></button>
          </li>)}</ul>
          <p className={styles.footnote}>La lista es una muestra ordenada por ejercicios sintéticos; no equivale a idoneidad, recomendación laboral ni decisión de selección.</p>
        </div>
      </div>
      <div className={styles.split}>
        <div className={styles.card}><h3>Simular inversión en formación</h3>
          <p>Escenario aritmético de 450 MXN por hora de formación. Es un supuesto didáctico, no precio de Garciloga ni predicción de retorno.</p>
          <label className={styles.fieldLabel} htmlFor="enterprise-investment">Horas de formación: {trainingHours}</label>
          <input id="enterprise-investment" aria-label="Horas de formación hipotéticas" className={styles.wideRange} type="range" min={8} max={40} step={4}
            value={trainingHours} onChange={event=>setTrainingHours(Number(event.target.value))}/>
          <div className={styles.reportGrid}><div><strong>{(trainingHours*450).toLocaleString("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:0})}</strong><span>Presupuesto supuesto</span></div>
            <div><strong>{trainingHours}</strong><span>Horas planificadas</span></div></div>
          <p className={styles.footnote}>Los avances futuros solo podrían evaluarse con evidencias posteriores, no extrapolando este presupuesto.</p>
        </div>
        <div className={styles.card}><h3>Nara · recomendaciones ilustrativas</h3>
          <ul className={styles.adviceList}>
            <li><Sparkles size={15}/><span>{missing.length ? "Investigar "+missing[0].name.toLowerCase()+" y revisar evidencias antes de crear una ruta." : "Conservar el seguimiento mensual de competencias."}</span></li>
            <li><Target size={15}/><span>Preparar planes de cobertura para funciones que dependan de pocos colaboradores.</span></li>
            <li><UsersRound size={15}/><span>Revisar capacidad y acompañamiento en reuniones 1:1 con los seis líderes.</span></li>
          </ul>
          <p className={styles.footnote}>Sugerencias deterministas de la demo; no es una conversación con Nara ni una evaluación automatizada de personas.</p>
          <button type="button" className={styles.primary} onClick={()=>setSection("acciones")}>Convertir en plan simulado <ArrowRight size={16}/></button>
        </div>
      </div>
    </div>}

    {section === "acciones" && perspective !== "employee" && current && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Centro de acciones del Team Leader</h2><p>Asigna actividades, documenta reuniones 1:1 y prepara planes sin enviar correos ni modificar producción.</p></div></div>
      <div className={styles.split}><div className={styles.card}>
        <h3>Nueva acción simulada</h3><label className={styles.fieldLabel} htmlFor="enterprise-person">Colaborador</label>
        <select id="enterprise-person" value={current.id} onChange={event=>setSelectedId(event.target.value)}>{visiblePeople.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select>
        <label className={styles.fieldLabel} htmlFor="enterprise-action">Tipo</label>
        <select id="enterprise-action" value={actionKind} onChange={event=>setActionKind(event.target.value)}>
          <option>Ruta de formación</option><option>Reunión 1:1</option><option>Evaluación práctica</option><option>Mentoría</option>
        </select>
        <label className={styles.fieldLabel} htmlFor="enterprise-skill">Competencia objetivo</label>
        <select id="enterprise-skill" value={skill} onChange={event=>setSkill(event.target.value)}>{competencies.map(name=><option key={name}>{name}</option>)}</select>
        <button type="button" className={styles.primary} onClick={assign}><CheckCircle2 size={16}/> Registrar solo en esta demo</button>
      </div><div className={styles.card}><h3>Bitácora temporal</h3>
        {assignments.length===0?<p>Sin acciones registradas. Prueba una asignación para observar cómo se documentaría el seguimiento.</p>:
          <ul className={styles.actionList}>{assignments.map((item,index)=><li key={index}><CalendarDays size={16}/><span><strong>{item.kind}</strong><small>{people.find(person=>person.id===item.personId)?.name} · {item.skill}</small></span></li>)}</ul>}
        <p className={styles.footnote}>Las acciones se almacenan únicamente en la memoria de este navegador y desaparecen al reiniciar o cerrar la demo.</p>
      </div></div>
    </div>}

    {section === "reporte" && perspective !== "employee" && <div className={styles.stack}>
      <div className={styles.heading}><div><h2>Informe ejecutivo del escenario</h2><p>Resumen explicable de métricas y opciones de seguimiento; nunca se presenta como evidencia de desempeño real.</p></div></div>
      <div className={styles.card}><div className={styles.reportTitle}><div><span className={styles.kicker}>PRISMA · INFORME ILUSTRATIVO</span>
        <h3>{perspective === "admin" ? "Organización completa" : activeTeam.name}</h3><p>Período simulado: mes {month+1} · Personas: {visiblePeople.length}</p></div><Layers size={31}/></div>
        <div className={styles.reportGrid}><div><strong>{progress}%</strong><span>Formación</span></div><div><strong>{skillMean}%</strong><span>Competencias</span></div>
          <div><strong>{missing.length}</strong><span>Brechas prioritarias</span></div><div><strong>{assignments.length}</strong><span>Acciones simuladas</span></div></div>
        <h4>Lectura sugerida</h4>
        <p>{missing.length>0 ? "Se recomienda revisar evidencia de "+missing.map(item=>item.name.toLowerCase()).join(", ")+" antes de decidir una ruta de desarrollo." : "El escenario muestra cobertura suficiente en todas las competencias ilustrativas; conviene mantener seguimiento de evidencia."}</p>
        <p>{choice ? "Escenario de decisión explorado: "+scenarios[scenario].title+". Resultado ilustrativo: "+(selectedChoice?.[3]??"sin selección")+".": "Todavía no se ha explorado una rama del laboratorio de decisiones."}</p>
        <div className={styles.reportActions}><button type="button" className={styles.outline} onClick={()=>setSection("decisiones")}>Explorar consecuencias</button>
          <button type="button" className={styles.primary} onClick={()=>setSection("acciones")}>Preparar seguimiento <ArrowRight size={16}/></button></div>
      </div>
    </div>}
    <p className={styles.disclaimer}>Garciloga · Empresa de demostración. Los nombres, puestos, progresos, decisiones, recomendaciones y efectos mostrados son sintéticos. Una experiencia visual no habilita permisos de una organización real.</p>
  </section>;
}
