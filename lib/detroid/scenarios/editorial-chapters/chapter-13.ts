/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_13_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 13,
  "stageId": "coordinate",
  "title": "Dependencias",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Coordinador de programas industriales",
    "competencyKeys": [
      "collaboration",
      "planning",
      "prioritization",
      "documentation",
      "technical",
      "negotiation"
    ]
  },
  "company": {
    "name": "Senda Industrial",
    "sector": "Manufactura conectada ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres semanas para línea conectada",
      "Firmware firmado obligatorio",
      "Una persona clave compartida",
      "Proveedor y transportista con ventanas limitadas",
      "Sin conexión de producción antes de aprobación"
    ]
  },
  "context": "Un proyecto industrial requiere entregables de Ingeniería, Sistemas, Compras, Seguridad y Operaciones en secuencia y con responsabilidades parcialmente superpuestas.",
  "problem": "Coordinar dependencias múltiples con incertidumbre de proveedores, interfaces, autorizaciones y capacidad, sin confundir montaje con operación autorizada.",
  "actors": [
    {
      "name": "Elisa, ingeniería",
      "objective": "Integrar sensores y calibraciones",
      "constraint": "Comparte especialista con Sistemas"
    },
    {
      "name": "Iván, Seguridad OT",
      "objective": "Validar firmware, acceso y red",
      "constraint": "No autoriza equipo sin firma ni pruebas"
    },
    {
      "name": "Mar, responsable de Compras",
      "objective": "Recibir hardware en plazo contractual",
      "constraint": "Proveedor ofrece versión antigua"
    },
    {
      "name": "Rosa, operaciones",
      "objective": "Evitar parada prolongada",
      "constraint": "Turno mínimo y ventana limitada"
    },
    {
      "name": "Felipe, finanzas",
      "objective": "Reducir costos por espera y transporte",
      "constraint": "No admite sobrecostos sin aprobación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tres semanas para iniciar línea",
      "Dependencia de firmware firmado",
      "Turnos y personal compartido"
    ],
    "uncertainAtStart": [
      "Compatibilidad exacta de protocolo",
      "Versión final del proveedor",
      "Fecha confirmada de transporte",
      "Tiempo de autorización y ventana operativa"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "dependency-map",
      "primary": true,
      "competingInterests": "Tres áreas y proveedor sin control único",
      "tradeoffs": "Mapear, entrevistar o prometer",
      "delayedRisk": "Calendario sin interfaces provoca bloqueo"
    },
    {
      "nodeId": "map",
      "primary": true,
      "competingInterests": "Fechas nominales frente a ruta crítica",
      "tradeoffs": "Secuencia o escenarios alternos",
      "delayedRisk": "Firmware y ventana se encadenan"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Objetivos y autorizaciones heterogéneas",
      "tradeoffs": "RACI o escalamiento",
      "delayedRisk": "Ejecutor no equivale a aprobador"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Promesa ejecutiva frente a liberación segura",
      "tradeoffs": "Rectificar o aislar",
      "delayedRisk": "Compromiso genera perjuicio diferido"
    },
    {
      "nodeId": "interfaces",
      "primary": true,
      "competingInterests": "Compatibilidad y calidad de datos",
      "tradeoffs": "Contrato o adaptador sintético",
      "delayedRisk": "Revisión de protocolo inválida"
    },
    {
      "nodeId": "supplier",
      "primary": true,
      "competingInterests": "Plazo proveedor frente a firmware firmado",
      "tradeoffs": "Esperar o preparar aislado",
      "delayedRisk": "Hardware recibido no es apto para conectar"
    },
    {
      "nodeId": "approvals",
      "primary": true,
      "competingInterests": "Seguridad, Operaciones y Finanzas",
      "tradeoffs": "Gates o alcance físico",
      "delayedRisk": "No se puede saltar bloqueo de permisos"
    },
    {
      "nodeId": "capacity",
      "primary": true,
      "competingInterests": "Especialistas y turnos compartidos",
      "tradeoffs": "Reserva o secuencia",
      "delayedRisk": "Tiempo nominal no representa disponibilidad"
    },
    {
      "nodeId": "planning",
      "primary": true,
      "competingInterests": "Rapidez, costo y riesgo entre equipos",
      "tradeoffs": "Comparar o avance aislado",
      "delayedRisk": "Retraso se transfiere a terceros"
    },
    {
      "nodeId": "negotiation",
      "primary": true,
      "competingInterests": "Intereses cruzados entre proveedores",
      "tradeoffs": "Acuerdo o comité",
      "delayedRisk": "Firma pendiente y veto de seguridad"
    },
    {
      "nodeId": "handoffs",
      "primary": true,
      "competingInterests": "Trazabilidad de integración",
      "tradeoffs": "Paquete formal o checkpoints",
      "delayedRisk": "Responsabilidad difusa crea incertidumbre"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Ejecución escalonada vs coordinación",
      "tradeoffs": "Esperar, aislar o tercerizar autorizado",
      "delayedRisk": "Costos y controles diferidos"
    },
    {
      "nodeId": "disruption",
      "primary": true,
      "competingInterests": "Revisión de versión cambia supuestos",
      "tradeoffs": "Revalidar o mantener aislamiento",
      "delayedRisk": "Aprobaciones pueden caducar"
    },
    {
      "nodeId": "review",
      "primary": true,
      "competingInterests": "Lo entregado vs lo prometido",
      "tradeoffs": "Grafo auditable o protocolo condicionado",
      "delayedRisk": "No confundir simulación con sistema activo"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "traceable-end",
      "outcome": "Coordinación multiactor con grafo y responsabilidades documentadas",
      "review": "Inspeccionar firmas, versiones de firmware, costos y ruta crítica"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Progreso físico aislado con dependencias abiertas",
      "review": "Confirmar qué aprobación desbloquearía cada siguiente fase"
    }
  ],
  "humanReview": {
    "artifact": "Mapa de dependencias por hito, RACI, entregables verificables, cambios de interfaz, costos, riesgos, aprobaciones y cronograma de revisión",
    "questions": [
      "¿Qué dependencia era realmente crítica y cuál tenía margen?",
      "¿Quién podía ejecutar y quién debía autorizar cada traspaso?",
      "¿Qué efecto tuvo la nueva versión del proveedor en la ruta crítica?",
      "¿Qué condiciones impiden afirmar que la línea está operando?"
    ],
    "limitations": "Simulación industrial; no sustituye certificaciones OT, pruebas de seguridad ni autorizaciones operativas reales."
  }
};
