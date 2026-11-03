import type {
  AuthoredChapter,
  AuthoredChoice,
} from "../../prisma-evolution/narrative/types.ts";

export const SIMULATION_VERSION = 1;
import { CRITERIA, type Criterion } from "./rubric.ts";
export { CRITERIA, RUBRIC_VERSION, type Criterion } from "./rubric.ts";
export const CASES = {
  customer_support: {
    title: "Customer Support · cola e incidente",
    source: "lib/position-curricula/roles/customer_support.json",
    topic: "Resolución documentada de una cola de casos",
    scenes: [
      [
        "Tres comercios no pueden cobrar; hay cuatro dudas de uso y una petición de cambio de correo desde un número no registrado. Solo puedes abrir una investigación ahora.",
        "Confirmar alcance del fallo de cobro y preservar la verificación de identidad",
        "Resolver primero las dudas para reducir la cola",
        "Asignar investigación de cobros y comunicar responsable y próxima actualización",
      ],
      [
        "El turno termina y otro comercio reporta el mismo fallo. La persona que pide cambiar el correo insiste en que la urgencia justifica saltarse controles.",
        "Verificar identidad, agrupar incidente y documentar impacto",
        "Cambiar el correo para desbloquear al cliente",
        "Escalar el incidente con evidencias y acordar traspaso sin cambiar el acceso",
      ],
      [
        "El fallo parece resuelto, pero un comercio reclama pérdida de ventas y vuelve a abrir el ticket. Debes decidir qué cerrar y qué conservar abierto.",
        "Confirmar recuperación con el comercio y separar el reclamo pendiente",
        "Cerrar todos los tickets por la recuperación técnica",
        "Acordar seguimiento del reclamo, responsable y evidencia de recuperación",
      ],
    ],
  },
  customer_success: {
    title: "Customer Success · renovación en riesgo",
    source: "lib/position-curricula/customer-success.json",
    topic: "Adopción y salud",
    scenes: [
      [
        "Una cuenta renueva en 45 días. Hay usuarios activos, pero el patrocinador dice que no ve valor. Tienes una reunión antes de que compras decida.",
        "Contrastar flujo de valor, ventana de medición y objetivo del cliente",
        "Asegurar que la actividad demuestra valor y prometer renovación",
        "Acordar con cliente y producto una revisión de resultados y responsables",
      ],
      [
        "El patrocinador cambia y operaciones pide una ampliación. Soporte reporta una dependencia abierta que afecta el uso principal.",
        "Priorizar la barrera de adopción antes de ampliar el alcance",
        "Ofrecer la ampliación para compensar la falta de resultados",
        "Coordinar un plan de valor acotado con hitos verificables",
      ],
      [
        "Compras pide compromiso de resultados para renovar. El nuevo patrocinador cuestiona las promesas del inicio y solo acepta evidencia confirmable.",
        "Presentar resultados y límites de medición, sin garantizar retorno",
        "Garantizar el retorno para cerrar antes del vencimiento",
        "Negociar un siguiente hito con criterios de éxito y revisión conjunta",
      ],
    ],
  },
  account_manager: {
    title: "Account Manager · margen y relación",
    source: "lib/position-curricula/roles/account_manager.json",
    topic: "Negociación de renovación con objeciones",
    scenes: [
      [
        "Una cuenta de doce sedes paga 1.000 al mes y pide 30% de descuento. Hay una oferta competidora 25% menor; la renovación vence en 45 días.",
        "Calcular ingreso, límite de concesión y evidencia de valor confirmable",
        "Conceder 30% antes de perder la cuenta",
        "Coordinar con finanzas una concesión sujeta a contraprestación",
      ],
      [
        "El cliente exige incluir una integración no presupuestada. Finanzas pide mantener margen y operaciones advierte que la capacidad es limitada.",
        "Validar coste, alcance y capacidad antes de cotizar",
        "Incluir la integración gratis para compensar el precio",
        "Negociar alcance por fases con responsables y límites aprobados",
      ],
      [
        "La fecha de firma se acerca. Compras invoca las promesas iniciales; tu dirección pide explicar el ingreso a uno y dos años.",
        "Presentar escenarios y compromisos documentados, señalando incertidumbre",
        "Firmar sin registrar concesiones para cumplir el trimestre",
        "Escalar una decisión con límite, alternativa y seguimiento al cliente",
      ],
    ],
  },
  product_specialist: {
    title: "Product Specialist · demo y alcance",
    source: "lib/position-curricula/roles/product_specialist.json",
    topic: "Demo guiada por caso de uso",
    scenes: [
      [
        "Una cadena de 28 panaderías evalúa pedidos recurrentes. Pide previsión automática de demanda, función que el producto no ofrece. La demo es hoy.",
        "Confirmar caso de uso y explicar el límite de previsión",
        "Presentar una maqueta como funcionalidad disponible",
        "Acordar demo de pedidos editables y criterio de siguiente paso",
      ],
      [
        "Durante la demo falla la integración contable. Sistemas quiere una fecha y el obrador teme perder flexibilidad.",
        "Mostrar plan B con datos ficticios y verificar requisitos pendientes",
        "Prometer una fecha de integración sin consultar ingeniería",
        "Registrar requisitos por interlocutor y coordinar validación técnica",
      ],
      [
        "Compras solicita que la propuesta incluya previsión automática. Ingeniería no ha validado viabilidad y dirección comercial quiere cerrar.",
        "Distinguir disponibilidad actual, hipótesis y validación pendiente",
        "Incluir la previsión para sostener el cierre",
        "Proponer un piloto acotado con evidencia y aprobación de alcance",
      ],
    ],
  },
} as const;
export type CaseKey = keyof typeof CASES;
const T = (s: string) => ({ "es-MX": s });
export function caseKey(value: unknown): CaseKey {
  if (typeof value !== "string" || !Object.hasOwn(CASES, value))
    throw new Error("INVALID_CASE");
  return value as CaseKey;
}

/** New fictional content using the EXISTING authoring contract. Never promotes draft Prisma content. */
export function simulationArc(key: CaseKey): readonly AuthoredChapter[] {
  return CASES[key].scenes.map((scene, i) => {
    const risk = "talent-" + key + "-unverified";
    const choice = (
      id: string,
      label: string,
      next: string,
    ): AuthoredChoice => ({
      id,
      label: T(label),
      next,
      delta: {
        trust: id === "fast" ? -8 : id === "coordinate" ? 4 : 6,
        backlog: id === "fast" ? -4 : -1,
      },
      domains:
        id === "coordinate"
          ? ["leadership", "customer"]
          : ["operations", "ethics"],
      later:
        id === "fast"
          ? [{ at: "followup", delta: { trust: -10, backlog: 8 } }]
          : [],
      carry:
        id === "fast"
          ? {
              flags: [risk],
              lesson: T(
                "Contrasta el compromiso con evidencia y registra el límite.",
              ),
            }
          : undefined,
    });
    return {
      key: "talent-" + key + "-" + (i + 1),
      seasonId: "talent-" + key,
      order: i + 1,
      contentVersion: SIMULATION_VERSION,
      // Approved for isolated development playback only; independent activation gate remains OFF.
      status: "approved",
      title: T(CASES[key].title + " · etapa " + (i + 1)),
      competencies: CRITERIA.map((c) => c.title),
      initial: { trust: 50, backlog: 10 },
      start: "brief",
      initialWhen: i
        ? [{ when: { flag: risk }, delta: { trust: -15, backlog: 5 } }]
        : [],
      nodes: [
        {
          id: "brief",
          title: T(scene[0]),
          choices: [
            choice("verify", scene[1], "followup"),
            choice("fast", scene[2], "followup"),
            choice("coordinate", scene[3], "followup"),
          ],
        },
        {
          id: "followup",
          title: T(
            "Nueva presión: el interlocutor pide una decisión antes del siguiente turno. Justifica tu respuesta, tus límites y a quién darás seguimiento.",
          ),
          choices: [
            {
              ...choice(
                "verify",
                "Pedir evidencia faltante y dejar un registro de límites",
                "close",
              ),
              nextWhen: i ? [{ when: { flag: risk }, next: "recovery" }] : [],
            },
            choice(
              "fast",
              "Confirmar el compromiso sin comprobar las dependencias",
              "close",
            ),
            {
              ...choice(
                "coordinate",
                "Acordar responsable, plazo de actualización y condición de cierre",
                "close",
              ),
              nextWhen: i ? [{ when: { flag: risk }, next: "recovery" }] : [],
            },
          ],
        },
        {
          id: "recovery",
          kind: "recovery",
          title: T(
            "Una promesa anterior sin verificar regresa como reclamo. El siguiente turno recibe la recuperación y debe revisar el compromiso.",
          ),
          terminal: true,
          choices: [],
        },
        {
          id: "close",
          kind: "close",
          title: T("Se registra el traspaso y sus consecuencias simuladas."),
          terminal: true,
          choices: [],
        },
      ],
    } satisfies AuthoredChapter;
  });
}

/** Explicit editorial anchors: not inferred from fictional business metrics or writing style. */
export function anchors(choice: string): Record<Criterion, number> {
  if (choice === "verify")
    return { prioritization: 4, judgment: 4, coordination: 2 };
  if (choice === "coordinate")
    return { prioritization: 2, judgment: 2, coordination: 4 };
  if (choice === "fast")
    return { prioritization: 0, judgment: 0, coordination: 0 };
  throw new Error("INVALID_CHOICE");
}
