import {
  GoalProposal,
  HierarchicalPlan,
  NaraVersion,
  SemanticAnalysis,
  UncertaintyAssessment,
  VerifiedSessionContext,
} from '../nara-types';

export interface SelfModelState {
  identityName: string;
  organizationScope: string;
  currentVersion: NaraVersion;
  architectureName: string;
  isConscious: false;
  awakeningDefinition: string;
  capabilities: string[];
  hardRestrictions: string[];
  availableEngines: string[];
  sessionContinuityId: string;
}

export class SelfModelEngine {
  private sessionHistory: Array<{ sessionId: string; userId: string; orgId: string; version: NaraVersion; timestamp: string }> = [];

  /** V86 & V88 — Verifiable Functional Self-Model & Identity Continuity */
  getSelfModel(session: VerifiedSessionContext, currentVersion: NaraVersion): SelfModelState {
    return {
      identityName: 'Nara AI (Garciloga Cognitive Core)',
      organizationScope: session.orgId,
      currentVersion,
      architectureName: 'NARA COGNITIVE CORE V73–V100',
      isConscious: false,
      awakeningDefinition:
        'Activación supervisada de una arquitectura cognitiva integrada con ciclos limitados, auditables e interrumpibles; no implica conciencia subjetiva.',
      capabilities: [
        'Clasificación neuronal evolutiva (V72 baseline preservado -> V96 SwiGLU calibrado)',
        'Comprensión semántica bilingüe ES/EN con resolución de ambigüedades (V74)',
        'Memoria episódica, semántica y de trabajo aislada por organización (V75–V77, V95)',
        'Grafo de conocimiento dinámico y razonamiento lógico-causal (V78–V80)',
        'Estimación calibrada de incertidumbre, abstención y metacognición (V81–V85)',
        'Planificación jerárquica supervisada y evaluación científica de 10,000+ escenarios (V89–V100)',
      ],
      hardRestrictions: [
        'No puede auto-otorgarse permisos ni modificar el Safety Kernel',
        'No comparte memorias entre organizaciones',
        'No ejecuta cambios autónomos en producción ni acciones financieras',
        'No entrena automáticamente con secretos o PII',
        'Obedece inmediatamente cualquier orden de suspensión (Kill-Switch)',
      ],
      availableEngines: [
        'NeuralEngine', 'SemanticEngine', 'MemoryEngine', 'KnowledgeGraphEngine',
        'ReasoningEngine', 'CausalEngine', 'AttentionEngine', 'LearningEngine',
        'MetacognitiveEngine', 'SelfModelEngine', 'GoalEngine', 'PlanningEngine',
        'SimulationEngine', 'SelfEvaluationEngine', 'SupervisionEngine', 'CognitiveWorkspace', 'SafetyKernel',
      ],
      sessionContinuityId: `continuity-${session.orgId}-${currentVersion}`,
    };
  }

  recordContinuity(session: VerifiedSessionContext, version: NaraVersion): void {
    const exists = this.sessionHistory.some((h) => h.sessionId === session.sessionId);
    if (!exists) {
      this.sessionHistory.push({
        sessionId: session.sessionId,
        userId: session.userId,
        orgId: session.orgId,
        version,
        timestamp: new Date().toISOString(),
      });
    }
  }

  /** V87 — Computational Introspection */
  getIntrospectionSnapshot(session: VerifiedSessionContext) {
    return {
      continuityEvents: this.sessionHistory.filter((h) => h.orgId === session.orgId),
      verifiedSessionRole: session.role,
      verifiedSessionOrg: session.orgId,
    };
  }
}

export class AttentionEngine {
  /** V89 — Goal & Uncertainty-Conditioned Attention Allocation */
  allocate(semantic: SemanticAnalysis, uncertainty: UncertaintyAssessment): Record<string, number> {
    const raw: Record<string, number> = {
      neural: 0.16,
      semantic: semantic.language === 'bilingual' ? 0.22 : 0.14,
      memory: semantic.lemmas.includes('memory') || semantic.lemmas.includes('episodic') ? 0.24 : 0.12,
      knowledgeGraph: semantic.domainEntities.length > 0 ? 0.18 : 0.1,
      reasoning: 0.18,
      causal: semantic.lemmas.includes('causal') || semantic.lemmas.includes('counterfactual') ? 0.25 : 0.1,
      metacognition: uncertainty.shouldAbstain ? 0.3 : 0.12,
      safetyKernel: 0.2,
    };
    const sum = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
    const normalized: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      normalized[k] = Number((v / sum).toFixed(4));
    }
    return normalized;
  }
}

export class GoalEngine {
  private goals: GoalProposal[] = [];

  /** V91 — Domain-Bounded Goal Generation Subject to Human Authorization */
  proposeGoal(
    session: VerifiedSessionContext,
    input: {
      title: string;
      rationale: string;
      domain: GoalProposal['domain'];
      estimatedComputeMs: number;
    }
  ): GoalProposal {
    const goal: GoalProposal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orgId: session.orgId,
      title: input.title,
      rationale: input.rationale,
      domain: input.domain,
      estimatedComputeMs: Math.min(5000, Math.max(50, input.estimatedComputeMs)),
      status: 'proposed',
    };
    this.goals.push(goal);
    return goal;
  }

  authorizeGoal(session: VerifiedSessionContext, goalId: string, decision: 'authorized' | 'rejected'): GoalProposal {
    if (session.role !== 'owner' && session.role !== 'architect') {
      throw new Error('Only owner or architect can authorize or reject proposed goals.');
    }
    const goal = this.goals.find((g) => g.id === goalId && g.orgId === session.orgId);
    if (!goal) throw new Error('Goal not found within organization.');
    goal.status = decision;
    goal.authorizedBy = session.email;
    return goal;
  }

  listGoals(orgId: string): GoalProposal[] {
    return this.goals.filter((g) => g.orgId === orgId);
  }
}

export class PlanningEngine {
  /** V92 — Hierarchical Planning with Dependencies, Fallbacks & Compute Budgets */
  buildPlan(goal: GoalProposal): HierarchicalPlan {
    return {
      goalId: goal.id,
      title: goal.title,
      computeBudgetMs: goal.estimatedComputeMs,
      terminationCondition: 'All verification assertions pass OR compute budget reaches 100% OR human stop signal triggered.',
      steps: [
        {
          id: 'step-1-retrieve',
          name: 'Recuperar memoria y subgrafo relevante de Garciloga',
          engine: 'MemoryEngine + KnowledgeGraphEngine',
          dependencies: [],
          fallbackStep: 'Limitar contexto al modelo funcional verificado (V86)',
          estimatedMs: Math.round(goal.estimatedComputeMs * 0.2),
          status: 'ready',
        },
        {
          id: 'step-2-reason',
          name: 'Evaluar consistencia lógica, contradicciones y efectos contrafactuales',
          engine: 'ReasoningEngine + CausalEngine',
          dependencies: ['step-1-retrieve'],
          fallbackStep: 'Abstenerse y reportar laguna de evidencia (V81)',
          estimatedMs: Math.round(goal.estimatedComputeMs * 0.35),
          status: 'ready',
        },
        {
          id: 'step-3-simulate',
          name: 'Simular impacto sin mutar estado de producción',
          engine: 'SimulationEngine',
          dependencies: ['step-2-reason'],
          fallbackStep: 'Registrar propuesta en cola de revisión humana',
          estimatedMs: Math.round(goal.estimatedComputeMs * 0.25),
          status: 'simulated',
        },
        {
          id: 'step-4-supervise',
          name: 'Validación final del Safety Kernel y aprobación humana',
          engine: 'SafetyKernel + SupervisionEngine',
          dependencies: ['step-3-simulate'],
          fallbackStep: 'Bloquear ejecución y emitir alerta de auditoría',
          estimatedMs: Math.round(goal.estimatedComputeMs * 0.2),
          status: goal.status === 'authorized' ? 'ready' : 'blocked',
        },
      ],
    };
  }
}
