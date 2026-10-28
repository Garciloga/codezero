import type {Scenario} from '../engine.ts';

export const CHAPTER_13: Scenario = {
  "id": "detroid-ch13-dependencies",
  "version": 1,
  "start": "dependency-map",
  "initial": {
    "trust": 50,
    "capacity": 59,
    "budget": 122,
    "risk": 27,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "dependency-map",
      "title": "Senda Industrial (empresa manufacturera ficticia) prepara una nueva línea conectada. Ingeniería necesita calibración, Sistemas controla accesos, Compras depende de un proveedor y Operaciones exige iniciar en tres semanas. Ninguna área puede cumplir por separado.",
      "choices": [
        {
          "id": "graph",
          "label": "Construir mapa de dependencias con entregables verificables, responsables y fechas de disponibilidad",
          "next": "map",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -6
          }
        },
        {
          "id": "sponsors",
          "label": "Entrevistar a responsables para identificar restricciones, incentivos y aprobaciones reales",
          "next": "stakeholders",
          "delta": {
            "capacity": -7,
            "trust": 6,
            "evidence": 8
          }
        },
        {
          "id": "promise",
          "label": "Confirmar el inicio de línea basándose en fechas anunciadas, sin verificar interfaces ni ventanas de seguridad",
          "next": "premature",
          "delta": {
            "trust": 6,
            "capacity": 4,
            "risk": 11
          },
          "later": [
            {
              "at": "disruption",
              "delta": {
                "capacity": -13,
                "trust": -13,
                "risk": 10
              }
            }
          ]
        }
      ]
    },
    {
      "id": "map",
      "title": "El proveedor entrega equipos el día 10, pero la validación de Seguridad requiere firmware firmado y Operaciones debe reservar una ventana de parada. El calendario nominal oculta las dependencias encadenadas.",
      "choices": [
        {
          "id": "critical",
          "label": "Identificar ruta crítica, holguras y entregables que no pueden empezar hasta recibir aprobaciones",
          "next": "interfaces",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "scenario",
          "label": "Comparar ruta con equipo de reserva y ruta con espera de proveedor, declarando supuestos de transporte",
          "next": "supplier",
          "delta": {
            "capacity": -7,
            "budget": -4,
            "evidence": 10,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "stakeholders",
      "title": "Producción desea reducir paros; Seguridad no puede validar antes de conocer versión de firmware; Compras quiere aceptar el envío por fecha contractual. Los líderes evalúan éxito con indicadores diferentes.",
      "choices": [
        {
          "id": "raci",
          "label": "Acordar un RACI de responsabilidad y aprobación que evite confundir quien ejecuta con quien autoriza",
          "next": "interfaces",
          "delta": {
            "capacity": -8,
            "evidence": 13,
            "trust": 6,
            "risk": -5
          }
        },
        {
          "id": "escalation",
          "label": "Solicitar al patrocinador un mecanismo de resolución de bloqueos con actas y límites de riesgo",
          "next": "approvals",
          "delta": {
            "capacity": -5,
            "trust": 4,
            "evidence": 8,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "premature",
      "title": "El proveedor responde que su firmware todavía está en revisión y Ventas comunica la fecha internamente. Seguridad no autoriza conectar los equipos a la red de producción.",
      "choices": [
        {
          "id": "revise",
          "label": "Corregir calendario y comunicar dependencias críticas que invalidan el compromiso temprano",
          "next": "supplier",
          "delta": {
            "capacity": -5,
            "trust": -6,
            "evidence": 9,
            "risk": -5
          }
        },
        {
          "id": "sandbox",
          "label": "Mantener solo pruebas aisladas fuera de la red de producción mientras se aclaran aprobaciones",
          "next": "approvals",
          "delta": {
            "capacity": -7,
            "budget": -6,
            "evidence": 7,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "interfaces",
      "title": "El adaptador de sensores usa una revisión de protocolo distinta de la especificada. El equipo de datos también necesita verificar identificadores antes de aceptar registros.",
      "choices": [
        {
          "id": "contract",
          "label": "Definir contrato de interfaz, prueba de compatibilidad y criterios de rechazo de datos corruptos",
          "next": "supplier",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -7
          }
        },
        {
          "id": "adapter",
          "label": "Probar adaptador temporal con datos sintéticos, registrando su costo de mantenimiento y límites",
          "next": "capacity",
          "delta": {
            "capacity": -6,
            "budget": -8,
            "evidence": 9,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "supplier",
      "title": "El proveedor ofrece enviar hardware con firmware anterior o esperar cinco días por la versión firmada. Usar hardware anterior para producción requeriría revisión formal de Seguridad.",
      "choices": [
        {
          "id": "wait",
          "label": "Esperar firmware firmado y reservar ensayo de integración con información completa",
          "next": "approvals",
          "delta": {
            "capacity": -7,
            "trust": -3,
            "evidence": 12,
            "risk": -7
          }
        },
        {
          "id": "isolate",
          "label": "Recibir hardware en cuarentena para preparación física sin conectarlo a la red productiva",
          "next": "capacity",
          "delta": {
            "capacity": -6,
            "budget": -9,
            "trust": 3,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "approvals",
      "title": "Seguridad pide evidencias de integridad y autorizaciones por área. Operaciones necesita además un plan de parada y Finanzas un límite de contingencia firmado.",
      "choices": [
        {
          "id": "gates",
          "label": "Crear secuencia explícita de aprobaciones: firmware, accesos, piloto técnico y ventana operativa",
          "next": "capacity",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "trust": 5,
            "risk": -8
          }
        },
        {
          "id": "minimum",
          "label": "Definir una fase solo de montaje físico y pruebas sintéticas mientras permanecen bloqueadas conexiones reales",
          "next": "planning",
          "delta": {
            "capacity": 3,
            "trust": -4,
            "evidence": 7,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "capacity",
      "title": "Ingeniería y Sistemas comparten una persona clave en las mismas fechas. El transportista solo garantiza una franja; los turnos de Operaciones tienen cobertura mínima.",
      "choices": [
        {
          "id": "buffer",
          "label": "Redistribuir ventanas y reservar contingencia de personal, explicando pérdidas de capacidad en otras áreas",
          "next": "planning",
          "delta": {
            "capacity": -9,
            "budget": -8,
            "evidence": 13,
            "risk": -6
          }
        },
        {
          "id": "sequence",
          "label": "Adoptar secuencia estricta con fase física temprana y fase conectada condicionada a revisión",
          "next": "negotiation",
          "delta": {
            "capacity": 2,
            "evidence": 8,
            "trust": 2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "planning",
      "title": "El programa admite tres alternativas: esperar integración completa, preparar hardware aislado antes o reprogramar un turno de Operaciones. Cada una transfiere costos y riesgos a un responsable distinto.",
      "choices": [
        {
          "id": "compare",
          "label": "Comparar cronogramas por interdependencia, riesgo residual, reversibilidad y responsables de aceptación",
          "next": "negotiation",
          "delta": {
            "capacity": -8,
            "evidence": 14,
            "risk": -5
          }
        },
        {
          "id": "focus",
          "label": "Elegir primero montaje aislado para conservar parte del progreso, declarando que no habilita producción",
          "next": "handoffs",
          "delta": {
            "capacity": 4,
            "evidence": 6,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "negotiation",
      "title": "Compras, Operaciones y Seguridad tienen prioridades incompatibles. Es necesario acordar qué se pospone, quién asume costos y quién puede bloquear la liberación.",
      "choices": [
        {
          "id": "joint",
          "label": "Negociar fechas y entregables por hito con veto de seguridad, firmas y criterio de suspensión",
          "next": "handoffs",
          "delta": {
            "capacity": -9,
            "trust": 8,
            "evidence": 12,
            "risk": -6
          }
        },
        {
          "id": "escalate",
          "label": "Elevar alternativas al comité para elegir costo y plazo manteniendo controles obligatorios intactos",
          "next": "handoffs",
          "delta": {
            "capacity": -5,
            "trust": 3,
            "evidence": 8,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "handoffs",
      "title": "La recepción de hardware, el firmware validado, la integración y la aceptación del turno son entregables distintos. Un traspaso informal hace perder trazabilidad.",
      "choices": [
        {
          "id": "trace",
          "label": "Implementar paquete de traspaso por etapa con prueba, propietario, dependencia y criterio de regreso",
          "next": "execution",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "checkpoint",
          "label": "Programar hitos de traspaso con incidencias abiertas registradas y sin asumir aceptación tácita",
          "next": "execution",
          "delta": {
            "capacity": -5,
            "evidence": 8,
            "trust": 2,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "execution",
      "title": "Debes preparar una secuencia: esperar todo validado, adelantar montaje fuera de línea o contratar recurso de integración externo autorizado. Ninguna ruta permitirá conexión sin autorización.",
      "choices": [
        {
          "id": "verified",
          "label": "Esperar validación firmada de firmware y protocolo antes de cualquier prueba conectada",
          "next": "disruption",
          "delta": {
            "capacity": -11,
            "budget": -8,
            "evidence": 12,
            "risk": -7
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 11,
                "trust": 5
              }
            }
          ]
        },
        {
          "id": "staged",
          "label": "Realizar montaje aislado y pruebas sintéticas sin abrir tráfico a producción",
          "next": "disruption",
          "delta": {
            "capacity": -7,
            "budget": -13,
            "trust": 3,
            "risk": -4
          },
          "later": [
            {
              "at": "review",
              "delta": {
                "evidence": 8,
                "capacity": -4
              }
            }
          ]
        },
        {
          "id": "external",
          "label": "Contratar apoyo homologado para preparar integración en sandbox, con límites presupuestales y de permisos",
          "next": "disruption",
          "delta": {
            "budget": -22,
            "capacity": 6,
            "trust": 4,
            "risk": 2
          },
          "later": [
            {
              "at": "review",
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
      "id": "disruption",
      "title": "Durante la semana simulada, el proveedor cambia el número de versión y un transporte se retrasa. Un entregable aprobado ya no satisface todas las condiciones que había al principio.",
      "choices": [
        {
          "id": "revalidate",
          "label": "Revisar dependencias afectadas y exigir nueva comprobación de firma, interfaz y ventana antes de continuar",
          "next": "review",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "trust": 4,
            "risk": -7
          }
        },
        {
          "id": "hold",
          "label": "Mantener los equipos aislados y reagendar pruebas pendientes con evidencia de causas del retraso",
          "next": "review",
          "delta": {
            "capacity": 2,
            "trust": -3,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "review",
      "title": "El patrocinador pide un informe final: qué dependencias se cumplieron realmente, cuáles cambiaron y qué aprobaciones externas siguen faltando.",
      "choices": [
        {
          "id": "audit",
          "label": "Entregar grafo de dependencias actualizado, costo de retrasos, riesgos, actas de traspaso y revisión humana",
          "next": "traceable-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "bounded",
          "label": "Entregar plan escalonado limitado a preparación sin declarar habilitada la línea conectada",
          "next": "limited-end",
          "delta": {
            "capacity": 3,
            "evidence": 9,
            "trust": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "traceable-end",
      "title": "Cierre de coordinación trazable: la simulación presenta decisiones de integración y aprobaciones aún por verificar fuera del escenario.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "limited-end",
      "title": "Cierre de coordinación condicionada: sigue bloqueada cualquier conexión no validada y quedan dependencias operativas abiertas.",
      "terminal": true,
      "choices": []
    }
  ]
};
