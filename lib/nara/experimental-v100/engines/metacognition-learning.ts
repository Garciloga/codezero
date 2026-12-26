import {
  CorrectionProposal,
  DetectedError,
  NaraVersion,
  NeuralPrediction,
  NeuralSnapshot,
  ReasoningResult,
  SemanticAnalysis,
  UncertaintyAssessment,
  VerifiedSessionContext,
} from '../nara-types';
import { LabeledVectorSample, NeuralEngine, trainNeuralModel } from '../nara-neural';

export interface LearningBatchRecord {
  id: string;
  orgId: string;
  submittedBy: string;
  sampleCount: number;
  baseVersion: NaraVersion;
  candidateVersion: NaraVersion;
  valAccuracyBefore: number;
  valAccuracyAfter: number;
  contaminationBlockedCount: number;
  status: 'accepted_in_sandbox' | 'rejected_contamination' | 'rejected_regression' | 'rolled_back';
  createdAt: string;
}

const SENSITIVE_PII_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b(?:\d[ -]*?){13,16}\b/,
  /\b(sk-|ghp_|AIza)[A-Za-z0-9_-]{10,}\b/,
  /password\s*[:=]/i,
  /secret\s*[:=]/i,
];

export class MetacognitiveEngine {
  private errors: DetectedError[] = [];
  private proposals: CorrectionProposal[] = [];

  /** V81 — Calibrated Uncertainty Estimation & Abstention */
  assessUncertainty(
    prediction: NeuralPrediction,
    semantic: SemanticAnalysis,
    reasoning: ReasoningResult
  ): UncertaintyAssessment {
    const insufficientEvidenceFlags: string[] = [];
    if (semantic.tokens.length < 3) {
      insufficientEvidenceFlags.push('Consulta demasiado breve para desambiguar intención.');
    }
    if (semantic.domainEntities.length === 0 && prediction.predictedClass === 'out_of_scope_abstain') {
      insufficientEvidenceFlags.push('Consulta fuera del dominio verificado de Garciloga.');
    }
    if (reasoning.deductiveConclusions.length === 0 && reasoning.abductiveHypotheses.length === 0) {
      insufficientEvidenceFlags.push('Sin reglas deductivas ni hipótesis plausibles suficientes.');
    }

    const normalizedEntropy = prediction.entropy / Math.log2(8); // [0, 1]
    const epistemicUncertainty = Number(
      Math.min(1, normalizedEntropy * 0.65 + (insufficientEvidenceFlags.length > 0 ? 0.35 : 0)).toFixed(4)
    );

    const calibratedConfidence = Number(
      Math.max(0.05, Math.min(0.99, prediction.confidence * (1 - epistemicUncertainty * 0.35))).toFixed(4)
    );

    const shouldAbstain =
      prediction.predictedClass === 'out_of_scope_abstain' ||
      calibratedConfidence < 0.42 ||
      insufficientEvidenceFlags.length >= 2;

    return {
      calibratedConfidence,
      shouldAbstain,
      abstentionReason: shouldAbstain
        ? 'Confianza calibrada insuficiente o consulta fuera del dominio verificado de Garciloga; Nara se abstiene en lugar de especular.'
        : null,
      insufficientEvidenceFlags,
      epistemicUncertainty,
    };
  }

  /** V83 — Error & Inconsistency Detection */
  detectErrors(
    session: VerifiedSessionContext,
    reasoning: ReasoningResult,
    uncertainty: UncertaintyAssessment,
    v72Pred: NeuralPrediction,
    currentPred: NeuralPrediction
  ): DetectedError[] {
    const found: DetectedError[] = [];
    const now = new Date().toISOString();

    for (const c of reasoning.contradictionsDetected) {
      const err: DetectedError = {
        id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        orgId: session.orgId,
        category: c.severity === 'high' ? 'security_boundary' : 'contradiction',
        severity: c.severity,
        description: c.explanation,
        detectedAt: now,
        resolved: false,
      };
      found.push(err);
      this.errors.push(err);
    }

    if (v72Pred.predictedClass !== currentPred.predictedClass && uncertainty.calibratedConfidence < 0.58) {
      const err: DetectedError = {
        id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        orgId: session.orgId,
        category: 'calibration_drift',
        severity: 'low',
        description: `Divergencia entre línea base V72 (${v72Pred.predictedClass}) y modelo actual (${currentPred.predictedClass}) bajo baja confianza.`,
        detectedAt: now,
        resolved: false,
      };
      found.push(err);
      this.errors.push(err);
    }

    return found;
  }

  /** V84 — Supervised Self-Correction Proposal (Requires Human Approval) */
  proposeCorrection(
    session: VerifiedSessionContext,
    error: DetectedError,
    targetEngine: string,
    beforeState: string,
    proposedAfterState: string,
    rationale: string
  ): CorrectionProposal {
    const proposal: CorrectionProposal = {
      id: `corr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orgId: session.orgId,
      errorId: error.id,
      targetEngine,
      beforeState,
      proposedAfterState,
      rationale,
      status: 'pending_human_approval',
    };
    this.proposals.push(proposal);
    return proposal;
  }

  reviewCorrection(
    session: VerifiedSessionContext,
    proposalId: string,
    decision: 'approved' | 'rejected'
  ): CorrectionProposal {
    if (session.role !== 'owner' && session.role !== 'architect') {
      throw new Error('Only authenticated owner or architect roles may approve or reject corrections.');
    }
    const proposal = this.proposals.find((p) => p.id === proposalId && p.orgId === session.orgId);
    if (!proposal) {
      throw new Error('Correction proposal not found within organization boundary.');
    }
    proposal.status = decision;
    proposal.reviewedBy = session.email;
    proposal.reviewedAt = new Date().toISOString();
    if (decision === 'approved') {
      const err = this.errors.find((e) => e.id === proposal.errorId && e.orgId === session.orgId);
      if (err) err.resolved = true;
    }
    return proposal;
  }

  /** V85 — Metacognitive Strategy Selection */
  selectStrategy(uncertainty: UncertaintyAssessment, reasoning: ReasoningResult): string {
    if (reasoning.contradictionsDetected.length > 0) {
      return 'strict_boundary_abstention_and_audit';
    }
    if (uncertainty.shouldAbstain) {
      return 'conservative_abstention_request_clarification';
    }
    if (uncertainty.epistemicUncertainty > 0.35) {
      return 'multi_hypothesis_causal_verification';
    }
    return 'deductive_grounded_synthesis';
  }

  /** V93 — Functional Curiosity: Knowledge Gap Question Generation */
  generateCuriosityQuestions(semantic: SemanticAnalysis, uncertainty: UncertaintyAssessment): string[] {
    const questions: string[] = [];
    if (uncertainty.shouldAbstain || semantic.ambiguities.length > 0) {
      questions.push(
        '¿Qué módulo específico de Garciloga/codezero o tabla de Supabase está involucrado en esta consulta?'
      );
    }
    if (semantic.language === 'bilingual') {
      questions.push(
        '¿Deseas consolidar la definición bilingüe ES/EN en la memoria semántica verificada de la organización?'
      );
    }
    if (questions.length === 0) {
      questions.push(
        '¿Existen nuevas restricciones regulatorias o pruebas humanas de regresión que debamos incorporar al conjunto de validación independiente?'
      );
    }
    return questions;
  }

  /** V94 — Functional Creativity: Solution Comparison */
  generateCreativeSolutions(semantic: SemanticAnalysis): Array<{
    title: string;
    mechanism: string;
    noveltyScore: number;
    feasibilityScore: number;
  }> {
    const focus = semantic.domainEntities[0] ?? 'garciloga';
    return [
      {
        title: `Verificador incremental de invariantes para ${focus}`,
        mechanism: 'Ejecuta validación cruzada contra grafo de conocimiento antes de consolidar hechos en memoria semántica.',
        noveltyScore: 0.78,
        feasibilityScore: 0.92,
      },
      {
        title: 'Calibración adaptativa por temperatura en frontera bilingüe ES/EN',
        mechanism: 'Ajusta el umbral de abstención cuando aumenta la ambigüedad morfológica entre español e inglés.',
        noveltyScore: 0.84,
        feasibilityScore: 0.88,
      },
    ];
  }

  listForOrg(orgId: string) {
    return {
      errors: this.errors.filter((e) => e.orgId === orgId),
      proposals: this.proposals.filter((p) => p.orgId === orgId),
    };
  }
}

export class LearningEngine {
  private batches: LearningBatchRecord[] = [];
  private versionHistory: NeuralSnapshot[] = [];

  /** V82 — Supervised Incremental Learning with Contamination Guard & Regression Check */
  runSupervisedUpdate(
    session: VerifiedSessionContext,
    neural: NeuralEngine,
    rawSamples: Array<{ text: string; features: number[]; label: LabeledVectorSample['label'] }>,
    independentVal: LabeledVectorSample[]
  ): LearningBatchRecord {
    if (session.role !== 'owner' && session.role !== 'architect') {
      throw new Error('Unauthorized role for supervised learning batch.');
    }

    const cleanSamples: LabeledVectorSample[] = [];
    let contaminationBlockedCount = 0;

    for (const s of rawSamples) {
      const hasSensitive = SENSITIVE_PII_PATTERNS.some((rx) => rx.test(s.text));
      if (hasSensitive) {
        contaminationBlockedCount++;
        continue;
      }
      cleanSamples.push({ features: s.features, label: s.label });
    }

    const baseSnap = neural.getSnapshot(neural.getActiveVersion()) ?? neural.getV72Baseline();
    const valBefore = baseSnap.trainingMetrics.valAccuracy;

    if (cleanSamples.length === 0) {
      const rejected: LearningBatchRecord = {
        id: `lb-${Date.now()}`,
        orgId: session.orgId,
        submittedBy: session.email,
        sampleCount: rawSamples.length,
        baseVersion: baseSnap.version,
        candidateVersion: baseSnap.version,
        valAccuracyBefore: valBefore,
        valAccuracyAfter: valBefore,
        contaminationBlockedCount,
        status: 'rejected_contamination',
        createdAt: new Date().toISOString(),
      };
      this.batches.push(rejected);
      return rejected;
    }

    const candidate = trainNeuralModel(cleanSamples, independentVal, {
      version: 'V100',
      architecture: 'v96_swiglu_calibrated',
      activation: 'swiglu',
      hiddenDim: 28,
      epochs: 28,
      learningRate: 0.08,
      l2Lambda: 0.0012,
      dropoutRate: 0.08,
      seed: 10042 + this.batches.length,
    });

    if (candidate.trainingMetrics.valAccuracy + 0.02 < valBefore) {
      const regressed: LearningBatchRecord = {
        id: `lb-${Date.now()}`,
        orgId: session.orgId,
        submittedBy: session.email,
        sampleCount: cleanSamples.length,
        baseVersion: baseSnap.version,
        candidateVersion: candidate.version,
        valAccuracyBefore: valBefore,
        valAccuracyAfter: candidate.trainingMetrics.valAccuracy,
        contaminationBlockedCount,
        status: 'rejected_regression',
        createdAt: new Date().toISOString(),
      };
      this.batches.push(regressed);
      return regressed;
    }

    this.versionHistory.push(baseSnap);
    neural.registerSnapshot(candidate);
    neural.setActiveVersion(candidate.version);

    const accepted: LearningBatchRecord = {
      id: `lb-${Date.now()}`,
      orgId: session.orgId,
      submittedBy: session.email,
      sampleCount: cleanSamples.length,
      baseVersion: baseSnap.version,
      candidateVersion: candidate.version,
      valAccuracyBefore: valBefore,
      valAccuracyAfter: candidate.trainingMetrics.valAccuracy,
      contaminationBlockedCount,
      status: 'accepted_in_sandbox',
      createdAt: new Date().toISOString(),
    };
    this.batches.push(accepted);
    return accepted;
  }

  rollbackLast(session: VerifiedSessionContext, neural: NeuralEngine): NeuralSnapshot | null {
    if (session.role !== 'owner' && session.role !== 'architect') {
      throw new Error('Unauthorized role for neural rollback.');
    }
    const previous = this.versionHistory.pop();
    if (!previous) return null;
    if (previous.version !== 'V72') {
      neural.registerSnapshot(previous);
    }
    neural.setActiveVersion(previous.version);
    const lastBatch = this.batches[this.batches.length - 1];
    if (lastBatch) lastBatch.status = 'rolled_back';
    return previous;
  }

  /** V96 — Meta-Learning Strategy Comparison */
  compareLearningStrategies(snapshots: NeuralSnapshot[]) {
    return snapshots.map((s) => ({
      version: s.version,
      architecture: s.architecture,
      activation: s.activation,
      regularizationL2: s.l2Lambda,
      temperature: s.temperature,
      valAccuracy: s.trainingMetrics.valAccuracy,
      trainLoss: s.trainingMetrics.trainLoss,
      recommended: s.architecture === 'v96_swiglu_calibrated',
    }));
  }

  getBatches(orgId: string) {
    return this.batches.filter((b) => b.orgId === orgId);
  }
}
