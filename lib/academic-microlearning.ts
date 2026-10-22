import {
  API_LABS,
  PRACTICE_ACTIVITIES,
  SKILL_LABELS,
  TARGET_ROLES,
  type Skill,
} from "./practice-learning.ts";

/**
 * Bloque 2 / Academia: microlecciones orientativas, basadas solo en muestras ya
 * resueltas. El progreso no se usa para evaluaciones, diplomas ni empleabilidad.
 * No inferimos intervalos de repetición: el progreso actual no guarda fechas.
 */
export type MicrolearningUnit = {
  skill: Skill;
  minutes: 3;
  objective: string;
  example: string;
  reflection: string;
};

const UNITS: readonly MicrolearningUnit[] = [
  {
    skill: "logic", minutes: 3,
    objective: "Define primero el resultado verificable de un proceso.",
    example: "En un onboarding, identifica objetivo, responsable, prueba de aceptación y solo después configura.",
    reflection: "¿Qué evidencia demostraría que el cliente puede repetir el flujo sin ayuda?",
  },
  {
    skill: "python", minutes: 3,
    objective: "Distingue valores y tipos antes de predecir un resultado.",
    example: "Una cadena multiplicada por un entero se repite; un número se multiplica. Valida y convierte entradas.",
    reflection: "¿Qué dato de entrada usarías para descubrir un error de tipo?",
  },
  {
    skill: "sql", minutes: 3,
    objective: "Filtra filas sin modificar datos ni exponer información.",
    example: "SELECT nombre FROM cuentas WHERE estado = 'activo'; devuelve solo registros que cumplen el filtro.",
    reflection: "¿Cómo comprobarías el filtro usando una cuenta activa y otra inactiva?",
  },
  {
    skill: "apis", minutes: 3,
    objective: "Separa el síntoma HTTP de la causa y prueba la recuperación.",
    example: "Un 401 puede indicar firma o autorización incorrecta; un 429 exige respetar Retry-After.",
    reflection: "¿Qué evidencia registrarías antes de reintentar una operación?",
  },
  {
    skill: "security", minutes: 3,
    objective: "Comprueba autenticidad, duplicados e idempotencia.",
    example: "Un webhook legítimo puede repetirse: validar su firma no sustituye deduplicar los efectos.",
    reflection: "¿Qué prueba harías con dos entregas del mismo evento?",
  },
  {
    skill: "communication", minutes: 3,
    objective: "Explica el impacto y el siguiente paso sin solicitar secretos.",
    example: "Un buen parte al cliente incluye síntoma observado, hipótesis, responsable y próxima actualización.",
    reflection: "¿Qué comunicarías si aún no conoces la causa raíz?",
  },
];

export type MicrolearningRecommendation = MicrolearningUnit & {
  label: string;
  sampleId: string;
  sampleTitle: string;
  explored: number;
  available: number;
  mode: "explore" | "reinforce";
  reason: string;
};

/** Recomendaciones deterministas por puesto y muestras, nunca una nota de aptitud. */
export function microlearningPlan(
  roleId: string,
  passedIds: readonly string[],
  limit = 3,
): MicrolearningRecommendation[] {
  const role = TARGET_ROLES.find(item => item.id === roleId);
  if (!role || !Number.isSafeInteger(limit) || limit < 1 || limit > UNITS.length) return [];
  const passed = new Set(passedIds);
  return UNITS.filter(unit => (role.skills as readonly string[]).includes(unit.skill))
    .map(unit => {
      const samples = [
        ...PRACTICE_ACTIVITIES.filter(item => item.skill === unit.skill),
        ...(unit.skill === "apis" ? API_LABS : []),
      ];
      const explored = samples.filter(item => passed.has(item.id)).length;
      const next = samples.find(item => !passed.has(item.id)) ?? samples[0];
      if (!next) return null;
      const mode = explored === samples.length ? "reinforce" as const : "explore" as const;
      return {
        ...unit,
        label: SKILL_LABELS[unit.skill],
        sampleId: next.id,
        sampleTitle: next.title,
        explored,
        available: samples.length,
        mode,
        reason: mode === "reinforce"
          ? "Ya exploraste estas muestras. Puedes volver a practicar; no equivale a dominio acreditado."
          : "Hay muestras pendientes para este objetivo. Empieza por una y explica tu razonamiento.",
      };
    })
    .filter((unit): unit is MicrolearningRecommendation => unit !== null)
    .sort((a, b) => (a.mode === "reinforce" ? 1 : 0) - (b.mode === "reinforce" ? 1 : 0)
      || a.explored / a.available - b.explored / b.available)
    .slice(0, limit);
}
