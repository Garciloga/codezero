/**
 * EDITOR ONLY. Suggested practice sequences between canonical Garciloga positions.
 *
 * A route is an ordered reading of existing candidate chapters that exercises the
 * transferable judgement a transition needs. It is NOT a promotion path, an
 * entitlement, a job offer, a competency grade or a certificate, and finishing it
 * never changes a learner's role. Do not import into API or learner bundles.
 *
 * Every `focusNode` must exist in the referenced chapter; tests enforce it.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';

export type DetroidCareerRouteStep = Readonly<{
  chapterNumber: number;
  focusNode: string;
  bridgeEs: string;
}>;

export type DetroidCareerRoute = Readonly<{
  id: string;
  from: CareerPositionKey;
  to: CareerPositionKey;
  rationaleEs: string;
  steps: readonly DetroidCareerRouteStep[];
  capstoneDeliverableEs: string;
  humanReviewRequired: true;
  grantsRoleChange: false;
}>;

export const DETROID_CAREER_ROUTES: readonly DetroidCareerRoute[] = Object.freeze([
  {
    id: 'customer-success-to-account-manager',
    from: 'customer_success',
    to: 'account_manager',
    rationaleEs: 'Customer Success demuestra valor y adopción; Account Management convierte ese valor en una renovación o expansión negociada sin prometer lo que la operación no puede sostener.',
    steps: [
      {chapterNumber: 2, focusNode: 'proposal', bridgeEs: 'Pasar de plan de adopción a propuesta de renovación con alcance, coste y riesgo explícitos.'},
      {chapterNumber: 12, focusNode: 'economics', bridgeEs: 'Distinguir uso aparente de valor económico antes de usarlo como argumento comercial.'},
      {chapterNumber: 14, focusNode: 'negotiation', bridgeEs: 'Ofrecer concesiones con contrapartida en lugar de descuento o alcance gratuito.'},
      {chapterNumber: 15, focusNode: 'distribution', bridgeEs: 'Documentar y comunicar acuerdos de cuenta con versiones y acuses.'},
      {chapterNumber: 20, focusNode: 'role-boundary', bridgeEs: 'Separar responsabilidades de Customer Success y Account Management en un mismo cliente.'},
      {chapterNumber: 24, focusNode: 'evidence-review', bridgeEs: 'Convertir lo practicado en un plan de desarrollo revisable, sin autoasignarse el puesto.'},
    ],
    capstoneDeliverableEs: 'Plan de renovación con historial de valor, objeción principal, dos opciones de negociación y límites de autorización.',
    humanReviewRequired: true,
    grantsRoleChange: false,
  },
  {
    id: 'customer-support-to-customer-success',
    from: 'customer_support',
    to: 'customer_success',
    rationaleEs: 'Soporte resuelve casos; Customer Success anticipa riesgo de cuenta a partir de patrones y resultados del cliente.',
    steps: [
      {chapterNumber: 3, focusNode: 'sample', bridgeEs: 'Pasar de un caso individual a evidencia agregada con sesgos reconocidos.'},
      {chapterNumber: 4, focusNode: 'root', bridgeEs: 'Identificar causas combinadas detrás de reaperturas en lugar de cerrar tickets.'},
      {chapterNumber: 12, focusNode: 'outcomes', bridgeEs: 'Medir resultados del cliente, no solo volumen de tickets.'},
      {chapterNumber: 17, focusNode: 'triage', bridgeEs: 'Priorizar recuperación por impacto de cuenta y SLA.'},
      {chapterNumber: 20, focusNode: 'segments', bridgeEs: 'Reconocer necesidades distintas por equipo dentro de una misma cuenta.'},
    ],
    capstoneDeliverableEs: 'Evaluación de riesgo de cuenta con señales, hipótesis alternativas y acciones acordadas.',
    humanReviewRequired: true,
    grantsRoleChange: false,
  },
  {
    id: 'account-manager-to-key-account-manager',
    from: 'account_manager',
    to: 'key_account_manager',
    rationaleEs: 'Una cuenta clave exige coordinar múltiples áreas, dependencias y gobierno de acuerdos, no solo cerrar renovaciones.',
    steps: [
      {chapterNumber: 8, focusNode: 'negotiation', bridgeEs: 'Negociar compromisos con capacidad real de varias áreas.'},
      {chapterNumber: 13, focusNode: 'negotiation', bridgeEs: 'Acordar prioridades entre Compras, Operaciones y Seguridad con dependencias externas.'},
      {chapterNumber: 14, focusNode: 'governance', bridgeEs: 'Separar exploración de compromiso contractual ante el comité del cliente.'},
      {chapterNumber: 16, focusNode: 'voices', bridgeEs: 'Escuchar impactos en actores que no firman el contrato.'},
      {chapterNumber: 22, focusNode: 'negotiation', bridgeEs: 'Gestionar patrocinadores con fechas y autorizaciones incompatibles.'},
    ],
    capstoneDeliverableEs: 'Plan de cuenta clave con mapa de actores, dependencias, riesgos y acuerdos versionados.',
    humanReviewRequired: true,
    grantsRoleChange: false,
  },
  {
    id: 'project-manager-to-manager-team-lead',
    from: 'project_manager',
    to: 'manager_team_lead',
    rationaleEs: 'Coordinar un proyecto no equivale a dirigir personas: el liderazgo asume capacidad, incentivos y cambio de proceso de forma sostenida.',
    steps: [
      {chapterNumber: 4, focusNode: 'interviews', bridgeEs: 'Detectar incentivos que producen el problema en lugar de exigir más horas.'},
      {chapterNumber: 8, focusNode: 'capacity-review', bridgeEs: 'Planificar con capacidad utilizable, no nominal.'},
      {chapterNumber: 17, focusNode: 'stakeholders', bridgeEs: 'Recuperar el servicio sin trasladar el coste a la fatiga del equipo.'},
      {chapterNumber: 18, focusNode: 'people', bridgeEs: 'Cambiar el proceso con quienes lo ejecutan, no solo repetir la regla.'},
      {chapterNumber: 24, focusNode: 'evidence-review', bridgeEs: 'Proponer un plan de desarrollo propio con evidencia revisable.'},
    ],
    capstoneDeliverableEs: 'Propuesta de cambio de proceso con capacidad, incentivos, riesgos para las personas y verificación.',
    humanReviewRequired: true,
    grantsRoleChange: false,
  },
] as const satisfies readonly DetroidCareerRoute[]);
