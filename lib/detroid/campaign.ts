import type {Scenario} from './engine.ts';
export const DETROID_STAGES = [
  {id:'understand',title:'Comprender',chapters:['Objetivos y actores','Preguntar antes de actuar','Contrastar información']},
  {id:'diagnose',title:'Diagnosticar',chapters:['Síntomas y causas','Hipótesis alternativas','Comprobar el diagnóstico']},
  {id:'prioritize',title:'Priorizar',chapters:['Impacto y urgencia','Capacidad y compromisos','Plan defendible']},
  {id:'execute',title:'Ejecutar',chapters:['Preparar la solución','Entregar con calidad','Verificar resultados']},
  {id:'coordinate',title:'Coordinar',chapters:['Dependencias','Negociar alcance','Comunicar acuerdos']},
  {id:'consequences',title:'Afrontar consecuencias',chapters:['Identificar impactos','Recuperar la situación','Cambiar el proceso']},
  {id:'explore',title:'Explorar puestos',chapters:['Intereses y evidencia','Caso puente','Revisar la exploración']},
  {id:'demonstrate',title:'Integrar y demostrar',chapters:['Proyecto integrador','Caso nuevo','Plan de desarrollo']},
] as const;
/** First executable chapter. The remaining chapter titles are editorial structure,
 * not playable content. Metrics describe this fictional case, not employee ability. */
export const FIRST_CHAPTER: Scenario = {
  id:'account-in-risk',version:1,start:'request',initial:{trust:50,capacity:60,budget:100,risk:20},
  nodes:[
    {id:'request',title:'El cliente pide una fecha de solución antes de renovar. Aún desconoces el alcance.',choices:[
      {id:'investigate',label:'Consultar uso, historial y responsables antes de comprometer una fecha',next:'findings',delta:{capacity:-5}},
      {id:'promise',label:'Prometer una fecha inmediata para tranquilizar al cliente',next:'commitment',delta:{trust:10},later:[{at:'review',delta:{capacity:-25,risk:20,trust:-15}}]},
      {id:'escalate',label:'Escalar el impacto y pedir apoyo para validar alcance',next:'coordination',delta:{capacity:-10,risk:-5}},
    ]},
    {id:'findings',title:'El uso cayó tras un cambio de responsables; no hay un fallo técnico confirmado.',choices:[
      {id:'ask',label:'Entrevistar al nuevo responsable y comprobar su objetivo',next:'coordination',delta:{trust:10,risk:-5}},
      {id:'training',label:'Proponer una sesión de formación y validar después su pertinencia',next:'commitment',delta:{capacity:-10,trust:5}},
    ]},
    {id:'coordination',title:'Soporte necesita un ejemplo; el cliente necesita recuperar valor. El equipo tiene capacidad limitada.',choices:[
      {id:'scope',label:'Acordar objetivo, responsable y verificación antes de fijar el plazo',next:'commitment',delta:{risk:-5,capacity:-5}},
      {id:'discount',label:'Solicitar autorización para un descuento como medida temporal',next:'commitment',delta:{budget:-15,trust:5}},
    ]},
    {id:'commitment',title:'Debes comunicar un compromiso. La fecha depende de confirmar capacidad y alcance.',choices:[
      {id:'check',label:'Revisar capacidad y acordar una fecha condicionada a la verificación',next:'review',delta:{capacity:-5,risk:-5}},
      {id:'expand',label:'Presentar una expansión ahora y dejar la adopción para después',next:'review',delta:{budget:10,trust:-10,risk:10}},
    ]},
    {id:'review',title:'Llegó la revisión del compromiso. Compara recursos, riesgos y confianza con el estado inicial.',choices:[
      {id:'recover',label:'Reconocer desvíos, renegociar y definir una comprobación',next:'close',delta:{trust:5,capacity:-5,risk:-5}},
      {id:'maintain',label:'Mantener el plan y documentar el riesgo pendiente',next:'close',delta:{}},
    ]},
    {id:'close',title:'Cierre: explica qué investigaste, qué compromiso cambiaste y cómo comprobarías el resultado. Requiere revisión.',terminal:true,choices:[]},
  ],
};
