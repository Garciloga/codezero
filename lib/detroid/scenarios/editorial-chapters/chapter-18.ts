/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_18_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 18,
  "stageId": "consequences",
  "title": "Cambiar el proceso",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "operations_manager",
    "title": "Líder de mejora de procesos y calidad",
    "competencyKeys": [
      "diagnosis",
      "technical",
      "planning",
      "data",
      "documentation",
      "collaboration"
    ]
  },
  "company": {
    "name": "Marea Alimentos",
    "sector": "Distribución refrigerada ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Repetición de fallos de trazabilidad",
      "Turno nocturno con escáneres insuficientes",
      "Registros ambiguos retenidos",
      "Requisitos de seguridad y trabajo autorizado"
    ]
  },
  "context": "Tres incidentes similares fueron contenidos individualmente, pero no se corrigieron herramientas, incentivos ni prácticas de excepción.",
  "problem": "Rediseñar el sistema con causas sistémicas, pruebas seguras, incentivos y medición de resultados, diferenciando intervención propuesta de implantación validada.",
  "actors": [
    {
      "name": "Norma, responsable de Calidad",
      "objective": "Tener trazabilidad verificable",
      "constraint": "Bloquea lotes sin origen probado"
    },
    {
      "name": "Mauro, supervisor de almacén",
      "objective": "Mantener volumen de despacho",
      "constraint": "Bonificación prioriza rapidez"
    },
    {
      "name": "Elisa, representante de turno nocturno",
      "objective": "Contar con herramientas y tiempo seguros",
      "constraint": "Faltan lectores"
    },
    {
      "name": "Joaquín, ingeniería de procesos",
      "objective": "Eliminar duplicación e inconsistencia",
      "constraint": "El sistema heredado reintenta sin clave idempotente"
    },
    {
      "name": "Cynthia, finanzas",
      "objective": "Controlar compras y capacitación",
      "constraint": "Equipo llega en dos semanas"
    }
  ],
  "information": {
    "knownAtStart": [
      "Tercer incidente similar",
      "Correcciones manuales y reintentos",
      "Indicador de velocidad ligado a incentivos"
    ],
    "uncertainAtStart": [
      "Proporción de errores por turno",
      "Efecto de modificar incentivos",
      "Costo total del nuevo control",
      "Reacción ante fallos de conectividad"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "repeat",
      "primary": true,
      "competingInterests": "Recurrencia después de contención",
      "tradeoffs": "Mapeo, voces o regla unilateral",
      "delayedRisk": "Sin diagnóstico reaparece problema"
    },
    {
      "nodeId": "mapping",
      "primary": true,
      "competingInterests": "Procedimiento escrito frente al trabajo real",
      "tradeoffs": "Separar causas o observar",
      "delayedRisk": "Falta de herramientas se oculta"
    },
    {
      "nodeId": "people",
      "primary": true,
      "competingInterests": "Incentivos y responsabilidades laborales",
      "tradeoffs": "Revisar incentivos o capacitar",
      "delayedRisk": "No sancionar personas sin prueba"
    },
    {
      "nodeId": "shortcut",
      "primary": true,
      "competingInterests": "Mensaje de control sin recursos",
      "tradeoffs": "Rectificar o ensayar aislado",
      "delayedRisk": "La regla no elimina causa"
    },
    {
      "nodeId": "causes",
      "primary": true,
      "competingInterests": "Tres mecanismos sistémicos concurren",
      "tradeoffs": "Controles o priorizar retención",
      "delayedRisk": "Causa única es insuficiente"
    },
    {
      "nodeId": "data",
      "primary": true,
      "competingInterests": "Datos incompletos y grupos heterogéneos",
      "tradeoffs": "Estratos o prueba acotada",
      "delayedRisk": "Denominadores no comparables"
    },
    {
      "nodeId": "governance",
      "primary": true,
      "competingInterests": "Calidad y velocidad de operación",
      "tradeoffs": "Acordar controles o propietario",
      "delayedRisk": "No desplazar daños a turnos"
    },
    {
      "nodeId": "options",
      "primary": true,
      "competingInterests": "Controles técnicos, humanos e incentivos",
      "tradeoffs": "Comparar o limitar daños",
      "delayedRisk": "Conservar stop-rule"
    },
    {
      "nodeId": "capacity",
      "primary": true,
      "competingInterests": "Tiempo de aprendizaje y compra",
      "tradeoffs": "Fases o financiamiento",
      "delayedRisk": "Equipo no da seguridad automáticamente"
    },
    {
      "nodeId": "pilot",
      "primary": true,
      "competingInterests": "Prueba segura y calidad de evidencia",
      "tradeoffs": "Sandbox, sombra o registro",
      "delayedRisk": "Ninguna ruta libera lote dudoso"
    },
    {
      "nodeId": "measurement",
      "primary": true,
      "competingInterests": "Sesgos de volumen y seguridad",
      "tradeoffs": "Medición múltiple o límites",
      "delayedRisk": "No prometer eficacia causal"
    },
    {
      "nodeId": "implementation",
      "primary": true,
      "competingInterests": "Intervenciones con costos diferidos",
      "tradeoffs": "Tecnología, revisión o incentivo",
      "delayedRisk": "Efectos solo son sintéticos"
    },
    {
      "nodeId": "stress",
      "primary": true,
      "competingInterests": "Fallo recurrente bajo conectividad limitada",
      "tradeoffs": "Regresión o fallback",
      "delayedRisk": "No declarar validación prematura"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Control documentado vs control probado",
      "tradeoffs": "Dossier o piloto",
      "delayedRisk": "No afirmar implantación"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "controlled-end",
      "outcome": "Plan de cambio con controles y criterios de prueba",
      "review": "Inspeccionar idempotencia, turnos, seguridad y resultados comparables"
    },
    {
      "nodeId": "pending-end",
      "outcome": "Contención segura con rediseño pendiente",
      "review": "Completar hardware, ensayos y aprobación de calidad"
    }
  ],
  "humanReview": {
    "artifact": "Plan de proceso futuro: mapa de fallas, controles, incentivos, capacitación, responsables, plan de regresión y pruebas de aceptación",
    "questions": [
      "¿Cuál fue la causa estructural que la regla de cero errores ignoraba?",
      "¿Qué control continúa ante pérdida de conectividad?",
      "¿Cómo cambia tu medición al comparar turnos con carga distinta?",
      "¿Qué faltaría comprobar para declarar sostenible el cambio?"
    ],
    "limitations": "Caso educativo: no autoriza movimientos de inventario ni sustituye inspección, capacitación o evaluación de personas."
  }
};
