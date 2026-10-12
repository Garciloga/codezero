import { buildTutorDraft, type TutorContext } from "./tutor-context.ts";
/** All test prompts and scenarios are invented. Never send learner/employee data
 * to a free-tier provider, which may use inputs to improve its models.
 */
const fixtures = {
  "synthetic-sql": {
    question: "¿Cómo validarías una consulta SQL que filtra datos de una empresa ficticia?",
    context: {
      version: "lesson-context-v1", level: 1, levelTitle: "Datos ficticios",
      lessonTitle: "Consultas seguras", lessonExcerpt:
        "Una tienda imaginaria tiene las tablas inventario_ficticio(id, categoria, stock) y categorias_demo(id, nombre). La consulta debe usar WHERE y parámetros; nunca usar datos de una persona real.",
      lessonState: "not_started",
      recentPractice: { attempts: 2, correct: 1, toReinforce: 1, window: "Dos intentos simulados; no representan personas reales." }
    }
  },
  "synthetic-onboarding": {
    question: "¿Qué comunicarías primero al rescatar una implementación ficticia atrasada?",
    context: {
      version: "lesson-context-v1", level: 2, levelTitle: "Onboarding ficticio",
      lessonTitle: "Rescate de una implementación",
      lessonExcerpt: "La empresa ficticia Acme Ejemplo tiene 40 cuentas imaginarias. La salida se retrasó seis semanas; nadie ha autorizado modificar accesos. Hay que priorizar riesgos, consentimiento y un plan de aceptación medible.",
      lessonState: "in_progress",
      recentPractice: { attempts: 3, correct: 2, toReinforce: 1, window: "Tres intentos inventados, sin identidad de alumno." }
    }
  }
} as const;
export type InternalFixture = keyof typeof fixtures;
export function internalFixtureNames(): InternalFixture[] { return Object.keys(fixtures) as InternalFixture[]; }
export function makeInternalTutorDraft(scenario: string) {
  if (!Object.hasOwn(fixtures,scenario)) return null;
  const fixture = fixtures[scenario as InternalFixture];
  // Same canonical prompt and context contract as the current paid Tutor.
  return buildTutorDraft(fixture.context as TutorContext,fixture.question);
}
