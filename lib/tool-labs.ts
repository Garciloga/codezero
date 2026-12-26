/**
 * Tool labs (tool_labs add-on) · guided preview.
 * Fictitious datasets. Since Lote 4 answers are graded on the server and stored as practice attempts
 * (activity_attempts): no billing, no assessment, competency or certificate. Off unless GARCILOGA_TOOL_LABS=1.
 */
export const TOOL_LABS_VERSION='tool-labs-v1';
export function toolLabsEnabled(env:Record<string,string|undefined>=process.env){return env.GARCILOGA_TOOL_LABS==='1';}

/** `name` cells are proper nouns or identifiers and are never translated. */
export type LabColumn={label:string;kind:'text'|'number'|'name'};
export type LabCell=string|number;
export type LabTask=
 |{kind:'number';prompt:string;answer:number;tolerance:number;explanation:string}
 |{kind:'choice';prompt:string;options:string[];answer:number;explanation:string};
export type ToolLab={key:string;tool:string;title:string;intro:string;columns:LabColumn[];rows:LabCell[][];tasks:LabTask[]};

export const TOOL_LABS:ToolLab[]=[
 {key:'spreadsheet-funnel',tool:'Hoja de cálculo',title:'Embudo de activación semanal',
  intro:'Datos ficticios de cuatro semanas de prueba de Faro. Calcula como lo harías con fórmulas de una hoja de cálculo: sumas y divisiones con referencias a celdas.',
  columns:[{label:'Semana',kind:'number'},{label:'Registros',kind:'number'},{label:'Activados',kind:'number'}],
  rows:[[1,120,30],[2,150,45],[3,90,36],[4,140,35]],
  tasks:[
   {kind:'number',prompt:'¿Cuántos activados hubo en total en las cuatro semanas?',answer:146,tolerance:0,explanation:'Suma la columna de activados, por ejemplo con =SUMA(C2:C5): 30 + 45 + 36 + 35 = 146.'},
   {kind:'number',prompt:'¿Cuál fue la tasa de activación de la semana 2, en porcentaje?',answer:30,tolerance:0.1,explanation:'Divide activados entre registros de la misma fila, por ejemplo =C3/B3: 45 / 150 = 0.30, es decir 30 %.'},
   {kind:'choice',prompt:'¿Qué semana tuvo la mejor tasa de activación?',options:['Semana 1','Semana 2','Semana 3','Semana 4'],answer:2,explanation:'Semana 3: 36 / 90 = 40 %, frente a 25 %, 30 % y 25 %. Más registros no implica una mejor tasa.'},
   {kind:'choice',prompt:'¿Qué conclusión es válida con estos datos?',options:['La semana 3 demuestra que el cambio de onboarding causó la mejora','La semana 3 tuvo la mejor tasa con menos registros; falta evidencia para atribuir una causa'],answer:1,explanation:'Cuatro semanas sin grupo de control muestran una diferencia, pero no prueban qué la causó.'},
  ]},
 {key:'crm-pipeline',tool:'CRM',title:'Higiene del pipeline comercial',
  intro:'Oportunidades ficticias de cuentas similares a Faro. Revisa el pipeline antes de la reunión de pronóstico.',
  columns:[{label:'Oportunidad',kind:'name'},{label:'Etapa',kind:'text'},{label:'Monto (MXN)',kind:'number'},{label:'Próximo paso',kind:'text'},{label:'Fecha de cierre',kind:'name'}],
  rows:[
   ['Norte Logística','Propuesta',48000,'Llamada con compras','2026-11-15'],
   ['Delta Clínicas','Descubrimiento',30000,'Sin registrar','2026-10-30'],
   ['Rumbo Retail','Propuesta',62000,'Revisión legal del contrato','2026-11-30'],
   ['Cima Educación','Negociación',55000,'Sin registrar','2026-10-25'],
   ['Puerto Seguros','Calificación',20000,'Demo con el equipo de operaciones','2026-12-15'],
  ],
  tasks:[
   {kind:'number',prompt:'¿Cuál es el monto total de las oportunidades en etapa Propuesta?',answer:110000,tolerance:0,explanation:'Filtra la etapa Propuesta y suma los montos: 48 000 + 62 000 = 110 000.'},
   {kind:'number',prompt:'¿Cuántas oportunidades no tienen próximo paso registrado?',answer:2,tolerance:0,explanation:'Delta Clínicas y Cima Educación no tienen próximo paso. Sin un siguiente paso acordado, la oportunidad no avanza de forma verificable.'},
   {kind:'choice',prompt:'Cima Educación está en Negociación, cierra pronto y no tiene próximo paso. ¿Qué haces antes del pronóstico?',options:['La cuento como ganada porque ya está en Negociación','Confirmo un siguiente paso con la cuenta y la marco en riesgo mientras tanto'],answer:1,explanation:'La etapa no prueba la decisión del cliente. Sin un paso confirmado, el pronóstico debe reflejar el riesgo.'},
   {kind:'choice',prompt:'¿Qué oportunidad tiene una fecha de cierre poco realista para su etapa?',options:['Norte Logística','Delta Clínicas','Puerto Seguros'],answer:1,explanation:'Delta Clínicas sigue en Descubrimiento y sin próximo paso, pero tiene una fecha de cierre anterior a oportunidades más avanzadas.'},
  ]},
 {key:'helpdesk-triage',tool:'Mesa de ayuda',title:'Triaje de tickets',
  intro:'Cola ficticia de soporte de Faro. Prioriza por impacto, usuarios afectados y SLA, no por el orden de llegada.',
  columns:[{label:'Ticket',kind:'name'},{label:'Asunto',kind:'text'},{label:'Usuarios afectados',kind:'number'},{label:'Horas abierto',kind:'number'},{label:'SLA (horas)',kind:'number'}],
  rows:[
   ['T-101','Error 401 al exportar el reporte',2,5,8],
   ['T-102','Cambio de logotipo',1,30,48],
   ['T-103','El panel no carga para toda la cuenta',40,1,4],
   ['T-104','Duda sobre facturación',1,10,8],
   ['T-105','Notificación duplicada',3,20,24],
  ],
  tasks:[
   {kind:'choice',prompt:'¿Qué ticket atiendes primero?',options:['T-101','T-102','T-103','T-104','T-105'],answer:2,explanation:'T-103 afecta a 40 usuarios, a toda la cuenta, y tiene el SLA más corto.'},
   {kind:'number',prompt:'¿Cuántos tickets ya superaron su SLA?',answer:1,tolerance:0,explanation:'Compara horas abierto con el SLA de cada fila: solo T-104 lo superó (10 horas frente a 8).'},
   {kind:'number',prompt:'¿Cuántas horas le quedan a T-105 antes de incumplir su SLA?',answer:4,tolerance:0,explanation:'SLA menos horas abierto: 24 − 20 = 4 horas.'},
   {kind:'choice',prompt:'T-104 ya superó su SLA. ¿Qué haces?',options:['Respondo con la información disponible, registro el incumplimiento y lo escalo a facturación con responsable','Lo cierro porque es una duda menor'],answer:0,explanation:'Un incumplimiento se comunica y se registra; cerrar sin responder oculta el problema al cliente y al equipo.'},
  ]},
];

export const TOOL_LABS_COPY={
 title:'Laboratorios de herramientas',
 intro:'Practica con datos de trabajo realistas: hojas de cálculo, CRM, mesa de ayuda, SQL, encuestas, experimentos, salud de cuentas y registros de API.',
 notice:'Vista previa con datos ficticios. Tus respuestas se califican en el servidor y se guardan como práctica para medir tu avance; no es una evaluación ni una certificación.',
 basic:'Laboratorios base',
 advanced:'Laboratorios avanzados',
 progress:'Tu avance',
 progressSummary:'{0} de {1} laboratorios dominados · {2} intentos',
 best:'Mejor resultado: {0} de {1}',
 attempts:'Intentos: {0}',
 mastered:'Dominado',
 notStarted:'Sin intentos',
 saving:'Calificando…',
 saved:'Intento guardado',
 saveFailed:'No se pudo guardar el intento. Revisa tu conexión e inténtalo de nuevo.',
 tool:'Herramienta',
 data:'Datos',
 tasks:'Preguntas',
 numberPlaceholder:'Escribe un número',
 check:'Enviar y calificar',
 correct:'Correcto',
 incorrect:'Revisa este punto',
 unanswered:'Sin responder',
 explanation:'Explicación',
 result:'{0} de {1} respuestas correctas',
 reset:'Reiniciar laboratorio',
} as const;

/** Accepts 30, 30.0, "30 %", "30,5" and "110 000"; returns null for anything else. */
export function parseLabNumber(value:string):number|null{
 const cleaned=value.replace(/[\s%$]/g,'').replace(/,(?=\d{1,2}$)/,'.').replace(/,/g,'');
 if(!/^-?\d+(\.\d+)?$/.test(cleaned))return null;
 return Number(cleaned);
}
export type LabAnswer=string|number|null;
export function checkLabTask(task:LabTask,answer:LabAnswer):boolean|null{
 if(answer===null||answer==='')return null;
 if(task.kind==='choice')return answer===task.answer;
 const value=typeof answer==='number'?answer:parseLabNumber(answer);
 return value!==null&&Math.abs(value-task.answer)<=task.tolerance;
}
export function checkLab(lab:ToolLab,answers:readonly LabAnswer[]){
 if(answers.length!==lab.tasks.length)throw Error('INVALID_LAB_ANSWERS');
 const results=lab.tasks.map((task,i)=>checkLabTask(task,answers[i]));
 return {results,correct:results.filter(r=>r===true).length,total:lab.tasks.length};
}
