import type {Scenario} from '../engine.ts';

export const CHAPTER_02: Scenario = {
  "id": "detroid-ch02-discovery",
  "version": 1,
  "start": "handoff",
  "initial": {
    "trust": 45,
    "capacity": 55,
    "budget": 80,
    "risk": 30,
    "evidence": 15
  },
  "nodes": [
    {
      "id": "handoff",
      "title": "Aster Fabricación (empresa ficticia) inicia una renovación en 30 días. Ventas promete acelerar adopción, Operaciones reporta retrasos y el patrocinador no ha explicado qué significa éxito.",
      "choices": [
        {
          "id": "interview",
          "label": "Hablar con la responsable operativa antes de ofrecer solución; la agenda se retrasa dos días",
          "next": "operations",
          "delta": {
            "capacity": -6,
            "trust": 3,
            "evidence": 5
          }
        },
        {
          "id": "records",
          "label": "Contrastar uso y tickets primero; obtendrás datos pero no aún la explicación humana",
          "next": "records",
          "delta": {
            "capacity": -5,
            "evidence": 12
          }
        },
        {
          "id": "announce",
          "label": "Anunciar un plan de despliegue con fecha tentativa sin entrevistar a usuarios",
          "next": "early-pledge",
          "delta": {
            "trust": 7,
            "risk": 9
          },
          "later": [
            {
              "at": "incident",
              "delta": {
                "trust": -13,
                "capacity": -8
              }
            }
          ]
        }
      ]
    },
    {
      "id": "operations",
      "title": "La responsable de planta dice que sus supervisores trabajan sin acceso móvil, pero Finanzas cree que el problema es capacitación. Solo tienes una entrevista.",
      "choices": [
        {
          "id": "shadow",
          "label": "Observar un turno y verificar los accesos; consume tiempo que Ventas esperaba dedicar a la renovación",
          "next": "records",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 4
          }
        },
        {
          "id": "finance-first",
          "label": "Preguntar a Finanzas por impacto económico antes de ampliar el diagnóstico; podrías perder detalles de planta",
          "next": "sponsorship",
          "delta": {
            "evidence": 5,
            "budget": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "records",
      "title": "Las métricas agregadas muestran 42% de sesiones menos, pero mezclan cuentas de prueba y producción. Dos tickets apuntan a permisos, otros a procesos antiguos.",
      "choices": [
        {
          "id": "segment",
          "label": "Separar cohortes, licencias y horarios y entrevistar una muestra; esfuerzo analítico adicional",
          "next": "sponsorship",
          "delta": {
            "capacity": -7,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "trend",
          "label": "Usar la tendencia agregada como hipótesis provisional y avanzar con una prueba controlada",
          "next": "proposal",
          "delta": {
            "capacity": -2,
            "evidence": 4,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "early-pledge",
      "title": "Ventas repite tu fecha ante Dirección. Soporte confirma que todavía no conoce los permisos reales de planta. Puedes renegociar ahora o proteger la promesa.",
      "choices": [
        {
          "id": "qualify",
          "label": "Corregir la comunicación y acotar la fecha a una validación, aun si se deteriora la imagen inicial",
          "next": "sponsorship",
          "delta": {
            "trust": -4,
            "risk": -6,
            "evidence": 4
          }
        },
        {
          "id": "defend",
          "label": "Mantener la fecha y pedir a Soporte que absorba el trabajo sin confirmación de capacidad",
          "next": "proposal",
          "delta": {
            "capacity": -12,
            "trust": 4,
            "risk": 11
          }
        }
      ]
    },
    {
      "id": "sponsorship",
      "title": "El patrocinador valora continuidad y ahorro. La jefa de planta prioriza turnos sin interrupciones; ambos asistirán a una reunión de 25 minutos.",
      "choices": [
        {
          "id": "joint",
          "label": "Alinear a ambos en un resultado observable y definir quién valida la evidencia; la negociación será más lenta",
          "next": "proposal",
          "delta": {
            "trust": 6,
            "capacity": -5,
            "evidence": 8,
            "risk": -4
          }
        },
        {
          "id": "sponsor",
          "label": "Dar prioridad al objetivo financiero y dejar la revisión de turnos para después",
          "next": "proposal",
          "delta": {
            "budget": 4,
            "trust": -3,
            "risk": 6
          }
        }
      ]
    },
    {
      "id": "proposal",
      "title": "Debes elegir entre una prueba en dos turnos y una implantación amplia. La renovación necesita una decisión, no una certeza inexistente.",
      "choices": [
        {
          "id": "pilot",
          "label": "Negociar piloto acotado con criterios de adopción y una revisión en siete días",
          "next": "incident",
          "delta": {
            "budget": -9,
            "capacity": -7,
            "risk": -4
          },
          "later": [
            {
              "at": "verification",
              "delta": {
                "evidence": 9,
                "trust": 4
              }
            }
          ]
        },
        {
          "id": "broad",
          "label": "Desplegar de inmediato en toda la planta para maximizar cobertura; menos margen para corregir fallas",
          "next": "incident",
          "delta": {
            "budget": -14,
            "capacity": -11,
            "trust": 10,
            "risk": 10
          },
          "later": [
            {
              "at": "incident",
              "delta": {
                "risk": 6,
                "trust": -5
              }
            }
          ]
        },
        {
          "id": "hold",
          "label": "Posponer el cambio y documentar requisitos; conserva presupuesto pero arriesga la ventana de renovación",
          "next": "incident",
          "delta": {
            "capacity": 3,
            "budget": 2,
            "trust": -5,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "incident",
      "title": "En el segundo turno aparece un bloqueo de acceso; el cliente exige explicación antes de continuar. La información reunida cambia cuánto puedes afirmar.",
      "choices": [
        {
          "id": "contain",
          "label": "Detener el tramo afectado, explicar límites del diagnóstico y acordar recuperación con Soporte",
          "next": "verification",
          "delta": {
            "trust": 3,
            "capacity": -7,
            "risk": -8
          }
        },
        {
          "id": "continue",
          "label": "Continuar donde sí funciona, registrar el bloqueo y aceptar exposición operativa temporal",
          "next": "verification",
          "delta": {
            "budget": 3,
            "trust": -4,
            "risk": 7
          }
        }
      ]
    },
    {
      "id": "verification",
      "title": "Se aproxima la renovación. Debes elegir qué evidencia entregar y cómo reconocer las incertidumbres que no lograste resolver.",
      "choices": [
        {
          "id": "measured",
          "label": "Entregar comparación por turnos, excepciones y propuesta condicionada a revisión humana",
          "next": "reviewed-close",
          "delta": {
            "evidence": 9,
            "capacity": -3,
            "trust": 5
          }
        },
        {
          "id": "headline",
          "label": "Resumir solo adopción agregada y beneficios posibles, señalando que son estimaciones",
          "next": "conditional-close",
          "delta": {
            "budget": 4,
            "trust": -2,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "reviewed-close",
      "title": "Cierre provisional: existe una propuesta trazable con límites, costes y responsables. No demuestra todavía valor sostenido; redacta cómo validarías una renovación.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-close",
      "title": "Cierre provisional: persisten dudas sobre cohortes, accesos y compromisos. Define qué no afirmarías a Dirección y qué nueva comprobación harías.",
      "terminal": true,
      "choices": []
    }
  ]
};
