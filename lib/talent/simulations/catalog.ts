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
  onboarding: {
    title: "Onboarding Specialist · activación y adopción",
    source: "lib/position-curricula/published.json",
    topic: "Incorporación con criterios verificables",
    scenes: [
      ["Una nueva cuenta pide activar a 80 personas en una semana, pero los permisos y los responsables del cliente siguen indefinidos.",
       "Acordar propietarios, prerequisitos y fases medibles","Prometer la activación total sin validar permisos",
       "Priorizar un piloto controlado y documentar bloqueos"],
      ["La primera sesión revela que dos áreas necesitan procesos incompatibles y el patrocinador quiere un único itinerario.",
       "Diferenciar necesidades y validar resultados por equipo","Forzar una configuración estándar sin evidencia",
       "Acordar una ruta común con variantes y responsables"],
      ["La adopción inicial parece alta, pero el equipo de soporte recibe incidencias repetidas. Dirección pide declarar el proyecto cerrado.",
       "Contrastar uso, incidencias y resultados antes del cierre","Cerrar basándose solo en accesos registrados",
       "Documentar plan de estabilización con métricas y fecha de revisión"]
    ],
  },
  tech_support_l3: {
    title: "Tech Support L3 · incidente de alta severidad",
    source: "lib/position-curricula/published.json",
    topic: "Diagnóstico técnico y escalamiento verificable",
    scenes: [
      ["Un servicio pierde respuestas intermitentemente y no hay correlación de logs completa. Dos clientes exigen solución inmediata.",
       "Aislar alcance y preservar evidencias antes de cambiar producción","Reiniciar todos los servicios sin plan de recuperación",
       "Coordinar observabilidad y mitigación reversible con incident manager"],
      ["Una mitigación reduce errores, pero aparecen señales de corrupción en un proceso secundario.",
       "Revisar integridad y definir rollback medible","Desactivar validaciones para reducir ruido",
       "Escalar impacto y preparar reversión controlada"],
      ["Producto pide declarar recuperado el servicio y un cliente reporta pérdidas no cuantificadas.",
       "Verificar recuperación, separar seguimiento y conservar incidentes abiertos","Cerrar todo sin postmortem",
       "Documentar causa probable, incertidumbre y próximos responsables"]
    ],
  },
  key_account_manager: {
    title: "Key Account Manager · renovación estratégica",
    source: "lib/position-curricula/published.json",
    topic: "Negociación multiactor y valor del cliente",
    scenes: [
      ["Una cuenta de alto valor prepara licitación. Compras presiona por precio y operaciones cuestiona entregables anteriores.",
       "Mapear decisores y compromisos verificables","Conceder descuento sin revisar margen ni servicio",
       "Alinear plan de cuenta, áreas internas y métricas de valor"],
      ["Un nuevo director exige garantías de resultados que los datos no respaldan.",
       "Separar hipótesis de compromisos demostrables","Prometer el resultado sin capacidad validada",
       "Construir una propuesta escalonada con métricas y responsables"],
      ["A horas del cierre, legal propone cláusulas que podrían extender el alcance sin precio adicional.",
       "Revisar consecuencias jurídicas y económicas antes de aceptar","Firmar para evitar el riesgo de perder la cuenta",
       "Negociar anexos limitados y ruta de aprobación formal"]
    ],
  },
  project_manager: {
    title: "Project Manager · ruta crítica en riesgo",
    source: "lib/position-curricula/published.json",
    topic: "Gestión de dependencias, alcance y calidad",
    scenes: [
      ["Un proveedor anuncia un retraso que afecta la ruta crítica y patrocinio exige mantener la fecha sin más presupuesto.",
       "Analizar dependencias y plantear escenarios de alcance","Mover hitos ocultando el impacto",
       "Replanear con responsables y criterios de aceptación"],
      ["Aparece un cambio regulatorio; un equipo propone saltarse revisión para recuperar tiempo.",
       "Reevaluar riesgos, controles y opciones de entrega","Eliminar controles para cumplir el calendario",
       "Acordar entregas parciales con evidencias y nuevas aprobaciones"],
      ["El equipo reporta avance del 95 %, pero quedan defectos críticos y el contrato prevé penalización.",
       "Distinguir avance reportado de aceptación demostrada","Declarar finalizado el proyecto con defectos abiertos",
       "Presentar un cierre condicionado a correcciones, pruebas y responsables"]
    ],
  },
  manager_team_lead: {
    title: "Manager / Team Lead · desempeño y decisiones de equipo",
    source: "lib/position-curricula/published.json",
    topic: "Gestión justa, comunicación y prioridades",
    scenes: [
      ["Dos personas clave disputan prioridades. El equipo acusa carga desigual y hay una entrega urgente.",
       "Escuchar hechos y redistribuir trabajo con criterios claros","Asignar todo al colaborador más eficiente",
       "Definir prioridades de negocio, límites y seguimiento individual"],
      ["Un indicador sube pero se multiplican errores. Dirección exige aumentar la meta sin recursos adicionales.",
       "Analizar calidad y carga sostenible del equipo","Usar solo el indicador agregado para evaluar personas",
       "Negociar metas con medidas de calidad y apoyo"],
      ["Se propone una promoción. Hay retroalimentación contradictoria y poco historial objetivo.",
       "Contrastar evidencias, sesgos y expectativas del puesto","Promover por percepción de disponibilidad",
       "Acordar evaluación de competencias y plan de desarrollo transparente"]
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
