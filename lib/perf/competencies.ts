// Catálogo actual: claves de learning_job_profiles.expected
export const COMPETENCY_LABELS: Record<string, string> = {
  communication: "Comunicación",
  collaboration: "Colaboración",
  data: "Análisis de datos",
  deescalation: "Desescalamiento",
  diagnosis: "Diagnóstico",
  documentation: "Documentación",
  negotiation: "Negociación",
  planning: "Planeación",
  prioritization: "Priorización",
  technical: "Dominio técnico",
};

export const label = (key: string) =>
  COMPETENCY_LABELS[key] ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const SCALE = [
  { value: 1, label: "Inicial", hint: "Requiere guía constante" },
  { value: 2, label: "En desarrollo", hint: "Lo logra con apoyo" },
  { value: 3, label: "Competente", hint: "Lo hace de forma autónoma" },
  { value: 4, label: "Avanzado", hint: "Lo hace y apoya a otros" },
  { value: 5, label: "Referente", hint: "Define el estándar del equipo" },
] as const;

export const KIND_LABEL = {
  self: "Autoevaluación",
  manager: "Evaluación del líder",
  peer: "Evaluación de par (360°)",
  direct_report: "Evaluación ascendente (360°)",
} as const;
