/** Fictitious public decision exercise; never uses personal attempts or awards certificates. */
import type {Scenario, Command, Metrics} from './detroid/engine';
export const PUBLIC_EXPANDED_SCENARIO:Scenario = {
  "id": "public-prisma-expanded-preview",
  "version": 1,
  "start": "start",
  "initial": {
    "trust": 50,
    "capacity": 65,
    "risk": 20
  },
  "nodes": [
    {
      "id": "start",
      "title": "El cliente solicita una solución urgente antes de renovar.",
      "choices": [
        {
          "id": "investigate",
          "label": "Investigar antes de comprometer",
          "next": "diagnosis",
          "delta": {
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "promise",
          "label": "Prometer una fecha sin validar",
          "next": "pressure",
          "delta": {
            "trust": 8,
            "risk": 4
          },
          "later": [
            {
              "at": "delayed",
              "delta": {
                "trust": -20,
                "capacity": -8,
                "risk": 20
              }
            },
            {
              "at": "team_impact",
              "delta": {
                "trust": -10,
                "risk": 8
              }
            }
          ]
        },
        {
          "id": "listen",
          "label": "Escuchar el contexto antes de actuar",
          "next": "context",
          "delta": {
            "trust": 3,
            "risk": -1
          }
        }
      ]
    },
    {
      "id": "diagnosis",
      "title": "Debes encontrar la causa de las brechas y sus riesgos.",
      "choices": [
        {
          "id": "clarify",
          "label": "Definir el problema con evidencia",
          "next": "objective",
          "delta": {
            "trust": 5,
            "risk": -2
          }
        },
        {
          "id": "training",
          "label": "Recomendar capacitación sin contrastar",
          "next": "route",
          "delta": {
            "capacity": -4,
            "risk": 4
          }
        },
        {
          "id": "context",
          "label": "Solicitar contexto del rol",
          "next": "context",
          "delta": {
            "trust": 3,
            "capacity": -1
          }
        }
      ]
    },
    {
      "id": "context",
      "title": "El alcance del puesto y sus responsables no están claros.",
      "choices": [
        {
          "id": "hear",
          "label": "Escuchar al equipo y al cliente",
          "next": "listen",
          "delta": {
            "trust": 5,
            "risk": -2
          }
        },
        {
          "id": "route",
          "label": "Elegir una ruta de formación",
          "next": "route",
          "delta": {
            "capacity": -2
          }
        },
        {
          "id": "alternative",
          "label": "Proponer un atajo de menor alcance",
          "next": "alternative",
          "delta": {
            "capacity": 4,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "listen",
      "title": "El equipo aporta perspectivas distintas sobre la cuenta.",
      "choices": [
        {
          "id": "route",
          "label": "Acordar una ruta con responsables",
          "next": "route",
          "delta": {
            "trust": 5,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "shortcut",
          "label": "Dar prioridad a la solución más rápida",
          "next": "alternative",
          "delta": {
            "capacity": 3,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "pressure",
      "title": "Ya prometiste una fecha sin conocer la capacidad real.",
      "choices": [
        {
          "id": "persist",
          "label": "Sostener la promesa y buscar un atajo",
          "next": "alternative",
          "delta": {
            "trust": 3,
            "risk": 8
          },
          "later": [
            {
              "at": "delayed",
              "delta": {
                "trust": -7,
                "risk": 10
              }
            }
          ]
        },
        {
          "id": "correct",
          "label": "Rectificar y contrastar el alcance",
          "next": "route",
          "delta": {
            "trust": 4,
            "capacity": -3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "objective",
      "title": "Debes fijar un objetivo verificable y su criterio de éxito.",
      "choices": [
        {
          "id": "define",
          "label": "Definir criterios de éxito con el equipo",
          "next": "criteria",
          "delta": {
            "trust": 5,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "rush",
          "label": "Empezar la práctica sin aclarar el objetivo",
          "next": "guided",
          "delta": {
            "capacity": -3,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "route",
      "title": "La ruta determina habilidades, recursos y responsabilidades.",
      "choices": [
        {
          "id": "guided",
          "label": "Elegir una práctica guiada",
          "next": "guided",
          "delta": {
            "trust": 4,
            "capacity": -3,
            "risk": -2
          }
        },
        {
          "id": "shortcut",
          "label": "Elegir una alternativa de bajo esfuerzo",
          "next": "alternative",
          "delta": {
            "capacity": 3,
            "risk": 4
          }
        },
        {
          "id": "criteria",
          "label": "Aclarar primero los criterios",
          "next": "criteria",
          "delta": {
            "trust": 3,
            "risk": -1
          }
        }
      ]
    },
    {
      "id": "alternative",
      "title": "La alternativa cambia el costo inmediato y el riesgo futuro.",
      "choices": [
        {
          "id": "short",
          "label": "Resolver de forma rápida con alcance reducido",
          "next": "short_term",
          "delta": {
            "capacity": 5,
            "risk": 8
          },
          "later": [
            {
              "at": "delayed",
              "delta": {
                "trust": -8,
                "risk": 10
              }
            }
          ]
        },
        {
          "id": "guided",
          "label": "Contrastar el atajo mediante práctica",
          "next": "guided",
          "delta": {
            "capacity": -3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "criteria",
      "title": "El criterio debe aplicarse a un caso complejo.",
      "choices": [
        {
          "id": "apply",
          "label": "Aplicar criterio y practicar",
          "next": "guided",
          "delta": {
            "trust": 3,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "direct",
          "label": "Ir directamente al caso",
          "next": "case",
          "delta": {
            "capacity": -2,
            "risk": 3
          }
        }
      ]
    },
    {
      "id": "guided",
      "title": "La práctica permite ensayar y ajustar el enfoque.",
      "choices": [
        {
          "id": "practice",
          "label": "Resolver un caso con la evidencia disponible",
          "next": "case",
          "delta": {
            "trust": 4,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "delegate",
          "label": "Alinear la decisión con el team leader",
          "next": "team_decision",
          "delta": {
            "trust": 4,
            "capacity": -2,
            "risk": -1
          }
        }
      ]
    },
    {
      "id": "short_term",
      "title": "Los efectos inmediatos favorecen tiempo, pero aumentan incertidumbre.",
      "choices": [
        {
          "id": "wait",
          "label": "Evaluar el efecto diferido",
          "next": "delayed",
          "delta": {
            "trust": -3,
            "risk": 6
          }
        },
        {
          "id": "case",
          "label": "Volver a resolver el caso con rigor",
          "next": "case",
          "delta": {
            "capacity": -4,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "case",
      "title": "Debes decidir frente a un problema sin información perfecta.",
      "choices": [
        {
          "id": "evidence",
          "label": "Registrar evidencia y justificación",
          "next": "register",
          "delta": {
            "trust": 5,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "feedback",
          "label": "Pedir retroalimentación",
          "next": "feedback",
          "delta": {
            "trust": 3,
            "risk": -2
          }
        },
        {
          "id": "team",
          "label": "Coordinar la decisión con el equipo",
          "next": "team_decision",
          "delta": {
            "trust": 4,
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "team_decision",
      "title": "La decisión afecta coordinación, apoyos y confianza.",
      "choices": [
        {
          "id": "engage",
          "label": "Escuchar cómo cambia el trabajo del equipo",
          "next": "team_impact",
          "delta": {
            "trust": 5,
            "capacity": -3,
            "risk": -2
          }
        },
        {
          "id": "delay",
          "label": "Posponer la conversación con el equipo",
          "next": "delayed",
          "delta": {
            "capacity": 2,
            "risk": 5
          }
        }
      ]
    },
    {
      "id": "delayed",
      "title": "Se activan consecuencias de decisiones tomadas antes.",
      "choices": [
        {
          "id": "impact",
          "label": "Revisar el impacto en el equipo",
          "next": "team_impact",
          "delta": {
            "trust": 1
          }
        },
        {
          "id": "recover",
          "label": "Preparar un plan de recuperación",
          "next": "recover",
          "delta": {
            "trust": 3,
            "capacity": -4,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "register",
      "title": "Documenta el proceso, las evidencias y el resultado.",
      "choices": [
        {
          "id": "measure",
          "label": "Medir resultados y evidencias",
          "next": "measure",
          "delta": {
            "trust": 4,
            "capacity": -2,
            "risk": -1
          }
        },
        {
          "id": "feedback",
          "label": "Pedir una segunda revisión",
          "next": "feedback",
          "delta": {
            "trust": 3,
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "feedback",
      "title": "La revisión señala fortalezas y oportunidades de mejora.",
      "choices": [
        {
          "id": "adjust",
          "label": "Ajustar el plan con lo aprendido",
          "next": "adjust",
          "delta": {
            "trust": 3,
            "capacity": -2,
            "risk": -2
          }
        },
        {
          "id": "team",
          "label": "Consultar impacto en el equipo",
          "next": "team_impact",
          "delta": {
            "trust": 3,
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "team_impact",
      "title": "El grupo experimenta efectos sobre colaboración y rendimiento.",
      "choices": [
        {
          "id": "adjust",
          "label": "Reforzar acuerdos y ajustar el plan",
          "next": "adjust",
          "delta": {
            "trust": 4,
            "capacity": -3,
            "risk": -2
          }
        },
        {
          "id": "recover",
          "label": "Recuperar acuerdos y confianza",
          "next": "recover",
          "delta": {
            "trust": 6,
            "capacity": -4,
            "risk": -4
          }
        },
        {
          "id": "business",
          "label": "Medir el efecto para el negocio",
          "next": "business",
          "delta": {
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "measure",
      "title": "Compara resultados, calidad de decisión y progreso.",
      "choices": [
        {
          "id": "check",
          "label": "Validar competencias mediante las evidencias",
          "next": "validate",
          "delta": {
            "trust": 3,
            "capacity": -2,
            "risk": -1
          }
        },
        {
          "id": "adjust",
          "label": "Mejorar el plan antes de validarlo",
          "next": "adjust",
          "delta": {
            "trust": 3,
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "adjust",
      "title": "La estrategia se modifica según el desempeño simulado.",
      "choices": [
        {
          "id": "validate",
          "label": "Reunir evidencias y validar aprendizajes",
          "next": "validate",
          "delta": {
            "trust": 4,
            "capacity": -2,
            "risk": -1
          }
        },
        {
          "id": "recover",
          "label": "Recuperar un compromiso incumplido",
          "next": "recover",
          "delta": {
            "trust": 5,
            "capacity": -4,
            "risk": -3
          }
        },
        {
          "id": "business",
          "label": "Estimar efectos sobre el negocio",
          "next": "business",
          "delta": {
            "capacity": -2
          }
        }
      ]
    },
    {
      "id": "recover",
      "title": "Reconocer el desvío permite reconstruir credibilidad.",
      "choices": [
        {
          "id": "business",
          "label": "Evaluar si se recuperó el resultado",
          "next": "business",
          "delta": {
            "trust": 8,
            "capacity": -4,
            "risk": -6
          }
        },
        {
          "id": "continue",
          "label": "Cerrar con un plan de seguimiento",
          "next": "followup",
          "delta": {
            "trust": 10,
            "capacity": -3,
            "risk": -8
          }
        }
      ]
    },
    {
      "id": "validate",
      "title": "Las evidencias se comparan con criterios y estándares del rol.",
      "choices": [
        {
          "id": "certify",
          "label": "Ver el avance pedagógico simulado",
          "next": "certify",
          "delta": {
            "trust": 4,
            "capacity": -2,
            "risk": -1
          }
        },
        {
          "id": "business",
          "label": "Revisar indicadores de impacto",
          "next": "business",
          "delta": {
            "capacity": -2
          }
        },
        {
          "id": "recover",
          "label": "Reforzar las brechas encontradas",
          "next": "recover",
          "delta": {
            "trust": 3,
            "capacity": -3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "business",
      "title": "La calidad de decisión repercute en productividad y valor.",
      "choices": [
        {
          "id": "certify",
          "label": "Revisar avance y competencias del caso",
          "next": "certify",
          "delta": {
            "trust": 2,
            "capacity": -2,
            "risk": -1
          }
        },
        {
          "id": "continue",
          "label": "Definir próximos retos y seguimiento",
          "next": "followup",
          "delta": {
            "trust": 3,
            "risk": -2
          }
        }
      ]
    },
    {
      "id": "certify",
      "title": "El ejemplo resume avances; no constituye una certificación real.",
      "choices": [
        {
          "id": "continue",
          "label": "Continuar el desarrollo",
          "next": "followup",
          "delta": {
            "trust": 2,
            "risk": -1
          }
        }
      ]
    },
    {
      "id": "followup",
      "title": "Diseña el siguiente reto y revisa la evolución del caso.",
      "terminal": true,
      "choices": []
    }
  ]
};
export const PUBLIC_EXPANDED_LAYOUT:Record<string,{x:number;y:number;title:string;description:string}> = {
  "start": {
    "x": 30,
    "y": 420,
    "title": "Punto de partida",
    "description": "Un reto del negocio exige una decisión de impacto."
  },
  "diagnosis": {
    "x": 254,
    "y": 135,
    "title": "Diagnóstico inicial",
    "description": "Identifica brechas, señales y riesgos clave."
  },
  "context": {
    "x": 254,
    "y": 365,
    "title": "Contexto del rol",
    "description": "Considera responsabilidades y expectativas."
  },
  "listen": {
    "x": 254,
    "y": 595,
    "title": "Escuchar contexto",
    "description": "Recoge perspectivas del equipo y clientes."
  },
  "pressure": {
    "x": 254,
    "y": 810,
    "title": "Promesa anticipada",
    "description": "Un compromiso sin validar tiene consecuencias."
  },
  "objective": {
    "x": 478,
    "y": 135,
    "title": "Definir objetivo",
    "description": "Aclara resultados y criterios de éxito."
  },
  "route": {
    "x": 478,
    "y": 365,
    "title": "Elegir ruta de formación",
    "description": "Selecciona un camino según tus objetivos."
  },
  "alternative": {
    "x": 478,
    "y": 650,
    "title": "Decisión alternativa",
    "description": "Compara costo, riesgo y alcance."
  },
  "criteria": {
    "x": 702,
    "y": 135,
    "title": "Aplicar criterio",
    "description": "Usa experiencia y aprendizaje para decidir."
  },
  "guided": {
    "x": 702,
    "y": 365,
    "title": "Práctica guiada",
    "description": "Ensaya, recibe apoyo y ajusta tu enfoque."
  },
  "short_term": {
    "x": 702,
    "y": 700,
    "title": "Consecuencias a corto plazo",
    "description": "Observa los efectos inmediatos."
  },
  "case": {
    "x": 926,
    "y": 365,
    "title": "Resolver caso",
    "description": "Decide frente a una situación compleja."
  },
  "team_decision": {
    "x": 926,
    "y": 595,
    "title": "Decisión del team leader",
    "description": "Alinea al equipo y gestiona el cambio."
  },
  "delayed": {
    "x": 926,
    "y": 810,
    "title": "Efecto diferido",
    "description": "Una decisión previa incide en nuevos retos."
  },
  "register": {
    "x": 1150,
    "y": 135,
    "title": "Registrar evidencia",
    "description": "Documenta tu proceso y el resultado."
  },
  "feedback": {
    "x": 1150,
    "y": 365,
    "title": "Retroalimentación",
    "description": "Identifica fortalezas y mejoras."
  },
  "team_impact": {
    "x": 1150,
    "y": 595,
    "title": "Impacto en el equipo",
    "description": "Evalúa colaboración, confianza y desempeño."
  },
  "measure": {
    "x": 1374,
    "y": 135,
    "title": "Medir desempeño",
    "description": "Evalúa el resultado de la decisión."
  },
  "adjust": {
    "x": 1374,
    "y": 365,
    "title": "Ajustar plan",
    "description": "Refina la estrategia y el siguiente paso."
  },
  "recover": {
    "x": 1374,
    "y": 700,
    "title": "Recuperar confianza",
    "description": "Aplica acciones para reconstruir acuerdos."
  },
  "validate": {
    "x": 1598,
    "y": 315,
    "title": "Validar competencias",
    "description": "Contrasta evidencia y estándares del rol."
  },
  "business": {
    "x": 1598,
    "y": 555,
    "title": "Impacto en el negocio",
    "description": "Observa productividad y valor simulados."
  },
  "certify": {
    "x": 1822,
    "y": 140,
    "title": "Certificación / avance",
    "description": "Avance ilustrativo, sin certificado real."
  },
  "followup": {
    "x": 1822,
    "y": 660,
    "title": "Continuidad y seguimiento",
    "description": "Define retos y mantiene la evolución."
  }
};
export const PUBLIC_EXPANDED_PRESETS = {
  "investigate": [
    "investigate",
    "clarify",
    "define",
    "apply",
    "practice",
    "evidence",
    "measure",
    "check",
    "certify",
    "continue"
  ],
  "promise": [
    "promise",
    "persist",
    "short",
    "wait",
    "recover",
    "continue"
  ],
  "recover": [
    "promise",
    "correct",
    "guided",
    "practice",
    "team",
    "engage",
    "recover",
    "continue"
  ]
} as const;
export const PUBLIC_NODE_COMPETENCIES:Record<string,string[]> = {
  "start": [
    "Análisis",
    "Criterio"
  ],
  "diagnosis": [
    "Análisis"
  ],
  "context": [
    "Colaboración"
  ],
  "listen": [
    "Colaboración"
  ],
  "pressure": [
    "Criterio"
  ],
  "objective": [
    "Análisis",
    "Criterio"
  ],
  "route": [
    "Aprendizaje"
  ],
  "alternative": [
    "Criterio"
  ],
  "criteria": [
    "Criterio"
  ],
  "guided": [
    "Aprendizaje"
  ],
  "short_term": [
    "Criterio"
  ],
  "case": [
    "Criterio"
  ],
  "team_decision": [
    "Colaboración"
  ],
  "delayed": [
    "Criterio"
  ],
  "register": [
    "Análisis"
  ],
  "feedback": [
    "Aprendizaje"
  ],
  "team_impact": [
    "Colaboración"
  ],
  "measure": [
    "Análisis"
  ],
  "adjust": [
    "Aprendizaje"
  ],
  "recover": [
    "Colaboración"
  ],
  "validate": [
    "Criterio"
  ],
  "business": [
    "Análisis"
  ],
  "certify": [
    "Aprendizaje"
  ],
  "followup": [
    "Aprendizaje"
  ]
};
export const PUBLIC_CHOICE_COMPETENCY_IMPACTS:Record<string,Record<string,number>> = {
  "start:investigate": {
    "Análisis": 10,
    "Criterio": 4
  },
  "start:promise": {
    "Criterio": -10,
    "Colaboración": -5
  },
  "start:listen": {
    "Colaboración": 7
  },
  "diagnosis:clarify": {
    "Análisis": 8
  },
  "diagnosis:training": {
    "Análisis": -4
  },
  "context:hear": {
    "Colaboración": 7
  },
  "context:alternative": {
    "Criterio": -4
  },
  "listen:route": {
    "Colaboración": 5
  },
  "pressure:persist": {
    "Criterio": -8,
    "Colaboración": -5
  },
  "pressure:correct": {
    "Criterio": 8,
    "Colaboración": 5
  },
  "objective:define": {
    "Análisis": 6,
    "Criterio": 5
  },
  "route:guided": {
    "Aprendizaje": 6
  },
  "route:shortcut": {
    "Criterio": -5
  },
  "alternative:short": {
    "Criterio": -6
  },
  "alternative:guided": {
    "Aprendizaje": 6
  },
  "criteria:apply": {
    "Criterio": 8
  },
  "guided:practice": {
    "Aprendizaje": 6
  },
  "guided:delegate": {
    "Colaboración": 4
  },
  "short_term:wait": {
    "Criterio": -3
  },
  "case:evidence": {
    "Criterio": 7,
    "Análisis": 5
  },
  "case:feedback": {
    "Aprendizaje": 5
  },
  "case:team": {
    "Colaboración": 5
  },
  "team_decision:engage": {
    "Colaboración": 8
  },
  "team_decision:delay": {
    "Colaboración": -7
  },
  "register:measure": {
    "Análisis": 7
  },
  "feedback:adjust": {
    "Aprendizaje": 6
  },
  "team_impact:recover": {
    "Colaboración": 7
  },
  "measure:check": {
    "Análisis": 6
  },
  "adjust:validate": {
    "Aprendizaje": 5
  },
  "recover:business": {
    "Colaboración": 7
  },
  "recover:continue": {
    "Colaboración": 9
  },
  "validate:certify": {
    "Criterio": 5
  },
  "business:continue": {
    "Aprendizaje": 4
  }
};
export const PUBLIC_COMPETENCY_LABELS = ['Análisis','Criterio','Colaboración','Aprendizaje'] as const;
export function publicCompetencyScores(commands: readonly Command[]): Record<string,number> {
 const scores:Record<string,number> = Object.fromEntries(PUBLIC_COMPETENCY_LABELS.map(k=>[k,50]));
 for(const command of commands){for(const [k,delta] of Object.entries(PUBLIC_CHOICE_COMPETENCY_IMPACTS[`${command.node}:${command.choice}`]??{})){scores[k]=Math.max(0,Math.min(100,scores[k]+delta));}}
 return scores;
}
/** Derived indicators are teaching signals, not observed employee or company performance. */
export function publicImpactSignals(m:Metrics) {
 const clamp=(n:number)=>Math.max(0,Math.min(100,Math.round(n)));
 return {team:clamp(m.trust*.65+m.capacity*.25+(100-m.risk)*.1),business:clamp(m.trust*.35+m.capacity*.45+(100-m.risk)*.2)};
}
