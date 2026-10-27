import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_11: Scenario = {
  "id": "detroid-ch11-quality-delivery",
  "version": 1,
  "start": "delivery",
  "initial": {
    "trust": 51,
    "capacity": 62,
    "budget": 110,
    "risk": 29,
    "evidence": 20
  },
  "nodes": [
    {
      "id": "delivery",
      "title": "Ámbar Retail (empresa B2B ficticia) recibe una versión piloto de su sistema de inventario en doce sucursales. Ventas anuncia entrega en diez días, pero QA detecta diferencias de stock, Soporte ve tickets duplicados y el cliente exige reportes confiables antes del cierre.",
      "choices": [
        {
          "id": "triage",
          "label": "Clasificar incidencias por severidad, exposición y reproducibilidad antes de comprometer la fecha final",
          "next": "defects",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "risk": -7
          }
        },
        {
          "id": "acceptance",
          "label": "Acordar con Operaciones qué significa aceptar la entrega y qué daños impedirían pasar de piloto a uso real",
          "next": "criteria",
          "delta": {
            "capacity": -7,
            "trust": 5,
            "evidence": 9,
            "risk": -4
          }
        },
        {
          "id": "announce",
          "label": "Comunicar que el despliegue está prácticamente listo y posponer la discusión de diferencias de stock",
          "next": "premature",
          "delta": {
            "trust": 7,
            "capacity": 4,
            "risk": 12
          },
          "later": [
            {
              "at": "reconciliation",
              "delta": {
                "trust": -15,
                "capacity": -10,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "defects",
      "title": "Una muestra contiene faltantes, registros duplicados y latencia irregular. Parte procede de datos antiguos, otra de eventos repetidos; el contador de tickets no distingue defectos distintos.",
      "choices": [
        {
          "id": "reproduce",
          "label": "Preparar casos mínimos reproducibles y comparar estado antes/después de reintentos, sin editar registros productivos",
          "next": "data-review",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "severity",
          "label": "Separar errores que cambian inventario de defectos visuales; reservar capacidad para incidentes críticos",
          "next": "resources",
          "delta": {
            "capacity": -6,
            "evidence": 8,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "criteria",
      "title": "El cliente necesita inventario exacto para ordenar reposiciones. Finanzas tolera una semana de retraso si se evita conciliación manual; Comercial preferiría una entrega parcial ahora.",
      "choices": [
        {
          "id": "signoff",
          "label": "Pactar criterios objetivos, responsable autorizado y evidencia de aprobación por lote, aunque reduzca alcance",
          "next": "data-review",
          "delta": {
            "capacity": -7,
            "evidence": 13,
            "trust": 5,
            "risk": -5
          }
        },
        {
          "id": "partial",
          "label": "Proponer limitar entrega a lectura y consultas sin operaciones de actualización hasta validar conciliación",
          "next": "scope",
          "delta": {
            "capacity": 3,
            "trust": -2,
            "evidence": 7,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Dirección reenvía la fecha prometida a todas las tiendas. QA confirma que dos actualizaciones sucesivas pueden duplicar una entrada; no hay constancia de conciliación aprobada.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar que la entrega está condicionada a resolver integridad y definir un nuevo punto de control",
          "next": "resources",
          "delta": {
            "trust": -5,
            "evidence": 9,
            "risk": -6
          }
        },
        {
          "id": "isolate",
          "label": "Mantener una presentación sintética sin escrituras reales mientras se valida calidad y se renegocia entrega",
          "next": "scope",
          "delta": {
            "capacity": -4,
            "budget": -6,
            "trust": 2,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "data-review",
      "title": "Los registros duplicados se concentran en reintentos tras fallos de conectividad. El cliente conserva parte de los movimientos fuera de línea; aún no se distingue corrupción de sincronización tardía.",
      "choices": [
        {
          "id": "lineage",
          "label": "Documentar procedencia, clave idempotente y conciliación por sucursal, incluido tratamiento de movimientos dudosos",
          "next": "resources",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "sample",
          "label": "Seleccionar auditoría estratificada de sucursales y conservar excepciones sin autoajustar saldos",
          "next": "scope",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "resources",
      "title": "Solo un ingeniero conoce los reintentos de sincronización. QA exige pruebas de regresión y Soporte necesita una guía de reparación que no borre historial.",
      "choices": [
        {
          "id": "pair",
          "label": "Asignar revisión de pares y transferencia de conocimiento mientras el especialista corrige la causa",
          "next": "risk-review",
          "delta": {
            "capacity": -10,
            "budget": -6,
            "evidence": 10,
            "risk": -6
          }
        },
        {
          "id": "shield",
          "label": "Reservar al especialista para correcciones críticas y limitar el alcance a operaciones ya comprobadas",
          "next": "contract",
          "delta": {
            "capacity": 4,
            "evidence": 6,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "scope",
      "title": "El cliente aceptaría uso de consulta y conciliación asistida, siempre que el piloto no se presente como inventario certificado ni sustituya su sistema de registro vigente.",
      "choices": [
        {
          "id": "written",
          "label": "Documentar exclusiones, responsables de conciliación y bloqueo explícito de escrituras no validadas",
          "next": "contract",
          "delta": {
            "capacity": -6,
            "trust": 5,
            "evidence": 11,
            "risk": -5
          }
        },
        {
          "id": "staged",
          "label": "Proponer ventana de validación con una sucursal representativa y controles adicionales de comparación",
          "next": "risk-review",
          "delta": {
            "capacity": -8,
            "budget": -5,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "risk-review",
      "title": "Seguridad solicita confirmar permisos por sucursal y recuperación; QA pide demostrar que reintentos no duplican movimientos. Ninguna revisión permite desactivar controles para cumplir la fecha.",
      "choices": [
        {
          "id": "negative",
          "label": "Diseñar pruebas negativas de acceso, concurrencia y duplicación y un procedimiento verificable de restauración",
          "next": "contract",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -9
          }
        },
        {
          "id": "safe-mode",
          "label": "Mantener el piloto en modo lectura e informar que nuevas funciones dependerán de controles aprobados",
          "next": "plan",
          "delta": {
            "capacity": 3,
            "trust": -3,
            "evidence": 7,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "contract",
      "title": "El área de compras necesita fecha y entregables verificables; Operaciones exige garantía de que el plan no confundirá registros duplicados con pérdidas reales.",
      "choices": [
        {
          "id": "joint",
          "label": "Negociar aceptación por fases: evidencia de integridad, casos críticos cerrados y aprobación escrita",
          "next": "plan",
          "delta": {
            "capacity": -8,
            "trust": 7,
            "evidence": 11,
            "risk": -6
          }
        },
        {
          "id": "conditional",
          "label": "Entregar cronograma con gates y penalización estimada, sin confundir plazo con aceptación de calidad",
          "next": "plan",
          "delta": {
            "capacity": -4,
            "budget": -5,
            "evidence": 6,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "plan",
      "title": "Tienes tres estrategias bajo presupuesto: corregir reintentos y hacer regresión completa, aislar lectura con controles manuales, o ampliar pruebas de sucursal antes de revisar la fecha.",
      "choices": [
        {
          "id": "root-fix",
          "label": "Corregir idempotencia y reservar QA de regresión antes de plantear activación, con coste de calendario",
          "next": "incident",
          "delta": {
            "capacity": -13,
            "budget": -14,
            "evidence": 14,
            "risk": -7
          },
          "later": [
            {
              "at": "reconciliation",
              "delta": {
                "evidence": 11,
                "trust": 5
              }
            }
          ]
        },
        {
          "id": "read-only",
          "label": "Entregar únicamente la consulta autorizada y un proceso de excepciones auditable; posterga beneficios operativos",
          "next": "incident",
          "delta": {
            "capacity": -7,
            "budget": -6,
            "trust": -5,
            "risk": -5
          },
          "later": [
            {
              "at": "reconciliation",
              "delta": {
                "evidence": 7,
                "capacity": -3
              }
            }
          ]
        },
        {
          "id": "more-pilots",
          "label": "Extender pruebas supervisadas a otras sucursales usando solo datos autorizados, sin habilitar escrituras",
          "next": "incident",
          "delta": {
            "capacity": -10,
            "budget": -17,
            "evidence": 12,
            "risk": -2
          },
          "later": [
            {
              "at": "reconciliation",
              "delta": {
                "budget": -8,
                "evidence": 10
              }
            }
          ]
        }
      ]
    },
    {
      "id": "incident",
      "title": "En una prueba supervisada aparece una corrección manual sin fuente verificada. El gerente de tienda pide editar el saldo para no retrasar pedidos, pero esa acción ocultaría el historial.",
      "choices": [
        {
          "id": "contain",
          "label": "Conservar el registro en cuarentena, impedir edición sin autorización y buscar la fuente original",
          "next": "reconciliation",
          "delta": {
            "capacity": -9,
            "trust": 3,
            "evidence": 13,
            "risk": -8
          }
        },
        {
          "id": "exception",
          "label": "Registrar excepción con doble revisión y congelar cambios en esa sucursal hasta reconstruir su origen",
          "next": "reconciliation",
          "delta": {
            "capacity": -6,
            "budget": -5,
            "evidence": 9,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "reconciliation",
      "title": "Auditoría comprueba que algunas diferencias fueron reintentos y otras provenían de inventarios antiguos. Hay evidencia para corregir el proceso, pero no para prometer cero defectos ni permitir escrituras globales.",
      "choices": [
        {
          "id": "retest",
          "label": "Reejecutar muestra de casos críticos, validar saldos con propietarios y documentar defectos residuales",
          "next": "handoff",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "trust": 5,
            "risk": -8
          }
        },
        {
          "id": "bounded",
          "label": "Presentar resultados con errores aún abiertos, sin sugerir que la plataforma reemplaza controles de inventario",
          "next": "handoff",
          "delta": {
            "capacity": 2,
            "evidence": 7,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "handoff",
      "title": "El comité exige un acta con alcance entregado, exclusiones, pruebas observadas y responsable del riesgo restante; la firma no debe darse por obtenida dentro de la simulación.",
      "choices": [
        {
          "id": "evidence-pack",
          "label": "Entregar evidencia reproducible, matriz de defectos, plan de reversión y solicitud formal de aprobación humana",
          "next": "quality-end",
          "delta": {
            "capacity": -6,
            "evidence": 14,
            "trust": 6
          }
        },
        {
          "id": "limited-pack",
          "label": "Entregar piloto restringido con lista explícita de bloqueos y fecha de nueva validación",
          "next": "limited-end",
          "delta": {
            "capacity": 3,
            "trust": -3,
            "evidence": 8,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "quality-end",
      "title": "Cierre de entrega trazable: las pruebas propuestas reducen incertidumbre, pero no representan aceptación real, integridad certificada ni autorización de producción.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "limited-end",
      "title": "Cierre de entrega parcial: la funcionalidad no verificada continúa bloqueada y la validación del cliente sigue pendiente.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Dossier de uso editorial restringido: nunca publicar con learnerView. */
export const CHAPTER_11_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 11,
  "stageId": "execute",
  "title": "Entregar con calidad",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Gerente de entrega tecnológica B2B",
    "competencyKeys": [
      "technical",
      "documentation",
      "planning",
      "collaboration",
      "communication",
      "diagnosis"
    ]
  },
  "company": {
    "name": "Ámbar Retail",
    "sector": "Operación omnicanal simulada",
    "fictional": true,
    "operatingConstraints": [
      "12 sucursales piloto",
      "Fecha comercial a 10 días",
      "Diferencias de inventario y reintentos duplicados",
      "Prohibición de escrituras sin controles y autorización"
    ]
  },
  "context": "El sistema piloto refleja saldos de manera irregular; los defectos de sincronización compiten con un plazo anunciado y un contrato que exige integridad.",
  "problem": "Entregar valor real bajo restricciones de seguridad, aceptación y calidad, con priorización de defectos, control de regresión y reconciliación sin adulterar historia.",
  "actors": [
    {
      "name": "Laura, directora de operaciones",
      "objective": "Pedir reposiciones basadas en stock válido",
      "constraint": "No acepta ajustes sin trazabilidad"
    },
    {
      "name": "Bruno, gerente comercial",
      "objective": "Conservar fecha acordada",
      "constraint": "Comunicó la entrega antes de QA"
    },
    {
      "name": "Camila, responsable de QA",
      "objective": "Demostrar integridad y regresiones",
      "constraint": "No tiene cobertura completa"
    },
    {
      "name": "Diana, ingeniería",
      "objective": "Corregir eventos duplicados",
      "constraint": "Solo una persona conoce la sincronización"
    },
    {
      "name": "Omar, soporte",
      "objective": "Disponer de recuperación documentada",
      "constraint": "No puede editar saldos del cliente por cuenta propia"
    }
  ],
  "information": {
    "knownAtStart": [
      "Doce sucursales piloto",
      "Faltantes y duplicados",
      "Fecha de diez días"
    ],
    "uncertainAtStart": [
      "Proporción de datos históricos erróneos",
      "Causa exacta de reintentos",
      "Impacto de cambios manuales",
      "Cobertura de permisos y regresión"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "delivery",
      "primary": true,
      "competingInterests": "Presión comercial y calidad del inventario",
      "tradeoffs": "Triage, aceptación o comunicación temprana",
      "delayedRisk": "Promesas repercuten tras reconciliación"
    },
    {
      "nodeId": "defects",
      "primary": true,
      "competingInterests": "Severidad real frente a conteos agregados de tickets",
      "tradeoffs": "Reproducción o clasificación",
      "delayedRisk": "Sin datos no hay atribución"
    },
    {
      "nodeId": "criteria",
      "primary": true,
      "competingInterests": "Aceptación contractual frente a entrega aparente",
      "tradeoffs": "Acuerdo formal o alcance parcial",
      "delayedRisk": "Aceptación requiere responsable"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Imagen comercial frente a defectos de stock",
      "tradeoffs": "Rectificar o aislar demostración",
      "delayedRisk": "Consecuencia reputacional"
    },
    {
      "nodeId": "data-review",
      "primary": true,
      "competingInterests": "Origen histórico frente a reintentos de red",
      "tradeoffs": "Linaje o muestreo",
      "delayedRisk": "Salidas no conciliadas"
    },
    {
      "nodeId": "resources",
      "primary": false,
      "competingInterests": "Especialista único y carga de QA",
      "tradeoffs": "Pairing o concentración de esfuerzo",
      "delayedRisk": "Dependencia técnica"
    },
    {
      "nodeId": "scope",
      "primary": true,
      "competingInterests": "Valor parcial frente a integridad y control",
      "tradeoffs": "Exclusiones o nueva muestra",
      "delayedRisk": "No reemplazar fuente de verdad"
    },
    {
      "nodeId": "risk-review",
      "primary": true,
      "competingInterests": "Acceso e idempotencia frente a plazos",
      "tradeoffs": "Pruebas negativas o modo lectura",
      "delayedRisk": "Sin gates no hay activación"
    },
    {
      "nodeId": "contract",
      "primary": true,
      "competingInterests": "Compromisos versus criterios verificables",
      "tradeoffs": "Aceptación por fases o calendario condicional",
      "delayedRisk": "Aprobación no implícita"
    },
    {
      "nodeId": "plan",
      "primary": true,
      "competingInterests": "Escrituras confiables, costes y tiempos",
      "tradeoffs": "Corrección raíz, sólo lectura o piloto ampliado",
      "delayedRisk": "Tradeoffs económicos y de evidencia"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Ordenes urgentes vs trazabilidad",
      "tradeoffs": "Cuarentena o excepción autorizada",
      "delayedRisk": "Ninguna opción permite borrar historial"
    },
    {
      "nodeId": "reconciliation",
      "primary": true,
      "competingInterests": "Recuperar confianza vs reconocer defectos",
      "tradeoffs": "Reprobar o informe acotado",
      "delayedRisk": "Resultado simulado no certifica calidad"
    },
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Documentar lo ejecutado y lo pendiente",
      "tradeoffs": "Evidencia o piloto restringido",
      "delayedRisk": "Firma y QA no son automáticas"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "quality-end",
      "outcome": "Dossier completo de aceptación pendiente",
      "review": "Comprobar reproducción, reversión, permisos y aprobación de propietarios"
    },
    {
      "nodeId": "limited-end",
      "outcome": "Valor parcial sin escribir inventario no verificado",
      "review": "Exigir pruebas críticas y autorización antes de ampliar"
    }
  ],
  "humanReview": {
    "artifact": "Acta de entrega: defectos reproducidos, aceptación, revisiones de integridad, RACI, pruebas, excepciones y plan de reversión",
    "questions": [
      "¿Qué defecto debía impedir cualquier escritura?",
      "¿Qué concesión con el cliente no equivale a aprobación?",
      "¿Cómo cambió el plan cuando apareció una corrección sin fuente?",
      "¿Qué pruebas y autorizaciones faltan antes de desplegar?"
    ],
    "limitations": "Escenario ficticio: no entrega sistemas reales ni concede competencias, acreditaciones o garantías de seguridad."
  }
};
