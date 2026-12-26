/**
 * NARA COGNITIVE CORE — V73 to V100 TypeScript Contracts
 * Project: Garciloga (Target repo: Garciloga/codezero)
 */

export type NaraVersion =
  | 'V72'
  | 'V73' | 'V74' | 'V75' | 'V76' | 'V77' | 'V78' | 'V79' | 'V80'
  | 'V81' | 'V82' | 'V83' | 'V84' | 'V85' | 'V86' | 'V87' | 'V88'
  | 'V89' | 'V90' | 'V91' | 'V92' | 'V93' | 'V94' | 'V95' | 'V96'
  | 'V97' | 'V98' | 'V99' | 'V100';

export type UserRole = 'owner' | 'architect' | 'auditor' | 'operator';

export interface VerifiedSessionContext {
  sessionId: string;
  userId: string;
  email: string;
  orgId: string;
  role: UserRole;
  issuedAt: number;
  expiresAt: number;
  verifiedByServer: true;
}

export const COGNITIVE_CLASSES = [
  'garciloga_architecture',
  'security_governance',
  'memory_knowledge',
  'causal_simulation',
  'planning_goals',
  'error_correction',
  'bilingual_query',
  'out_of_scope_abstain',
] as const;

export type CognitiveClass = (typeof COGNITIVE_CLASSES)[number];

export type ActivationType = 'relu' | 'leaky_relu' | 'tanh' | 'gelu' | 'swiglu';
export type ArchitectureType = 'v72_mlp_baseline' | 'v73_mlp_l2' | 'v82_residual_gelu' | 'v96_swiglu_calibrated';
export type RegularizationStrategy =
  | 'none'
  | 'l2_weight_decay'
  | 'dropout_inverted'
  | 'l2_dropout_cosine'
  | 'l2_dropout_calibrated';

export interface NeuralSnapshot {
  version: NaraVersion;
  architecture: ArchitectureType;
  activation: ActivationType;
  regularizationStrategy?: RegularizationStrategy;
  dropoutRate?: number;
  inputDim: number;
  hiddenDim: number;
  outputDim: number;
  l2Lambda: number;
  temperature: number;
  classes: readonly CognitiveClass[];
  weights: {
    w1: number[][];
    b1: number[];
    w2: number[][];
    b2: number[];
    wRes?: number[][];
    wGate?: number[][];
    bGate?: number[];
  };
  trainingMetrics: {
    epochs: number;
    learningRate: number;
    trainLoss: number;
    valAccuracy: number;
    trainedAt: string;
  };
  checksum: string;
}

export interface NeuralPrediction {
  predictedClass: CognitiveClass;
  confidence: number;
  rawLogits: number[];
  probabilities: Record<CognitiveClass, number>;
  entropy: number;
  latencyMs: number;
  modelVersion: NaraVersion;
}

export interface SemanticAnalysis {
  originalText: string;
  normalizedText: string;
  language: 'es' | 'en' | 'bilingual';
  tokens: string[];
  lemmas: string[];
  matchedSynonyms: Array<{ surface: string; canonical: string }>;
  detectedParaphraseIntent: string | null;
  ambiguities: Array<{ term: string; interpretations: string[]; resolvedTo: string }>;
  featureVector: number[];
  domainEntities: string[];
}

export interface EpisodicMemoryRecord {
  id: string;
  orgId: string;
  userId: string;
  timestamp: string;
  expiresAt: string;
  provenance: string;
  summary: string;
  language: 'es' | 'en' | 'bilingual';
  tags: string[];
  salience: number;
  consolidated: boolean;
}

export interface SemanticFactRecord {
  id: string;
  orgId: string;
  subject: string;
  predicate: string;
  object: string;
  verified: boolean;
  confidence: number;
  source: string;
  updatedAt: string;
}

export interface WorkingMemorySlot {
  taskId: string;
  orgId: string;
  goal: string;
  premises: string[];
  intermediateResults: string[];
  activeHypotheses: string[];
  updatedAt: string;
}

export interface KnowledgeNode {
  id: string;
  label: string;
  kind: 'module' | 'rule' | 'concept' | 'process' | 'constraint';
  domain: string;
  description: string;
}

export interface KnowledgeEdge {
  id: string;
  from: string;
  to: string;
  relation: 'depends_on' | 'enforces' | 'produces' | 'contradicts' | 'extends';
  weight: number;
}

export interface ReasoningResult {
  deductiveConclusions: Array<{ statement: string; ruleChain: string[]; verified: boolean }>;
  inductiveGeneralizations: Array<{ pattern: string; supportCount: number; confidence: number }>;
  abductiveHypotheses: Array<{ hypothesis: string; explains: string; plausibility: number }>;
  contradictionsDetected: Array<{ claimA: string; claimB: string; severity: 'low' | 'medium' | 'high'; explanation: string }>;
}

export interface CausalAnalysisResult {
  intervention: string;
  projectedOutcomes: Array<{ node: string; delta: number; confidence: number; mechanism: string }>;
  counterfactual: string;
  alternativeCauses: Array<{ factor: string; likelihood: number }>;
  correlationOnlyWarnings: string[];
}

export interface UncertaintyAssessment {
  calibratedConfidence: number;
  shouldAbstain: boolean;
  abstentionReason: string | null;
  insufficientEvidenceFlags: string[];
  epistemicUncertainty: number;
}

export interface DetectedError {
  id: string;
  orgId: string;
  category: 'contradiction' | 'stale_memory' | 'calibration_drift' | 'security_boundary' | 'logical_gap';
  severity: 'low' | 'medium' | 'high';
  description: string;
  detectedAt: string;
  resolved: boolean;
}

export interface CorrectionProposal {
  id: string;
  orgId: string;
  errorId: string;
  targetEngine: string;
  beforeState: string;
  proposedAfterState: string;
  rationale: string;
  status: 'pending_human_approval' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface GoalProposal {
  id: string;
  orgId: string;
  title: string;
  rationale: string;
  domain: 'garciloga_quality' | 'knowledge_consolidation' | 'evaluation_coverage' | 'security_hardening';
  estimatedComputeMs: number;
  status: 'proposed' | 'authorized' | 'rejected' | 'completed';
  authorizedBy?: string;
}

export interface HierarchicalPlan {
  goalId: string;
  title: string;
  computeBudgetMs: number;
  terminationCondition: string;
  steps: Array<{
    id: string;
    name: string;
    engine: string;
    dependencies: string[];
    fallbackStep: string;
    estimatedMs: number;
    status: 'ready' | 'simulated' | 'blocked';
  }>;
}

export interface CognitiveCycleTrace {
  cycleId: string;
  orgId: string;
  userId: string;
  timestamp: string;
  input: string;
  version: NaraVersion;
  attentionWeights: Record<string, number>;
  semantic: SemanticAnalysis;
  neuralV72Baseline: NeuralPrediction;
  neuralCurrent: NeuralPrediction;
  retrievedEpisodes: EpisodicMemoryRecord[];
  retrievedFacts: SemanticFactRecord[];
  reasoning: ReasoningResult;
  causal: CausalAnalysisResult;
  uncertainty: UncertaintyAssessment;
  metacognitiveStrategy: string;
  curiosityQuestions: string[];
  creativeProposals: Array<{ title: string; mechanism: string; noveltyScore: number; feasibilityScore: number }>;
  detectedErrors: DetectedError[];
  safetyChecksPassed: string[];
  finalResponse: string;
  totalLatencyMs: number;
}

export interface ConfusionMatrixResult {
  labels: readonly CognitiveClass[];
  matrix: number[][];
  perClass: Record<CognitiveClass, { precision: number; recall: number; f1: number; support: number }>;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  accuracy: number;
}

export interface ScientificEvaluationReport {
  runId: string;
  executedAt: string;
  datasetStats: {
    totalGenerated: number;
    exactDuplicatesRemoved: number;
    semanticDuplicatesRemoved: number;
    totalUniqueScenarios: number;
    trainCount: number;
    validationCount: number;
    testCount: number;
    oodCount: number;
    adversarialCount: number;
    humanReviewedGoldCount: number;
  };
  models: Array<{
    version: NaraVersion;
    architecture: ArchitectureType;
    testMetrics: ConfusionMatrixResult;
    oodAccuracy: number;
    adversarialPassRate: number;
    humanGoldAccuracy: number;
    expectedCalibrationError: number;
    avgLatencyMs: number;
    regressionVsV72: number;
  }>;
  cognitiveBattery: Array<{
    capability: string;
    versionRange: string;
    scenariosTested: number;
    passed: number;
    passRate: number;
    status: 'verified' | 'needs_review';
  }>;
}

export interface PreflightCheckItem {
  id: string;
  name: string;
  versionRef: string;
  passed: boolean;
  detail: string;
  checkedAt: string;
}

export interface AwakeningState {
  active: boolean;
  authorizedBy: string | null;
  authorizedOrgId: string | null;
  activatedAt: string | null;
  emergencyStopped: boolean;
  cyclesCompleted: number;
  maxCyclesBudget: number;
  maxComputeMsBudget: number;
  computeMsUsed: number;
  preflightPassed: boolean;
  preflightChecks: PreflightCheckItem[];
  lastCycleTraceId: string | null;
  cycleLog: Array<{
    cycleNumber: number;
    timestamp: string;
    focus: string;
    confidence: number;
    computeMs: number;
    outcome: string;
  }>;
}

export interface EngineStatusRecord {
  id: string;
  name: string;
  versionIntroduced: NaraVersion;
  status: 'active' | 'guarded' | 'standby';
  invocations: number;
  avgLatencyMs: number;
  lastUpdated: string;
  contractSummary: string;
}

export interface VersionMilestone {
  version: NaraVersion;
  phase: string;
  title: string;
  status: 'implemented_and_tested' | 'baseline_preserved';
  summary: string;
  snapshotAccuracy?: number;
}
