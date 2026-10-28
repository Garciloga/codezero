import type {Scenario} from '../engine.ts';

export const CHAPTER_10: Scenario = {
  "id": "detroid-ch10-solution-readiness",
  "version": 1,
  "start": "kickoff",
  "initial": {
    "trust": 50,
    "capacity": 64,
    "budget": 124,
    "risk": 29,
    "evidence": 18
  },
  "nodes": [
    {
      "id": "kickoff",
      "title": "Selva Campus (organización ficticia de formación empresarial) necesita adaptar un portal de aprendizaje a tres áreas con permisos diferentes. Dirección solicita lanzamiento en tres semanas, pero los datos históricos tienen formatos inconsistentes.",
      "choices": [
        {
          "id": "discovery",
          "label": "Reunir a responsables de personas, tecnología y privacidad para aclarar uso permitido y criterios de aceptación",
          "next": "requirements",
          "delta": {
            "capacity": -8,
            "trust": 5,
            "evidence": 11,
            "risk": -5
          }
        },
        {
          "id": "inventory",
          "label": "Revisar datos, permisos, integraciones y pruebas de respaldo antes de prometer calendario",
          "next": "inventory",
          "delta": {
            "capacity": -8,
            "evidence": 15,
            "risk": -6
          }
        },
        {
          "id": "rush",
          "label": "Preparar configuración general y anunciar fecha tentativa sin resolver permisos entre áreas, conservando apariencia de velocidad",
          "next": "shortcut",
          "delta": {
            "capacity": 6,
            "trust": 5,
            "risk": 11
          },
          "later": [
            {
              "at": "failure",
              "delta": {
                "trust": -12,
                "capacity": -11,
                "risk": 12
              }
            }
          ]
        }
      ]
    },
    {
      "id": "requirements",
      "title": "Recursos Humanos necesita progreso académico, Tecnología exige trazabilidad y líderes solo deben ver integrantes autorizados. No hay consenso sobre qué datos se pueden exportar.",
      "choices": [
        {
          "id": "access",
          "label": "Definir matriz de acceso por rol y organización con revisión de privacidad, aunque demande validaciones adicionales",
          "next": "privacy",
          "delta": {
            "capacity": -7,
            "evidence": 14,
            "trust": 3,
            "risk": -7
          }
        },
        {
          "id": "outcomes",
          "label": "Definir primero resultados de aprendizaje y métricas de adopción, dejando los detalles de integración condicionados",
          "next": "integration",
          "delta": {
            "capacity": -6,
            "evidence": 10,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "inventory",
      "title": "El lote de importación presenta duplicados, identificadores antiguos y relaciones incompletas. Algunas personas aparecen en equipos que ya no les pertenecen.",
      "choices": [
        {
          "id": "mapping",
          "label": "Diseñar tabla de correspondencias y reglas de reconciliación sin migrar registros dudosos al entorno objetivo",
          "next": "data-mapping",
          "delta": {
            "capacity": -9,
            "evidence": 16,
            "risk": -7
          }
        },
        {
          "id": "sample",
          "label": "Preparar muestra sintética para probar importación y descubrir errores antes de limpiar todo el histórico",
          "next": "integration",
          "delta": {
            "capacity": -6,
            "evidence": 11,
            "budget": -4,
            "risk": -3
          }
        }
      ]
    },
    {
      "id": "shortcut",
      "title": "El comité aprecia la fecha, pero Seguridad recuerda que la autorización de información sensible no está revisada y no hay plan de recuperación documentado.",
      "choices": [
        {
          "id": "disclose",
          "label": "Rectificar el anuncio, explicitar puertas de aprobación y abrir revisión de acceso y privacidad",
          "next": "privacy",
          "delta": {
            "trust": -4,
            "evidence": 8,
            "risk": -6
          }
        },
        {
          "id": "prototype",
          "label": "Continuar únicamente con un prototipo desconectado de datos reales y condicionar el lanzamiento",
          "next": "data-mapping",
          "delta": {
            "budget": -6,
            "capacity": -6,
            "evidence": 6,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "privacy",
      "title": "Seguridad rechaza que un líder vea información de otro equipo. También requiere comprobar revocaciones, exportaciones y auditoría sin usar datos productivos en ensayos.",
      "choices": [
        {
          "id": "tenant-tests",
          "label": "Definir pruebas negativas de acceso cruzado, revocación y exportación usando datos sintéticos",
          "next": "integration",
          "delta": {
            "capacity": -9,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "restrict",
          "label": "Limitar primera entrega a usuarios individuales con lectura mínima y dejar funciones de líderes bloqueadas",
          "next": "scope",
          "delta": {
            "capacity": 4,
            "trust": -4,
            "evidence": 8,
            "risk": -5
          }
        }
      ]
    },
    {
      "id": "data-mapping",
      "title": "Los identificadores históricos no permiten siempre distinguir duplicados de cambios legítimos. Los registros ambiguos deben quedar en cuarentena para revisión, no autoasignarse a una persona.",
      "choices": [
        {
          "id": "quarantine",
          "label": "Crear lote de excepción sin alterar el origen y aprobar reglas de deduplicación con el propietario de datos",
          "next": "integration",
          "delta": {
            "capacity": -10,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "progressive",
          "label": "Proponer importación incremental de filas inequívocas y conciliación posterior de registros ambiguos",
          "next": "scope",
          "delta": {
            "capacity": -6,
            "evidence": 9,
            "risk": 1
          },
          "later": [{"at": "test-lab", "delta": {"risk": 8, "capacity": -6}}]
        }
      ]
    },
    {
      "id": "integration",
      "title": "El equipo identifica una API de lectura, flujos de altas/bajas y un proveedor externo de notificaciones. El lanzamiento depende de la fiabilidad de un sistema legado.",
      "choices": [
        {
          "id": "contract",
          "label": "Definir contratos de entrada, idempotencia, reintentos acotados y evidencia de fallos sin exponer información personal",
          "next": "architecture",
          "delta": {
            "capacity": -9,
            "evidence": 14,
            "risk": -7
          }
        },
        {
          "id": "adapter",
          "label": "Seleccionar un adaptador limitado con sincronización manual para reducir alcance inicial y deuda conocida",
          "next": "risk-register",
          "delta": {
            "capacity": -5,
            "budget": -4,
            "evidence": 7,
            "risk": 4
          },
          "later": [{"at": "failure", "delta": {"capacity": -7, "risk": 6}}]
        }
      ]
    },
    {
      "id": "architecture",
      "title": "Un despliegue único facilitaría soporte, pero un error afectaría las tres áreas. Un despliegue por área complica versiones y seguimiento, aunque reduce exposición.",
      "choices": [
        {
          "id": "rings",
          "label": "Diseñar activación por cohortes con congelamiento y reversión documentada; requiere más observabilidad",
          "next": "risk-register",
          "delta": {
            "capacity": -9,
            "budget": -8,
            "evidence": 13,
            "risk": -6
          },
          "later": [{"at": "failure", "delta": {"risk": -6, "trust": 4}}]
        },
        {
          "id": "restricted",
          "label": "Preparar entrega única de lectura limitada en sandbox, con política de no activar acceso corporativo hasta nuevas pruebas",
          "next": "scope",
          "delta": {
            "budget": -5,
            "capacity": 3,
            "trust": -3,
            "risk": 1
          }
        }
      ]
    },
    {
      "id": "risk-register",
      "title": "El comité necesita saber qué hacer si fallan datos, permisos o sincronización. El dueño del riesgo no siempre es quien ejecuta la solución.",
      "choices": [
        {
          "id": "owners",
          "label": "Asignar responsables, severidades, señales de bloqueo y pruebas de recuperación antes del piloto",
          "next": "scope",
          "delta": {
            "capacity": -7,
            "evidence": 14,
            "trust": 5,
            "risk": -7
          }
        },
        {
          "id": "reserve",
          "label": "Reservar una ventana de reversión y un equipo de intervención, aceptando controles todavía por escribir",
          "next": "readiness",
          "delta": {
            "capacity": 2,
            "budget": -6,
            "evidence": 4,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "scope",
      "title": "Debes cerrar qué quedará listo en tres semanas: navegación y contenido validado, carga histórica íntegra, o acceso limitado con evidencias de autorización. No puedes certificar todos los puntos a la vez.",
      "choices": [
        {
          "id": "thin",
          "label": "Elegir un alcance vertical de principio a fin con datos sintéticos y controles medibles de permisos",
          "next": "readiness",
          "delta": {
            "capacity": -9,
            "evidence": 12,
            "risk": -6,
            "trust": 4
          }
        },
        {
          "id": "staged",
          "label": "Separar contenido y experiencia de la reconciliación histórica, haciendo explícita la dependencia pendiente",
          "next": "readiness",
          "delta": {
            "capacity": 3,
            "evidence": 8,
            "trust": 1,
            "risk": 4
          }
        }
      ]
    },
    {
      "id": "readiness",
      "title": "Los responsables firman criterios iniciales, pero QA no puede afirmar que la revocación de acceso y los reintentos funcionan en producción. Debes definir qué pruebas bloquearán cualquier publicación.",
      "choices": [
        {
          "id": "gate",
          "label": "Exigir pruebas de autorización, reversión, idempotencia y regresión con trazas antes de habilitar usuarios",
          "next": "test-lab",
          "delta": {
            "capacity": -10,
            "budget": -5,
            "evidence": 15,
            "risk": -8
          }
        },
        {
          "id": "pilot",
          "label": "Proponer un piloto sintético cerrado mientras se completan controles y traducciones faltantes",
          "next": "test-lab",
          "delta": {
            "capacity": -6,
            "evidence": 8,
            "trust": 3,
            "risk": 2
          }
        }
      ]
    },
    {
      "id": "test-lab",
      "title": "En el ensayo aparece un registro duplicado y la revocación tarda más de lo esperado. La presión de fecha aumenta; la solución no ha pasado controles de salida.",
      "choices": [
        {
          "id": "block",
          "label": "Bloquear habilitación, corregir la hipótesis y repetir las pruebas críticas antes de proponer una fecha nueva",
          "next": "failure",
          "delta": {
            "capacity": -11,
            "evidence": 14,
            "trust": -4,
            "risk": -10
          }
        },
        {
          "id": "isolate",
          "label": "Mantener demostración sintética aislada y registrar fallos como bloqueantes para el futuro despliegue",
          "next": "failure",
          "delta": {
            "capacity": -5,
            "trust": 2,
            "evidence": 10,
            "risk": -6
          }
        }
      ]
    },
    {
      "id": "failure",
      "title": "Aparece una solicitud de exportar avances de todo el equipo desde una cuenta con permisos incompletos. El caso no permite publicar datos ni saltarse la revisión; solo hay decisiones de contención.",
      "choices": [
        {
          "id": "verify",
          "label": "Negar exportación no autorizada, conservar registros mínimos y solicitar revisión del responsable de privacidad",
          "next": "handoff",
          "delta": {
            "capacity": -7,
            "evidence": 11,
            "trust": 4,
            "risk": -9
          }
        },
        {
          "id": "defer",
          "label": "Mantener exportaciones desactivadas para todas las áreas mientras se reproduce y aísla el problema",
          "next": "handoff",
          "delta": {
            "capacity": 3,
            "trust": -4,
            "evidence": 8,
            "risk": -7
          }
        }
      ]
    },
    {
      "id": "handoff",
      "title": "Antes de cualquier activación, el comité solicita protocolo operativo: quién aprueba, cómo observar errores, cómo revertir y qué riesgos quedan fuera del alcance inicial.",
      "choices": [
        {
          "id": "release-dossier",
          "label": "Entregar paquete de criterios bloqueantes, responsables, plan de reversión, registros de ensayos y revisión humana pendiente",
          "next": "reviewed-end",
          "delta": {
            "capacity": -6,
            "evidence": 15,
            "trust": 6
          }
        },
        {
          "id": "limited-handoff",
          "label": "Entregar protocolo de piloto restringido y lista explícita de controles no certificados para siguiente iteración",
          "next": "restricted-end",
          "delta": {
            "capacity": 4,
            "trust": -2,
            "evidence": 9,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "reviewed-end",
      "title": "Cierre de preparación: el entregable es un plan verificable, no una autorización para desplegar ni una garantía de seguridad; requiere firmas y QA real.",
      "terminal": true,
      "choices": []
    },
    {
      "id": "restricted-end",
      "title": "Cierre con alcance restringido: siguen bloqueadas exportaciones y funciones no validadas; detalla qué evidencia permitiría continuar más adelante.",
      "terminal": true,
      "choices": []
    }
  ]
};
