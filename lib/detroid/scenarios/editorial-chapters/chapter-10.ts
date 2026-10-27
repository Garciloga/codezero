/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_10_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 10,
  "stageId": "execute",
  "title": "Preparar la solución",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Líder de implementación tecnológica",
    "competencyKeys": [
      "technical",
      "planning",
      "documentation",
      "collaboration",
      "diagnosis",
      "prioritization"
    ]
  },
  "company": {
    "name": "Selva Campus",
    "sector": "Formación empresarial ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres semanas de preparación",
      "Tres áreas con datos separados",
      "Datos legados con identidad ambigua",
      "Permisos corporativos y revocación obligatorios",
      "No se puede usar producción como ensayo"
    ]
  },
  "context": "La empresa pretende habilitar una plataforma interna con datos históricos desordenados, controles de autorización incompletos y un calendario definido por Dirección.",
  "problem": "Convertir alcance ambiguo en solución desplegable solo tras pruebas y aprobación, con aislamiento organizativo, reversión, responsables y manejo seguro de registros.",
  "actors": [
    {
      "name": "Ana, coordinadora de Personas",
      "objective": "Mostrar progreso por área y rutas de aprendizaje",
      "constraint": "No controla autorización de datos"
    },
    {
      "name": "Rafael, líder TI",
      "objective": "Asegurar integración y reversión",
      "constraint": "Sistema legado no tiene eventos fiables"
    },
    {
      "name": "Marisol, Privacidad",
      "objective": "Evitar accesos y exportaciones indebidos",
      "constraint": "Ningún rol puede ver otros equipos por defecto"
    },
    {
      "name": "Diego, responsable QA",
      "objective": "Certificar pruebas negativas y recuperación",
      "constraint": "No hay evidencia real de revocación en producción"
    },
    {
      "name": "Beatriz, patrocinadora",
      "objective": "Lanzar antes de tres semanas",
      "constraint": "Presupuesto y fecha de comunicación fijados"
    }
  ],
  "information": {
    "knownAtStart": [
      "Plazo comercial de tres semanas",
      "Tres áreas con acceso heterogéneo",
      "Datos de personas históricamente incompletos"
    ],
    "uncertainAtStart": [
      "Correspondencia exacta de usuarios históricos",
      "Aislamiento de tenants",
      "Comportamiento real de revocación",
      "Compatibilidad de sistema legado",
      "Criterio de rollback"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "kickoff",
      "primary": true,
      "competingInterests": "Fecha de negocio frente a privacidad y calidad histórica",
      "tradeoffs": "Descubrimiento, inventario o fecha prematura",
      "delayedRisk": "Promesa temprana agrava incidente"
    },
    {
      "nodeId": "requirements",
      "primary": true,
      "competingInterests": "Personas, líderes y TI tienen objetivos incompatibles",
      "tradeoffs": "Acceso por rol o valor funcional",
      "delayedRisk": "Criterios incompletos no habilitan datos"
    },
    {
      "nodeId": "inventory",
      "primary": true,
      "competingInterests": "Datos históricos con duplicidad frente a urgencia",
      "tradeoffs": "Conciliación o muestra sintética",
      "delayedRisk": "Autoasignar dudosos distorsiona historial"
    },
    {
      "nodeId": "shortcut",
      "primary": true,
      "competingInterests": "Visibilidad ejecutiva vs preparación real",
      "tradeoffs": "Rectificar o prototipar aislado",
      "delayedRisk": "Falsa disponibilidad"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Permisos individuales y líderes corporativos",
      "tradeoffs": "Pruebas tenant o lectura mínima",
      "delayedRisk": "Revelar otro equipo es inaceptable"
    },
    {
      "nodeId": "data-mapping",
      "primary": true,
      "competingInterests": "Completitud del histórico vs exactitud",
      "tradeoffs": "Cuarentena o importación incremental",
      "delayedRisk": "Registro ambiguo nunca se fusiona automáticamente"
    },
    {
      "nodeId": "integration",
      "primary": true,
      "competingInterests": "Automatización total vs fragilidad del legado",
      "tradeoffs": "Contratos idempotentes o adaptador limitado",
      "delayedRisk": "Reintentos y notificaciones no validados"
    },
    {
      "nodeId": "architecture",
      "primary": true,
      "competingInterests": "Rollout homogéneo vs control de daños",
      "tradeoffs": "Cohortes o sandbox lectura mínima",
      "delayedRisk": "Blast radius diferente"
    },
    {
      "nodeId": "risk-register",
      "primary": true,
      "competingInterests": "Ejecutores y dueños de riesgo distintos",
      "tradeoffs": "Responsables de mitigación o reserva",
      "delayedRisk": "Reserva no equivale a pruebas"
    },
    {
      "nodeId": "scope",
      "primary": true,
      "competingInterests": "Velocidad frente a viabilidad y acreditación",
      "tradeoffs": "Vertical validable o fases separadas",
      "delayedRisk": "No marcar como terminado lo no verificado"
    },
    {
      "nodeId": "readiness",
      "primary": true,
      "competingInterests": "Urgencia comercial vs bloqueos de QA",
      "tradeoffs": "Gates o piloto sintético",
      "delayedRisk": "Pruebas críticas no superadas"
    },
    {
      "nodeId": "test-lab",
      "primary": true,
      "competingInterests": "Defecto observado y fecha prometida",
      "tradeoffs": "Bloquear o mantener sandbox aislado",
      "delayedRisk": "No activar sistema con fuga de permisos"
    },
    {
      "nodeId": "failure",
      "primary": true,
      "competingInterests": "Exportación solicitada fuera de alcance",
      "tradeoffs": "Negar y verificar o desactivar globalmente",
      "delayedRisk": "No permitir filtraciones narrativas ni de datos"
    },
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Evidencia real de preparación vs relato de entrega",
      "tradeoffs": "Dossier de release o piloto limitado",
      "delayedRisk": "Aprobación y QA son externas al caso"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "reviewed-end",
      "outcome": "Paquete de preparación sujeto a aprobación y QA, no salida a producción",
      "review": "Revisar autorización, idempotencia, reversión y evidencias de ensayos"
    },
    {
      "nodeId": "restricted-end",
      "outcome": "Prototipo aislado y bloqueos registrados",
      "review": "Completar permisos, revocación y calidad de datos antes de activación"
    }
  ],
  "humanReview": {
    "artifact": "Paquete de preparación: requisitos, roles, inventario de datos, controles de acceso, integración, ensayos, bloqueos, rollback, RACI y autorización pendiente",
    "questions": [
      "¿Qué decisiones protegieron datos ante presión de fecha?",
      "¿Qué pruebas impedirían activar funciones de equipo?",
      "¿Cómo corregirías una conciliación ambigua sin borrar evidencia?",
      "¿Qué firmas, evidencias y pruebas faltan antes de entregar?"
    ],
    "limitations": "Empresa y resultados ficticios; no autoriza despliegues, migraciones, competencias ni certificaciones reales."
  }
};
