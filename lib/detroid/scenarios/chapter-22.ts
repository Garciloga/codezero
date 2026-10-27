import type {Scenario} from '../engine.ts';

export const CHAPTER_22: Scenario = {
  "id": "detroid-ch22-integrative-project",
  "version": 1,
  "start": "mandate",
  "initial": {
    "trust": 50,
    "capacity": 64,
    "budget": 148,
    "risk": 28,
    "evidence": 20
  },
  "nodes": [
    {
      "id": "mandate",
      "title": "Trama Circular (empresa B2B ficticia de logística inversa) quiere coordinar devoluciones y aprendizaje de personal para tres clientes empresariales. Dirección exige un piloto en seis semanas. Cada cliente posee contratos y datos separados, mientras calidad, operaciones y ventas discrepan sobre el indicador de éxito.",
      "choices": [
        {
          "id": "scope",
          "label": "Definir objetivos, límites de cada organización, intereses y alcance antes de prometer una entrega única",
          "next": "discovery",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "baseline",
          "label": "Auditar retornos, capacitación, costos y accesos autorizados para construir un diagnóstico sin cruzar clientes",
          "next": "measurement",
          "delta": {
            "capacity": -9,
            "evidence": 17,
            "risk": -8
          }
        },
        {
          "id": "big-promise",
          "label": "Prometer un lanzamiento conjunto a los tres clientes y reducción de devoluciones sin comprobar capacidad ni permisos",
          "next": "premature",
          "delta": {
            "trust": 7,
            "capacity": 4,
            "risk": 13
          },
          "later": [
            {
              "at": "shock",
              "delta": {
                "trust": -16,
                "risk": 13,
                "capacity": -12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "discovery",
      "title": "Un cliente busca reducir pérdidas, otro mejorar trazabilidad y el tercero disminuir tiempo de resolución. Sus responsables no coinciden sobre compartir datos; las devoluciones registradas no equivalen a mercancía recuperada.",
      "choices": [
        {
          "id": "actor-map",
          "label": "Entrevistar patrocinadores y operadores, contrastando qué resultado puede aceptar cada cliente",
          "next": "stakeholders",
          "delta": {
            "capacity": -9,
            "evidence": 13,
            "trust": 6,
            "risk": -6
          }
        },
        {
          "id": "requirements",
          "label": "Redactar hipótesis y criterios de servicio por cliente, limitando promesas al contrato vigente",
          "next": "privacy",
          "delta": {
            "capacity": -7,
            "evidence": 10,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "measurement",
      "title": "El tablero mezcla unidades, transacciones y solicitudes duplicadas. Algunos eventos corresponden a productos diferentes y faltan evidencias de entrenamiento de turnos nocturnos.",
      "choices": [
        {
          "id": "clean",
          "label": "Separar denominadores y reconstruir procedencia por organización con muestras sintéticas o autorizadas",
          "next": "stakeholders",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "limits",
          "label": "Identificar métricas provisionales y documentar sesgos antes de dar recomendaciones de inversión",
          "next": "diagnosis",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Comercial distribuye el mensaje de lanzamiento. Seguridad detecta que el prototipo muestra nombres de otra organización y Calidad advierte que no se conocen las causas de las pérdidas.",
      "choices": [
        {
          "id": "retract",
          "label": "Suspender el mensaje, bloquear el acceso a datos indebidos y pedir evaluación de permisos antes de nuevas promesas",
          "next": "privacy",
          "delta": {
            "trust": -7,
            "evidence": 9,
            "risk": -10
          }
        },
        {
          "id": "sandbox",
          "label": "Mantener únicamente demostración sintética, apartada de clientes reales, mientras se negocia el alcance",
          "next": "diagnosis",
          "delta": {
            "capacity": -7,
            "budget": -7,
            "evidence": 8,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Operaciones prefiere automatizar rutas; Calidad quiere retener devoluciones dudosas; Formación necesita evidencia de transferencia. Finanzas no puede financiar las tres prioridades sin elegir secuencia.",
      "choices": [
        {
          "id": "multi-criteria",
          "label": "Definir objetivos y umbrales de daño separados por cliente y área, en lugar de sumar todo en un único KPI",
          "next": "privacy",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "focus",
          "label": "Priorizar integridad de registros y un piloto viable antes de solicitar expansión presupuestaria",
          "next": "diagnosis",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "privacy",
      "title": "Un responsable quiere exportar datos cruzados para comparar trabajadores y cuentas. No tiene autorización del resto; los datos personales no son necesarios para probar el flujo de devoluciones.",
      "choices": [
        {
          "id": "tenant",
          "label": "Diseñar matriz de autorización por tenant, rol y operación; ensayar rechazos de acceso cruzado con datos sintéticos",
          "next": "diagnosis",
          "delta": {
            "capacity": -10,
            "evidence": 17,
            "risk": -10
          }
        },
        {
          "id": "minimum",
          "label": "Restringir la primera etapa a agregados independientes por organización y bloquear exportaciones individuales",
          "next": "dependencies",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": -3,
            "risk": -7
          }
        }
      ]
    },
    {
      "id": "diagnosis",
      "title": "Las devoluciones crecen en dos categorías, pero parte del cambio se explica por una política comercial reciente. Hay reintentos duplicados y cierres de formación sin observación de tareas nuevas.",
      "choices": [
        {
          "id": "rival",
          "label": "Comparar hipótesis de calidad, proceso, capacitación y captura de datos con indicios que podrían refutarlas",
          "next": "dependencies",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "critical",
          "label": "Identificar primero el riesgo de integridad y dejar la atribución del aprendizaje como asunto en revisión",
          "next": "resources",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "dependencies",
      "title": "Integración necesita acceso autorizado, datos limpios, una ventana de QA y un proveedor de mensajería. Formación no puede certificar aprendizaje sólo porque se reprodujeron materiales.",
      "choices": [
        {
          "id": "graph",
          "label": "Construir grafo de dependencias, responsables, gates de seguridad y plan de reversión por organización",
          "next": "resources",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "small",
          "label": "Mantener un circuito aislado de un solo cliente autorizado hasta revisar el resto de las dependencias",
          "next": "options",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "resources",
      "title": "Las seis semanas incluyen ausencias y una sola persona capaz de revisar eventos duplicados. Un proveedor ofrece un servicio adicional que requiere revisión de privacidad y costo recurrente.",
      "choices": [
        {
          "id": "capacity-map",
          "label": "Calcular capacidad efectiva por especialidad, reserva y dependencia de proveedor antes de calendarizar hitos",
          "next": "options",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "budget": -5,
            "risk": -7
          }
        },
        {
          "id": "budget-window",
          "label": "Reservar presupuesto para auditoría y pruebas de un piloto limitado, documentando qué se retrasa",
          "next": "negotiation",
          "delta": {
            "budget": -12,
            "capacity": -5,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "options",
      "title": "Se discuten tres planes: automatización mínima por cliente, mejora manual trazable primero o piloto de formación con medición independiente. Todos tienen beneficios y riesgos diferentes.",
      "choices": [
        {
          "id": "compare",
          "label": "Preparar matriz de costo, reversibilidad, calidad, acceso y capacidad sin fingir que existe una solución universal",
          "next": "negotiation",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "single",
          "label": "Escoger el proceso mínimo verificable con opción de ampliar por etapas y riesgo residual explícito",
          "next": "plan",
          "delta": {
            "capacity": -5,
            "evidence": 9,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "Los patrocinadores piden resultados en la misma fecha, pero las autorizaciones difieren. Es obligatorio separar lo comprometido, lo propuesto y lo no autorizado para cada cliente.",
      "choices": [
        {
          "id": "phased",
          "label": "Negociar hitos separados y concesiones documentadas sin permitir intercambio de datos o publicación anticipada",
          "next": "plan",
          "delta": {
            "capacity": -9,
            "trust": 7,
            "evidence": 12,
            "risk": -7
          }
        },
        {
          "id": "conditional",
          "label": "Entregar carta de opciones por cliente y pedir acuerdos posteriores antes de habilitar funciones",
          "next": "architecture",
          "delta": {
            "capacity": -5,
            "trust": 2,
            "evidence": 8,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "plan",
      "title": "La preparación debe incluir escenario de regresión, consentimiento operacional, formación y costos del soporte. Una prueba de concepto no habilita escrituras reales en inventarios de clientes.",
      "choices": [
        {
          "id": "gates",
          "label": "Preparar aceptación por etapa, accesos negativos, idempotencia, auditoría, retroceso y responsables de riesgo",
          "next": "architecture",
          "delta": {
            "capacity": -10,
            "evidence": 17,
            "risk": -9
          }
        },
        {
          "id": "pilot",
          "label": "Restringir el ensayo inicial a flujo sintético con objetivos y limitaciones documentados",
          "next": "execution",
          "delta": {
            "capacity": -6,
            "budget": -8,
            "evidence": 11,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "architecture",
      "title": "El flujo de devoluciones usa eventos con reintentos y relaciones empresa-persona. Un fallo puede asignar un movimiento a otro tenant si se confunde identificador local con global.",
      "choices": [
        {
          "id": "isolate",
          "label": "Plantear pruebas de aislamiento, claves idempotentes y cuarentena de registros ambiguos sin usar producción",
          "next": "execution",
          "delta": {
            "capacity": -11,
            "evidence": 17,
            "risk": -10
          }
        },
        {
          "id": "read-only",
          "label": "Entregar diseño de tablero separado en lectura y bloquear reconciliación automática hasta validar identificadores",
          "next": "execution",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "execution",
      "title": "Para el ejercicio elige cómo demostrar valor: flujo de devoluciones con pruebas sintéticas, programa de capacitación con evaluación humana, o tablero segregado con auditoría de decisiones. No se despliega ninguno.",
      "choices": [
        {
          "id": "workflow",
          "label": "Ensayar devoluciones con lote ambiguo retenido, causas comprobables y rollback planificado",
          "next": "shock",
          "delta": {
            "capacity": -12,
            "budget": -15,
            "evidence": 14,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 12,
                "trust": 5
              }
            }
          ]
        },
        {
          "id": "academy",
          "label": "Ensayar una intervención formativa con casos nuevos, revisión humana y medición sin certificado automático",
          "next": "shock",
          "delta": {
            "capacity": -11,
            "budget": -10,
            "evidence": 12,
            "trust": 5,
            "risk": -5
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": 6,
                "evidence": 11
              }
            }
          ]
        },
        {
          "id": "dashboard",
          "label": "Ensayar reportes agregados aislados por tenant, sin divulgar perfil personal ni futuros criterios editoriales",
          "next": "shock",
          "delta": {
            "capacity": -13,
            "budget": -9,
            "evidence": 16,
            "risk": -8
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "budget": -5,
                "evidence": 14
              }
            }
          ]
        }
      ]
    },
    {
      "id": "shock",
      "title": "En la simulación falla la sincronización de un proveedor y un cliente cambia su política de devoluciones. Un lote tiene identificador ambiguo y el tablero global aparenta mejores resultados debido al cambio de denominador.",
      "choices": [
        {
          "id": "contain",
          "label": "Mantener cuarentena, bloquear cualquier acceso o escritura no autorizada y reconstruir la medición por cliente",
          "next": "review",
          "delta": {
            "capacity": -10,
            "evidence": 16,
            "trust": 4,
            "risk": -9
          }
        },
        {
          "id": "limited",
          "label": "Conservar demostración aislada con casos y riesgos registrados, sin atribuir beneficios no verificados",
          "next": "review",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": -3,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "Un comité simulado exige demostrar decisiones de comprensión, diagnóstico, priorización, ejecución, coordinación y consecuencias. También solicita evidencia sobre qué se hizo con asistencia y qué no se observó.",
      "choices": [
        {
          "id": "integrate",
          "label": "Preparar matriz de decisiones y evidencias por etapa, alternativas rechazadas, costes, QA pendiente y revisión humana",
          "next": "audit",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 6,
            "risk": -7
          }
        },
        {
          "id": "bounded",
          "label": "Documentar hipótesis por cliente y controles no probados, solicitando otro caso para distinguir familiaridad de competencia",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": 2,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El dossier integrador es evaluable por una persona autorizada, pero la simulación no accede a datos reales ni demuestra un despliegue seguro. Los entregables no confieren credenciales automáticas.",
      "choices": [
        {
          "id": "human-gate",
          "label": "Cerrar con portafolio de decisiones, trazabilidad, riesgos y propuesta de verificación externa sin presumir aprobación",
          "next": "integrated-end",
          "delta": {
            "capacity": -7,
            "evidence": 16,
            "trust": 6
          }
        },
        {
          "id": "followup",
          "label": "Cerrar con prototipo restringido, preguntas pendientes y plan de otro contexto para observar transferencia",
          "next": "restricted-end",
          "delta": {
            "capacity": 4,
            "evidence": 9,
            "trust": -3,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "integrated-end",
      "title": "Cierre integrador revisable: los artefactos muestran razonamiento sobre varias etapas, sin certificación, autorización de producción ni decisiones de empleo.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "restricted-end",
      "title": "Cierre integrador condicionado: el prototipo no está publicado y quedan abiertas las pruebas de seguridad, resultados y transferencia.",
      "terminal": true,
      "choices": []
    }
  ]
};
