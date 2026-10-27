import type {Scenario} from '../engine.ts';

export const CHAPTER_05: Scenario = {
  "id": "detroid-ch05-rival-hypotheses",
  "version": 1,
  "start": "alert",
  "initial": {
    "trust": 50,
    "capacity": 62,
    "budget": 95,
    "risk": 28,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "alert",
      "title": "Bruma Energía (empresa ficticia) duplicó las devoluciones de equipos solares en un trimestre. Comercial acusa a la instalación, Taller al proveedor y Analítica al nuevo formulario. La dirección espera una hipótesis defendible.",
      "choices": [
        {
          "id": "telemetry",
          "label": "Auditar fallas por lote y fecha de instalación para separar tres explicaciones, aun sacrificando horas de servicio",
          "next": "telemetry",
          "delta": {
            "capacity": -8,
            "evidence": 11
          }
        },
        {
          "id": "interviews",
          "label": "Entrevistar técnicos y clientes con casos discrepantes; aporta contexto que puede estar sesgado",
          "next": "interviews",
          "delta": {
            "capacity": -7,
            "trust": 5,
            "evidence": 5
          }
        },
        {
          "id": "blame",
          "label": "Anunciar que el proveedor es responsable y exigir sustitución preventiva; gana tiempo político pero adelanta una conclusión",
          "next": "early-claim",
          "delta": {
            "trust": 4,
            "budget": -11,
            "risk": 8
          },
          "later": [
            {
              "at": "challenge",
              "delta": {
                "trust": -13,
                "risk": 9
              }
            }
          ]
        }
      ]
    },
    {
      "id": "telemetry",
      "title": "Los equipos del lote nuevo fallan más, pero ese lote se instaló en temporada de lluvias. Las devoluciones aumentaron también cuando se lanzó el formulario de reclamos.",
      "choices": [
        {
          "id": "cohorts",
          "label": "Comparar cohortes por lote, humedad y fecha del formulario, incluso si el informe llega tarde",
          "next": "contradictions",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -5
          }
        },
        {
          "id": "supplier",
          "label": "Pedir trazabilidad al proveedor y contrastar con unidades que no se instalaron",
          "next": "dependencies",
          "delta": {
            "capacity": -6,
            "budget": -4,
            "evidence": 9
          }
        }
      ]
    },
    {
      "id": "interviews",
      "title": "Dos técnicos observan conexiones expuestas, pero un cliente reporta reemplazo sin fallo eléctrico. Taller teme que se utilicen entrevistas para sancionar equipos.",
      "choices": [
        {
          "id": "shadow",
          "label": "Observar instalaciones y releer diez devoluciones; la muestra no asegura representatividad",
          "next": "contradictions",
          "delta": {
            "capacity": -8,
            "evidence": 12,
            "trust": 3
          }
        },
        {
          "id": "neutral",
          "label": "Conseguir acuerdo con Taller y Comercial para un muestreo ciego sin culpar a personas",
          "next": "dependencies",
          "delta": {
            "capacity": -7,
            "trust": 7,
            "evidence": 6
          }
        }
      ]
    },
    {
      "id": "early-claim",
      "title": "Compras retiene un pago al proveedor. Este exige evidencia técnica, mientras Ventas comunica una solución que todavía no existe.",
      "choices": [
        {
          "id": "correct",
          "label": "Rectificar la atribución y abrir tres hipótesis paralelas ante Compras y Taller",
          "next": "dependencies",
          "delta": {
            "trust": -5,
            "budget": 4,
            "evidence": 6,
            "risk": -4
          }
        },
        {
          "id": "defend",
          "label": "Mantener reclamo formal mientras se analizan devoluciones y aceptar disputa contractual",
          "next": "contradictions",
          "delta": {
            "budget": -6,
            "trust": 3,
            "risk": 9
          }
        }
      ]
    },
    {
      "id": "contradictions",
      "title": "Un equipo del lote antiguo falló bajo lluvia y tres del nuevo no presentan daño. Esto contradice las explicaciones de causa única; el análisis aún tiene datos faltantes.",
      "choices": [
        {
          "id": "alternatives",
          "label": "Escribir hipótesis de calidad, instalación y sesgo de reporte con predicciones falsables",
          "next": "council",
          "delta": {
            "capacity": -7,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "dominant",
          "label": "Priorizar provisionalmente la hipótesis de instalación y registrar qué hallazgo la refutaría",
          "next": "council",
          "delta": {
            "capacity": -2,
            "evidence": 5,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "dependencies",
      "title": "Proveedor entrega ensayos de laboratorio que no consideran humedad local. Taller conserva fotos parciales; Legal exige no acusar sin pruebas.",
      "choices": [
        {
          "id": "joint-review",
          "label": "Pedir revisión técnica compartida y documentar discrepancias de muestras, con coste y retraso",
          "next": "council",
          "delta": {
            "capacity": -8,
            "budget": -5,
            "evidence": 13,
            "trust": 4
          }
        },
        {
          "id": "local-test",
          "label": "Diseñar prueba local independiente sin esperar un acuerdo formal sobre responsabilidad",
          "next": "experiment",
          "delta": {
            "budget": -9,
            "capacity": -6,
            "evidence": 7,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "council",
      "title": "El gerente de ventas prioriza la confianza del cliente, el proveedor proteger su contrato y Taller demostrar que se siguió el procedimiento. Existe presupuesto para una investigación acotada.",
      "choices": [
        {
          "id": "triangulate",
          "label": "Acordar contrastar lotes, clima y reclamos con responsables y umbrales distintos",
          "next": "experiment",
          "delta": {
            "capacity": -8,
            "budget": -8,
            "evidence": 11,
            "trust": 5
          }
        },
        {
          "id": "focus",
          "label": "Invertir primero en inspeccionar instalaciones de la región más afectada, declarando que otros factores siguen abiertos",
          "next": "intervention",
          "delta": {
            "budget": -7,
            "capacity": -5,
            "evidence": 5,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "experiment",
      "title": "Hay tiempo para una prueba ciega de humedad y un control de casos reportados por el formulario anterior, pero no para una muestra estadísticamente representativa.",
      "choices": [
        {
          "id": "blind",
          "label": "Ejecutar prueba de humedad ciega y dejar trazabilidad de defectos y selección de muestra",
          "next": "intervention",
          "delta": {
            "capacity": -9,
            "budget": -11,
            "evidence": 16,
            "risk": -4
          }
        },
        {
          "id": "field",
          "label": "Priorizar contraste en instalaciones reales con consentimiento del cliente y criterios de seguridad",
          "next": "intervention",
          "delta": {
            "budget": -9,
            "capacity": -7,
            "evidence": 10,
            "trust": 5
          }
        }
      ]
    },
    {
      "id": "intervention",
      "title": "Debes decidir qué hacer mientras termina el diagnóstico: reponer todas las unidades, modificar capacitación o restringir por lotes con monitoreo.",
      "choices": [
        {
          "id": "replace",
          "label": "Reemplazar preventivamente unidades del lote sospechoso con comunicación que aclare que la causa sigue incierta",
          "next": "challenge",
          "delta": {
            "budget": -22,
            "trust": 7,
            "risk": -5
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "budget": -8,
                "evidence": 3
              }
            }
          ]
        },
        {
          "id": "train",
          "label": "Reforzar instalación y documentación primero, midiendo si cambia la tasa de reclamación",
          "next": "challenge",
          "delta": {
            "budget": -9,
            "capacity": -11,
            "trust": 2,
            "risk": 3
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 8,
                "capacity": -3
              }
            }
          ]
        },
        {
          "id": "target",
          "label": "Aplicar inspección dirigida por clima y lote con umbrales públicos de seguimiento",
          "next": "challenge",
          "delta": {
            "budget": -13,
            "capacity": -8,
            "evidence": 8,
            "risk": -2
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 11,
                "trust": 3
              }
            }
          ]
        }
      ]
    },
    {
      "id": "challenge",
      "title": "Una falla aparece en un equipo de otra región y una devolución previa se reclasifica como solicitud de soporte. El patrón inicial cambia; la investigación no puede cerrarse solo por tendencia.",
      "choices": [
        {
          "id": "revise",
          "label": "Actualizar la probabilidad cualitativa de cada hipótesis y adaptar la intervención sin ocultar el cambio",
          "next": "review",
          "delta": {
            "capacity": -7,
            "evidence": 12,
            "trust": 4,
            "risk": -4
          }
        },
        {
          "id": "hold",
          "label": "Mantener el plan acordado durante una ventana corta y anotar una regla explícita de suspensión",
          "next": "review",
          "delta": {
            "capacity": 3,
            "trust": -2,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "Comité pide explicar qué hipótesis resistió refutaciones, qué alternativas quedan y qué decisión reversible tomarás antes del siguiente lote.",
      "choices": [
        {
          "id": "portfolio",
          "label": "Presentar matriz de hipótesis, datos que la contradicen y plan de validación de segunda región",
          "next": "evidence-end",
          "delta": {
            "capacity": -5,
            "evidence": 12,
            "trust": 5
          }
        },
        {
          "id": "decision",
          "label": "Recomendar una acción acotada con criterios de suspensión y advertir incertidumbre residual",
          "next": "tradeoff-end",
          "delta": {
            "budget": 3,
            "trust": 2,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "evidence-end",
      "title": "Cierre con hipótesis rivales trazables: ninguna responsabilidad queda demostrada; el informe solicita contraste independiente y revisión humana.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "tradeoff-end",
      "title": "Cierre con decisión provisional reversible: se preserva continuidad comercial pero quedan límites de evidencia y costes que deben examinarse.",
      "terminal": true,
      "choices": []
    }
  ]
};
