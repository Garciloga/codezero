/** Restricted editor-only narrative dossier; never import into learner scenario registry. */
import type {ChapterEditorial} from '../types.ts';

export const CHAPTER_20_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 20,
  "stageId": "explore",
  "title": "Caso puente",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "customer_success",
    "title": "Profesional explorando Customer Success, Account Management y analítica",
    "competencyKeys": [
      "communication",
      "diagnosis",
      "data",
      "negotiation",
      "planning",
      "documentation"
    ]
  },
  "company": {
    "name": "Savia Cloud",
    "sector": "SaaS empresarial ficticio",
    "fictional": true,
    "operatingConstraints": [
      "Tres equipos con permisos separados",
      "Datos de actividad con denominadores diferentes",
      "Piloto sin firma de renovación",
      "Presupuesto y horas de soporte limitados"
    ]
  },
  "context": "Una cuenta SaaS B2B presenta caída de uso y una decisión comercial pendiente mientras una persona explora tareas de tres puestos relacionados.",
  "problem": "Probar transferencia entre análisis de adopción, negociación y gestión de cuenta sin confundir una buena simulación con una credencial o una venta.",
  "actors": [
    {
      "name": "Ariadna, Customer Success",
      "objective": "Restablecer valor observado",
      "constraint": "No controla contratos ni datos personales"
    },
    {
      "name": "Esteban, Account Manager",
      "objective": "Preservar renovación con compromisos válidos",
      "constraint": "Ninguna oferta tiene firma"
    },
    {
      "name": "Rocío, analista",
      "objective": "Comparar cohortes de forma reproducible",
      "constraint": "Las definiciones de actividad cambiaron"
    },
    {
      "name": "Nora, patrocinadora cliente",
      "objective": "Reducir gasto sin perder resultados",
      "constraint": "Tres áreas reorganizadas"
    },
    {
      "name": "Miguel, seguridad del cliente",
      "objective": "Proteger datos segregados por unidad",
      "constraint": "Prohíbe cruces individuales"
    }
  ],
  "information": {
    "knownAtStart": [
      "Cae el uso agregado",
      "Se contempla renovar o ampliar",
      "La experiencia de tres roles se solapa"
    ],
    "uncertainAtStart": [
      "Valor causal de los cambios de uso",
      "Acceso autorizado por equipo",
      "Costo de oportunidad por alternativa",
      "Contribución independiente del aprendiz",
      "Firma y responsables contractuales"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "transfer",
      "primary": true,
      "competingInterests": "Roles superpuestos y valor no demostrado",
      "tradeoffs": "Investigar, analizar o vender",
      "delayedRisk": "Oferta basada en clicks perjudica la confianza"
    },
    {
      "nodeId": "discovery",
      "primary": false,
      "competingInterests": "Necesidades desiguales de tres áreas",
      "tradeoffs": "Mapear funciones o caso de trabajo",
      "delayedRisk": "No extrapolar entrevistas"
    },
    {
      "nodeId": "analytics",
      "primary": true,
      "competingInterests": "Datos y denominadores incompatibles",
      "tradeoffs": "Cohortes o hipótesis",
      "delayedRisk": "No deducir valor de eventos"
    },
    {
      "nodeId": "early",
      "primary": true,
      "competingInterests": "Presión por ingresos y restricciones de cliente",
      "tradeoffs": "Retirar o condicionar",
      "delayedRisk": "Costo diferido de promesa"
    },
    {
      "nodeId": "segments",
      "primary": false,
      "competingInterests": "Responsabilidad y acceso por unidad",
      "tradeoffs": "Matriz o piloto autorizado",
      "delayedRisk": "Riesgo de cruzar datos"
    },
    {
      "nodeId": "requirements",
      "primary": true,
      "competingInterests": "Indicadores de éxito y presupuesto",
      "tradeoffs": "Criterios o continuidad",
      "delayedRisk": "No confundir entrenamiento y retorno"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Segregación corporativa y privacidad",
      "tradeoffs": "Agregados o área voluntaria",
      "delayedRisk": "No rankear personas"
    },
    {
      "nodeId": "economics",
      "primary": false,
      "competingInterests": "Renovación vs valor incremental incierto",
      "tradeoffs": "Escenarios o umbral",
      "delayedRisk": "Retorno no atribuible"
    },
    {
      "nodeId": "role-boundary",
      "primary": true,
      "competingInterests": "Tres trabajos y una única práctica",
      "tradeoffs": "Tres artefactos o foco",
      "delayedRisk": "Una simulación no certifica tres roles"
    },
    {
      "nodeId": "proposal",
      "primary": true,
      "competingInterests": "Prueba limitada y presupuesto",
      "tradeoffs": "Piloto reversible u ofertas",
      "delayedRisk": "Acuerdo no vinculante"
    },
    {
      "nodeId": "negotiation",
      "primary": false,
      "competingInterests": "Patrocinador, seguridad y operación",
      "tradeoffs": "Concesiones o intención",
      "delayedRisk": "Necesidad de firmas"
    },
    {
      "nodeId": "handoff",
      "primary": false,
      "competingInterests": "Traspasos de diagnóstico, cuenta y analítica",
      "tradeoffs": "RACI o control reducido",
      "delayedRisk": "Denominador variable"
    },
    {
      "nodeId": "execution",
      "primary": true,
      "competingInterests": "Tres tipos de práctica profesional",
      "tradeoffs": "Adopción, cuenta o métricas",
      "delayedRisk": "Revisión diferida y ayudas"
    },
    {
      "nodeId": "setback",
      "primary": true,
      "competingInterests": "Reorganización invalida comparación simple",
      "tradeoffs": "Rebasar o posponer",
      "delayedRisk": "No dar por firmado"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Competencias observadas con límites",
      "tradeoffs": "Portafolio o exploración",
      "delayedRisk": "No contratación ni certificación"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "bridge-end",
      "outcome": "Portafolio de casos funcionales diferenciados",
      "review": "Revisar independencia, colaboración, fuentes y validez comercial"
    },
    {
      "nodeId": "provisional-end",
      "outcome": "Hipótesis de rol aún abierta",
      "review": "Solicitar nuevos casos con condiciones distintas"
    }
  ],
  "humanReview": {
    "artifact": "Portafolio puente con tres entregables por rol, contribución propia, fuentes, ayudas, límites y decisiones futuras",
    "questions": [
      "¿Qué habilidad se transfirió realmente y cuál fue sólo interés?",
      "¿Qué cambio de denominador modificó tu recomendación?",
      "¿Qué diferencia hay entre ofrecer una opción y obtener un contrato?",
      "¿Qué caso nuevo usarías para revisar tus evidencias sin datos indebidos?"
    ],
    "limitations": "Sin nivel laboral, contratación, certificación, datos de clientes reales ni autorización contractual."
  }
};
