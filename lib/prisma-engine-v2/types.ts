/**
 * Prisma · motor v2 — contrato de datos.
 *
 * Un escenario es SOLO datos: escenario → nodos → opciones → efectos. El motor
 * (engine.ts) es puro y determinista dada una semilla. Nada aquí persiste ni
 * llama servicios externos; los resultados son de práctica (clase `simulation`).
 *
 * Convive con el motor v1 (lib/detroid/engine.ts), que sigue intacto para
 * intentos guardados, temporadas y conversaciones.
 */
import type {CompetencyKey} from '../competency-matrix.ts';

export type Locale = 'es'|'en';
/** El español es obligatorio; el inglés es opcional y cae a español. */
export type Text = Readonly<{es: string; en?: string}>;

export const INDICATORS = ['confianza','capacidad','riesgo','tiempo','relacionInterna','margen','reputacion'] as const;
export type IndicatorKey = typeof INDICATORS[number];
export type Indicators = Record<IndicatorKey, number>;
export type Delta = Readonly<Partial<Record<IndicatorKey, number>>>;
/** `riesgo` es el único indicador donde subir es malo. */
export const LOWER_IS_BETTER: ReadonlySet<IndicatorKey> = new Set(['riesgo']);

export const WORLD_VARS = ['humorCliente','presupuesto','competidor','interlocutor'] as const;
export type WorldVar = typeof WORLD_VARS[number];
export type WorldState = Record<WorldVar, string>;
export type WorldDefinition = Readonly<Record<WorldVar, readonly Readonly<{id: string; weight: number; label: Text}>[]>>;

export type Condition = Readonly<{
  /** Umbrales de indicadores (inclusivos). */
  min?: Delta;
  max?: Delta;
  flags?: readonly string[];
  notFlags?: readonly string[];
  /** Ids de opciones elegidas antes en esta simulación. */
  chose?: readonly string[];
  world?: Readonly<Partial<WorldState>>;
  archetype?: readonly ArchetypeKey[];
  /** Claves de industria (catalog.ts). */
  industry?: readonly string[];
  all?: readonly Condition[];
  any?: readonly Condition[];
}>;

export type Deferred = Readonly<{
  /** Se dispara N decisiones después de tomar la opción… */
  afterSteps?: number;
  /** …o al llegar a este nodo (lo que ocurra primero). */
  atNode?: string;
  effects: Delta;
  text: Text;
  /** Se evalúa al dispararse: si no se cumple, el efecto se desactiva. */
  when?: Condition;
}>;

export type Variant = Readonly<{when: Condition; effects: Delta; note?: Text}>;

export type Option = Readonly<{
  id: string;
  label: Text;
  next: string;
  /** La primera regla que se cumple reemplaza `next` (grafo, no árbol). */
  nextWhen?: readonly Readonly<{when: Condition; next: string}>[];
  effects: Delta;
  /** Efectos adicionales según el estado del mundo, el arquetipo o banderas. */
  variants?: readonly Variant[];
  deferred?: readonly Deferred[];
  requires?: Condition;
  setFlags?: readonly string[];
  clearFlags?: readonly string[];
  competencies: readonly CompetencyKey[];
  /** Opción por omisión cuando vence el tiempo («no decidir»). */
  inaction?: boolean;
  feedback?: Text;
}>;

export type NodeKind = 'decision'|'dilemma'|'final';

export type ScenarioNode = Readonly<{
  id: string;
  kind: NodeKind;
  title: Text;
  body: Text;
  /** Texto alterno según arquetipo de cliente. */
  bodyByArchetype?: Readonly<Partial<Record<ArchetypeKey, Text>>>;
  /** Segundos base para decidir; la dificultad lo escala. */
  timeLimit?: number;
  options: readonly Option[];
  /** Solo en nodos `final`: la primera regla que se cumple define el cierre. */
  closes?: readonly Readonly<{when?: Condition; close: string}>[];
}>;

export type CloseOutcome = 'renovacion'|'upsell'|'churn'|'referencia'|'escalamiento'|'renovacionParcial'|'pausa'|'expansion';

export type Close = Readonly<{
  id: string;
  outcome: CloseOutcome;
  title: Text;
  summary: Text;
  epilogue3m: Text;
  epilogue1y: Text;
}>;

export type MidEvent = Readonly<{
  id: string;
  title: Text;
  body: Text;
  /** 0–1, sorteada con la semilla tras cada decisión. */
  probability: number;
  when?: Condition;
  effects: Delta;
  setFlags?: readonly string[];
  setWorld?: Readonly<Partial<WorldState>>;
  kind: 'escalamiento'|'cambioInterlocutor'|'fallaSistema'|'otro';
}>;

export type Scenario = Readonly<{
  id: string;
  version: number;
  title: Text;
  brief: Text;
  /** Puesto del que se practican competencias (para el debrief). */
  position: string;
  start: string;
  initial: Indicators;
  world: WorldDefinition;
  /** Costo de «Investigar» una variable oculta. */
  investigateCost: Delta;
  nodes: readonly ScenarioNode[];
  closes: readonly Close[];
  events?: readonly MidEvent[];
  /** Banderas que pasan al siguiente escenario encadenado. */
  exportFlags?: readonly string[];
  chainsTo?: readonly string[];
}>;

export type ArchetypeKey = 'analitico'|'politico'|'apurado'|'hostil';
export type Archetype = Readonly<{key: ArchetypeKey; label: Text; description: Text; weights: Delta; timeFactor: number}>;
/** Opción de una situación de industria: no mueve el nodo; la simulación sigue donde estaba. */
export type SituationOption = Omit<Option, 'next'|'nextWhen'>;
/** Situación propia de una industria: interrumpe la simulación una vez, en cualquier escenario. */
export type IndustrySituation = Readonly<{id: string; title: Text; body: Text; timeLimit?: number; options: readonly SituationOption[]}>;
export type Industry = Readonly<{key: string; label: Text; client: Text; weights: Delta; situations: readonly IndustrySituation[]}>;
export type DifficultyKey = 'junior'|'senior'|'manager';
export type Difficulty = Readonly<{key: DifficultyKey; label: Text; visible: readonly IndicatorKey[]; timeFactor: number; effectScale: number}>;

export type GameConfig = Readonly<{seed: number; archetype: ArchetypeKey; industry: string; difficulty: DifficultyKey;
  /** Activa las situaciones de industria. Ausente en simulaciones guardadas antes de existir: se reconstruyen igual. */
  situations?: boolean}>;

/** Estado que un escenario entrega al siguiente. */
export type Carry = Readonly<{indicators: Indicators; flags: readonly string[]; from: string; close: string}>;

export type Triggered = Readonly<{fromSeq: number; fromNode: string; option: string; text: Text; applied: Delta; defused: boolean}>;

export type StepKind = 'choice'|'timeout'|'investigate'|'event'|'situation';
export type Step = Readonly<{
  seq: number;
  kind: StepKind;
  node: string;
  option?: string;
  /** Nodo al que se llegó tras la decisión. */
  to?: string;
  reveal?: WorldVar;
  event?: string;
  /** Situación de industria resuelta en este paso. */
  situation?: string;
  timedOut?: boolean;
  before: Indicators;
  after: Indicators;
  applied: Delta;
  triggered: readonly Triggered[];
}>;

export type Pending = Readonly<{fromSeq: number; fromNode: string; option: string; dueDecision?: number; atNode?: string; deferred: Deferred}>;

export type GameState = Readonly<{
  scenario: string;
  version: number;
  config: GameConfig;
  rng: number;
  node: string;
  indicators: Indicators;
  world: WorldState;
  revealed: readonly WorldVar[];
  flags: readonly string[];
  chosen: readonly string[];
  decisions: number;
  history: readonly Step[];
  pending: readonly Pending[];
  firedEvents: readonly string[];
  /** Situación de industria sorteada para esta simulación (null si no aplica). */
  situation: string | null;
  /** La situación está activa y espera una decisión. */
  interrupt: boolean;
  situationDone: boolean;
  finished: boolean;
  close: string|null;
}>;
