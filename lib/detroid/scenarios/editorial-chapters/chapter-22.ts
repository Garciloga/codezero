/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_22_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 22,
  "stageId": "demonstrate",
  "title": "Proyecto integrador",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Líder de proyecto integrador de experiencia y operaciones",
    "competencyKeys": [
      "diagnosis",
      "planning",
      "prioritization",
      "documentation",
      "communication",
      "collaboration",
      "technical",
      "data"
    ]
  },
  "company": {
    "name": "Trama Circular",
    "sector": "Logística inversa y desarrollo empresarial B2B ficticios",
    "fictional": true,
    "operatingConstraints": [
      "Tres clientes con datos segregados",
      "Seis semanas con capacidad limitada",
      "Reintentos de sincronización y registros ambiguos",
      "Ningún despliegue ni certificación autorizados",
      "Presupuesto y permisos por organización"
    ]
  },
  "context": "Un programa de mejora de devoluciones y formación atiende tres clientes con metas, datos, contratos y controles separados; exige integrar decisiones de varias etapas en un único caso.",
  "problem": "Construir un plan coherente desde objetivos y evidencia hasta restricciones, ejecución de ensayo y consecuencias, respetando aislamiento de clientes, trazabilidad y revisión humana.",
  "actors": [
    {
      "name": "Teresa, directora",
      "objective": "Mostrar mejora de costos y calidad",
      "constraint": "Solicita piloto en seis semanas"
    },
    {
      "name": "Bruno, Customer Success",
      "objective": "Retener clientes con valor observable",
      "constraint": "Los resultados por cuenta son heterogéneos"
    },
    {
      "name": "Marina, seguridad multiempresa",
      "objective": "Restringir acceso por tenant y rol",
      "constraint": "Prohíbe exportaciones entre clientes"
    },
    {
      "name": "Hugo, líder de logística",
      "objective": "Reducir pérdidas de mercancía",
      "constraint": "No acepta identificar lotes ambiguos automáticamente"
    },
    {
      "name": "Carmen, analista",
      "objective": "Demostrar métricas comparables",
      "constraint": "Eventos y denominadores difieren"
    },
    {
      "name": "Leo, formación",
      "objective": "Observar transferencia real de tareas",
      "constraint": "No puede conceder certificados de forma automática"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tres empresas clientes",
      "Caída de calidad de devoluciones e indicadores no comparables",
      "Seis semanas y fondos limitados"
    ],
    "uncertainAtStart": [
      "Base de permiso por cada tenant",
      "Causa de divergencia de devolución",
      "Retorno causal por cliente",
      "Capacidad real de integración",
      "Transferencia de aprendizaje fuera del mismo ejercicio"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "mandate",
      "primary": true,
      "competingInterests": "Plazo y tres clientes independientes",
      "tradeoffs": "Alcance, baseline o promesa",
      "delayedRisk": "Compromiso excesivo impacta más tarde"
    },
    {
      "nodeId": "discovery",
      "primary": false,
      "competingInterests": "Objetivos diferentes por cliente",
      "tradeoffs": "Entrevista o criterios",
      "delayedRisk": "Uso no equivale a resultado"
    },
    {
      "nodeId": "measurement",
      "primary": true,
      "competingInterests": "Denominadores distintos y duplicación",
      "tradeoffs": "Recalcular o limitar",
      "delayedRisk": "Métricas engañosas"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Mensaje y acceso indebido",
      "tradeoffs": "Retirar o sandbox",
      "delayedRisk": "No permitir filtración de tenants"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Prioridades técnicas y comerciales incompatibles",
      "tradeoffs": "Criterios o foco",
      "delayedRisk": "Promesas sin evidencia"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Acceso por tenant y empleado",
      "tradeoffs": "Matriz o agregados",
      "delayedRisk": "No exponer datos de terceros"
    },
    {
      "nodeId": "diagnosis",
      "primary": true,
      "competingInterests": "Varias causas compiten",
      "tradeoffs": "Contrastar o riesgo crítico",
      "delayedRisk": "No acreditar aprendizaje"
    },
    {
      "nodeId": "dependencies",
      "primary": true,
      "competingInterests": "Integración, QA y autorizaciones",
      "tradeoffs": "Grafo o un cliente",
      "delayedRisk": "No operar sin gates"
    },
    {
      "nodeId": "resources",
      "primary": true,
      "competingInterests": "Personas escasas y costo recurrente",
      "tradeoffs": "Mapa o reserva",
      "delayedRisk": "Capacidad no nominal"
    },
    {
      "nodeId": "options",
      "primary": false,
      "competingInterests": "Automatización, trazabilidad y formación",
      "tradeoffs": "Comparar o mínimo",
      "delayedRisk": "No hay opción universal"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Fechas comunes con aprobaciones diferentes",
      "tradeoffs": "Hitos o condiciones",
      "delayedRisk": "No hay firma automática"
    },
    {
      "nodeId": "plan",
      "primary": true,
      "competingInterests": "Calidad frente a tiempo comercial",
      "tradeoffs": "Gates o piloto",
      "delayedRisk": "Escrituras reales bloqueadas"
    },
    {
      "nodeId": "architecture",
      "primary": false,
      "competingInterests": "Idempotencia y claves por tenant",
      "tradeoffs": "Aislar o lectura",
      "delayedRisk": "Riesgo de atribución errónea"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Tres modos de demostrar razonamiento",
      "tradeoffs": "Flujo, academia o tablero",
      "delayedRisk": "Efecto en auditoría"
    },
    {
      "nodeId": "shock",
      "primary": true,
      "competingInterests": "Proveedor, política y denominador cambiantes",
      "tradeoffs": "Contener o limitar",
      "delayedRisk": "No declarar retorno causal"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Seis etapas integradas con ayuda",
      "tradeoffs": "Matriz o pruebas futuras",
      "delayedRisk": "Un caso no certifica"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Portafolio con límites y QA pendiente",
      "tradeoffs": "Revisión humana o seguimiento",
      "delayedRisk": "Sin liberar producción"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "integrated-end",
      "outcome": "Dossier de caso integrador pendiente de certificación humana",
      "review": "Examinar calidad de evidencias, autorizaciones, QA, incertidumbre y decisiones por etapa"
    },
    {
      "nodeId": "restricted-end",
      "outcome": "Prueba de concepto aislada con seguimiento",
      "review": "Confirmar permisos, calidad y nueva tarea antes de inferir capacidad"
    }
  ],
  "humanReview": {
    "artifact": "Proyecto integrador: objetivos, mapa causal y de dependencias, costo, autorización, ensayos, impacto, bitácora, alternativas y portafolio con asistencia",
    "questions": [
      "¿Cómo cambió tu plan al fallar un proveedor y cambiar el denominador?",
      "¿Qué decisión dependía de la autorización de cada organización?",
      "¿Qué parte de los resultados se puede atribuir realmente al proyecto?",
      "¿Qué evidencias y pruebas faltarían antes de publicar o acreditar una competencia?"
    ],
    "limitations": "Proyecto completamente ficticio; no es un despliegue, permiso de acceso, acuerdo comercial, acreditación profesional ni evaluación de empleo."
  }
};
