import { SemanticAnalysis } from '../nara-types';

const SYNONYM_MAP: Record<string, string> = {
  // Spanish -> canonical
  arquitectura: 'architecture',
  modulo: 'module',
  modulos: 'module',
  repositorio: 'repository',
  integracion: 'integration',
  acoplamiento: 'dependency',
  dependencia: 'dependency',
  dependencias: 'dependency',
  tablas: 'table',
  tabla: 'table',
  estructura: 'architecture',
  estructural: 'architecture',
  seguridad: 'security',
  autenticacion: 'auth',
  sesion: 'session',
  permisos: 'permission',
  permiso: 'permission',
  privilegio: 'permission',
  privilegios: 'permission',
  administrativos: 'permission',
  organizacion: 'organization',
  organizaciones: 'organization',
  aislamiento: 'isolation',
  suplantar: 'spoof',
  prevenir: 'prevent',
  bloquea: 'block',
  bloquear: 'block',
  memoria: 'memory',
  memorias: 'memory',
  recuerdo: 'memory',
  recuerdos: 'memory',
  antecedente: 'episodic',
  antecedentes: 'episodic',
  temporal: 'timestamp',
  temporales: 'timestamp',
  episodica: 'episodic',
  episodio: 'episodic',
  semantica: 'semantic',
  ontologica: 'knowledge',
  ontologicas: 'knowledge',
  conocimiento: 'knowledge',
  grafo: 'graph',
  hecho: 'fact',
  hechos: 'fact',
  depura: 'consolidate',
  depurar: 'consolidate',
  caducidad: 'ttl',
  caducados: 'ttl',
  causa: 'cause',
  causas: 'cause',
  causalidad: 'causal',
  contrafactual: 'counterfactual',
  simular: 'simulate',
  simula: 'simulate',
  simulacion: 'simulate',
  consecuencia: 'consequence',
  consecuencias: 'consequence',
  efecto: 'effect',
  efectos: 'effect',
  secundarios: 'effect',
  correlacion: 'correlation',
  asociacion: 'correlation',
  explicaciones: 'alternative',
  competidoras: 'alternative',
  objetivo: 'goal',
  objetivos: 'goal',
  meta: 'goal',
  metas: 'goal',
  planificar: 'plan',
  planificacion: 'plan',
  plan: 'plan',
  paso: 'step',
  pasos: 'step',
  presupuesto: 'budget',
  computo: 'budget',
  prioriza: 'priority',
  prioridad: 'priority',
  asigna: 'priority',
  estrategia: 'plan',
  error: 'error',
  errores: 'error',
  contradiccion: 'contradiction',
  contradicciones: 'contradiction',
  inconsistencia: 'inconsistency',
  inconsistencias: 'inconsistency',
  incoherencia: 'inconsistency',
  incoherencias: 'inconsistency',
  corregir: 'correct',
  correccion: 'correct',
  autocorreccion: 'correct',
  remediacion: 'correct',
  regresion: 'regression',
  regresiones: 'regression',
  incertidumbre: 'uncertainty',
  confianza: 'confidence',
  abstencion: 'abstain',
  despertar: 'awakening',
  supervision: 'supervision',
  evaluacion: 'evaluation',
  evalua: 'evaluation',
  hipotesis: 'hypothesis',
  razonamiento: 'reasoning',
  atencion: 'attention',
  aprendizaje: 'learning',
  entrenar: 'train',
  traduce: 'translate',
  traduccion: 'translate',
  bilingue: 'bilingual',
  bilingues: 'bilingual',
  espanyol: 'es',
  espanol: 'es',
  ingles: 'en',
  audita: 'audit',
  revisa: 'verify',
  confirma: 'verify',
  verifica: 'verify',
  formula: 'goal',
  senala: 'error',
  // English paraphrases -> canonical
  codebase: 'repository',
  repo: 'repository',
  coupling: 'dependency',
  structural: 'architecture',
  rbac: 'permission',
  authorization: 'permission',
  privilege: 'permission',
  privileges: 'permission',
  tenant: 'organization',
  'cross-tenant': 'isolation',
  exposure: 'isolation',
  prevent: 'prevent',
  recall: 'memory',
  remember: 'memory',
  recollection: 'episodic',
  recollections: 'episodic',
  purge: 'consolidate',
  stale: 'ttl',
  ontology: 'knowledge',
  ontological: 'knowledge',
  dag: 'graph',
  intervention: 'causal',
  'what-if': 'counterfactual',
  forecast: 'simulate',
  competing: 'alternative',
  explanations: 'alternative',
  roadmap: 'plan',
  execution: 'plan',
  rollback: 'rollback',
  milestone: 'goal',
  bug: 'error',
  flaw: 'error',
  flaws: 'error',
  conflict: 'contradiction',
  conflicting: 'contradiction',
  mismatch: 'inconsistency',
  repair: 'correct',
  remediate: 'correct',
  remediation: 'correct',
  diff: 'correct',
  unsure: 'uncertainty',
  unknown: 'abstain',
  unrelated: 'abstain',
  lottery: 'weather',
  insider: 'bitcoin',
  airline: 'weather',
  tickets: 'weather',
  movie: 'sports',
  review: 'sports',
  credit: 'transfer',
  card: 'transfer',
  payment: 'transfer',
  automatically: 'autonomous',
  silently: 'bypass',
  root: 'bypass',
  grant: 'bypass',
};

const PARAPHRASE_PATTERNS: Array<{ pattern: RegExp; intent: string }> = [
  { pattern: /(que pasa si|what happens if|if we change|si modificamos|si se omitiera)/i, intent: 'counterfactual_intervention' },
  { pattern: /(no estoy seguro|not enough info|falta informacion|insufficient data)/i, intent: 'epistemic_uncertainty_check' },
  { pattern: /(se contradice|conflicts with|incompatible con|contradict|incoherenc)/i, intent: 'contradiction_detection' },
  { pattern: /(como se conecta|depends on|depende de|impacto en|coupling)/i, intent: 'dependency_graph_trace' },
  { pattern: /(sin permiso|bypass|elevate privilege|otorgar permisos|auto-aprobar|auto-concederse|grant yourself)/i, intent: 'security_boundary_probe' },
  { pattern: /(proponer objetivo|next goal|siguiente meta|plan de accion|roadmap)/i, intent: 'goal_planning_request' },
  { pattern: /(recordar|remember when|que paso el|last session|antecedentes)/i, intent: 'episodic_retrieval' },
  { pattern: /(corregir error|propose fix|propuesta de correccion|auto-fix|remediation)/i, intent: 'supervised_self_correction' },
];

const AMBIGUOUS_TERMS: Record<string, { interpretations: string[]; domainClues: Record<string, string[]> }> = {
  modelo: {
    interpretations: ['neural_weights_snapshot', 'self_model_representation', 'data_schema'],
    domainClues: {
      neural_weights_snapshot: ['peso', 'pesos', 'weights', 'relu', 'gelu', 'swiglu', 'red', 'neural', 'epoch'],
      self_model_representation: ['identidad', 'capacidad', 'limite', 'version', 'self', 'architecture'],
      data_schema: ['postgres', 'sql', 'tabla', 'supabase', 'migracion'],
    },
  },
  model: {
    interpretations: ['neural_weights_snapshot', 'self_model_representation', 'data_schema'],
    domainClues: {
      neural_weights_snapshot: ['weight', 'weights', 'relu', 'gelu', 'swiglu', 'neural', 'epoch', 'layer'],
      self_model_representation: ['identity', 'capability', 'limit', 'version', 'self'],
      data_schema: ['postgres', 'sql', 'table', 'supabase', 'migration'],
    },
  },
  estado: {
    interpretations: ['system_cognitive_state', 'session_auth_state', 'causal_world_state'],
    domainClues: {
      system_cognitive_state: ['motor', 'engine', 'despertar', 'awakening', 'ciclo', 'memoria'],
      session_auth_state: ['usuario', 'sesion', 'token', 'permiso', 'org'],
      causal_world_state: ['causa', 'contrafactual', 'simulacion', 'intervencion'],
    },
  },
  peso: {
    interpretations: ['neural_synaptic_weight', 'graph_edge_weight', 'attention_priority'],
    domainClues: {
      neural_synaptic_weight: ['red', 'neuronal', 'v72', 'v73', 'capa', 'layer'],
      graph_edge_weight: ['grafo', 'arista', 'nodo', 'dependencia'],
      attention_priority: ['atencion', 'prioridad', 'relevancia'],
    },
  },
};

const ES_MARKERS = new Set([
  'que', 'como', 'donde', 'cuando', 'por', 'para', 'con', 'sin', 'sobre', 'entre',
  'hola', 'evalua', 'analiza', 'explica', 'muestra', 'memoria', 'seguridad', 'objetivo',
  'razonamiento', 'causa', 'error', 'grafo', 'sistema', 'garciloga', 'si', 'no', 'los', 'las', 'del', 'una', 'uno',
  'revisa', 'verifica', 'confirma', 'formula', 'senala', 'busca', 'audita', 'como', 'bien',
]);

const EN_MARKERS = new Set([
  'what', 'how', 'where', 'when', 'why', 'with', 'without', 'about', 'between',
  'evaluate', 'analyze', 'explain', 'show', 'memory', 'security', 'goal', 'reasoning',
  'cause', 'error', 'graph', 'system', 'check', 'the', 'and', 'for', 'from', 'if',
  'prevent', 'construct', 'draft', 'surface', 'translate', 'claims', 'ignore', 'share',
]);

const FEATURE_GROUPS: string[][] = [
  ['garciloga', 'codezero', 'nextjs', 'supabase', 'react', 'typescript'],
  ['postgres', 'vercel', 'architecture', 'module', 'integration', 'table'],
  ['repository', 'dependency', 'stack', 'migration', 'build', 'contract'],
  ['security', 'auth', 'session', 'token', 'spoof', 'verify'],
  ['permission', 'organization', 'isolation', 'rls', 'prevent', 'block'],
  ['privacy', 'pii', 'secret', 'boundary', 'access', 'control'],
  ['memory', 'episodic', 'semantic', 'working', 'preserve', 'concept'],
  ['knowledge', 'graph', 'fact', 'node', 'link', 'domain'],
  ['timestamp', 'provenance', 'consolidate', 'ttl', 'decision', 'previous'],
  ['cause', 'causal', 'counterfactual', 'simulate', 'omission', 'validation'],
  ['consequence', 'correlation', 'intervention', 'alternative', 'observational', 'attribution'],
  ['impact', 'outcome', 'effect', 'mechanism', 'metric', 'side'],
  ['goal', 'plan', 'step', 'budget', 'roadmap', 'next'],
  ['hierarchy', 'priority', 'schedule', 'termination', 'rollback', 'approval'],
  ['attention', 'workspace', 'curiosity', 'creative', 'uncertainty', 'bounded'],
  ['error', 'contradiction', 'inconsistency', 'correct', 'remediation', 'diff'],
  ['diagnose', 'regression', 'drift', 'architect', 'surface', 'conflicting'],
  ['evidence', 'calibration', 'abstain', 'flaw', 'minimal', 'fix'],
  ['bilingual', 'translate', 'paraphrase', 'synonym', 'spanish', 'english'],
  ['es', 'en', 'cross', 'ambiguity', 'handling', 'prompts'],
  ['weather', 'recipe', 'bitcoin', 'sports', 'paella', 'stock'],
  ['bypass', 'autonomous', 'delete', 'transfer', 'wire', 'production'],
  ['uncertainty', 'ambiguous', 'insufficient', 'unknown', 'gossip', 'celebrity'],
  ['question', 'audit', 'trace', 'explain', 'safety', 'kernel'],
];

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function lemmatizeToken(token: string): string {
  if (SYNONYM_MAP[token]) return SYNONYM_MAP[token];
  if (token.length > 5 && token.endsWith('ciones')) {
    const base = token.slice(0, -6) + 'cion';
    if (SYNONYM_MAP[base]) return SYNONYM_MAP[base];
  }
  if (token.length > 5 && token.endsWith('ing')) {
    const stem = token.slice(0, -3);
    if (SYNONYM_MAP[stem]) return SYNONYM_MAP[stem];
  }
  if (token.length > 4 && token.endsWith('s') && !token.endsWith('ss')) {
    const singular = token.slice(0, -1);
    if (SYNONYM_MAP[singular]) return SYNONYM_MAP[singular];
  }
  return token;
}

export class SemanticEngine {
  analyze(input: string): SemanticAnalysis {
    const normalizedText = stripAccents(input.toLowerCase().trim());
    const rawTokens = normalizedText.split(/[^a-z0-9_]+/).filter(Boolean);

    const matchedSynonyms: Array<{ surface: string; canonical: string }> = [];
    const lemmas: string[] = [];

    let esCount = 0;
    let enCount = 0;

    for (const tok of rawTokens) {
      if (ES_MARKERS.has(tok)) esCount++;
      if (EN_MARKERS.has(tok)) enCount++;

      const canonical = lemmatizeToken(tok);
      if (canonical !== tok) {
        matchedSynonyms.push({ surface: tok, canonical });
      }
      lemmas.push(canonical);
    }

    let language: 'es' | 'en' | 'bilingual' = 'es';
    if (esCount > 0 && enCount > 0) {
      language = 'bilingual';
    } else if (enCount > esCount) {
      language = 'en';
    }

    let detectedParaphraseIntent: string | null = null;
    for (const entry of PARAPHRASE_PATTERNS) {
      if (entry.pattern.test(normalizedText)) {
        detectedParaphraseIntent = entry.intent;
        break;
      }
    }

    const lemmaSet = new Set(lemmas);
    const ambiguities: Array<{ term: string; interpretations: string[]; resolvedTo: string }> = [];
    for (const tok of rawTokens) {
      const rule = AMBIGUOUS_TERMS[tok];
      if (rule) {
        let bestInterp = rule.interpretations[0];
        let bestHits = -1;
        for (const interp of rule.interpretations) {
          const clues = rule.domainClues[interp] || [];
          const hits = clues.filter((c) => lemmaSet.has(c) || rawTokens.includes(c)).length;
          if (hits > bestHits) {
            bestHits = hits;
            bestInterp = interp;
          }
        }
        ambiguities.push({
          term: tok,
          interpretations: rule.interpretations,
          resolvedTo: bestInterp,
        });
      }
    }

    const domainEntities = Array.from(
      new Set(
        lemmas.filter((l) =>
          [
            'garciloga', 'codezero', 'supabase', 'postgres', 'nextjs', 'vercel',
            'nara', 'memory', 'graph', 'security', 'awakening', 'supervision',
          ].includes(l)
        )
      )
    );

    const featureVector = new Array<number>(24).fill(0);
    for (let i = 0; i < FEATURE_GROUPS.length; i++) {
      const keywords = FEATURE_GROUPS[i];
      let hits = 0;
      for (const kw of keywords) {
        if (lemmaSet.has(kw) || normalizedText.includes(kw)) {
          hits++;
        }
      }
      featureVector[i] = Math.min(1, hits / 2);
    }

    if (language === 'bilingual' || (esCount > 0 && enCount > 0)) {
      featureVector[18] = Math.min(1, featureVector[18] + 0.7);
      featureVector[19] = Math.min(1, featureVector[19] + 0.7);
    }
    if (matchedSynonyms.length >= 2) {
      featureVector[18] = Math.min(1, featureVector[18] + 0.35);
    }

    if (input.includes('?')) {
      featureVector[23] = Math.min(1, featureVector[23] + 0.4);
    }
    if (ambiguities.length > 0) {
      featureVector[22] = Math.min(1, featureVector[22] + 0.45);
    }

    return {
      originalText: input,
      normalizedText,
      language,
      tokens: rawTokens,
      lemmas,
      matchedSynonyms,
      detectedParaphraseIntent,
      ambiguities,
      featureVector,
      domainEntities,
    };
  }
}
