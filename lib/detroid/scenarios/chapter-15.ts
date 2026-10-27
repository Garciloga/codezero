import type {Scenario} from '../engine.ts';
import type {ChapterEditorial} from './types.ts';

export const CHAPTER_15: Scenario = {
  "id": "detroid-ch15-communicate-agreements",
  "version": 1,
  "start": "handoff",
  "initial": {
    "trust": 50,
    "capacity": 63,
    "budget": 110,
    "risk": 26,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "handoff",
      "title": "Río Claro Salud (red ficticia de clínicas) acordó un piloto de agenda digital en tres centros. Dirección lo llama lanzamiento; clínica, Tecnología y Soporte entendieron fechas, responsables y acceso de manera distinta. Los pacientes no deberían recibir promesas no validadas.",
      "choices": [
        {
          "id": "reconstruct",
          "label": "Reconstruir acuerdos por fuente, responsable y fecha, marcando lo confirmado frente a lo inferido",
          "next": "records",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "listen",
          "label": "Reunir a representantes de los centros para escuchar sus expectativas sin equiparar consenso verbal con aprobación",
          "next": "stakeholders",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "evidence": 8
          }
        },
        {
          "id": "broadcast",
          "label": "Enviar una comunicación de lanzamiento a todas las clínicas usando el resumen de Dirección, sin revisar excepciones",
          "next": "premature",
          "delta": {
            "capacity": 5,
            "trust": 6,
            "risk": 12
          },
          "later": [
            {
              "at": "incident",
              "delta": {
                "trust": -14,
                "capacity": -12,
                "risk": 11
              }
            }
          ]
        }
      ]
    },
    {
      "id": "records",
      "title": "Las notas muestran piloto interno, no apertura a pacientes. Un centro pidió recordatorios por SMS pero Privacidad no validó el canal; soporte aún no aceptó su guardia de incidencias.",
      "choices": [
        {
          "id": "decision-log",
          "label": "Crear registro de decisiones: decidido, propuesto, rechazado, pendientes y dueño de aprobación",
          "next": "alignment",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "scope-note",
          "label": "Redactar una propuesta de alcance mínimo por clínica, con responsable y estado de permiso",
          "next": "privacy",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -4
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Recepción cree que podrá cambiar turnos, Tecnología espera pruebas técnicas y una coordinadora promete SMS a pacientes. Nadie sabe a quién llamar si la sincronización falla.",
      "choices": [
        {
          "id": "workshop",
          "label": "Facilitar una sesión con objeciones por área y acuerdos comprobables antes de cerrar un acta",
          "next": "alignment",
          "delta": {
            "capacity": -9,
            "trust": 7,
            "evidence": 12
          }
        },
        {
          "id": "owners",
          "label": "Pedir responsable operativo y de seguridad para cada canal de comunicación y cada decisión pendiente",
          "next": "privacy",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "Se anuncia el piloto como activo y dos clínicas envían invitaciones. El enlace aún apunta a sandbox; Soporte ve solicitudes de pacientes que nunca debieron recibir la convocatoria.",
      "choices": [
        {
          "id": "correct",
          "label": "Emitir rectificación clara, detener invitaciones y separar piloto interno de disponibilidad a pacientes",
          "next": "privacy",
          "delta": {
            "trust": -7,
            "evidence": 10,
            "risk": -8
          }
        },
        {
          "id": "contain",
          "label": "Retirar temporalmente el enlace, documentar afectados y comunicar una fecha condicionada",
          "next": "operations",
          "delta": {
            "capacity": -8,
            "trust": -4,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "alignment",
      "title": "Los equipos reconocen diferencias: Dirección habló de meta, TI de criterio técnico y Recepción de instrucción operativa. El protocolo necesita distinguir tres niveles de compromiso.",
      "choices": [
        {
          "id": "matrix",
          "label": "Construir matriz de mensajes por audiencia: objetivo, alcance, límite, propietario y acción requerida",
          "next": "privacy",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -6
          }
        },
        {
          "id": "minutes",
          "label": "Proponer acta de acuerdos por área, con versiones y plazo para confirmar o objetar",
          "next": "operations",
          "delta": {
            "capacity": -6,
            "evidence": 11,
            "trust": 3,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "privacy",
      "title": "Privacidad bloquea mensajes SMS a pacientes sin base válida y Tecnología prohíbe enlaces de sandbox externos. La instrucción sobre pruebas debe indicar explícitamente esas restricciones.",
      "choices": [
        {
          "id": "approved",
          "label": "Separar comunicaciones internas de mensajes públicos, con aprobación de privacidad por canal y destinatario",
          "next": "operations",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -9
          }
        },
        {
          "id": "internal-only",
          "label": "Restringir todo anuncio al personal participante y reconocer que SMS y acceso externo son tareas no aprobadas",
          "next": "escalation",
          "delta": {
            "capacity": -4,
            "trust": -3,
            "evidence": 9,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "operations",
      "title": "Soporte no aceptó horarios extendidos, el equipo nocturno tiene turnos limitados y Recepción requiere instrucciones breves para no confundir la agenda vigente con el piloto.",
      "choices": [
        {
          "id": "playbook",
          "label": "Preparar instrucciones por rol, responsable de incidentes, número de versión y criterios de vuelta al sistema anterior",
          "next": "escalation",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "short-note",
          "label": "Enviar solo resumen de dos pasos y contacto para consultas, conservando el plan extenso como pendiente",
          "next": "reviewers",
          "delta": {
            "capacity": 3,
            "trust": 2,
            "evidence": 6,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "escalation",
      "title": "Un responsable de clínica discrepa sobre quién detiene el piloto. Dirección pide rapidez y Soporte exige facultad para desactivar un flujo defectuoso.",
      "choices": [
        {
          "id": "raci",
          "label": "Definir explícitamente quién informa, quién aprueba, quién ejecuta y quién puede pausar el piloto",
          "next": "reviewers",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 6,
            "risk": -7
          }
        },
        {
          "id": "sponsor",
          "label": "Elevar desacuerdo al patrocinador con opciones verificables y mantener bloqueo hasta nueva decisión",
          "next": "versioning",
          "delta": {
            "capacity": -4,
            "evidence": 8,
            "trust": -2,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "reviewers",
      "title": "El borrador debe pasar por revisión clínica, técnica y de privacidad. Algunos comentarios quieren simplificar el texto eliminando excepciones que afectan seguridad.",
      "choices": [
        {
          "id": "trace",
          "label": "Incluir anexos de riesgos y excepciones, con resumen legible, control de cambios y firmas",
          "next": "versioning",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -8
          }
        },
        {
          "id": "layer",
          "label": "Usar versión breve para recepción y otra detallada para TI, vinculadas a la misma versión aprobada",
          "next": "distribution",
          "delta": {
            "capacity": -5,
            "evidence": 10,
            "trust": 4,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "versioning",
      "title": "Se acuerda una nueva fecha de capacitación, pero una clínica sigue leyendo el acta antigua. Si no existe una única fuente vigente, aparecen compromisos contradictorios.",
      "choices": [
        {
          "id": "source",
          "label": "Publicar fuente única de acuerdos con historial, responsables de lectura y aviso del cambio",
          "next": "distribution",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "acknowledge",
          "label": "Enviar anexo correctivo y solicitar acuses por clínica, manteniendo el documento anterior etiquetado como obsoleto",
          "next": "distribution",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "distribution",
      "title": "Debes decidir cómo comunicar: mensajes segmentados por rol con acuse, boletín general con excepciones explícitas o capacitación sin anuncios externos.",
      "choices": [
        {
          "id": "segmented",
          "label": "Difundir comunicación por audiencia, versión y acuse; más lenta, pero reduce ambigüedad",
          "next": "incident",
          "delta": {
            "capacity": -12,
            "evidence": 14,
            "trust": 6,
            "risk": -7
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "evidence": 11,
                "trust": 5
              }
            }
          ]
        },
        {
          "id": "general",
          "label": "Enviar resumen general con anexos y responsables para preguntas, exigiendo verificación individual",
          "next": "incident",
          "delta": {
            "capacity": -6,
            "evidence": 7,
            "trust": 2,
            "risk": 4
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "trust": -5,
                "evidence": 7
              }
            }
          ]
        },
        {
          "id": "internal",
          "label": "Impartir capacitación interna bajo controles vigentes sin anunciar disponibilidad al público",
          "next": "incident",
          "delta": {
            "capacity": -8,
            "budget": -8,
            "evidence": 9,
            "risk": -5
          },
          "later": [
            {
              "at": "audit",
              "delta": {
                "capacity": -4,
                "evidence": 10
              }
            }
          ]
        }
      ]
    },
    {
      "id": "incident",
      "title": "En la simulación, una clínica vuelve a usar la versión vieja y otra recibe una consulta de paciente; el acuse de lectura no prueba que cada equipo haya cambiado su práctica.",
      "choices": [
        {
          "id": "verify",
          "label": "Confirmar comprensión mediante una situación de prueba y corregir instrucciones desactualizadas con evidencia",
          "next": "feedback",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "freeze",
          "label": "Pausar anuncios, mantener atención con el sistema actual y pedir nueva validación a cada responsable",
          "next": "feedback",
          "delta": {
            "capacity": 3,
            "trust": -4,
            "evidence": 9,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "feedback",
      "title": "La jefa de recepción explica que el boletín no responde qué hacer si el sistema cae. Hay un canal definido, pero no una instrucción operativa para el equipo nuevo.",
      "choices": [
        {
          "id": "scenario",
          "label": "Añadir guía de incidente con pasos mínimos, rol de escalamiento y prueba de comprensión antes del siguiente piloto",
          "next": "audit",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "trust": 6,
            "risk": -7
          }
        },
        {
          "id": "appendix",
          "label": "Añadir anexo de contingencia con fechas de formación y reconocer que la comprensión aún no está comprobada",
          "next": "audit",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "audit",
      "title": "El comité revisa versiones, firmas, mensajes enviados, acuses y contradicciones resueltas. No hay evidencia para afirmar que todos los participantes comprendieron o ejecutaron las indicaciones.",
      "choices": [
        {
          "id": "traceable",
          "label": "Entregar matriz de acuerdos, distribución por audiencia, acuses, excepciones, revisión humana y pendientes",
          "next": "verified-comms-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "bounded",
          "label": "Cerrar con comunicación interna acotada y registrar qué aprobaciones y pruebas de comprensión siguen faltando",
          "next": "conditional-end",
          "delta": {
            "capacity": 4,
            "trust": -3,
            "evidence": 8,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "verified-comms-end",
      "title": "Cierre de comunicación trazable: el dossier permite revisión humana, pero no garantiza comprensión ni activa SMS o acceso externo.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "conditional-end",
      "title": "Cierre condicionado: los acuerdos siguen versionados y los mensajes públicos permanecen sujetos a permisos y validación clínica.",
      "terminal": true,
      "choices": []
    }
  ]
};

/** Dossier editor-only; no enviar a cliente, API ni participante. */
export const CHAPTER_15_EDITORIAL: ChapterEditorial = {
  "chapterNumber": 15,
  "stageId": "coordinate",
  "title": "Comunicar acuerdos",
  "locale": "es",
  "missingLocales": [
    "en",
    "pt",
    "fr"
  ],
  "role": {
    "positionKey": "project_manager",
    "title": "Coordinador de comunicación y cambio operativo",
    "competencyKeys": [
      "communication",
      "documentation",
      "collaboration",
      "planning",
      "negotiation"
    ]
  },
  "company": {
    "name": "Río Claro Salud",
    "sector": "Red de clínicas ficticia",
    "fictional": true,
    "operatingConstraints": [
      "Tres clínicas con procesos diferentes",
      "Piloto interno sin salida pública aprobada",
      "Mensajes a pacientes requieren revisión de privacidad",
      "Actas en distintas versiones y guardias de soporte incompletas"
    ]
  },
  "context": "Un piloto clínico autorizado solo para personal ha sido interpretado de formas distintas por áreas y algunas comunicaciones externas se adelantaron.",
  "problem": "Comunicar acuerdos comprobables, versionados y accionables por audiencia sin confundir acuse, comprensión, permiso y disponibilidad.",
  "actors": [
    {
      "name": "Elena, patrocinadora",
      "objective": "Unificar la implementación entre clínicas",
      "constraint": "Difundió una meta sin aclarar fase"
    },
    {
      "name": "Nicolás, TI",
      "objective": "Mantener sandbox y sistemas segregados",
      "constraint": "Enlaces externos bloqueados"
    },
    {
      "name": "Marta, coordinadora clínica",
      "objective": "Evitar interrupciones de agenda",
      "constraint": "Personal de recepción en turnos"
    },
    {
      "name": "Santiago, soporte",
      "objective": "Definir escalamiento y ventana de atención",
      "constraint": "No aceptó guardia extendida"
    },
    {
      "name": "Patricia, privacidad",
      "objective": "Controlar mensajes a pacientes",
      "constraint": "SMS y datos requieren aprobación"
    }
  ],
  "information": {
    "knownAtStart": [
      "Piloto en tres clínicas",
      "Resumen contradictorio de Dirección",
      "Canal de SMS solicitado"
    ],
    "uncertainAtStart": [
      "Qué compromisos fueron formalmente aceptados",
      "Quién pausa el piloto",
      "Quién leyó o entendió nuevas instrucciones",
      "Si el soporte puede cubrir fallos nocturnos"
    ]
  },
  "decisionNotes": [
    {
      "nodeId": "handoff",
      "primary": true,
      "competingInterests": "Dirección, TI y clínicas entienden distintas fechas",
      "tradeoffs": "Auditar, escuchar o difundir",
      "delayedRisk": "Difusión prematura llega a pacientes"
    },
    {
      "nodeId": "records",
      "primary": true,
      "competingInterests": "Acta existente vs expectativas derivadas",
      "tradeoffs": "Registro de decisiones o alcance mínimo",
      "delayedRisk": "Acuerdo verbal no autoriza tratamiento"
    },
    {
      "nodeId": "stakeholders",
      "primary": false,
      "competingInterests": "Necesidad clínica frente a soporte y privacidad",
      "tradeoffs": "Taller o definición de propietarios",
      "delayedRisk": "No confundir expectativa con compromiso"
    },
    {
      "nodeId": "premature",
      "primary": true,
      "competingInterests": "Confianza pública frente a privacidad",
      "tradeoffs": "Rectificación o contención",
      "delayedRisk": "Costo reputacional diferido"
    },
    {
      "nodeId": "alignment",
      "primary": true,
      "competingInterests": "Meta, validación técnica e instrucción operativa",
      "tradeoffs": "Matriz de mensajes o acta",
      "delayedRisk": "Distintos niveles de autoridad"
    },
    {
      "nodeId": "privacy",
      "primary": true,
      "competingInterests": "Comunicaciones por canal y destinatario",
      "tradeoffs": "Aprobación por canal o solo personal",
      "delayedRisk": "No SMS externos sin base válida"
    },
    {
      "nodeId": "operations",
      "primary": false,
      "competingInterests": "Información suficiente vs brevedad para turnos",
      "tradeoffs": "Playbook o nota resumida",
      "delayedRisk": "Mala contingencia afecta continuidad"
    },
    {
      "nodeId": "escalation",
      "primary": true,
      "competingInterests": "Poder de detención y responsabilidades",
      "tradeoffs": "RACI o escalación condicionada",
      "delayedRisk": "Silencio no equivale a consentimiento"
    },
    {
      "nodeId": "reviewers",
      "primary": true,
      "competingInterests": "Resumen legible vs excepciones críticas",
      "tradeoffs": "Revisión trazable o versiones por rol",
      "delayedRisk": "No ocultar limitaciones"
    },
    {
      "nodeId": "versioning",
      "primary": true,
      "competingInterests": "Fuente vigente frente a actas dispersas",
      "tradeoffs": "Fuente única o anexo",
      "delayedRisk": "Duplicación de instrucciones"
    },
    {
      "nodeId": "distribution",
      "primary": true,
      "competingInterests": "Cobertura por audiencia y recursos disponibles",
      "tradeoffs": "Segmentado, general o interno",
      "delayedRisk": "Acuse no garantiza comprensión"
    },
    {
      "nodeId": "incident",
      "primary": true,
      "competingInterests": "Prácticas reales frente a mensajes entregados",
      "tradeoffs": "Verificación o bloqueo",
      "delayedRisk": "Uso de versión antigua"
    },
    {
      "nodeId": "feedback",
      "primary": true,
      "competingInterests": "Instrucciones incompletas para incidentes",
      "tradeoffs": "Guía de caso o anexo condicionado",
      "delayedRisk": "Comprensión sin evidencia"
    },
    {
      "nodeId": "audit",
      "primary": true,
      "competingInterests": "Entrega de mensajes frente a entendimiento",
      "tradeoffs": "Trazabilidad o alcance limitado",
      "delayedRisk": "No afirmar efectividad certificada"
    }
  ],
  "terminalNotes": [
    {
      "nodeId": "verified-comms-end",
      "outcome": "Bitácora versionada y comunicación por audiencias sujeta a verificación",
      "review": "Revisar firmas reales, comprensión, privacidad y canal de soporte"
    },
    {
      "nodeId": "conditional-end",
      "outcome": "Comunicación acotada sin anuncios externos activados",
      "review": "Verificar contenidos, responsables y aprobación de pacientes"
    }
  ],
  "humanReview": {
    "artifact": "Matriz de acuerdos y audiencia; acta versionada, acuses, excepciones, escalamiento y revisión de comprensión",
    "questions": [
      "¿Qué diferencia hay entre meta, compromiso y autorización?",
      "¿Por qué un acuse no asegura comprensión?",
      "¿Qué daño causó una comunicación externa antes de la aprobación?",
      "¿Cómo reconcilias versiones contradictorias sin ocultar el historial?"
    ],
    "limitations": "Simulación educativa, no activa mensajes, cita clínica, permisos, atención médica ni acreditaciones laborales."
  }
};
