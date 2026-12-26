import {
  ActivationType,
  ArchitectureType,
  COGNITIVE_CLASSES,
  CognitiveClass,
  ConfusionMatrixResult,
  NaraVersion,
  NeuralPrediction,
  NeuralSnapshot,
  RegularizationStrategy,
} from './nara-types';
import v72SnapshotData from './models/nara-v3-v72-snapshot.json';

export const V72_BASELINE_MODEL_PATH = 'models/nara-v3-v72-snapshot.json' as const;

export interface LabeledVectorSample {
  features: number[];
  label: CognitiveClass;
}

export interface ArchitectureDescriptor {
  id: ArchitectureType;
  label: string;
  introducedIn: NaraVersion;
  hasResidualSkip: boolean;
  supportsGatedLinearUnit: boolean;
  defaultHiddenDim: number;
  defaultUsesMomentum: boolean;
  defaultUsesCosineSchedule: boolean;
  defaultUsesTemperatureCalibration: boolean;
  description: string;
}

export interface RegularizationDescriptor {
  id: RegularizationStrategy;
  label: string;
  l2Lambda: number;
  dropoutRate: number;
  momentum: number;
  cosineLrDecay: boolean;
  gradientClip: number;
  temperatureCalibration: boolean;
  description: string;
}

export interface ActivationDescriptor {
  id: ActivationType;
  label: string;
  isGated: boolean;
  smooth: boolean;
  zeroCentered: boolean;
  forward: (x: number, gate?: number) => number;
  derivative: (x: number) => number;
  description: string;
}

export interface TrainingConfig {
  version: NaraVersion;
  architecture: ArchitectureType;
  activation: ActivationType;
  hiddenDim: number;
  epochs: number;
  learningRate: number;
  l2Lambda: number;
  dropoutRate: number;
  seed: number;
  regularization?: RegularizationStrategy;
  momentum?: number;
  cosineLrDecay?: boolean;
  gradientClip?: number;
  temperatureCalibration?: boolean;
}

export interface NeuralSnapshotValidationResult {
  valid: boolean;
  errors: string[];
}

export interface SnapshotEvaluationMetrics {
  version: NaraVersion;
  architecture: ArchitectureType;
  activation: ActivationType;
  regularization: RegularizationStrategy;
  hiddenDim: number;
  parameterCount: number;
  sampleCount: number;
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  crossEntropyLoss: number;
  expectedCalibrationError: number;
  avgLatencyMs: number;
  confusionMatrix: ConfusionMatrixResult;
}

export interface RegressionComparison {
  baselineVersion: NaraVersion;
  candidateVersion: NaraVersion;
  accuracyDelta: number;
  macroF1Delta: number;
  lossDelta: number;
  eceDelta: number;
  latencyDeltaMs: number;
  parameterDelta: number;
  regressionDetected: boolean;
  verdict: 'improved' | 'equivalent' | 'regressed';
}

export interface ComparativeExperimentSpec {
  id: string;
  label: string;
  axis: 'architecture' | 'regularization' | 'activation' | 'full_evolution';
  config: TrainingConfig;
}

export interface ComparativeEvaluationEntry {
  experimentId: string;
  label: string;
  axis: 'baseline' | ComparativeExperimentSpec['axis'];
  snapshot: NeuralSnapshot;
  validation: SnapshotEvaluationMetrics;
  test: SnapshotEvaluationMetrics;
  vsV72Baseline: RegressionComparison;
  rank: number;
}

export interface ComparativeNeuralReport {
  baselineModelPath: typeof V72_BASELINE_MODEL_PATH;
  baselineSnapshotChecksum: string;
  executedAt: string;
  trainSamples: number;
  validationSamples: number;
  testSamples: number;
  baselineEntry: ComparativeEvaluationEntry;
  entries: ComparativeEvaluationEntry[];
  bestOverall: ComparativeEvaluationEntry;
  bestByAxis: {
    architecture: ComparativeEvaluationEntry | null;
    regularization: ComparativeEvaluationEntry | null;
    activation: ComparativeEvaluationEntry | null;
  };
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function gelu(x: number): number {
  const c = Math.sqrt(2 / Math.PI);
  return 0.5 * x * (1 + Math.tanh(c * (x + 0.044715 * x * x * x)));
}

function geluGrad(x: number): number {
  const c = Math.sqrt(2 / Math.PI);
  const inner = c * (x + 0.044715 * x * x * x);
  const th = Math.tanh(inner);
  const sech2 = 1 - th * th;
  const dInner = c * (1 + 3 * 0.044715 * x * x);
  return 0.5 * (1 + th) + 0.5 * x * sech2 * dInner;
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

function silu(x: number): number {
  return x * sigmoid(x);
}

function siluGrad(x: number): number {
  const s = sigmoid(x);
  return s + x * s * (1 - s);
}

const LEAKY_RELU_ALPHA = 0.01;

export const ARCHITECTURE_REGISTRY: Record<ArchitectureType, ArchitectureDescriptor> = {
  v72_mlp_baseline: {
    id: 'v72_mlp_baseline',
    label: 'V72 Baseline MLP (24→12→8)',
    introducedIn: 'V72',
    hasResidualSkip: false,
    supportsGatedLinearUnit: false,
    defaultHiddenDim: 12,
    defaultUsesMomentum: false,
    defaultUsesCosineSchedule: false,
    defaultUsesTemperatureCalibration: false,
    description: 'Red neuronal heredada de una capa oculta (12 neuronas), SGD simple sin momentum ni skip residual.',
  },
  v73_mlp_l2: {
    id: 'v73_mlp_l2',
    label: 'V73 Evolved MLP (24→24→8)',
    introducedIn: 'V73',
    hasResidualSkip: false,
    supportsGatedLinearUnit: false,
    defaultHiddenDim: 24,
    defaultUsesMomentum: true,
    defaultUsesCosineSchedule: true,
    defaultUsesTemperatureCalibration: false,
    description: 'Evolución V73 con capa oculta ampliada, mini-batches, momentum, cosine decay y regularización L2/Dropout.',
  },
  v82_residual_gelu: {
    id: 'v82_residual_gelu',
    label: 'V82 Residual Skip MLP (24→24→8 + wRes)',
    introducedIn: 'V82',
    hasResidualSkip: true,
    supportsGatedLinearUnit: false,
    defaultHiddenDim: 24,
    defaultUsesMomentum: true,
    defaultUsesCosineSchedule: true,
    defaultUsesTemperatureCalibration: false,
    description: 'Proyección residual directa entrada→salida (wRes) combinada con capa oculta no lineal regularizada.',
  },
  v96_swiglu_calibrated: {
    id: 'v96_swiglu_calibrated',
    label: 'V96 Gated SwiGLU + Residual + Calibration',
    introducedIn: 'V96',
    hasResidualSkip: true,
    supportsGatedLinearUnit: true,
    defaultHiddenDim: 28,
    defaultUsesMomentum: true,
    defaultUsesCosineSchedule: true,
    defaultUsesTemperatureCalibration: true,
    description: 'Arquitectura con compuerta multiplicativa SwiGLU, proyección residual directa y calibración de temperatura.',
  },
};

export const REGULARIZATION_STRATEGIES: Record<RegularizationStrategy, RegularizationDescriptor> = {
  none: {
    id: 'none',
    label: 'Sin regularización (SGD puro)',
    l2Lambda: 0,
    dropoutRate: 0,
    momentum: 0,
    cosineLrDecay: false,
    gradientClip: 5.0,
    temperatureCalibration: false,
    description: 'Entrenamiento base sin weight decay, dropout ni decaimiento de tasa de aprendizaje.',
  },
  l2_weight_decay: {
    id: 'l2_weight_decay',
    label: 'L2 Weight Decay + Momentum',
    l2Lambda: 0.001,
    dropoutRate: 0,
    momentum: 0.85,
    cosineLrDecay: false,
    gradientClip: 2.0,
    temperatureCalibration: false,
    description: 'Penalización L2 sobre pesos sinápticos y momentum para estabilizar gradientes.',
  },
  dropout_inverted: {
    id: 'dropout_inverted',
    label: 'Inverted Dropout + Momentum',
    l2Lambda: 0,
    dropoutRate: 0.1,
    momentum: 0.85,
    cosineLrDecay: false,
    gradientClip: 2.0,
    temperatureCalibration: false,
    description: 'Dropout invertido en capa oculta durante entrenamiento para reducir co-adaptación neuronal.',
  },
  l2_dropout_cosine: {
    id: 'l2_dropout_cosine',
    label: 'L2 + Dropout + Cosine LR + Clipping',
    l2Lambda: 0.0008,
    dropoutRate: 0.05,
    momentum: 0.85,
    cosineLrDecay: true,
    gradientClip: 2.0,
    temperatureCalibration: false,
    description: 'Estrategia combinada V73: L2, dropout moderado, recorte de gradiente y annealing coseno.',
  },
  l2_dropout_calibrated: {
    id: 'l2_dropout_calibrated',
    label: 'L2 + Dropout + Cosine LR + Temp Scaling',
    l2Lambda: 0.0006,
    dropoutRate: 0.04,
    momentum: 0.85,
    cosineLrDecay: true,
    gradientClip: 2.0,
    temperatureCalibration: true,
    description: 'Regularización combinada más calibración térmica sobre validación para minimizar NLL y ECE.',
  },
};

export const ACTIVATION_REGISTRY: Record<ActivationType, ActivationDescriptor> = {
  relu: {
    id: 'relu',
    label: 'ReLU (max(0, x))',
    isGated: false,
    smooth: false,
    zeroCentered: false,
    forward: (x) => (x > 0 ? x : 0),
    derivative: (x) => (x > 0 ? 1 : 0),
    description: 'Activación clásica rápida de V72; susceptible a neuronas inactivas en valores negativos.',
  },
  leaky_relu: {
    id: 'leaky_relu',
    label: 'Leaky ReLU (α=0.01)',
    isGated: false,
    smooth: false,
    zeroCentered: false,
    forward: (x) => (x > 0 ? x : LEAKY_RELU_ALPHA * x),
    derivative: (x) => (x > 0 ? 1 : LEAKY_RELU_ALPHA),
    description: 'Variante V73 que mantiene gradiente no nulo en la región negativa para evitar neuronas muertas.',
  },
  tanh: {
    id: 'tanh',
    label: 'Tanh (Hyperbolic Tangent)',
    isGated: false,
    smooth: true,
    zeroCentered: true,
    forward: (x) => Math.tanh(x),
    derivative: (x) => {
      const t = Math.tanh(x);
      return 1 - t * t;
    },
    description: 'Activación suave centrada en cero; útil para comparar saturación frente a activaciones modernas.',
  },
  gelu: {
    id: 'gelu',
    label: 'GELU (Gaussian Error Linear Unit)',
    isGated: false,
    smooth: true,
    zeroCentered: false,
    forward: (x) => gelu(x),
    derivative: (x) => geluGrad(x),
    description: 'Activación probabilística suave con curvatura continua para mejorar estabilidad de gradiente.',
  },
  swiglu: {
    id: 'swiglu',
    label: 'SwiGLU (SiLU Gate × Linear)',
    isGated: true,
    smooth: true,
    zeroCentered: false,
    forward: (x, gate = 0) => silu(gate) * x,
    derivative: (x) => siluGrad(x),
    description: 'Unidad lineal con compuerta multiplicativa SiLU que modula dinámicamente las características activas.',
  },
};

function softmax(logits: number[], temperature = 1.0): number[] {
  const temp = Math.max(0.25, temperature);
  const scaled = logits.map((l) => l / temp);
  const maxL = Math.max(...scaled);
  const exps = scaled.map((l) => Math.exp(l - maxL));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

function computeChecksum(weights: NeuralSnapshot['weights'], version: string): string {
  let acc = 2166136261;
  const mix = (n: number) => {
    const q = Math.round(n * 1e6);
    acc ^= q & 0xffffffff;
    acc = Math.imul(acc, 16777619);
  };
  for (let i = 0; i < version.length; i++) mix(version.charCodeAt(i));
  for (const row of weights.w1) for (const v of row) mix(v);
  for (const v of weights.b1) mix(v);
  for (const row of weights.w2) for (const v of row) mix(v);
  for (const v of weights.b2) mix(v);
  return `nara-fnv1a-${(acc >>> 0).toString(16).padStart(8, '0')}`;
}

function isFiniteMatrix(mat: unknown, rows: number, cols: number): boolean {
  if (!Array.isArray(mat) || mat.length !== rows) return false;
  for (const row of mat) {
    if (!Array.isArray(row) || row.length !== cols) return false;
    for (const val of row) {
      if (typeof val !== 'number' || !Number.isFinite(val)) return false;
    }
  }
  return true;
}

function isFiniteVector(vec: unknown, len: number): boolean {
  if (!Array.isArray(vec) || vec.length !== len) return false;
  return vec.every((val) => typeof val === 'number' && Number.isFinite(val));
}

export function validateNeuralSnapshot(snapshot: unknown): NeuralSnapshotValidationResult {
  const errors: string[] = [];
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, errors: ['Snapshot must be a non-null JSON object.'] };
  }
  const s = snapshot as Partial<NeuralSnapshot>;

  if (typeof s.version !== 'string' || s.version.length === 0) {
    errors.push('Missing or invalid snapshot version.');
  }
  if (!s.architecture || !(s.architecture in ARCHITECTURE_REGISTRY)) {
    errors.push(`Unsupported architecture: ${String(s.architecture)}`);
  }
  if (!s.activation || !(s.activation in ACTIVATION_REGISTRY)) {
    errors.push(`Unsupported activation: ${String(s.activation)}`);
  }
  if (s.inputDim !== 24) {
    errors.push(`Expected inputDim=24, received ${String(s.inputDim)}.`);
  }
  if (typeof s.hiddenDim !== 'number' || !Number.isInteger(s.hiddenDim) || s.hiddenDim <= 0) {
    errors.push(`Invalid hiddenDim: ${String(s.hiddenDim)}.`);
  }
  if (s.outputDim !== COGNITIVE_CLASSES.length) {
    errors.push(`Expected outputDim=${COGNITIVE_CLASSES.length}, received ${String(s.outputDim)}.`);
  }
  if (
    !Array.isArray(s.classes) ||
    s.classes.length !== COGNITIVE_CLASSES.length ||
    s.classes.some((c, i) => c !== COGNITIVE_CLASSES[i])
  ) {
    errors.push('Snapshot classes do not match COGNITIVE_CLASSES.');
  }
  if (typeof s.checksum !== 'string' || s.checksum.length === 0) {
    errors.push('Missing snapshot checksum.');
  }

  const hiddenDim = typeof s.hiddenDim === 'number' ? s.hiddenDim : 0;
  if (!s.weights || typeof s.weights !== 'object') {
    errors.push('Missing weights object.');
  } else {
    if (!isFiniteMatrix(s.weights.w1, 24, hiddenDim)) {
      errors.push(`weights.w1 must be a finite 24x${hiddenDim} matrix.`);
    }
    if (!isFiniteVector(s.weights.b1, hiddenDim)) {
      errors.push(`weights.b1 must be a finite vector of length ${hiddenDim}.`);
    }
    if (!isFiniteMatrix(s.weights.w2, hiddenDim, COGNITIVE_CLASSES.length)) {
      errors.push(`weights.w2 must be a finite ${hiddenDim}x${COGNITIVE_CLASSES.length} matrix.`);
    }
    if (!isFiniteVector(s.weights.b2, COGNITIVE_CLASSES.length)) {
      errors.push(`weights.b2 must be a finite vector of length ${COGNITIVE_CLASSES.length}.`);
    }
    if (s.weights.wRes !== undefined && !isFiniteMatrix(s.weights.wRes, 24, COGNITIVE_CLASSES.length)) {
      errors.push(`weights.wRes must be a finite 24x${COGNITIVE_CLASSES.length} matrix.`);
    }
    if (s.weights.wGate !== undefined && !isFiniteMatrix(s.weights.wGate, 24, hiddenDim)) {
      errors.push(`weights.wGate must be a finite 24x${hiddenDim} matrix.`);
    }
    if (s.weights.bGate !== undefined && !isFiniteVector(s.weights.bGate, hiddenDim)) {
      errors.push(`weights.bGate must be a finite vector of length ${hiddenDim}.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

function cloneSnapshot(snapshot: NeuralSnapshot): NeuralSnapshot {
  return {
    ...snapshot,
    classes: [...snapshot.classes],
    weights: {
      w1: snapshot.weights.w1.map((r) => [...r]),
      b1: [...snapshot.weights.b1],
      w2: snapshot.weights.w2.map((r) => [...r]),
      b2: [...snapshot.weights.b2],
      ...(snapshot.weights.wRes ? { wRes: snapshot.weights.wRes.map((r) => [...r]) } : {}),
      ...(snapshot.weights.wGate ? { wGate: snapshot.weights.wGate.map((r) => [...r]) } : {}),
      ...(snapshot.weights.bGate ? { bGate: [...snapshot.weights.bGate] } : {}),
    },
    trainingMetrics: { ...snapshot.trainingMetrics },
  };
}

export function loadV72BaselineFromJson(rawJson: string): NeuralSnapshot {
  const parsed: unknown = JSON.parse(rawJson);
  const validation = validateNeuralSnapshot(parsed);
  if (!validation.valid) {
    throw new Error(`Invalid V72 snapshot JSON (${V72_BASELINE_MODEL_PATH}): ${validation.errors.join('; ')}`);
  }
  const snap = parsed as NeuralSnapshot;
  if (snap.version !== 'V72' || snap.architecture !== 'v72_mlp_baseline') {
    throw new Error(`Expected V72 baseline snapshot, got ${snap.version}/${snap.architecture}.`);
  }
  return cloneSnapshot(snap);
}

export function loadV72BaselineSnapshot(): NeuralSnapshot {
  const validation = validateNeuralSnapshot(v72SnapshotData);
  if (!validation.valid) {
    throw new Error(
      `Corrupted V72 baseline snapshot at ${V72_BASELINE_MODEL_PATH}: ${validation.errors.join('; ')}`
    );
  }
  return cloneSnapshot(v72SnapshotData as unknown as NeuralSnapshot);
}

export function countModelParameters(snapshot: NeuralSnapshot): number {
  const { w1, b1, w2, b2, wRes, wGate, bGate } = snapshot.weights;
  let total =
    w1.reduce((acc, r) => acc + r.length, 0) +
    b1.length +
    w2.reduce((acc, r) => acc + r.length, 0) +
    b2.length;
  if (wRes) total += wRes.reduce((acc, r) => acc + r.length, 0);
  if (wGate) total += wGate.reduce((acc, r) => acc + r.length, 0);
  if (bGate) total += bGate.length;
  return total;
}

function inferRegularizationStrategy(snapshot: NeuralSnapshot): RegularizationStrategy {
  if (snapshot.regularizationStrategy) {
    return snapshot.regularizationStrategy;
  }
  if (snapshot.architecture === 'v72_mlp_baseline') return 'none';
  if (snapshot.architecture === 'v96_swiglu_calibrated') return 'l2_dropout_calibrated';
  if (snapshot.l2Lambda > 0 && (snapshot.dropoutRate ?? 0) > 0) return 'l2_dropout_cosine';
  if (snapshot.l2Lambda > 0) return 'l2_weight_decay';
  if ((snapshot.dropoutRate ?? 0) > 0) return 'dropout_inverted';
  return 'none';
}

export function forwardNeuralSnapshot(snapshot: NeuralSnapshot, features: number[]): NeuralPrediction {
  const t0 = performance.now();
  const { inputDim, hiddenDim, outputDim, activation, architecture, temperature, weights } = snapshot;
  const actSpec = ACTIVATION_REGISTRY[activation];

  const hidden = new Array<number>(hiddenDim).fill(0);
  for (let h = 0; h < hiddenDim; h++) {
    let sum = weights.b1[h] ?? 0;
    let gateSum = weights.bGate?.[h] ?? 0;
    for (let i = 0; i < inputDim; i++) {
      const xi = features[i] ?? 0;
      sum += xi * (weights.w1[i]?.[h] ?? 0);
      if (activation === 'swiglu' && weights.wGate) {
        gateSum += xi * (weights.wGate[i]?.[h] ?? 0);
      }
    }
    hidden[h] = activation === 'swiglu' ? actSpec.forward(sum, gateSum) : actSpec.forward(sum);
  }

  const logits = new Array<number>(outputDim).fill(0);
  for (let o = 0; o < outputDim; o++) {
    let sum = weights.b2[o] ?? 0;
    for (let h = 0; h < hiddenDim; h++) {
      sum += hidden[h] * (weights.w2[h]?.[o] ?? 0);
    }
    if ((architecture === 'v82_residual_gelu' || architecture === 'v96_swiglu_calibrated') && weights.wRes) {
      for (let i = 0; i < inputDim; i++) {
        sum += (features[i] ?? 0) * (weights.wRes[i]?.[o] ?? 0);
      }
    }
    logits[o] = sum;
  }

  const probs = softmax(logits, temperature);
  let bestIdx = 0;
  let bestProb = probs[0];
  let entropy = 0;
  const probabilities = {} as Record<CognitiveClass, number>;

  for (let o = 0; o < outputDim; o++) {
    const cls = COGNITIVE_CLASSES[o];
    const p = probs[o];
    probabilities[cls] = Number(p.toFixed(6));
    if (p > bestProb) {
      bestProb = p;
      bestIdx = o;
    }
    if (p > 1e-9) {
      entropy -= p * Math.log2(p);
    }
  }

  const latencyMs = Math.max(0.01, Number((performance.now() - t0).toFixed(4)));
  return {
    predictedClass: COGNITIVE_CLASSES[bestIdx],
    confidence: Number(bestProb.toFixed(6)),
    rawLogits: logits.map((v) => Number(v.toFixed(5))),
    probabilities,
    entropy: Number(entropy.toFixed(5)),
    latencyMs,
    modelVersion: snapshot.version,
  };
}

function resolveTrainingHyperparams(config: TrainingConfig) {
  const archSpec = ARCHITECTURE_REGISTRY[config.architecture];
  const regSpec = config.regularization ? REGULARIZATION_STRATEGIES[config.regularization] : null;

  const l2Lambda = config.l2Lambda ?? regSpec?.l2Lambda ?? 0;
  const dropoutRate = config.dropoutRate ?? regSpec?.dropoutRate ?? 0;
  const momentum =
    config.momentum ??
    regSpec?.momentum ??
    (archSpec.defaultUsesMomentum ? 0.85 : 0);
  const cosineLrDecay =
    config.cosineLrDecay ??
    regSpec?.cosineLrDecay ??
    archSpec.defaultUsesCosineSchedule;
  const gradientClip = config.gradientClip ?? regSpec?.gradientClip ?? 2.0;
  const temperatureCalibration =
    config.temperatureCalibration ??
    regSpec?.temperatureCalibration ??
    archSpec.defaultUsesTemperatureCalibration;

  const effectiveStrategy: RegularizationStrategy =
    config.regularization ??
    (temperatureCalibration
      ? 'l2_dropout_calibrated'
      : l2Lambda > 0 && dropoutRate > 0 && cosineLrDecay
      ? 'l2_dropout_cosine'
      : l2Lambda > 0
      ? 'l2_weight_decay'
      : dropoutRate > 0
      ? 'dropout_inverted'
      : 'none');

  return {
    archSpec,
    l2Lambda,
    dropoutRate,
    momentum,
    cosineLrDecay,
    gradientClip,
    temperatureCalibration,
    effectiveStrategy,
  };
}

export function trainNeuralModel(
  trainData: LabeledVectorSample[],
  valData: LabeledVectorSample[],
  config: TrainingConfig
): NeuralSnapshot {
  const rng = seededRandom(config.seed);
  const inputDim = 24;
  const hiddenDim = config.hiddenDim;
  const outputDim = COGNITIVE_CLASSES.length;
  const scale1 = Math.sqrt(2 / (inputDim + hiddenDim));
  const scale2 = Math.sqrt(2 / (hiddenDim + outputDim));

  const resolved = resolveTrainingHyperparams(config);
  const actSpec = ACTIVATION_REGISTRY[config.activation];

  const randMatrix = (rows: number, cols: number, scale: number) =>
    Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => Number(((rng() * 2 - 1) * scale).toFixed(6)))
    );

  const w1 = randMatrix(inputDim, hiddenDim, scale1);
  const b1 = new Array<number>(hiddenDim).fill(0);
  const w2 = randMatrix(hiddenDim, outputDim, scale2);
  const b2 = new Array<number>(outputDim).fill(0);
  const useResidual = resolved.archSpec.hasResidualSkip;
  const useSwiGlu = config.activation === 'swiglu';
  const wRes = useResidual ? randMatrix(inputDim, outputDim, 0.08) : undefined;
  const wGate = useSwiGlu ? randMatrix(inputDim, hiddenDim, scale1) : undefined;
  const bGate = useSwiGlu ? new Array<number>(hiddenDim).fill(0.85) : undefined;

  const classToIndex = new Map<CognitiveClass, number>(
    COGNITIVE_CLASSES.map((c, idx) => [c, idx])
  );

  const batchSize = 32;
  const momentum = resolved.momentum;
  const vW1 = Array.from({ length: inputDim }, () => new Array<number>(hiddenDim).fill(0));
  const vB1 = new Array<number>(hiddenDim).fill(0);
  const vW2 = Array.from({ length: hiddenDim }, () => new Array<number>(outputDim).fill(0));
  const vB2 = new Array<number>(outputDim).fill(0);
  const vWRes = useResidual ? Array.from({ length: inputDim }, () => new Array<number>(outputDim).fill(0)) : null;
  const vWGate = useSwiGlu ? Array.from({ length: inputDim }, () => new Array<number>(hiddenDim).fill(0)) : null;
  const vBGate = useSwiGlu ? new Array<number>(hiddenDim).fill(0) : null;

  let finalTrainLoss = 0;

  for (let epoch = 0; epoch < config.epochs; epoch++) {
    const lr = !resolved.cosineLrDecay
      ? config.learningRate
      : config.learningRate * (0.25 + 0.75 * 0.5 * (1 + Math.cos((Math.PI * epoch) / config.epochs)));

    let epochLoss = 0;
    const indices = trainData.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    for (let start = 0; start < indices.length; start += batchSize) {
      const batchIndices = indices.slice(start, start + batchSize);
      const invB = 1 / Math.max(1, batchIndices.length);

      const gW1 = Array.from({ length: inputDim }, () => new Array<number>(hiddenDim).fill(0));
      const gB1 = new Array<number>(hiddenDim).fill(0);
      const gW2 = Array.from({ length: hiddenDim }, () => new Array<number>(outputDim).fill(0));
      const gB2 = new Array<number>(outputDim).fill(0);
      const gWRes = useResidual
        ? Array.from({ length: inputDim }, () => new Array<number>(outputDim).fill(0))
        : null;
      const gWGate = useSwiGlu
        ? Array.from({ length: inputDim }, () => new Array<number>(hiddenDim).fill(0))
        : null;
      const gBGate = useSwiGlu ? new Array<number>(hiddenDim).fill(0) : null;

      for (const idx of batchIndices) {
        const sample = trainData[idx];
        const targetIdx = classToIndex.get(sample.label) ?? 0;
        const x = sample.features;

        const z1 = new Array<number>(hiddenDim).fill(0);
        const zGate = new Array<number>(hiddenDim).fill(0);
        const hAct = new Array<number>(hiddenDim).fill(0);
        const dropMask = new Array<number>(hiddenDim).fill(1);

        for (let h = 0; h < hiddenDim; h++) {
          let s = b1[h];
          let gs = bGate ? bGate[h] : 0;
          for (let i = 0; i < inputDim; i++) {
            s += x[i] * w1[i][h];
            if (useSwiGlu && wGate) gs += x[i] * wGate[i][h];
          }
          z1[h] = s;
          zGate[h] = gs;
          let act = useSwiGlu ? actSpec.forward(s, gs) : actSpec.forward(s);

          if (resolved.dropoutRate > 0 && rng() < resolved.dropoutRate) {
            dropMask[h] = 0;
            act = 0;
          } else if (resolved.dropoutRate > 0) {
            const invKeep = 1 / (1 - resolved.dropoutRate);
            dropMask[h] = invKeep;
            act *= invKeep;
          }
          hAct[h] = act;
        }

        const logits = new Array<number>(outputDim).fill(0);
        for (let o = 0; o < outputDim; o++) {
          let s = b2[o];
          for (let h = 0; h < hiddenDim; h++) s += hAct[h] * w2[h][o];
          if (useResidual && wRes) {
            for (let i = 0; i < inputDim; i++) s += x[i] * wRes[i][o];
          }
          logits[o] = s;
        }

        const probs = softmax(logits, 1.0);
        epochLoss -= Math.log(Math.max(1e-9, probs[targetIdx]));

        const dLogits = probs.map((p, o) => p - (o === targetIdx ? 1 : 0));
        const dHidden = new Array<number>(hiddenDim).fill(0);

        for (let h = 0; h < hiddenDim; h++) {
          let gradH = 0;
          for (let o = 0; o < outputDim; o++) {
            gradH += dLogits[o] * w2[h][o];
            gW2[h][o] += dLogits[o] * hAct[h] * invB;
          }
          dHidden[h] = gradH * dropMask[h];
        }

        for (let o = 0; o < outputDim; o++) {
          gB2[o] += dLogits[o] * invB;
          if (gWRes) {
            for (let i = 0; i < inputDim; i++) {
              gWRes[i][o] += dLogits[o] * x[i] * invB;
            }
          }
        }

        for (let h = 0; h < hiddenDim; h++) {
          if (dropMask[h] === 0) continue;
          if (useSwiGlu && gWGate && gBGate) {
            const dLinear = dHidden[h] * silu(zGate[h]);
            const dGate = dHidden[h] * z1[h] * siluGrad(zGate[h]);
            gB1[h] += dLinear * invB;
            gBGate[h] += dGate * invB;
            for (let i = 0; i < inputDim; i++) {
              gW1[i][h] += dLinear * x[i] * invB;
              gWGate[i][h] += dGate * x[i] * invB;
            }
          } else {
            const actDeriv = actSpec.derivative(z1[h]);
            const dZ1 = dHidden[h] * actDeriv;
            gB1[h] += dZ1 * invB;
            for (let i = 0; i < inputDim; i++) {
              gW1[i][h] += dZ1 * x[i] * invB;
            }
          }
        }
      }

      const clipLim = resolved.gradientClip;
      const clip = (g: number) => Math.max(-clipLim, Math.min(clipLim, g));
      for (let h = 0; h < hiddenDim; h++) {
        vB1[h] = momentum * vB1[h] + clip(gB1[h]);
        b1[h] -= lr * vB1[h];
        if (bGate && gBGate && vBGate) {
          vBGate[h] = momentum * vBGate[h] + clip(gBGate[h]);
          bGate[h] -= lr * vBGate[h];
        }
        for (let i = 0; i < inputDim; i++) {
          vW1[i][h] = momentum * vW1[i][h] + (clip(gW1[i][h]) + resolved.l2Lambda * w1[i][h]);
          w1[i][h] -= lr * vW1[i][h];
          if (wGate && gWGate && vWGate) {
            vWGate[i][h] = momentum * vWGate[i][h] + (clip(gWGate[i][h]) + resolved.l2Lambda * wGate[i][h]);
            wGate[i][h] -= lr * vWGate[i][h];
          }
        }
        for (let o = 0; o < outputDim; o++) {
          vW2[h][o] = momentum * vW2[h][o] + (clip(gW2[h][o]) + resolved.l2Lambda * w2[h][o]);
          w2[h][o] -= lr * vW2[h][o];
        }
      }
      for (let o = 0; o < outputDim; o++) {
        vB2[o] = momentum * vB2[o] + clip(gB2[o]);
        b2[o] -= lr * vB2[o];
        if (wRes && gWRes && vWRes) {
          for (let i = 0; i < inputDim; i++) {
            vWRes[i][o] = momentum * vWRes[i][o] + (clip(gWRes[i][o]) + resolved.l2Lambda * wRes[i][o]);
            wRes[i][o] -= lr * vWRes[i][o];
          }
        }
      }
    }

    finalTrainLoss = epochLoss / Math.max(1, trainData.length);
  }

  const roundMat = (m: number[][]) => m.map((r) => r.map((v) => Number(v.toFixed(6))));
  const roundVec = (v: number[]) => v.map((x) => Number(x.toFixed(6)));

  const weights: NeuralSnapshot['weights'] = {
    w1: roundMat(w1),
    b1: roundVec(b1),
    w2: roundMat(w2),
    b2: roundVec(b2),
    ...(wRes ? { wRes: roundMat(wRes) } : {}),
    ...(wGate ? { wGate: roundMat(wGate) } : {}),
    ...(bGate ? { bGate: roundVec(bGate) } : {}),
  };

  let bestTemp = 1.0;
  const candidateSnapshot: NeuralSnapshot = {
    version: config.version,
    architecture: config.architecture,
    activation: config.activation,
    regularizationStrategy: resolved.effectiveStrategy,
    dropoutRate: resolved.dropoutRate,
    inputDim,
    hiddenDim,
    outputDim,
    l2Lambda: resolved.l2Lambda,
    temperature: 1.0,
    classes: COGNITIVE_CLASSES,
    weights,
    trainingMetrics: {
      epochs: config.epochs,
      learningRate: config.learningRate,
      trainLoss: Number(finalTrainLoss.toFixed(5)),
      valAccuracy: 0,
      trainedAt: new Date().toISOString(),
    },
    checksum: computeChecksum(weights, config.version),
  };

  if (valData.length > 0 && resolved.temperatureCalibration) {
    let bestNll = Infinity;
    for (const t of [0.75, 0.9, 1.0, 1.15, 1.3, 1.5]) {
      candidateSnapshot.temperature = t;
      let nll = 0;
      for (const sample of valData) {
        const pred = forwardNeuralSnapshot(candidateSnapshot, sample.features);
        nll -= Math.log(Math.max(1e-9, pred.probabilities[sample.label]));
      }
      if (nll < bestNll) {
        bestNll = nll;
        bestTemp = t;
      }
    }
    candidateSnapshot.temperature = bestTemp;
  }

  let valCorrect = 0;
  for (const sample of valData) {
    const pred = forwardNeuralSnapshot(candidateSnapshot, sample.features);
    if (pred.predictedClass === sample.label) valCorrect++;
  }
  candidateSnapshot.trainingMetrics.valAccuracy =
    valData.length > 0 ? Number((valCorrect / valData.length).toFixed(5)) : 0;

  return candidateSnapshot;
}

export function evaluateNeuralSnapshot(
  snapshot: NeuralSnapshot,
  samples: LabeledVectorSample[]
): SnapshotEvaluationMetrics {
  const n = COGNITIVE_CLASSES.length;
  const idxMap = new Map<CognitiveClass, number>(COGNITIVE_CLASSES.map((c, i) => [c, i]));
  const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const bins = Array.from({ length: 10 }, () => ({ count: 0, confSum: 0, accSum: 0 }));

  let correct = 0;
  let totalLoss = 0;
  let totalLatency = 0;

  for (const s of samples) {
    const pred = forwardNeuralSnapshot(snapshot, s.features);
    totalLatency += pred.latencyMs;
    totalLoss -= Math.log(Math.max(1e-9, pred.probabilities[s.label] ?? 1e-9));

    const actualIdx = idxMap.get(s.label) ?? 0;
    const predIdx = idxMap.get(pred.predictedClass) ?? 0;
    matrix[actualIdx][predIdx]++;
    const isRight = actualIdx === predIdx;
    if (isRight) correct++;

    const binIdx = Math.min(9, Math.floor(pred.confidence * 10));
    bins[binIdx].count++;
    bins[binIdx].confSum += pred.confidence;
    bins[binIdx].accSum += isRight ? 1 : 0;
  }

  const total = Math.max(1, samples.length);
  let ece = 0;
  for (const b of bins) {
    if (b.count > 0) {
      ece += (b.count / total) * Math.abs(b.accSum / b.count - b.confSum / b.count);
    }
  }

  const perClass = {} as ConfusionMatrixResult['perClass'];
  let macroP = 0;
  let macroR = 0;
  let macroF1 = 0;

  for (let i = 0; i < n; i++) {
    const tp = matrix[i][i];
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (let r = 0; r < n; r++) {
      support += matrix[i][r];
      if (r !== i) {
        fp += matrix[r][i];
        fn += matrix[i][r];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    perClass[COGNITIVE_CLASSES[i]] = {
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      support,
    };
    macroP += precision;
    macroR += recall;
    macroF1 += f1;
  }

  const accuracy = Number((correct / total).toFixed(4));
  const macroPrecision = Number((macroP / n).toFixed(4));
  const macroRecall = Number((macroR / n).toFixed(4));
  const macroF1Score = Number((macroF1 / n).toFixed(4));

  return {
    version: snapshot.version,
    architecture: snapshot.architecture,
    activation: snapshot.activation,
    regularization: inferRegularizationStrategy(snapshot),
    hiddenDim: snapshot.hiddenDim,
    parameterCount: countModelParameters(snapshot),
    sampleCount: samples.length,
    accuracy,
    macroPrecision,
    macroRecall,
    macroF1: macroF1Score,
    crossEntropyLoss: Number((totalLoss / total).toFixed(5)),
    expectedCalibrationError: Number(ece.toFixed(4)),
    avgLatencyMs: Number((totalLatency / total).toFixed(4)),
    confusionMatrix: {
      labels: COGNITIVE_CLASSES,
      matrix,
      perClass,
      macroPrecision,
      macroRecall,
      macroF1: macroF1Score,
      accuracy,
    },
  };
}

export function compareAgainstBaseline(
  baseline: SnapshotEvaluationMetrics,
  candidate: SnapshotEvaluationMetrics
): RegressionComparison {
  const accuracyDelta = Number((candidate.accuracy - baseline.accuracy).toFixed(4));
  const macroF1Delta = Number((candidate.macroF1 - baseline.macroF1).toFixed(4));
  const lossDelta = Number((candidate.crossEntropyLoss - baseline.crossEntropyLoss).toFixed(5));
  const eceDelta = Number((candidate.expectedCalibrationError - baseline.expectedCalibrationError).toFixed(4));
  const latencyDeltaMs = Number((candidate.avgLatencyMs - baseline.avgLatencyMs).toFixed(4));
  const parameterDelta = candidate.parameterCount - baseline.parameterCount;

  const regressionDetected = accuracyDelta < -0.005 || macroF1Delta < -0.01;
  const verdict: RegressionComparison['verdict'] = regressionDetected
    ? 'regressed'
    : accuracyDelta > 0.005 || (accuracyDelta >= 0 && lossDelta < -0.02)
    ? 'improved'
    : 'equivalent';

  return {
    baselineVersion: baseline.version,
    candidateVersion: candidate.version,
    accuracyDelta,
    macroF1Delta,
    lossDelta,
    eceDelta,
    latencyDeltaMs,
    parameterDelta,
    regressionDetected,
    verdict,
  };
}

export const V73_COMPARATIVE_EXPERIMENTS: ComparativeExperimentSpec[] = [
  {
    id: 'exp-v73-mlp-none',
    label: 'V73 MLP ReLU — Sin regularización',
    axis: 'regularization',
    config: {
      version: 'V73',
      architecture: 'v73_mlp_l2',
      activation: 'relu',
      regularization: 'none',
      hiddenDim: 24,
      epochs: 18,
      learningRate: 0.28,
      l2Lambda: 0,
      dropoutRate: 0,
      seed: 7301,
    },
  },
  {
    id: 'exp-v73-mlp-l2',
    label: 'V73 MLP ReLU — L2 Weight Decay',
    axis: 'regularization',
    config: {
      version: 'V73',
      architecture: 'v73_mlp_l2',
      activation: 'relu',
      regularization: 'l2_weight_decay',
      hiddenDim: 24,
      epochs: 18,
      learningRate: 0.32,
      l2Lambda: 0.001,
      dropoutRate: 0,
      seed: 7302,
    },
  },
  {
    id: 'exp-v73-mlp-dropout',
    label: 'V73 MLP ReLU — Dropout + L2 + Cosine',
    axis: 'regularization',
    config: {
      version: 'V73',
      architecture: 'v73_mlp_l2',
      activation: 'relu',
      regularization: 'l2_dropout_cosine',
      hiddenDim: 24,
      epochs: 18,
      learningRate: 0.35,
      l2Lambda: 0.0008,
      dropoutRate: 0.04,
      seed: 7303,
    },
  },
  {
    id: 'exp-v73-act-leaky-relu',
    label: 'V73 MLP LeakyReLU — Regularizado',
    axis: 'activation',
    config: {
      version: 'V73',
      architecture: 'v73_mlp_l2',
      activation: 'leaky_relu',
      regularization: 'l2_dropout_cosine',
      hiddenDim: 24,
      epochs: 18,
      learningRate: 0.35,
      l2Lambda: 0.0008,
      dropoutRate: 0.04,
      seed: 7304,
    },
  },
  {
    id: 'exp-v73-act-tanh',
    label: 'V73 MLP Tanh — Regularizado',
    axis: 'activation',
    config: {
      version: 'V73',
      architecture: 'v73_mlp_l2',
      activation: 'tanh',
      regularization: 'l2_dropout_cosine',
      hiddenDim: 24,
      epochs: 18,
      learningRate: 0.32,
      l2Lambda: 0.0008,
      dropoutRate: 0.04,
      seed: 7305,
    },
  },
  {
    id: 'exp-v73-arch-residual-gelu',
    label: 'V73/V82 Residual Skip + GELU',
    axis: 'architecture',
    config: {
      version: 'V82',
      architecture: 'v82_residual_gelu',
      activation: 'gelu',
      regularization: 'l2_dropout_cosine',
      hiddenDim: 24,
      epochs: 22,
      learningRate: 0.4,
      l2Lambda: 0.0008,
      dropoutRate: 0.05,
      seed: 8201,
    },
  },
  {
    id: 'exp-v73-arch-swiglu-calibrated',
    label: 'V73/V96 Gated SwiGLU + Residual + Calibrado',
    axis: 'full_evolution',
    config: {
      version: 'V96',
      architecture: 'v96_swiglu_calibrated',
      activation: 'swiglu',
      regularization: 'l2_dropout_calibrated',
      hiddenDim: 28,
      epochs: 28,
      learningRate: 0.44,
      l2Lambda: 0.0006,
      dropoutRate: 0.04,
      seed: 9601,
    },
  },
];

export function runComparativeNeuralEvaluation(
  trainData: LabeledVectorSample[],
  valData: LabeledVectorSample[],
  testData: LabeledVectorSample[],
  experiments: ComparativeExperimentSpec[] = V73_COMPARATIVE_EXPERIMENTS
): ComparativeNeuralReport {
  const baselineSnapshot = loadV72BaselineSnapshot();
  const baselineVal = evaluateNeuralSnapshot(baselineSnapshot, valData);
  const baselineTest = evaluateNeuralSnapshot(baselineSnapshot, testData);

  const baselineEntry: ComparativeEvaluationEntry = {
    experimentId: 'baseline-v72-frozen',
    label: 'V72 Baseline Preservado (models/nara-v3-v72-snapshot.json)',
    axis: 'baseline',
    snapshot: baselineSnapshot,
    validation: baselineVal,
    test: baselineTest,
    vsV72Baseline: compareAgainstBaseline(baselineTest, baselineTest),
    rank: 0,
  };

  const candidates: ComparativeEvaluationEntry[] = experiments.map((exp) => {
    const snap = trainNeuralModel(trainData, valData, exp.config);
    const valMetrics = evaluateNeuralSnapshot(snap, valData);
    const testMetrics = evaluateNeuralSnapshot(snap, testData);
    return {
      experimentId: exp.id,
      label: exp.label,
      axis: exp.axis,
      snapshot: snap,
      validation: valMetrics,
      test: testMetrics,
      vsV72Baseline: compareAgainstBaseline(baselineTest, testMetrics),
      rank: 0,
    };
  });

  const allEntries = [baselineEntry, ...candidates].sort((a, b) => {
    if (b.test.accuracy !== a.test.accuracy) return b.test.accuracy - a.test.accuracy;
    if (b.test.macroF1 !== a.test.macroF1) return b.test.macroF1 - a.test.macroF1;
    return a.test.crossEntropyLoss - b.test.crossEntropyLoss;
  });

  allEntries.forEach((entry, idx) => {
    entry.rank = idx + 1;
  });

  const bestForAxis = (axis: ComparativeExperimentSpec['axis']) =>
    allEntries.find((e) => e.axis === axis) ?? null;

  return {
    baselineModelPath: V72_BASELINE_MODEL_PATH,
    baselineSnapshotChecksum: baselineSnapshot.checksum,
    executedAt: new Date().toISOString(),
    trainSamples: trainData.length,
    validationSamples: valData.length,
    testSamples: testData.length,
    baselineEntry,
    entries: allEntries,
    bestOverall: allEntries[0],
    bestByAxis: {
      architecture: bestForAxis('architecture') ?? bestForAxis('full_evolution'),
      regularization: bestForAxis('regularization'),
      activation: bestForAxis('activation'),
    },
  };
}

export class NeuralEngine {
  private v72Baseline: NeuralSnapshot;
  private snapshots: Map<NaraVersion, NeuralSnapshot> = new Map();
  private activeVersion: NaraVersion = 'V100';

  constructor(initialSnapshots?: NeuralSnapshot[]) {
    this.v72Baseline = loadV72BaselineSnapshot();
    this.snapshots.set('V72', this.v72Baseline);
    if (initialSnapshots) {
      for (const snap of initialSnapshots) {
        if (snap.version !== 'V72') {
          this.snapshots.set(snap.version, snap);
        }
      }
    }
  }

  getV72Baseline(): NeuralSnapshot {
    return cloneSnapshot(this.v72Baseline);
  }

  registerSnapshot(snapshot: NeuralSnapshot): void {
    if (snapshot.version === 'V72') {
      throw new Error('V72 baseline snapshot is immutable and preserved for regression comparison.');
    }
    const check = validateNeuralSnapshot(snapshot);
    if (!check.valid) {
      throw new Error(`Invalid neural snapshot ${snapshot.version}: ${check.errors.join('; ')}`);
    }
    this.snapshots.set(snapshot.version, snapshot);
  }

  getSnapshot(version: NaraVersion): NeuralSnapshot | undefined {
    return this.snapshots.get(version);
  }

  listSnapshots(): NeuralSnapshot[] {
    return Array.from(this.snapshots.values());
  }

  setActiveVersion(version: NaraVersion): void {
    if (!this.snapshots.has(version)) {
      throw new Error(`Neural snapshot ${version} is not registered.`);
    }
    this.activeVersion = version;
  }

  getActiveVersion(): NaraVersion {
    return this.activeVersion;
  }

  predictWithBaseline(features: number[]): NeuralPrediction {
    return forwardNeuralSnapshot(this.v72Baseline, features);
  }

  predict(features: number[], version?: NaraVersion): NeuralPrediction {
    const target = version ?? this.activeVersion;
    const snap = this.snapshots.get(target) ?? this.v72Baseline;
    return forwardNeuralSnapshot(snap, features);
  }

  compareSnapshotAgainstV72(version: NaraVersion, samples: LabeledVectorSample[]): {
    baseline: SnapshotEvaluationMetrics;
    candidate: SnapshotEvaluationMetrics;
    comparison: RegressionComparison;
  } {
    const candidateSnap = this.snapshots.get(version);
    if (!candidateSnap) {
      throw new Error(`Neural snapshot ${version} is not registered.`);
    }
    const baseline = evaluateNeuralSnapshot(this.v72Baseline, samples);
    const candidate = evaluateNeuralSnapshot(candidateSnap, samples);
    return {
      baseline,
      candidate,
      comparison: compareAgainstBaseline(baseline, candidate),
    };
  }

  runV73AblationStudy(
    trainData: LabeledVectorSample[],
    valData: LabeledVectorSample[],
    testData: LabeledVectorSample[],
    experiments?: ComparativeExperimentSpec[]
  ): ComparativeNeuralReport {
    return runComparativeNeuralEvaluation(trainData, valData, testData, experiments);
  }
}
