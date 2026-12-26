/**
 * Harkat Showcase · 100% synthetic, deterministic, client-side demonstration.
 * No IDs correspond to a database object, no PII, no API endpoints or mutations.
 * Never pass these records to owner API actions or billing.
 */
export type ShowcasePriority="P0"|"P1"|"P2";
export type ShowcaseModule={id:number;key:string;label:string;priority:ShowcasePriority;summary:string;deliverable:string};
export const HARKAT_MODULES:readonly ShowcaseModule[]=[
 {id:1,key:"brief",label:"Briefing inteligente",priority:"P0",summary:"Levantamiento por competencias, salario, contexto y condiciones",deliverable:"Brief versionado y criterios de éxito"},
 {id:2,key:"order",label:"Orden de búsqueda",priority:"P0",summary:"Expediente, fechas, responsables, honorarios y etapas",deliverable:"Ficha integral de búsqueda"},
 {id:3,key:"crm",label:"CRM de candidatos",priority:"P0",summary:"Prospectos captados manualmente y trazabilidad de contacto",deliverable:"Historial privado de talento"},
 {id:4,key:"match",label:"Compatibilidad",priority:"P0",summary:"Comparación declarativa de capacidades y evidencia revisada",deliverable:"Mapa de cobertura y brechas"},
 {id:5,key:"agenda",label:"Agenda de entrevistas",priority:"P0",summary:"Disponibilidad, sesiones y recordatorios de seguimiento",deliverable:"Calendario y alertas"},
 {id:6,key:"score",label:"Scorecards",priority:"P0",summary:"Criterios observables evaluados por una persona",deliverable:"Rúbrica por candidato"},
 {id:7,key:"lab",label:"Casos y roleplays",priority:"P0",summary:"Simulaciones de situaciones propias del puesto",deliverable:"Evidencia práctica"},
 {id:8,key:"shortlist",label:"Shortlist empresarial",priority:"P0",summary:"Presentación privada de dos a cinco perfiles con permiso",deliverable:"Carpeta de perfiles preseleccionados"},
 {id:9,key:"decision",label:"Decisiones del cliente",priority:"P0",summary:"Entrevistar, pedir información, avanzar o descartar",deliverable:"Bitácora de decisiones"},
 {id:10,key:"offer",label:"Seguimiento de ofertas",priority:"P1",summary:"Condiciones, negociación y aceptación",deliverable:"Ruta de incorporación"},
 {id:11,key:"sla",label:"SLA y alertas",priority:"P1",summary:"Solicitudes sin resolver y expedientes sin actividad",deliverable:"Semáforos operativos"},
 {id:12,key:"guarantee",label:"Garantía de reemplazo",priority:"P1",summary:"Cobertura contratada, incidencia y sustitución",deliverable:"Registro de garantía"},
 {id:13,key:"posthire",label:"Seguimiento 30/60/90",priority:"P1",summary:"Control de incorporación basado en observación efectiva",deliverable:"Evaluaciones por hito"},
 {id:14,key:"profit",label:"Rentabilidad por búsqueda",priority:"P1",summary:"Ingresos pagados y costos documentados, sin IVA",deliverable:"Margen provisional"},
 {id:15,key:"radar",label:"Radar de demanda",priority:"P2",summary:"Posiciones solicitadas y capacidades menos disponibles",deliverable:"Inteligencia comercial"}
];

export type HarkatCandidate={
 id:string;name:string;title:string;source:string;stage:string;contact:string;experience:string;
 skills:readonly number[];evidence:readonly string[];notes:string;scorecard:readonly {criterion:string;rating:number;observation:string}[];
 roleplay:{title:string;outcome:string;clarity:number;judgement:number;execution:number};
 consent:string;avatar:string;
};
export type HarkatCase={
 id:string;position:string;department:string;owner:string;status:string;priority:string;openings:number;
 started:string;deadline:string;salary:string;location:string;modality:string;
 currency:"MXN"|"USD";fee:number;paid:number;costs:readonly {name:string;amount:number}[];
 hours:number;timeline:readonly {date:string;title:string;detail:string;kind:string}[];
 must:readonly string[];nice:readonly string[];decisionMaker:string;windows:string;success:string;
 hiringManager:string;candidateIds:readonly string[];offerCandidate:string|null;offerStatus:string;guaranteeDays:number;
 serviceLevel:string;alerts:readonly string[];notes:string;
};
export const SHOWCASE_COMPANY={
 id:"demo-aurora",name:"Aurora Gestión de Clientes",industry:"Servicios B2B",size:"320 colaboradores",
 badge:"EMPRESA FICTICIA",tier:"Enterprise · escenario",contact:"Dirección de Capital Humano (simulada)",
 date:"3 de noviembre de 2026",source:"Datos de demostración; ninguna cuenta, oferta o cobro real",
};
export const SHOWCASE_SKILLS=["Comunicación","Análisis","Negociación","Liderazgo","Prioridad","Orientación al cliente"] as const;

export const SHOWCASE_CANDIDATES:readonly HarkatCandidate[]=[
 {id:"elena",name:"Elena Torres",avatar:"ET",title:"Customer Success Lead",source:"Referido profesional (simulado)",stage:"Finalista",contact:"Entrevista técnica completada · 02 nov",experience:"7 años · servicios empresariales",
  skills:[91,84,82,89,92,94],evidence:["Plan de retención de cuentas","Resolución de una escalación crítica","Roleplay con cliente corporativo"],notes:"Prioriza causas raíz y acuerdos medibles; validación final humana pendiente.",
  scorecard:[{criterion:"Comunicación empática",rating:5,observation:"Reformula una queja difícil y confirma próximos pasos."},{criterion:"Priorización",rating:4,observation:"Distingue severidad del incidente y urgencia comercial."},{criterion:"Decisión bajo incertidumbre",rating:4,observation:"Propone dos alternativas y documenta riesgos."},{criterion:"Liderazgo",rating:5,observation:"Delega investigación sin perder seguimiento."}],
  roleplay:{title:"Incidente de renovación de cliente",outcome:"Resuelve la escalación y conserva la cuenta con plan de seguimiento.",clarity:92,judgement:85,execution:88},consent:"Consentimiento ficticio para esta demostración",},
 {id:"diego",name:"Diego Ríos",avatar:"DR",title:"Senior Customer Experience",source:"Búsqueda directa (simulada)",stage:"Entrevista con cliente",contact:"Contacto y screening completados",
  experience:"6 años · experiencia de cliente",skills:[84,92,76,81,90,87],evidence:["Caso de crisis de servicio","Mapa de métricas NPS/CSAT","Simulación de negociación"],notes:"Análisis sólido; profundizar negociación estratégica.",
  scorecard:[{criterion:"Comunicación empática",rating:4,observation:"Escucha activa y contexto adecuado."},{criterion:"Priorización",rating:5,observation:"Diseña matriz impacto/esfuerzo."},{criterion:"Decisión bajo incertidumbre",rating:4,observation:"Evalúa escenarios antes de escalar."},{criterion:"Liderazgo",rating:4,observation:"Coordinación interáreas suficiente."}],
  roleplay:{title:"Cliente de alto impacto",outcome:"Plan de contención técnicamente fuerte; requiere mejorar cierre comercial.",clarity:86,judgement:90,execution:77},consent:"Consentimiento ficticio para esta demostración"},
 {id:"lucia",name:"Lucía Vega",avatar:"LV",title:"Account Growth Specialist",source:"Talent Network (simulado)",stage:"Lista corta",contact:"Consentimiento de presentación registrado en el escenario",
  experience:"5 años · growth y relaciones B2B",skills:[90,79,93,77,82,89],evidence:["Caso expansión de cuenta","Plan de negociación por etapas","Entrevista conductual"],notes:"Fuerte negociación; consultar ejemplos de liderazgo multiárea.",
  scorecard:[{criterion:"Negociación consultiva",rating:5,observation:"Construye valor antes de discutir descuentos."},{criterion:"Pensamiento comercial",rating:5,observation:"Identifica expansión sin afectar retención."},{criterion:"Ejecución",rating:4,observation:"Define entregables claros."}],
  roleplay:{title:"Renovación y upsell",outcome:"Conserva condiciones base y abre oportunidad de crecimiento.",clarity:89,judgement:91,execution:87},consent:"Consentimiento ficticio para esta demostración"},
 {id:"marcos",name:"Marcos León",avatar:"ML",title:"Account Executive",source:"Sourcing manual (simulado)",stage:"Evaluación completada",contact:"Entrevista con Garciloga · 01 nov",
  experience:"8 años · ventas consultivas",skills:[82,76,91,84,73,87],evidence:["Plan de descubrimiento comercial","Simulación de objeciones","Evidencia de manejo de cartera"],notes:"Experiencia amplia; priorización de clientes por verificar.",
  scorecard:[{criterion:"Negociación consultiva",rating:5,observation:"Evita descuentos prematuros."},{criterion:"Pensamiento comercial",rating:4,observation:"Segmenta oportunidades por potencial."},{criterion:"Ejecución",rating:3,observation:"Se requieren compromisos más concretos."}],
  roleplay:{title:"Propuesta con objeciones de precio",outcome:"Buen descubrimiento; seguimiento necesita concreción.",clarity:83,judgement:85,execution:70},consent:"Consentimiento ficticio para esta demostración"},
 {id:"sofia",name:"Sofía Medina",avatar:"SM",title:"People Analytics Specialist",source:"Referencia interna (simulada)",stage:"Caso técnico aprobado",contact:"Prueba práctica · 03 nov",
  experience:"4 años · analítica de RH",skills:[83,97,72,77,91,80],evidence:["Dashboard de demanda y rotación","Caso de limpieza de datos","Explicación de sesgos en métricas"],notes:"Alta capacidad analítica; acompañar presentación ejecutiva.",
  scorecard:[{criterion:"Calidad analítica",rating:5,observation:"Detecta valores atípicos y valida supuestos."},{criterion:"Comunicación de resultados",rating:4,observation:"Presenta hallazgos con matices."},{criterion:"Ética y privacidad",rating:5,observation:"Evita atributos sensibles y segmentación indebida."}],
  roleplay:{title:"Radar de habilidades escasas",outcome:"Recomienda formación y sourcing adicional sin inferir desempeño.",clarity:85,judgement:95,execution:92},consent:"Consentimiento ficticio para esta demostración"},
 {id:"andres",name:"Andrés Soto",avatar:"AS",title:"Business Data Analyst",source:"Búsqueda directa (simulada)",stage:"Shortlist",contact:"Caso de datos revisado · 02 nov",
  experience:"5 años · operación y BI",skills:[76,95,70,75,89,78],evidence:["Dashboard ejecutivo","Análisis de embudo comercial","Entrevista sobre privacidad"],notes:"Resolución técnica sólida; enfoque consultivo en desarrollo.",
  scorecard:[{criterion:"Calidad analítica",rating:5,observation:"Documenta calidad y trazabilidad."},{criterion:"Comunicación de resultados",rating:3,observation:"Usa exceso de tecnicismos."},{criterion:"Ética y privacidad",rating:4,observation:"Propone anonimización y mínimos por grupo."}],
  roleplay:{title:"Incidencia de datos incompletos",outcome:"Detecta fuentes faltantes y evita publicar indicadores erróneos.",clarity:75,judgement:90,execution:93},consent:"Consentimiento ficticio para esta demostración"}
];

export const SHOWCASE_CASES:readonly HarkatCase[]=[
 {id:"cs",position:"Customer Success Manager",department:"Customer Experience",owner:"Garciloga · Headhunting",status:"Shortlist presentada",priority:"P0 · Alta",openings:1,
  started:"2026-10-04",deadline:"2026-11-14",salary:"$65,000–$83,000 MXN/mes",location:"Ciudad de México",modality:"Híbrido",
  currency:"MXN",fee:96000,paid:96000,costs:[{name:"Sourcing y entrevistas",amount:13200},{name:"Evaluaciones y roleplays",amount:7800},{name:"Herramientas y operación",amount:4900}],
  hours:38,timeline:[{date:"04 oct",title:"Brief empresarial aprobado",detail:"Competencias, presupuesto, urgencia y criterios definidos.",kind:"brief"},
   {date:"10 oct",title:"Investigación de prospectos",detail:"18 perfiles identificados manualmente en este escenario.",kind:"crm"},
   {date:"20 oct",title:"Evaluación y simulación",detail:"6 prospectos entrevistados; rúbricas y evidencia privada.",kind:"lab"},
   {date:"28 oct",title:"Shortlist de 3 presentada",detail:"Cliente recibió solo perfiles ficticios autorizados.",kind:"shortlist"},
   {date:"03 nov",title:"Reunión de selección",detail:"Cliente solicita entrevista final y aclaración de referencias.",kind:"decision"}],
  must:["Comunicación empática","Decisiones ante incidentes","Gestión de cuentas B2B","Liderazgo funcional"],
  nice:["Métricas NPS/CSAT","Renovación de contratos","Inglés de negocios"],
  decisionMaker:"Directora de Customer Experience",windows:"Martes y jueves, 10:00–14:00 CDMX",
  success:"Primeros 90 días: disminuir escalaciones, establecer tablero de salud y mejorar retención.",
  hiringManager:"Director de Operaciones",candidateIds:["elena","diego","lucia"],offerCandidate:"elena",offerStatus:"Oferta en revisión final",guaranteeDays:90,
  serviceLevel:"Primera shortlist dentro de 20 días hábiles",alerts:["Confirmar horario de entrevista final","Registrar respuesta del cliente antes de 48 h"],notes:"Elena es la preferencia preliminar por evidencia; decisión final del cliente y candidato pendiente."},
 {id:"am",position:"Account Manager B2B",department:"Comercial",owner:"Garciloga · Headhunting",status:"Negociación de oferta",priority:"P1 · Media",openings:1,
  started:"2026-09-10",deadline:"2026-11-20",salary:"$54,000–$70,000 MXN/mes",location:"Monterrey / remoto",modality:"Híbrido",
  currency:"MXN",fee:82000,paid:82000,costs:[{name:"Sourcing y filtros",amount:12000},{name:"Entrevistas y casos",amount:6200},{name:"Operación",amount:3500}],
  hours:33,timeline:[{date:"10 sep",title:"Levantamiento del servicio",detail:"Presupuesto y modelo comercial aceptados.",kind:"brief"},
   {date:"22 sep",title:"Prospectos contactados",detail:"12 contactos, 5 respuestas, 3 screenings.",kind:"crm"},
   {date:"06 oct",title:"Simulación de cuenta",detail:"Competencias comerciales documentadas.",kind:"lab"},
   {date:"18 oct",title:"Dos perfiles presentados",detail:"Shortlist dentro del alcance contratado.",kind:"shortlist"},
   {date:"02 nov",title:"Negociación abierta",detail:"Cliente estudia ajuste de fecha de ingreso.",kind:"offer"}],
  must:["Negociación consultiva","Expansión de cuentas","Comunicación B2B","Pronóstico comercial"],nice:["CRM empresarial","Contratos plurianuales","Gestión de renovaciones"],decisionMaker:"VP Comercial",
  windows:"Lunes y miércoles, 15:00–18:00 CDMX",success:"Primera etapa: estabilizar cartera, mejorar forecast y preparar pipeline de expansión.",
  hiringManager:"Gerente regional comercial",candidateIds:["lucia","marcos"],offerCandidate:"lucia",offerStatus:"Negociación de fecha de ingreso",guaranteeDays:60,serviceLevel:"Revisión semanal con cliente",
  alerts:["Oferta requiere confirmación de fecha de ingreso"],notes:"Seguimiento comercial activo; no asumir contratación hasta aceptación documentada."},
 {id:"data",position:"Analista de People Analytics",department:"Inteligencia de personas",owner:"Garciloga · Headhunting",status:"Evaluación técnica",priority:"P2 · Exploratoria",openings:2,
  started:"2026-10-19",deadline:"2026-11-28",salary:"$48,000–$60,000 MXN/mes",location:"Remoto México",modality:"Remoto",
  currency:"MXN",fee:68000,paid:0,costs:[{name:"Investigación de mercado",amount:7400},{name:"Caso técnico",amount:3100}],
  hours:17,timeline:[{date:"19 oct",title:"Brief validado",detail:"Calidad de datos y criterios éticos identificados.",kind:"brief"},
   {date:"23 oct",title:"Sourcing privado",detail:"9 perfiles investigados, 4 aceptaron contacto.",kind:"crm"},
   {date:"03 nov",title:"Laboratorio de casos",detail:"Dos personas completaron caso técnico en este escenario.",kind:"lab"}],
  must:["Análisis de datos","Trazabilidad de métricas","Privacidad","Comunicación ejecutiva"],nice:["SQL","Visualización BI","Estadística aplicada"],
  decisionMaker:"Directora de Talento",windows:"Martes y viernes, 09:00–12:00 CDMX",
  success:"Entregar tablero de rotación y habilidades verificable sin exponer datos personales.",
  hiringManager:"Gerente de Inteligencia Organizacional",candidateIds:["sofia","andres"],offerCandidate:null,offerStatus:"Sin oferta emitida",guaranteeDays:90,
  serviceLevel:"Evaluación de casos antes de la shortlist",
  alerts:["Solicitar segunda revisión del caso técnico","La shortlist aún no se libera en el escenario"],notes:"No crear correspondencia automática: solo análisis de evidencia revisada."}
];

export const SHOWCASE_AGENDA=[
 {date:"04 nov",time:"10:30",person:"Elena Torres",position:"Customer Success Manager",activity:"Entrevista final con director",status:"Por confirmar"},
 {date:"05 nov",time:"12:00",person:"Diego Ríos",position:"Customer Success Manager",activity:"Aclaración de caso de escalación",status:"Programada"},
 {date:"06 nov",time:"16:00",person:"Lucía Vega",position:"Account Manager B2B",activity:"Revisión de oferta y condiciones",status:"En seguimiento"},
 {date:"09 nov",time:"11:00",person:"Sofía Medina",position:"Analista de People Analytics",activity:"Presentación ejecutiva del caso",status:"Programada"},
] as const;
export const SHOWCASE_POSTHIRE=[
 {day:30,label:"Ajuste al rol",outcome:"Sólido",note:"Se acordaron objetivos de acompañamiento y primeras métricas.",owner:"Líder del equipo"},
 {day:60,label:"Resultados iniciales",outcome:"En observación",note:"Revisión de retención, respuesta a incidentes y feedback entre áreas.",owner:"Cliente y Garciloga"},
 {day:90,label:"Cierre de incorporación",outcome:"Pendiente de observación",note:"Validar resultados de manera humana; nunca marcar un hito automáticamente.",owner:"Gerencia"}
] as const;
export const SHOWCASE_DEMAND=[
 {role:"Customer Success Manager",requests:7,available:4,skills:["Escalaciones","Retención","Liderazgo"]},
 {role:"Account Manager B2B",requests:5,available:3,skills:["Negociación","Cartera","Forecast"]},
 {role:"People Analytics",requests:4,available:2,skills:["Datos","Privacidad","Visualización"]},
 {role:"Revenue Operations",requests:3,available:1,skills:["Forecast","CRM","Procesos"]}
] as const;
