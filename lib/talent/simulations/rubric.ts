export const RUBRIC_VERSION = "talent-simulation-rubric-1";
export const CRITERIA = [
  {
    key: "prioritization",
    title: "Priorización por impacto y urgencia",
    weight: 40,
    anchor:
      "4: verifica impacto y dependencias; 2: coordina sin diagnóstico completo; 0: actúa sin verificar.",
  },
  {
    key: "judgment",
    title: "Criterio y límites profesionales",
    weight: 40,
    anchor:
      "4: valida límites y evidencia; 2: reconoce incertidumbre con seguimiento; 0: compromete resultados sin validar.",
  },
  {
    key: "coordination",
    title: "Coordinación y trazabilidad",
    weight: 20,
    anchor:
      "4: acuerda responsables y seguimiento; 2: documenta la decisión; 0: omite el traspaso.",
  },
] as const;
export type Criterion = (typeof CRITERIA)[number]["key"];
