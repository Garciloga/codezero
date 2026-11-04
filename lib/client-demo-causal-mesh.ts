/**
 * Synthetic private-demo graph. It illustrates possible cross-module relationships, not
 * actual learner decisions, employee capability, organizational outcomes or causality.
 * 12 temporal chapters x 7 domains, with immediate and delayed cross-links.
 */
export const DEMO_CAUSAL_PHASES = [
  "Diagnóstico", "Priorización", "Aprendizaje", "Incidente", "Intervención",
  "Evidencia", "Ajuste", "Coordinación", "Negociación", "Escalamiento",
  "Preparación", "Evaluación",
] as const;

const DEMO_CAUSAL_CHAPTER_EVENTS = [
  "Los primeros reportes revelan datos incompletos y expectativas diferentes entre equipos",
  "Dirección debe ordenar prioridades mientras los compromisos anteriores siguen abiertos",
  "La formación inicial descubre brechas de habilidades que requieren práctica supervisada",
  "Una incidencia inesperada obliga a recuperar antecedentes y comunicar decisiones",
  "El equipo ejecuta la intervención acordada, pero depende de las rutas elegidas",
  "Las evidencias académicas y de práctica muestran avances parciales, no resultados garantizados",
  "Nuevos hallazgos exigen corregir supuestos y renegociar el plan de trabajo",
  "Se suman otros departamentos y cambian los tiempos, costos y responsables",
  "Un cliente solicita compromisos que ponen a prueba negociación y capacidad",
  "El asunto llega al comité: decisiones previas activan consecuencias diferidas",
  "Se prepara una ruta de movilidad, mentoría o refuerzo según las brechas observadas",
  "La revisión final compara evidencia, decisiones y resultados ficticios a lo largo del año",
] as const;

export const DEMO_CAUSAL_DOMAINS = [
  { name: "Clientes", competency: "Gestión de clientes", module: "Prisma · casos prácticos", color: "#38c2a2", action: "Comprender necesidades y antecedentes" },
  { name: "Operación", competency: "Resolución de problemas", module: "Orbit Analytics · operaciones", color: "#66c7dc", action: "Revisar carga, tiempos y riesgos" },
  { name: "Equipo", competency: "Comunicación", module: "Growth Suite · 1:1 y mentoría", color: "#83b6ee", action: "Alinear responsables y expectativas" },
  { name: "Datos", competency: "Análisis", module: "Skills Intelligence · evidencias", color: "#b0a6f4", action: "Contrastar señales con evidencia" },
  { name: "Comercial", competency: "Negociación", module: "Garciloga Talent · criterios", color: "#edc17c", action: "Negociar prioridades y compromisos" },
  { name: "Talento", competency: "Liderazgo", module: "Academia · rutas por puesto", color: "#efad9c", action: "Crear capacidades y distribuir conocimiento" },
  { name: "Dirección", competency: "Toma de decisiones", module: "BI · reportes ejecutivos", color: "#92d48c", action: "Comparar alternativas y documentar decisiones" },
] as const;

export type DemoCausalChoice = "investigar" | "coordinar" | "escalar";
export type DemoCausalNode = {
  id: string; phase: number; lane: number; title: string; context: string;
  competency: string; module: string; domain: string;
};
export type DemoCausalEdge = {
  id: string; from: string; to: string; kind: "inmediata" | "diferida";
  choice?: DemoCausalChoice; lag: number;
};
export type DemoCausalStep = { phase: number; lane: number; choice: DemoCausalChoice };

export const DEMO_CAUSAL_CHOICES: { id: DemoCausalChoice; label: string; explanation: string; trust: number; capacity: number; risk: number; skill: number; offset: number }[] = [
  { id: "investigar", label: "Investigar con evidencia", explanation: "Documentas señales, revisas causas y fortaleces el criterio antes de actuar.", trust: 5, capacity: -1, risk: -3, skill: 4, offset: 0 },
  { id: "coordinar", label: "Coordinar una intervención", explanation: "Unes áreas, acuerdas responsables y ejecutas una práctica con seguimiento.", trust: 3, capacity: 4, risk: -1, skill: 3, offset: 1 },
  { id: "escalar", label: "Escalar y asumir un compromiso", explanation: "Pides intervención ejecutiva y ganas capacidad, pero aumentas el costo o riesgo de dependencias.", trust: -1, capacity: 5, risk: 3, skill: 2, offset: 2 },
];

export const DEMO_CAUSAL_NODES: DemoCausalNode[] = DEMO_CAUSAL_PHASES.flatMap((title, phase) =>
  DEMO_CAUSAL_DOMAINS.map((domain, lane) => ({
    id: "fase-" + (phase + 1) + "-area-" + (lane + 1),
    phase, lane, domain: domain.name, competency: domain.competency, module: domain.module,
    title: title + " · " + domain.name,
    context: "Mes " + (phase + 1) + ": " + DEMO_CAUSAL_CHAPTER_EVENTS[phase] +
      ". En " + domain.name.toLowerCase() + " se debe " + domain.action.toLowerCase() +
      "; esa decisión puede cambiar prioridades, evidencias y compromisos de otros departamentos en meses posteriores.",
  }))
);

export const DEMO_CAUSAL_EDGES: DemoCausalEdge[] = DEMO_CAUSAL_NODES.flatMap(node => {
  const immediate = node.phase < DEMO_CAUSAL_PHASES.length - 1
    ? DEMO_CAUSAL_CHOICES.map(choice => ({
        id: node.id + "->" + node.phase + "-" + choice.id,
        from: node.id,
        to: "fase-" + (node.phase + 2) + "-area-" + ((node.lane + choice.offset) % DEMO_CAUSAL_DOMAINS.length + 1),
        kind: "inmediata" as const,
        choice: choice.id,
        lag: 1,
      }))
    : [];
  const delayed = node.phase < DEMO_CAUSAL_PHASES.length - 3
    ? [2, 4].map(shift => ({
        id: node.id + "->diferida-" + shift,
        from: node.id,
        to: "fase-" + (node.phase + 4) + "-area-" + ((node.lane + shift) % DEMO_CAUSAL_DOMAINS.length + 1),
        kind: "diferida" as const,
        lag: 3,
      }))
    : [];
  return [...immediate, ...delayed];
});

export function demoNextLane(lane: number, choice: DemoCausalChoice): number {
  const strategy = DEMO_CAUSAL_CHOICES.find(item => item.id === choice);
  if (!strategy || !Number.isInteger(lane) || lane < 0 || lane >= DEMO_CAUSAL_DOMAINS.length)
    throw new Error("DEMO_CAUSAL_INVALID_CHOICE");
  return (lane + strategy.offset) % DEMO_CAUSAL_DOMAINS.length;
}

export function demoRouteNodes(startLane: number, history: readonly DemoCausalStep[]): string[] {
  if (!Number.isInteger(startLane) || startLane < 0 || startLane >= DEMO_CAUSAL_DOMAINS.length) throw new Error("DEMO_CAUSAL_INVALID_LANE");
  let lane = startLane;
  const result = ["fase-1-area-" + (lane + 1)];
  for (let phase = 0; phase < history.length; phase++) {
    const step = history[phase];
    if (step.phase !== phase || step.lane !== lane || phase >= DEMO_CAUSAL_PHASES.length)
      throw new Error("DEMO_CAUSAL_INVALID_HISTORY");
    lane = demoNextLane(lane, step.choice);
    if (phase + 1 < DEMO_CAUSAL_PHASES.length)
      result.push("fase-" + (phase + 2) + "-area-" + (lane + 1));
  }
  return result;
}

const bounded = (value: number) => Math.max(0, Math.min(100, value));
export function demoCausalSignals(history: readonly DemoCausalStep[]) {
  return history.reduce((total, step, index) => {
    const option = DEMO_CAUSAL_CHOICES.find(choice => choice.id === step.choice);
    if (!option) throw new Error("DEMO_CAUSAL_INVALID_CHOICE");
    // The time-3 delayed effect makes choices in early chapters matter later.
    const deferred = index >= 3 ? DEMO_CAUSAL_CHOICES.find(choice => choice.id === history[index - 3].choice) : undefined;
    return {
      confianza: bounded(total.confianza + option.trust + (deferred?.trust ?? 0) / 2),
      capacidad: bounded(total.capacidad + option.capacity + (deferred?.capacity ?? 0) / 2),
      riesgo: bounded(total.riesgo + option.risk + (deferred?.risk ?? 0) / 2),
      practica: bounded(total.practica + option.skill),
    };
  }, { confianza: 54, capacidad: 52, riesgo: 38, practica: 30 });
}
