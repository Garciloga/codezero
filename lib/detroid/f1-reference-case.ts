import {FIRST_CHAPTER,DETROID_STAGES} from './campaign.ts';
import {validateF1Case,type F1Case,type F1Criterion} from './f1-professional-simulation.ts';
import {validateEvidenceMapping,type EvidenceMapping} from './evidence-candidates.ts';

/** A new immutable-by-version candidate; does not replace the service's v1.
 * Spanish editorial pilot, mechanically validated, awaiting professional calibration.
 */
export function referenceCase(difficulty:'standard'|'constrained'='standard'):F1Case{
 if(!['standard','constrained'].includes(difficulty))throw Error('INVALID_F1_DIFFICULTY');
 const scenario=structuredClone(FIRST_CHAPTER);
 scenario.version=difficulty==='standard'?2:3;
 scenario.initial={...scenario.initial,adoption:35,revenue:100,margin:70};
 const review=scenario.nodes.find(n=>n.id==='review')!;
 review.title='La revisión revela que solo 35 de cada 100 usuarios completan el flujo de valor. El cliente mantiene su fecha de renovación: quedan 30 días.';
 for(const choice of review.choices)choice.next='economics';
 scenario.nodes.splice(scenario.nodes.length-1,0,
  {id:'economics',title:'Finanzas pide una propuesta defendible. El sponsor operativo apoya continuar; Compras exige reducir coste. Todavía debes confirmar al decisor económico.',choices:[
   {id:'conditional',label:'Renovar al precio actual con hitos de adopción y revisión de expansión',next:'forecast',delta:{trust:5,capacity:-5},later:[{at:'verification',delta:{adoption:10,risk:-5}}]},
   {id:'phased',label:'Negociar un alcance menor y una expansión condicionada a valor probado',next:'forecast',delta:{revenue:-10,margin:5,risk:-5}},
   {id:'concession',label:'Solicitar una concesión limitada a cambio de plazo y compromisos verificables',next:'forecast',delta:{margin:-10,revenue:5,trust:5}},
  ]},
  {id:'forecast',title:'Dirección necesita un forecast. Una conversación favorable no equivale a aprobación de presupuesto ni firma. Debes expresar incertidumbre y siguiente comprobación.',choices:[
   {id:'evidence',label:'Separar importe confirmado, upside y riesgos con responsable y fecha',next:'verification',delta:{risk:-5,capacity:-5}},
   {id:'range',label:'Dar un rango condicionado a la aprobación y reservar capacidad de preventa',next:'verification',delta:{capacity:-10,risk:-5,trust:5}},
  ]},
  {id:'verification',title:'Se acerca el cierre. Consulta los resultados del piloto y contrástalos con tus compromisos. Falta confirmar impacto en el objetivo del cliente. No hay firma todavía.',choices:[
   {id:'verify',label:'Verificar el objetivo con el cliente, actualizar forecast y documentar riesgos abiertos',next:'close',delta:{trust:5,capacity:-5}},
   {id:'reset',label:'Reconocer que la evidencia es parcial, reducir compromiso y acordar otro checkpoint',next:'close',delta:{risk:-5,revenue:-5,trust:5}},
  ]},
 );
 const all=scenario.nodes.filter(n=>!n.terminal).map(n=>n.id);
 const criterion=(id:string,competencies:F1Criterion['competencies'],instruction:string):F1Criterion=>({id,competencies,instruction});
 const rubric:F1Case['rubric']=[
  {node:'request',criteria:[criterion('scope',['diagnosis','communication'],'Contrastar urgencia, información faltante e impacto antes de comprometer. Investigar o escalar son defendibles si se explica el coste y la incertidumbre.')],reflection:'¿Qué sabías y qué estabas suponiendo?',recovery:'Reconoce una promesa sin alcance; vuelve a negociar su condición.',review:'Citar un hecho consultado, una alternativa y una comprobación; no premiar cantidad de consultas.'},
  {node:'findings',criteria:[criterion('value',['diagnosis','data'],'Distinguir un cambio de responsables de un fallo técnico. Justificar entrevista o formación según evidencia y coste.')],reflection:'¿Qué dato podría refutar tu diagnóstico?',recovery:'Si la formación no resuelve la causa, entrevista al responsable.',review:'La hipótesis debe ser refutable; una intervención rápida puede ser válida con límites explícitos.'},
  {node:'coordination',criteria:[criterion('stakeholders',['collaboration','prioritization'],'Diferenciar necesidades del cliente y Soporte, capacidad disponible y autoridad de Finanzas.')],reflection:'¿Quién asume el coste de tu propuesta?',recovery:'Renegociar una dependencia sin culpar a otro equipo.',review:'Aceptar alcance o descuento condicionado si el responsable y el compromiso son verificables.'},
  {node:'commitment',criteria:[criterion('commercial-timing',['negotiation','planning'],'Explicar cuándo sería responsable expandir y qué riesgo de adopción se acepta. No confundir ingreso simulado con valor demostrado.')],reflection:'¿Qué sacrifica la alternativa descartada?',recovery:'Si vendiste antes de probar valor, reconocer impacto y reprogramar.',review:'Revisar evidencia, condiciones comerciales y capacidad; no usar una opción universalmente ganadora.'},
  {node:'review',criteria:[criterion('recovery',['communication','planning'],'Detectar un desvío, reconocer su impacto, corregir o mantener con fundamento y proponer verificación.')],reflection:'¿Qué cambió respecto de tu resultado esperado?',recovery:'Vincula la corrección a la decisión original y define señal de éxito.',review:'No inferir error por escoger mantener ni recuperación exitosa por declarar intención.'},
  {node:'economics',criteria:[criterion('proposal',['negotiation','data'],'Defender una propuesta económica ante sponsor y Compras; distinguir decisor, presupuesto y coste de oportunidad.')],reflection:'¿Por qué el cliente y Finanzas podrían aceptar?',recovery:'Retirar una concesión no autorizada y ofrecer una condición verificable.',review:'Precio estable, fases o concesión son defendibles según evidencia; comprobar margen, autoridad y condiciones.'},
  {node:'forecast',criteria:[criterion('forecast-evidence',['data','planning'],'Separar hecho, hipótesis y compromiso. Un rango y un forecast por categorías son defendibles si explicitan incertidumbre.')],reflection:'¿Qué hecho cambiaría tu forecast?',recovery:'Corregir una cifra comprometida sin respaldo preservando el dato original.',review:'Debe existir fuente, responsable y siguiente comprobación; confianza declarada no sustituye probabilidad calibrada.'},
  {node:'verification',criteria:[criterion('learning',['planning','documentation'],'Contrastar resultado esperado con adopción observada y valor aún no probado. Identificar un aprendizaje transferible.')],reflection:'¿Qué probarías en un caso nuevo?',recovery:'Acordar checkpoint con responsable y criterio de cierre.',review:'Distinguir resultado observado, intención y pendiente; conservar el error original y su corrección.'},
 ];
 const c:F1Case={scenario,caseFamily:'cs-am-renewal-adoption',difficulty,rubricVersion:'cs-am-editorial-2',roles:['customer_success','account_manager'],
  objectives:['Investigar adopción y distinguir síntomas de causas.','Negociar renovación y expansión responsable con recursos limitados.','Sustentar una propuesta y forecast verificables; reconocer y recuperar errores.'],
  context:'Empresa simulada B2B configurable por nombre. Cuenta Horizonte: renovación en 30 días, 100 licencias, adopción del 35%, petición de descuento del 15% y posible expansión. Los resultados son ficticios. El interés por Account Management se recoge fuera de esta evaluación.',
  resources:{customer_time:difficulty==='standard'?6:4,finance_time:4,support_time:4,direction_time:3},
  actors:[
   {id:'customer',name:'Lucía · sponsor operativo',interest:'Recuperar valor y reducir tiempo de su equipo; no autoriza el presupuesto.',resource:'customer_time'},
   {id:'finance',name:'Mateo · Finanzas',interest:'Preservar margen y comprobar autoridad comercial antes de conceder descuentos.',resource:'finance_time'},
   {id:'support',name:'Sara · Soporte',interest:'Necesita un ejemplo reproducible; capacidad compartida con incidentes urgentes.',resource:'support_time'},
   {id:'direction',name:'Inés · Dirección',interest:'Forecast trazable y expansión sostenible; capacidad limitada para escalar.',resource:'direction_time'},
  ],
  information:[
   {id:'usage',title:'Consultar uso y resultado del cliente',content:'35/100 usuarios completan el flujo. La caída sigue al cambio de responsable; no demuestra por sí sola causa técnica ni impacto económico.',actor:'support',at:['request','findings','coordination','commitment'],cost:1},
   {id:'history',title:'Revisar historial de compromisos',content:'Se prometió una fecha sin confirmar reproducción. Soporte dispone de una sesión esta semana; no existe SLA de resolución confirmado.',actor:'support',at:['request','findings','coordination','commitment'],cost:1},
   {id:'goal',title:'Preguntar por el objetivo de valor',content:'El sponsor busca reducir la preparación semanal de informes. Un piloto de diez usuarios permitiría comprobarlo; formar a todos consumiría su capacidad.',actor:'customer',at:['request','findings','coordination','commitment'],cost:1},
   {id:'authority',title:'Identificar decisor y proceso de compra',content:'La directora de Operaciones autoriza presupuesto. Compras negocia precio; el sponsor puede reunirlos, pero su apoyo no equivale a firma.',actor:'customer',at:['coordination','commitment','review','economics','forecast'],cost:1},
   {id:'terms',title:'Consultar límites de negociación',content:'Finanzas revisa concesiones hasta 10% con compromiso anual. El 15% requiere aprobación adicional; reducir alcance conserva margen pero baja ingreso.',actor:'finance',at:['coordination','commitment','review','economics'],cost:1},
   {id:'pipeline',title:'Revisar hechos para el forecast',content:'No hay presupuesto aprobado ni firma. El importe actual es 100 unidades; expansión de 20 es upside condicionado a valor y autorización.',actor:'direction',at:['review','economics','forecast'],cost:1},
   {id:'pilot',title:'Consultar el resultado del piloto',content:'Cuatro de los diez participantes del piloto completaron el flujo. El sponsor aún no ha medido tiempo ahorrado. Este grupo no representa automáticamente toda la cuenta ni prueba valor económico.',actor:'customer',at:['verification'],cost:1},
  ],
  rules:scenario.nodes.flatMap(n=>n.choices.map((o):F1Case['rules'][number]=>({node:n.id,choice:o.id,
   requires:n.id==='economics'&&o.id==='concession'?['terms','authority']:[],
   spend:n.id==='economics'?{finance_time:1}:n.id==='forecast'?{direction_time:1}:n.id==='verification'?{customer_time:1}:{},
  }))),
  rubric,metricBounds:{capacity:{min:0,max:100},budget:{min:0,max:200}},
  deliverable:'Propuesta de renovación/expansión: hechos y fuentes, hipótesis refutable, decisor, alternativas y coste de oportunidad, condiciones económicas, forecast, riesgos, recuperación y siguiente comprobación con responsable. Revisión humana requerida.',
 };
 // Every original v1 scene is retained, with separate v2/v3 state and rubric.
 if(all.length!==rubric.length)throw Error('F1_REFERENCE_COVERAGE');
 validateF1Case(c);return c;
}

/** Inventory is explicit: titles alone do not make a chapter playable. */
export function f1CampaignInventory(){
 return DETROID_STAGES.map((stage,stageIndex)=>({id:stage.id,title:stage.title,chapters:stage.chapters.map((title,index)=>({
  id:`${stage.id}-${index+1}`,title,status:stageIndex===0&&index===0?'reference_candidate' as const:'editorial_only' as const,
  scenarioId:stageIndex===0&&index===0?FIRST_CHAPTER.id:null,
  versions:stageIndex===0&&index===0?[1,2,3]:[],availableInProduct:false as const,
 }))}));
}

/** Existing B1 mapping contract; no new competency keys, scores or levels.
 * The service still chooses the registry version and authorizes evidence proposals.
 */
export function referenceEvidenceMapping(difficulty:'standard'|'constrained'='standard'):EvidenceMapping{
 const c=referenceCase(difficulty);
 const mapping:EvidenceMapping={scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,
  caseFamilyKey:c.caseFamily,rubricVersion:c.rubricVersion,
  links:c.rubric.map(r=>({nodeId:r.node,criterionKey:r.criteria[0].id,competencies:[...r.criteria[0].competencies]}))};
 validateEvidenceMapping(c.scenario,mapping);return mapping;
}
