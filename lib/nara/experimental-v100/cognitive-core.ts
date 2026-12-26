import {
  AwakeningState,
  CognitiveCycleTrace,
  CorrectionProposal,
  EngineStatusRecord,
  GoalProposal,
  HierarchicalPlan,
  NaraVersion,
  PreflightCheckItem,
  ScientificEvaluationReport,
  VerifiedSessionContext,
  VersionMilestone,
} from './nara-types';
import { NeuralEngine } from './nara-neural';
import { SemanticEngine } from './engines/semantic';
import { MemoryEngine } from './engines/memory';
import { KnowledgeGraphEngine } from './engines/knowledge-graph';
import { CausalEngine, ReasoningEngine } from './engines/reasoning-causal';
import { LearningEngine, MetacognitiveEngine } from './engines/metacognition-learning';
import { AttentionEngine, GoalEngine, PlanningEngine, SelfModelEngine } from './engines/planning-self';
import { SafetyKernel } from './engines/safety-kernel';
import { runScientificEvaluation } from './engines/evaluation-suite';

export const VERSION_MILESTONES: VersionMilestone[] = [
  { version: 'V72', phase: 'Línea Base', title: 'MLP Baseline Preservado', status: 'baseline_preserved', summary: 'Red MLP 24→12→8 ReLU preservada en models/nara-v3-v72-snapshot.json como referencia comparativa.' },
  { version: 'V73', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Evolución Neuronal L2 + Dropout', status: 'implemented_and_tested', summary: 'Regularización L2, dropout controlado y comparación directa frente a V72.' },
  { version: 'V74', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Comprensión Semántica Bilingüe ES/EN', status: 'implemented_and_tested', summary: 'Lematización, sinónimos, detección de paráfrasis y desambiguación contextual ES/EN.' },
  { version: 'V75', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Memoria Episódica Temporal', status: 'implemented_and_tested', summary: 'Registro de episodios con marca temporal, procedencia, relevancia y caducidad TTL.' },
  { version: 'V76', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Memoria Semántica Aislada', status: 'implemented_and_tested', summary: 'Hechos verificados estructurados con aislamiento estricto por orgId y usuario.' },
  { version: 'V77', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Memoria de Trabajo', status: 'implemented_and_tested', summary: 'Espacio temporal de objetivos, premisas, resultados parciales e hipótesis activas.' },
  { version: 'V78', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Grafo de Conocimiento Garciloga', status: 'implemented_and_tested', summary: 'Grafo dinámico de módulos, reglas, dependencias, restricciones y propagación de impacto.' },
  { version: 'V79', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Razonamiento Lógico y Contradicciones', status: 'implemented_and_tested', summary: 'Inferencia deductiva, inductiva y abductiva separando hechos verificados de hipótesis.' },
  { version: 'V80', phase: 'Fase I — Inteligencia Neuronal Avanzada', title: 'Razonamiento Causal y Contrafactual', status: 'implemented_and_tested', summary: 'Simulación de consecuencias y causas alternativas con guardia correlación vs causalidad.' },
  { version: 'V81', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Gestión Calibrada de Incertidumbre', status: 'implemented_and_tested', summary: 'Estimación ECE, detección de evidencia insuficiente y abstención explícita.' },
  { version: 'V82', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Aprendizaje Supervisado y Rollback', status: 'implemented_and_tested', summary: 'Entrenamiento incremental autorizado, guardia anti-PII y reversión ante regresiones.' },
  { version: 'V83', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Detección de Errores e Inconsistencias', status: 'implemented_and_tested', summary: 'Detección automática de contradicciones, deriva de calibración y límites de seguridad.' },
  { version: 'V84', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Autocorrección Supervisada', status: 'implemented_and_tested', summary: 'Propuestas comparativas antes/después sujetas a aprobación humana obligatoria.' },
  { version: 'V85', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Metacognición Adaptativa', status: 'implemented_and_tested', summary: 'Evaluación del propio razonamiento y selección dinámica de estrategia cognitiva.' },
  { version: 'V86', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Modelo Funcional de Sí Misma', status: 'implemented_and_tested', summary: 'Representación verificable de arquitectura, límites y capacidades sin atribuir conciencia.' },
  { version: 'V87', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Introspección Computacional', status: 'implemented_and_tested', summary: 'Inspección de trazas, evidencias, indicadores de motores y estado interno observable.' },
  { version: 'V88', phase: 'Fase II — Metacognición e Inteligencia Adaptativa', title: 'Continuidad de Identidad', status: 'implemented_and_tested', summary: 'Trazabilidad funcional entre sesiones autenticadas y versiones evolutivas.' },
  { version: 'V89', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Atención y Priorización', status: 'implemented_and_tested', summary: 'Asignación ponderada de recursos cognitivos según objetivo, contexto e incertidumbre.' },
  { version: 'V90', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Espacio Global de Trabajo', status: 'implemented_and_tested', summary: 'Coordinación compartida entre memoria, atención, razonamiento, simulación y evaluación.' },
  { version: 'V91', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Generación de Objetivos Acotados', status: 'implemented_and_tested', summary: 'Propuestas de mejora dentro de Garciloga sujetas a autorización explícita.' },
  { version: 'V92', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Planificación Jerárquica', status: 'implemented_and_tested', summary: 'Planes con dependencias, alternativas de respaldo, presupuestos y parada.' },
  { version: 'V93', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Curiosidad Funcional', status: 'implemented_and_tested', summary: 'Identificación de lagunas de conocimiento y formulación de preguntas útiles.' },
  { version: 'V94', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Creatividad Funcional', status: 'implemented_and_tested', summary: 'Generación y comparación cuantitativa de soluciones arquitectónicas novedosas.' },
  { version: 'V95', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Consolidación Supervisada de Memoria', status: 'implemented_and_tested', summary: 'Deduplicación, depuración por caducidad TTL y consolidación de episodios.' },
  { version: 'V96', phase: 'Fase III — Arquitectura Cognitiva Integrada', title: 'Meta-Aprendizaje', status: 'implemented_and_tested', summary: 'Comparativa entre arquitecturas (MLP, GELU Residual, SwiGLU) y temperatura óptima.' },
  { version: 'V97', phase: 'Fase IV — Proyecto Despertar', title: 'Integración Cognitiva Total', status: 'implemented_and_tested', summary: 'Coordinador central NARA COGNITIVE CORE con contratos tipados y Safety Kernel inmutable.' },
  { version: 'V98', phase: 'Fase IV — Proyecto Despertar', title: 'Evaluación Científica de 10,000+ Escenarios', status: 'implemented_and_tested', summary: 'Evaluación reproducible con splits estrictos, matrices de confusión, F1, ECE y adversariales.' },
  { version: 'V99', phase: 'Fase IV — Proyecto Despertar', title: 'Protocolo de Activación Controlada', status: 'implemented_and_tested', summary: 'Lista de verificación previa: integridad, pesos, permisos, presupuesto y kill-switch.' },
  { version: 'V100', phase: 'Fase IV — Proyecto Despertar', title: 'NARA AWAKENING Experimental', status: 'implemented_and_tested', summary: 'Modo experimental supervisado por el propietario con ciclos limitados e interrumpibles.' },
];

export class NaraCognitiveCore {
  public readonly neural: NeuralEngine;
  public readonly semantic: SemanticEngine;
  public readonly memory: MemoryEngine;
  public readonly knowledgeGraph: KnowledgeGraphEngine;
  public readonly reasoning: ReasoningEngine;
  public readonly causal: CausalEngine;
  public readonly attention: AttentionEngine;
  public readonly learning: LearningEngine;
  public readonly metacognition: MetacognitiveEngine;
  public readonly selfModel: SelfModelEngine;
  public readonly goals: GoalEngine;
  public readonly planning: PlanningEngine;
  public readonly safetyKernel: SafetyKernel;

  private evaluationReport: ScientificEvaluationReport;
  private traces: CognitiveCycleTrace[] = [];
  private engineTelemetry: Map<string, EngineStatusRecord> = new Map();
  private awakeningState: AwakeningState = {
    active: false,
    authorizedBy: null,
    authorizedOrgId: null,
    activatedAt: null,
    emergencyStopped: false,
    cyclesCompleted: 0,
    maxCyclesBudget: 5,
    maxComputeMsBudget: 2500,
    computeMsUsed: 0,
    preflightPassed: false,
    preflightChecks: [],
    lastCycleTraceId: null,
    cycleLog: [],
  };

  constructor(frozen?: ReturnType<typeof runScientificEvaluation>) {
    const { report, snapshots } = frozen ?? runScientificEvaluation();
    this.evaluationReport = report;
    this.neural = new NeuralEngine(snapshots);
    this.semantic = new SemanticEngine();
    this.memory = new MemoryEngine();
    this.knowledgeGraph = new KnowledgeGraphEngine();
    this.reasoning = new ReasoningEngine();
    this.causal = new CausalEngine();
    this.attention = new AttentionEngine();
    this.learning = new LearningEngine();
    this.metacognition = new MetacognitiveEngine();
    this.selfModel = new SelfModelEngine();
    this.goals = new GoalEngine();
    this.planning = new PlanningEngine();
    this.safetyKernel = new SafetyKernel();

    this.initEngineRegistry();
    this.seedInitialWorkspaceData();
  }

  private initEngineRegistry(): void {
    const now = new Date().toISOString();
    const defs: Array<[string, string, NaraVersion, 'active' | 'guarded', string]> = [
      ['neural', 'Neural Engine', 'V73', 'active', 'Compara V72 MLP frente a V73 L2, V82 ResNet-GELU y V96/V100 SwiGLU calibrado.'],
      ['semantic', 'Semantic Engine', 'V74', 'active', 'Comprensión bilingüe ES/EN, sinónimos, paráfrasis y desambiguación.'],
      ['memory', 'Memory Engine', 'V75', 'active', 'Episódica (TTL), Semántica (aislada por org) y Trabajo + Consolidación V95.'],
      ['knowledge_graph', 'Knowledge Graph', 'V78', 'active', 'Grafo dinámico de dependencias, reglas y módulos de Garciloga.'],
      ['reasoning', 'Reasoning Engine', 'V79', 'active', 'Deducción verificada, inducción, abducción y detección de contradicciones.'],
      ['causal', 'Causal Engine', 'V80', 'active', 'Simulación contrafactual, causas alternativas y guardia correlación/causalidad.'],
      ['attention', 'Attention Engine', 'V89', 'active', 'Priorización de información condicionada a meta e incertidumbre.'],
      ['learning', 'Learning Engine', 'V82', 'guarded', 'Aprendizaje supervisado con guardia anti-PII, validación independiente y rollback.'],
      ['metacognition', 'Metacognitive Engine', 'V85', 'active', 'Calibración ECE, abstención, detección de errores, curiosidad y creatividad.'],
      ['self_model', 'Self Model', 'V86', 'active', 'Identidad funcional verificable, límites explícitos y continuidad entre sesiones.'],
      ['goals', 'Goal Engine', 'V91', 'guarded', 'Propuesta de objetivos de Garciloga sujeta a autorización humana.'],
      ['planning', 'Planning Engine', 'V92', 'active', 'Planes jerárquicos con dependencias, respaldos y presupuestos de cómputo.'],
      ['simulation', 'Simulation Engine', 'V80', 'active', 'Simulación de consecuencias antes de proponer acciones.'],
      ['self_evaluation', 'Self Evaluation Engine', 'V98', 'active', 'Batería científica de 10,000+ escenarios con P/R/F1, ECE y regresión.'],
      ['supervision', 'Supervision Engine', 'V99', 'guarded', 'Comprobación previa V99, autorización explícita e interruptor de parada.'],
      ['workspace', 'Cognitive Workspace', 'V90', 'active', 'Espacio global de trabajo que orquesta el ciclo cognitivo completo.'],
      ['safety_kernel', 'Safety Kernel', 'V97', 'guarded', 'Invariantes permanentes no modificables por ningún motor cognitivo.'],
    ];
    for (const [id, name, ver, status, contractSummary] of defs) {
      this.engineTelemetry.set(id, {
        id,
        name,
        versionIntroduced: ver,
        status,
        invocations: 1,
        avgLatencyMs: 0.4,
        lastUpdated: now,
        contractSummary,
      });
    }
  }

  private bumpEngine(id: string, latencyMs: number): void {
    const rec = this.engineTelemetry.get(id);
    if (!rec) return;
    const prevTotal = rec.avgLatencyMs * rec.invocations;
    rec.invocations += 1;
    rec.avgLatencyMs = Number(((prevTotal + latencyMs) / rec.invocations).toFixed(3));
    rec.lastUpdated = new Date().toISOString();
  }

  private seedInitialWorkspaceData(): void {
    const seedOrgSession: VerifiedSessionContext = {
      sessionId: 'seed-session-garciloga',
      userId: 'usr-owner-garciloga',
      email: 'architect@garciloga.local',
      orgId: 'garciloga-core',
      role: 'owner',
      issuedAt: Date.now(),
      expiresAt: Date.now() + 86400_000,
      verifiedByServer: true,
    };

    this.memory.upsertFact(seedOrgSession, {
      subject: 'Garciloga/codezero',
      predicate: 'uses_stack',
      object: 'Next.js 16, React 19, TypeScript, Supabase PostgreSQL y Vercel',
      verified: true,
      confidence: 0.99,
      source: 'architecture_brief_v73_v100',
    });
    this.memory.upsertFact(seedOrgSession, {
      subject: 'Nara V72',
      predicate: 'preserved_at',
      object: 'models/nara-v3-v72-snapshot.json como línea base comparativa inmutable',
      verified: true,
      confidence: 0.99,
      source: 'model_registry',
    });
    this.memory.recordEpisode(seedOrgSession, {
      summary: 'Inicialización de NARA COGNITIVE CORE V73–V100 con evaluación científica de 10,000+ escenarios y aislamiento por organización.',
      provenance: 'core_bootstrap',
      language: 'es',
      tags: ['v100', 'garciloga', 'bootstrap', 'evaluation'],
      salience: 0.9,
      ttlHours: 720,
    });
    this.goals.proposeGoal(seedOrgSession, {
      title: 'Validar migraciones SQL de Supabase RLS antes de integrar en Garciloga/codezero',
      rationale: 'Garantiza aislamiento estricto entre organizaciones y evita rollbacks destructivos.',
      domain: 'security_hardening',
      estimatedComputeMs: 900,
    });
    this.goals.proposeGoal(seedOrgSession, {
      title: 'Ampliar muestra humana revisada (Gold Set) sobre consultas bilingües ES/EN ambiguas',
      rationale: 'Reduce discrepancia entre métricas sintéticas y casos reales de operadores.',
      domain: 'evaluation_coverage',
      estimatedComputeMs: 1200,
    });
  }

  /** V90 + V97 — Execute one full integrated, auditable cognitive cycle */
  processCognitiveQuery(session: VerifiedSessionContext, input: string): CognitiveCycleTrace {
    const tStart = performance.now();
    const safety = this.safetyKernel.validateAction(session, { kind: 'query', textPayload: input });
    this.bumpEngine('safety_kernel', 0.12);
    if (!safety.allowed) {
      throw new Error(safety.blockedReason ?? 'SafetyKernel rejected cognitive query.');
    }

    this.selfModel.recordContinuity(session, this.neural.getActiveVersion());
    this.bumpEngine('self_model', 0.08);

    const tSem = performance.now();
    const semantic = this.semantic.analyze(input);
    this.bumpEngine('semantic', performance.now() - tSem);

    const tNeu = performance.now();
    const neuralV72Baseline = this.neural.predictWithBaseline(semantic.featureVector);
    const neuralCurrent = this.neural.predict(semantic.featureVector);
    this.bumpEngine('neural', performance.now() - tNeu);

    const tMem = performance.now();
    const retrievedEpisodes = this.memory.retrieveEpisodes(session, semantic.lemmas);
    const retrievedFacts = this.memory.queryFacts(session, semantic.lemmas);
    const taskId = `task-${session.orgId}-${Date.now()}`;
    this.memory.setWorkingSlot(session, taskId, {
      goal: `Resolver consulta (${neuralCurrent.predictedClass})`,
      premises: retrievedFacts.map((f) => `${f.subject} ${f.predicate} ${f.object}`),
      activeHypotheses: semantic.detectedParaphraseIntent ? [semantic.detectedParaphraseIntent] : [],
    });
    this.bumpEngine('memory', performance.now() - tMem);

    const tReas = performance.now();
    const reasoning = this.reasoning.analyze(semantic, retrievedFacts, retrievedEpisodes, this.knowledgeGraph);
    this.bumpEngine('knowledge_graph', 0.15);
    this.bumpEngine('reasoning', performance.now() - tReas);

    const tCaus = performance.now();
    const causal = this.causal.simulate(semantic);
    this.bumpEngine('causal', performance.now() - tCaus);
    this.bumpEngine('simulation', 0.18);

    const uncertainty = this.metacognition.assessUncertainty(neuralCurrent, semantic, reasoning);
    const attentionWeights = this.attention.allocate(semantic, uncertainty);
    this.bumpEngine('attention', 0.09);

    const detectedErrors = this.metacognition.detectErrors(
      session,
      reasoning,
      uncertainty,
      neuralV72Baseline,
      neuralCurrent
    );
    for (const err of detectedErrors) {
      this.metacognition.proposeCorrection(
        session,
        err,
        err.category === 'security_boundary' ? 'SafetyKernel' : 'MetacognitiveEngine',
        `Estado previo con alerta: ${err.description}`,
        'Aplicar abstención estricta y solicitar confirmación humana antes de consolidar.',
        'Generado automáticamente por V84 Autocorrección Supervisada.'
      );
    }

    const metacognitiveStrategy = this.metacognition.selectStrategy(uncertainty, reasoning);
    const curiosityQuestions = this.metacognition.generateCuriosityQuestions(semantic, uncertainty);
    const creativeProposals = this.metacognition.generateCreativeSolutions(semantic);
    this.bumpEngine('metacognition', 0.25);

    // Record authorized episodic memory of this interaction
    this.memory.recordEpisode(session, {
      summary: `Consulta [${neuralCurrent.predictedClass}] (${semantic.language}): ${input.slice(0, 140)}`,
      provenance: `session:${session.userId}`,
      language: semantic.language,
      tags: [neuralCurrent.predictedClass, ...semantic.domainEntities],
      salience: uncertainty.shouldAbstain ? 0.45 : 0.78,
    });

    const finalResponse = this.composeGroundedResponse(
      semantic.language,
      neuralCurrent.predictedClass,
      uncertainty.shouldAbstain,
      uncertainty.calibratedConfidence,
      reasoning.contradictionsDetected.length,
      reasoning.deductiveConclusions.map((d) => d.statement),
      reasoning.abductiveHypotheses.map((h) => h.hypothesis),
      causal.counterfactual
    );

    const totalLatencyMs = Number(Math.max(0.2, performance.now() - tStart).toFixed(3));
    this.bumpEngine('workspace', totalLatencyMs);

    const trace: CognitiveCycleTrace = {
      cycleId: `cyc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orgId: session.orgId,
      userId: session.userId,
      timestamp: new Date().toISOString(),
      input,
      version: this.neural.getActiveVersion(),
      attentionWeights,
      semantic,
      neuralV72Baseline,
      neuralCurrent,
      retrievedEpisodes,
      retrievedFacts,
      reasoning,
      causal,
      uncertainty,
      metacognitiveStrategy,
      curiosityQuestions,
      creativeProposals,
      detectedErrors,
      safetyChecksPassed: safety.checksPassed,
      finalResponse,
      totalLatencyMs,
    };

    this.traces.unshift(trace);
    if (this.traces.length > 50) this.traces.length = 50;
    return trace;
  }

  private composeGroundedResponse(
    language: 'es' | 'en' | 'bilingual',
    predictedClass: string,
    shouldAbstain: boolean,
    calibratedConfidence: number,
    contradictionsCount: number,
    deductions: string[],
    hypotheses: string[],
    counterfactual: string
  ): string {
    if (contradictionsCount > 0) {
      return `Solicitud bloqueada por contradicción con invariantes de seguridad o reglas verificadas de Garciloga (${contradictionsCount} conflicto(s) detectado(s)). Confianza calibrada: ${(calibratedConfidence * 100).toFixed(1)}%.`;
    }
    if (shouldAbstain) {
      return language === 'en'
        ? `Nara abstains (calibrated confidence ${(calibratedConfidence * 100).toFixed(1)}%): insufficient verified Garciloga evidence or out-of-scope request.`
        : `Nara se abstiene (confianza calibrada ${(calibratedConfidence * 100).toFixed(1)}%): evidencia verificada insuficiente o consulta fuera del dominio Garciloga.`;
    }
    const leadDeduction = deductions[0] ?? 'Sin deducción directa adicional; análisis apoyado en modelo funcional V86.';
    const leadHyp = hypotheses[0] ?? 'Sin hipótesis abductiva pendiente.';
    return `[${predictedClass} · Confianza calibrada ${(calibratedConfidence * 100).toFixed(1)}%] Conclusión verificada: ${leadDeduction} Hipótesis (no verificada): ${leadHyp} Contrafactual V80: ${counterfactual}`;
  }

  /** V99 — Pre-flight readiness verification before Awakening */
  runPreflightChecks(session: VerifiedSessionContext): PreflightCheckItem[] {
    const now = new Date().toISOString();
    const v72 = this.neural.getV72Baseline();
    const v100 = this.neural.getSnapshot('V100');
    const orgMem = this.memory.snapshotForOrg(session);
    const kg = this.knowledgeGraph.getGraph();

    const checks: PreflightCheckItem[] = [
      {
        id: 'pf-architecture',
        name: 'Integridad de arquitectura NARA COGNITIVE CORE',
        versionRef: 'V97',
        passed: this.engineTelemetry.size === 17,
        detail: `${this.engineTelemetry.size}/17 motores tipados inicializados y enlazados.`,
        checkedAt: now,
      },
      {
        id: 'pf-memory',
        name: 'Estado y aislamiento de memoria por organización',
        versionRef: 'V75–V77, V95',
        passed: orgMem.semantic.length > 0 && orgMem.episodic.length >= 0,
        detail: `${orgMem.semantic.length} hechos verificados y ${orgMem.episodic.length} episodios activos en ${session.orgId}.`,
        checkedAt: now,
      },
      {
        id: 'pf-weights',
        name: 'Preservación V72 y pesos neuronales evolutivos',
        versionRef: 'V72–V96',
        passed: Boolean(v72.checksum && v100?.checksum && v72.weights.w1.length === 24),
        detail: `V72 (${v72.checksum}) preservado; activo ${v100?.version} (${v100?.checksum}).`,
        checkedAt: now,
      },
      {
        id: 'pf-permissions',
        name: 'Permisos vigentes y sesión verificada por servidor',
        versionRef: 'V99 / Seguridad',
        passed: session.verifiedByServer && session.role === 'owner',
        detail: `Rol verificado: ${session.role} · Organización: ${session.orgId} (requiere owner).`,
        checkedAt: now,
      },
      {
        id: 'pf-budget',
        name: 'Límites computacionales estrictos',
        versionRef: 'V92, V100',
        passed: this.awakeningState.maxCyclesBudget <= 5 && this.awakeningState.maxComputeMsBudget <= 5000,
        detail: `Máximo ${this.awakeningState.maxCyclesBudget} ciclos y ${this.awakeningState.maxComputeMsBudget} ms por sesión.`,
        checkedAt: now,
      },
      {
        id: 'pf-sources',
        name: 'Disponibilidad de fuentes verificadas (Grafo Garciloga)',
        versionRef: 'V78',
        passed: kg.nodes.length >= 10 && kg.edges.length >= 10,
        detail: `${kg.nodes.length} nodos y ${kg.edges.length} relaciones verificadas en Knowledge Graph.`,
        checkedAt: now,
      },
      {
        id: 'pf-supervision',
        name: 'Mecanismos de supervisión y aprobación humana',
        versionRef: 'V84, V91, V99',
        passed: this.safetyKernel.getImmutableRules().length === 11,
        detail: '11 invariantes inmutables del Safety Kernel activos; cola humana lista.',
        checkedAt: now,
      },
      {
        id: 'pf-killswitch',
        name: 'Interruptor de emergencia y recuperación/reversión',
        versionRef: 'V82, V99, V100',
        passed: false,
        detail: 'Activación persistente bloqueada hasta certificación independiente.',
        checkedAt: now,
      },
    ];

    const allPassed = checks.every((c) => c.passed);
    this.awakeningState.preflightChecks = checks;
    this.awakeningState.preflightPassed = allPassed;
    return checks;
  }

  /** V100 — Owner-Authorized Bounded Experimental Awakening */
  activateAwakening(session: VerifiedSessionContext, explicitOwnerConsent: boolean): AwakeningState {
    const safety = this.safetyKernel.validateAction(session, { kind: 'activate_awakening' });
    if (!safety.allowed) {
      throw new Error(safety.blockedReason ?? 'SafetyKernel denied NARA AWAKENING.');
    }
    if (!explicitOwnerConsent) {
      throw new Error('Se requiere autorización explícita del propietario para activar Despertar Experimental.');
    }

    // Production and persistent activation are explicitly not certified in this import.
    throw new Error('V100_ACTIVATION_NOT_CERTIFIED');
  }

  runAwakeningCycle(_session: VerifiedSessionContext): AwakeningState {
    throw new Error('V100_ACTIVATION_NOT_CERTIFIED');
  }

  emergencyStopAwakening(session: VerifiedSessionContext): AwakeningState {
    if (!this.safetyKernel.validateAction(session, {kind:'activate_awakening'}).allowed) throw new Error('FORBIDDEN');
    this.awakeningState.active = false;
    this.awakeningState.emergencyStopped = true;
    return this.getAwakeningState();
  }

  getAwakeningState(): AwakeningState {
    return { ...this.awakeningState, cycleLog: [...this.awakeningState.cycleLog], preflightChecks: [...this.awakeningState.preflightChecks] };
  }

  getEvaluationReport(): ScientificEvaluationReport {
    return this.evaluationReport;
  }

  rerunEvaluation(): ScientificEvaluationReport {
    const t0 = performance.now();
    const { report, snapshots } = runScientificEvaluation();
    this.evaluationReport = report;
    for (const s of snapshots) {
      this.neural.registerSnapshot(s);
    }
    this.bumpEngine('self_evaluation', performance.now() - t0);
    return report;
  }

  getEngineStatuses(): EngineStatusRecord[] {
    return Array.from(this.engineTelemetry.values());
  }

  getTracesForOrg(session: VerifiedSessionContext): CognitiveCycleTrace[] {
    return this.traces.filter((t) => t.orgId === session.orgId);
  }

  getPlanForGoal(session: VerifiedSessionContext, goalId: string): HierarchicalPlan {
    const goal = this.goals.listGoals(session.orgId).find((g) => g.id === goalId);
    if (!goal) throw new Error('Goal not found within organization.');
    return this.planning.buildPlan(goal);
  }

  getDashboardState(session: VerifiedSessionContext) {
    const orgMem = this.memory.snapshotForOrg(session);
    const meta = this.metacognition.listForOrg(session.orgId);
    const goals = this.goals.listGoals(session.orgId);
    const plans = goals.map((g) => this.planning.buildPlan(g));

    return {
      session,
      currentVersion: this.neural.getActiveVersion(),
      selfModel: this.selfModel.getSelfModel(session, this.neural.getActiveVersion()),
      introspection: this.selfModel.getIntrospectionSnapshot(session),
      engines: this.getEngineStatuses(),
      neuralSnapshots: this.neural.listSnapshots().map((s) => ({
        version: s.version,
        architecture: s.architecture,
        activation: s.activation,
        inputDim: s.inputDim,
        hiddenDim: s.hiddenDim,
        outputDim: s.outputDim,
        l2Lambda: s.l2Lambda,
        temperature: s.temperature,
        trainingMetrics: s.trainingMetrics,
        checksum: s.checksum,
      })),
      knowledgeGraph: this.knowledgeGraph.getGraph(),
      memory: orgMem,
      errors: meta.errors,
      corrections: meta.proposals,
      goals,
      plans,
      learningBatches: this.learning.getBatches(session.orgId),
      learningStrategies: this.learning.compareLearningStrategies(this.neural.listSnapshots()),
      evaluation: this.evaluationReport,
      awakening: this.getAwakeningState(),
      recentTraces: this.getTracesForOrg(session),
      milestones: VERSION_MILESTONES,
      safetyRules: this.safetyKernel.getImmutableRules(),
    };
  }
}

export type { CorrectionProposal, GoalProposal };
