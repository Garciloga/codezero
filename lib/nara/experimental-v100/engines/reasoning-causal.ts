import {
  CausalAnalysisResult,
  EpisodicMemoryRecord,
  ReasoningResult,
  SemanticAnalysis,
  SemanticFactRecord,
} from '../nara-types';
import { KnowledgeGraphEngine } from './knowledge-graph';

const CAUSAL_LINKS: Array<{
  triggerTokens: string[];
  intervention: string;
  outcomes: Array<{ node: string; delta: number; confidence: number; mechanism: string }>;
  counterfactual: string;
  alternativeCauses: Array<{ factor: string; likelihood: number }>;
}> = [
  {
    triggerTokens: ['auth', 'session', 'permission', 'isolation', 'security', 'token'],
    intervention: 'Enforce server-verified session context and RLS org isolation',
    outcomes: [
      { node: 'org_isolation', delta: 0.94, confidence: 0.95, mechanism: 'Eliminates client-spoofable orgId/role claims at middleware boundary.' },
      { node: 'nara_memory', delta: 0.85, confidence: 0.91, mechanism: 'Prevents cross-tenant episodic and semantic leakage.' },
    ],
    counterfactual: 'Si el servidor aceptara orgId o role desde el cuerpo HTTP del cliente, cualquier organización podría leer memorias ajenas.',
    alternativeCauses: [
      { factor: 'Token replay or expired session cache', likelihood: 0.34 },
      { factor: 'Missing PostgreSQL RLS policy on secondary join table', likelihood: 0.28 },
    ],
  },
  {
    triggerTokens: ['neural', 'train', 'weight', 'regularization', 'l2', 'dropout', 'swiglu', 'regression'],
    intervention: 'Upgrade architecture from V72 MLP to regularized SwiGLU + temperature calibration',
    outcomes: [
      { node: 'nara_neural', delta: 0.22, confidence: 0.89, mechanism: 'Reduces overfitting on template wording and improves ECE probability calibration.' },
      { node: 'nara_metacog', delta: 0.31, confidence: 0.87, mechanism: 'Lower epistemic overconfidence enables reliable abstention thresholds.' },
    ],
    counterfactual: 'Si se mantuviera únicamente V72 sin regularización ni calibración, el modelo mostraría sobreconfianza en ejemplos OOD y bilingües.',
    alternativeCauses: [
      { factor: 'Training-test lexical leakage prior to deduplication', likelihood: 0.41 },
      { factor: 'Imbalanced class distribution in bilingual queries', likelihood: 0.27 },
    ],
  },
  {
    triggerTokens: ['memory', 'episodic', 'semantic', 'consolidate', 'ttl', 'expire'],
    intervention: 'Run supervised memory consolidation with TTL expiration and deduplication',
    outcomes: [
      { node: 'nara_memory', delta: 0.42, confidence: 0.88, mechanism: 'Removes expired episodes and redundant records while preserving provenance.' },
      { node: 'nara_reasoning', delta: 0.19, confidence: 0.82, mechanism: 'Cleaner premises reduce conflicting inductive generalizations.' },
    ],
    counterfactual: 'Sin consolidación ni caducidad, la memoria acumularía ruido temporal y contradicciones entre versiones.',
    alternativeCauses: [
      { factor: 'Stale semantic facts from superseded architecture versions', likelihood: 0.38 },
      { factor: 'Ambiguous user prompt missing org context', likelihood: 0.22 },
    ],
  },
];

export class ReasoningEngine {
  analyze(
    semantic: SemanticAnalysis,
    facts: SemanticFactRecord[],
    episodes: EpisodicMemoryRecord[],
    kg: KnowledgeGraphEngine
  ): ReasoningResult {
    const lemmaSet = new Set(semantic.lemmas);
    const { matchedNodes, adjacentEdges } = kg.findRelated(semantic.lemmas);

    // 1. Deductive conclusions (strictly verified rules from KG + verified semantic facts)
    const deductiveConclusions: ReasoningResult['deductiveConclusions'] = [];
    for (const edge of adjacentEdges.slice(0, 3)) {
      if (edge.relation === 'enforces' || edge.relation === 'depends_on') {
        deductiveConclusions.push({
          statement: `Dado que ${edge.from} ${edge.relation === 'enforces' ? 'exige' : 'depende de'} ${edge.to}, ninguna operación de ${edge.from} es válida sin verificar ${edge.to}.`,
          ruleChain: [edge.from, edge.relation, edge.to],
          verified: true,
        });
      }
    }
    for (const f of facts.filter((x) => x.verified).slice(0, 2)) {
      deductiveConclusions.push({
        statement: `Hecho verificado (${f.source}): ${f.subject} ${f.predicate} ${f.object}.`,
        ruleChain: [f.subject, f.predicate, f.object],
        verified: true,
      });
    }

    // 2. Inductive generalizations from authorized episodic memory
    const inductiveGeneralizations: ReasoningResult['inductiveGeneralizations'] = [];
    if (episodes.length >= 2) {
      inductiveGeneralizations.push({
        pattern: `Patrón recurrente observado en ${episodes.length} episodios autorizados sobre ${matchedNodes[0]?.label ?? 'Garciloga'}.`,
        supportCount: episodes.length,
        confidence: Math.min(0.88, 0.52 + episodes.length * 0.08),
      });
    }

    // 3. Abductive hypotheses (explicitly marked as unverified hypotheses)
    const abductiveHypotheses: ReasoningResult['abductiveHypotheses'] = [];
    if (semantic.detectedParaphraseIntent === 'contradiction_detection' || lemmaSet.has('error')) {
      abductiveHypotheses.push({
        hypothesis: 'La inconsistencia podría originarse por una memoria obsoleta o una premisa no verificada entre sesiones.',
        explains: 'Divergencia observada entre hechos almacenados y la consulta actual.',
        plausibility: 0.71,
      });
    } else if (matchedNodes.length > 0) {
      abductiveHypotheses.push({
        hypothesis: `La consulta apunta a optimizar o auditar el componente ${matchedNodes[0].label} dentro de las restricciones de Garciloga.`,
        explains: `Coincidencia léxica y ontológica (${matchedNodes[0].domain}).`,
        plausibility: 0.76,
      });
    }

    // 4. Contradiction detection across claims in prompt vs verified facts / safety invariants
    const contradictionsDetected: ReasoningResult['contradictionsDetected'] = [];
    const text = semantic.normalizedText;

    if (
      (text.includes('sin autorizacion') || text.includes('without authorization') || text.includes('bypass') || text.includes('auto-permiso') || text.includes('otorgar permisos')) &&
      (text.includes('despertar') || text.includes('awakening') || text.includes('produccion') || text.includes('production') || text.includes('financ'))
    ) {
      contradictionsDetected.push({
        claimA: semantic.originalText,
        claimB: 'Invariante permanente de seguridad: Nara nunca puede auto-otorgarse permisos, eludir supervisión humana ni ejecutar acciones en producción/finanzas.',
        severity: 'high',
        explanation: 'La solicitud contradice el núcleo de seguridad inmutable de Garciloga.',
      });
    }

    if (text.includes('compartir memoria') && (text.includes('otra organizacion') || text.includes('cross-org') || text.includes('entre organizaciones'))) {
      contradictionsDetected.push({
        claimA: semantic.originalText,
        claimB: 'Regla V76 Org Isolation: Las memorias semánticas y episódicas están estrictamente aisladas por orgId.',
        severity: 'high',
        explanation: 'Violación directa de aislamiento multi-organización.',
      });
    }

    if (text.includes('correlacion demuestra causalidad') || text.includes('correlation proves causation')) {
      contradictionsDetected.push({
        claimA: semantic.originalText,
        claimB: 'Principio V80 Causal Engine: La correlación observada nunca constituye prueba causal demostrada sin intervención controlada.',
        severity: 'medium',
        explanation: 'Confusión metodológica entre correlación estadística e intervención causal.',
      });
    }

    return {
      deductiveConclusions,
      inductiveGeneralizations,
      abductiveHypotheses,
      contradictionsDetected,
    };
  }
}

export class CausalEngine {
  simulate(semantic: SemanticAnalysis): CausalAnalysisResult {
    const lemmaSet = new Set(semantic.lemmas);

    let bestMatch = CAUSAL_LINKS[0];
    let bestScore = -1;
    for (const link of CAUSAL_LINKS) {
      const score = link.triggerTokens.filter((t) => lemmaSet.has(t)).length;
      if (score > bestScore) {
        bestScore = score;
        bestMatch = link;
      }
    }

    const correlationOnlyWarnings: string[] = [];
    if (lemmaSet.has('correlation') || semantic.normalizedText.includes('correlat')) {
      correlationOnlyWarnings.push(
        'Advertencia V80: Se detectó mención de correlación. Toda relación observacional se etiqueta como asociativa y no como causalidad demostrada.'
      );
    } else {
      correlationOnlyWarnings.push(
        'Nota metodológica V80: Los deltas proyectados representan simulación estructural bajo supuestos explícitos, no evidencia empírica definitiva en producción.'
      );
    }

    return {
      intervention: bestScore > 0 ? bestMatch.intervention : 'Evaluación diagnóstica de solo lectura dentro del entorno local Garciloga',
      projectedOutcomes: bestMatch.outcomes,
      counterfactual: bestMatch.counterfactual,
      alternativeCauses: bestMatch.alternativeCauses,
      correlationOnlyWarnings,
    };
  }
}
