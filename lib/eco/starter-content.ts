/**
 * Contenido inicial real y revisable para AI Readiness (módulo 9) y Language Pro (módulo 26).
 * Se instala como BORRADOR en la organización: una persona editora lo revisa, adapta y publica.
 * Ninguna evaluación es automática: cada ejercicio trae una rúbrica explícita para calificación humana.
 */
import type {RubricCriterion} from "./ecosystem.ts";
export type StarterItem={module:"ai_readiness"|"language";kind:"diagnostic"|"path"|"case"|"scenario";title:string;summary:string;tags:string[];competency_keys:string[];position_keys:string[];body:string;rubric:RubricCriterion[];language?:"es"|"en"|"pt"|"fr"};

const VERIFY:RubricCriterion[]=[
 {name:"Verificación de hechos",max:4,descriptor:"Contrasta cada dato de la respuesta de IA con una fuente interna o primaria y señala lo que no pudo confirmar."},
 {name:"Protección de datos",max:3,descriptor:"No incluye datos personales, de clientes ni secretos comerciales en el prompt; anonimiza cuando hace falta."},
 {name:"Criterio y responsabilidad",max:3,descriptor:"Explica qué decidió la persona, qué propuso la IA y por qué el resultado final es adecuado."}];

export const AI_READINESS:readonly StarterItem[]=[
 {module:"ai_readiness",kind:"diagnostic",title:"Diagnóstico de uso responsable de IA",summary:"Ocho preguntas para ubicar el punto de partida de cada persona según su puesto.",tags:["ia","diagnóstico"],competency_keys:["ai_responsible_use"],position_keys:[],
  body:`Responde con un ejemplo real de tu trabajo en cada punto (2–4 líneas). No hay respuestas correctas únicas: la persona revisora usa la rúbrica.

1. ¿En qué tareas de tu semana usas hoy alguna herramienta de IA? Si no la usas, ¿en cuál podría ahorrarte tiempo?
2. Describe una vez en que una respuesta de IA fue incorrecta o inventada. ¿Cómo lo detectaste?
3. ¿Qué información NUNCA pegarías en una herramienta de IA externa? Da tres ejemplos de tu área.
4. Escribe un prompt para resumir un documento largo de tu equipo, indicando audiencia, formato y límites.
5. ¿Cómo comprobarías una cifra o una cita que te entregó la IA antes de enviarla a un cliente?
6. ¿Qué tarea repetitiva de tu puesto automatizarías y qué control humano mantendrías?
7. ¿A quién avisarías si sospechas que la IA produjo un resultado sesgado o discriminatorio?
8. ¿Cómo dejarías constancia de que un entregable fue asistido por IA?`,
  rubric:[{name:"Conocimiento de riesgos",max:4,descriptor:"Identifica alucinaciones, sesgos y fuga de datos con ejemplos concretos de su puesto."},...VERIFY]},
 {module:"ai_readiness",kind:"path",title:"Ruta IA para Soporte y Customer Success",summary:"Redactar, resumir y clasificar casos con IA sin perder precisión ni empatía.",tags:["ia","soporte","customer success"],competency_keys:["ai_responsible_use","ai_output_validation"],position_keys:["support","customer_success"],
  body:`Objetivo: usar IA como borrador, nunca como respuesta final sin revisión.

Módulo 1 · Resúmenes de caso. Pide a la IA un resumen de un hilo largo con: problema, pasos ya intentados, estado y siguiente acción. Compara con el hilo original y marca omisiones.
Módulo 2 · Respuestas con tono. Genera dos versiones de una respuesta difícil (formal y cercana). Edita la que envíes y explica qué cambiaste.
Módulo 3 · Clasificación. Da a la IA 10 tickets anonimizados y tu catálogo de categorías. Revisa cuántos clasificó bien y qué reglas faltaron.
Módulo 4 · Señales de riesgo de cancelación. Pide una lista de señales a partir de notas de seguimiento anonimizadas; valida cada señal con datos de uso reales.

Ejercicio de cierre: entrega un caso completo (prompt, salida de IA, versión final y verificación).`,rubric:VERIFY},
 {module:"ai_readiness",kind:"path",title:"Ruta IA para Project Management y Operaciones",summary:"Planes, riesgos y reportes asistidos por IA con trazabilidad.",tags:["ia","proyectos","operaciones"],competency_keys:["ai_responsible_use","ai_automation"],position_keys:["project_manager","operations"],
  body:`Módulo 1 · Desglose de trabajo. Pide a la IA una estructura de entregables para un proyecto real; ajusta dependencias y duraciones con tu equipo.
Módulo 2 · Registro de riesgos. Genera riesgos candidatos y califícalos tú (probabilidad × impacto). Descarta los genéricos.
Módulo 3 · Reporte ejecutivo. Convierte notas de avance en un reporte de una página. Verifica fechas, porcentajes y responsables contra la herramienta de proyectos.
Módulo 4 · Automatización con control. Diseña un flujo (por ejemplo, recordatorio de tareas vencidas) indicando disparador, acción, excepción y quién revisa.

Ejercicio de cierre: documenta un flujo automatizable con su punto de control humano y su plan de reversa.`,
  rubric:[...VERIFY,{name:"Diseño de automatización",max:4,descriptor:"Define disparador, datos de entrada, excepción, responsable y cómo se desactiva."}]},
 {module:"ai_readiness",kind:"path",title:"Ruta IA para gestión empresarial",summary:"Decisiones informadas: análisis, políticas de uso y adopción responsable.",tags:["ia","liderazgo"],competency_keys:["ai_responsible_use","ai_governance"],position_keys:["manager","director"],
  body:`Módulo 1 · Análisis asistido. Pide a la IA comparar dos opciones de negocio con supuestos explícitos; reemplaza cada supuesto por un dato propio.
Módulo 2 · Política de uso. Redacta una política de una página: herramientas permitidas, datos prohibidos, revisión humana obligatoria y cómo reportar incidentes.
Módulo 3 · Adopción. Elige un piloto de 30 días, define la métrica de éxito y el criterio para detenerlo.

Ejercicio de cierre: presenta la política y el piloto a tu equipo y registra sus objeciones.`,
  rubric:[{name:"Gobernanza",max:4,descriptor:"La política es aplicable, nombra responsables y define qué hacer ante un incidente."},...VERIFY]},
 {module:"ai_readiness",kind:"case",title:"Caso: la cifra que nadie verificó",summary:"Un reporte a cliente incluyó un dato inventado por IA. Analiza qué falló.",tags:["ia","caso","verificación"],competency_keys:["ai_output_validation"],position_keys:[],
  body:`Situación: un analista pidió a la IA «el porcentaje de clientes que renovaron el año pasado» y pegó la respuesta (87 %) en un reporte. El dato real era 71 %. El cliente tomó decisiones con la cifra equivocada.

Preguntas:
1. ¿En qué paso debió detectarse el error?
2. ¿Qué control simple habría evitado el problema?
3. Redacta el mensaje de corrección al cliente.
4. Propón una regla de equipo para cifras generadas o resumidas por IA.`,rubric:VERIFY},
 {module:"ai_readiness",kind:"case",title:"Caso: datos de clientes en un prompt",summary:"Alguien pegó una base con correos y teléfonos en una herramienta pública.",tags:["ia","caso","privacidad"],competency_keys:["ai_responsible_use"],position_keys:[],
  body:`Situación: para «limpiar» una lista, una persona pegó 500 filas con nombres, correos y teléfonos de clientes en un chat de IA público.

Preguntas:
1. ¿Qué riesgos legales y de confianza genera?
2. ¿A quién se reporta y en qué plazo según la política de tu empresa?
3. ¿Cómo se habría resuelto la tarea sin exponer datos (anonimización, herramienta aprobada, muestra ficticia)?`,rubric:VERIFY},
];

const WRITING:RubricCriterion[]=[
 {name:"Claridad y propósito",max:3,descriptor:"El objetivo del mensaje se entiende en las dos primeras líneas."},
 {name:"Registro profesional",max:3,descriptor:"Tono y fórmulas de cortesía adecuados a la relación y la cultura."},
 {name:"Precisión lingüística",max:3,descriptor:"Gramática, vocabulario y ortografía sin errores que cambien el sentido."},
 {name:"Acción siguiente",max:1,descriptor:"Cierra con un siguiente paso concreto (fecha, responsable o pregunta)."}];
const SPEAK:RubricCriterion[]=[
 {name:"Estructura",max:3,descriptor:"Abre, desarrolla y cierra la intervención en orden lógico."},
 {name:"Vocabulario de la situación",max:3,descriptor:"Usa expresiones propias de reuniones o negociación."},
 {name:"Comprensión",max:2,descriptor:"Responde a lo que se preguntó y confirma acuerdos."},
 {name:"Corrección",max:2,descriptor:"Errores menores que no impiden la comunicación."}];

const lang=(language:"es"|"en"|"pt"|"fr",title:string,summary:string,body:string,kind:"path"|"scenario",rubric=WRITING,positions:string[]=[]):StarterItem=>
 ({module:"language",kind,title,summary,tags:["idiomas",language],competency_keys:["language_"+language],position_keys:positions,body,rubric,language});

export const LANGUAGE_PRO:readonly StarterItem[]=[
 lang("en","Professional English · B1→B2 workplace path","Emails, meetings and customer calls in English, by level.",`Level check: write a 120-word self-introduction for a new client (role, team, how you can help).

Unit 1 · Emails that get answers. Subject lines, opening with purpose, polite requests ("Could you…?", "Would it be possible to…?"), closing with a next step.
Unit 2 · Meetings. Opening ("Let's get started"), giving opinions ("From my perspective…"), disagreeing politely ("I see your point, however…"), summarising ("So, to recap…").
Unit 3 · Customer calls. Clarifying ("Just to make sure I understand…"), managing expectations ("I can't promise that today, but I will…").
Vocabulary bank: deadline, follow up, escalate, workaround, stakeholder, deliverable, on track, behind schedule.

Exercise: rewrite the following message to be clear and polite — "We didn't get your file. Send it now or the project will be late."`,"path"),
 lang("en","Scenario: postponing a deadline with a client","Write an email asking a client for a one-week extension.",`Context: your team found a defect during testing. Delivery planned for Friday will move to next Friday.

Task: write an email (120–180 words) that explains the reason without blaming, proposes the new date, offers an interim update and asks for confirmation.
Useful phrases: "I'm writing to let you know…", "To ensure quality, we…", "We propose…", "Please let us know if this works for you."`,"scenario"),
 lang("en","Scenario: status meeting with stakeholders","Lead a 5-minute project update in English.",`Prepare three bullet points: progress, risks, decisions needed. Record yourself or present live to your reviewer.
Expressions: "We're on track with…", "The main risk is…", "We need a decision on… by…", "Any questions before we move on?"
Handling questions: "That's a good question — let me check and get back to you by Thursday", "If I understood correctly, you're asking whether…".
Comprehension check: after the update your reviewer asks two follow-up questions; answer them and confirm the agreed actions in one closing sentence.`,"scenario",SPEAK),
 lang("pt","Português profissional · rota para atendimento","E-mails e reuniões em português do Brasil para equipes de atendimento.",`Unidade 1 · E-mail: saudação ("Prezado(a)", "Olá, Ana"), objetivo ("Escrevo para…"), pedido ("Poderia, por gentileza…?"), encerramento ("Fico à disposição").
Unidade 2 · Reuniões: "Vamos começar?", "Na minha opinião…", "Concordo em parte, mas…", "Então, resumindo…".
Unidade 3 · Atendimento: "Entendo a sua situação", "Vou verificar e retorno até…", "Peço desculpas pelo transtorno".
Vocabulário: prazo, chamado, retorno, encaminhar, cobrança, fatura, cancelamento.

Exercício: responda a um cliente que recebeu uma fatura duplicada.`,"path",WRITING,["support","customer_success"]),
 lang("fr","Français professionnel · parcours réunions et e-mails","Communiquer avec des clients et partenaires francophones.",`Unité 1 · E-mail : « Madame, Monsieur, », « Je me permets de vous écrire au sujet de… », « Pourriez-vous… ? », « Dans l'attente de votre retour, je vous prie d'agréer… ».
Unité 2 · Réunions : « Commençons », « À mon avis… », « Je comprends, cependant… », « Pour résumer… ».
Vocabulaire : délai, devis, livrable, relancer, interlocuteur, ordre du jour.

Exercice : rédigez un e-mail pour confirmer une réunion et envoyer l'ordre du jour.`,"path"),
 lang("es","Español profesional para equipos internacionales","Correos y reuniones claras en español neutro.",`Unidad 1 · Correo: asunto específico, propósito en la primera línea, petición cortés («¿Podrías…?», «Te agradecería…»), cierre con siguiente paso.
Unidad 2 · Reuniones: «Empecemos», «Desde mi punto de vista…», «Entiendo, aunque…», «Para resumir…».
Unidad 3 · Registro: tú/usted según la relación y el país; evita regionalismos en comunicación escrita con clientes.

Ejercicio: reescribe un correo informal para enviarlo a la dirección de un cliente.`,"path"),
];
export const STARTER_CONTENT:readonly StarterItem[]=[...AI_READINESS,...LANGUAGE_PRO];
