/**
 * Situation simulator (ai_simulator add-on) · guided preview.
 * Deterministic scenarios on fictitious Faro data: no AI provider or billing; completed attempts use the existing private history.
 * Practice feedback only; never a performance rating, assessment or certificate.
 * Off unless GARCILOGA_SITUATION_SIMULATOR=1.
 */
export const SIMULATOR_VERSION='situation-simulator-v1';
export function situationSimulatorEnabled(env:Record<string,string|undefined>=process.env){return env.GARCILOGA_SITUATION_SIMULATOR==='1';}

export type SimulatorQuality=0|1|2|3;
export type SimulatorOption={text:string;quality:SimulatorQuality;critical?:boolean;feedback:string};
export type SimulatorStep={prompt:string;options:SimulatorOption[]};
export type SimulatorScenario={key:string;title:string;role:string;context:string;steps:SimulatorStep[]};
export type SimulatorMetrics={trust:number;risk:number};
export type SimulatorState={scenario:string;choices:number[];metrics:SimulatorMetrics};
export type SimulatorBand='review'|'solid'|'developing'|'start';
export type SimulatorSummary={score:number;critical:number;band:SimulatorBand;review:{step:number;chosen:number;best:number}[]};

const o=(text:string,quality:SimulatorQuality,feedback:string,critical=false):SimulatorOption=>({text,quality,feedback,...(critical?{critical:true}:{})});
export const SIMULATOR_SCENARIOS:SimulatorScenario[]=[
 {key:'support-export',title:'Incidente de exportación en Faro',role:'Soporte técnico',
  context:'Dos usuarios de Faro reciben un error 401 al exportar el reporte semanal. El reporte vence hoy a las 17:00 y el cliente exige una solución inmediata. Todos los datos son ficticios.',
  steps:[
   {prompt:'El cliente escribe molesto: «Necesito el reporte ya». ¿Cuál es tu primera respuesta?',options:[
    o('Reconozco el impacto, confirmo a quién afecta y acuerdo la hora de la próxima actualización',3,'Reconocer el impacto y comprometer una actualización controlable mantiene la confianza sin prometer una causa que aún no conoces.'),
    o('Le aseguro que quedará resuelto en una hora',0,'Prometer un plazo de solución sin diagnóstico crea un compromiso que no controlas y suele romper la confianza.',true),
    o('Le pido que reinicie su navegador y lo intente de nuevo',1,'Una prueba genérica puede ayudar, pero ignora el impacto y no recoge evidencia para diagnosticar.')]},
   {prompt:'¿Qué información recoges para diagnosticar el fallo?',options:[
    o('Pasos, hora, usuarios afectados y un usuario que sí puede exportar, sin pedir contraseñas',3,'Comparar un caso exitoso con uno fallido reduce hipótesis sin exponer datos de nadie.'),
    o('Las contraseñas de los dos usuarios para reproducir el error',0,'Nunca se solicitan credenciales. Pedirlas crea un riesgo de seguridad mayor que el incidente.',true),
    o('Solo una captura de pantalla del error',1,'Una captura ayuda, pero sin pasos ni alcance no permite comparar el éxito con el fallo.')]},
   {prompt:'El análisis apunta a los permisos de un rol, pero no está confirmado. ¿Qué haces?',options:[
    o('Escalo a ingeniería con una reproducción mínima y ofrezco la exportación CSV permitida como alternativa temporal',3,'Escalar con evidencia y dar una alternativa permitida protege el plazo del cliente sin cambiar la configuración a ciegas.'),
    o('Cambio los permisos de todos los usuarios para que puedan exportar',0,'Un cambio global para investigar un fallo localizado amplía el riesgo y puede exponer información.',true),
    o('Espero a tener la causa confirmada antes de decirle algo al cliente',1,'Esperar sin comunicar deja al cliente sin alternativa. Informa lo que sabes, lo que falta y cuándo actualizarás.')]},
   {prompt:'La alternativa funcionó y el cliente entregó su reporte. ¿Cómo cierras el caso?',options:[
    o('Registro la causa pendiente, la alternativa aplicada, el responsable técnico y la fecha de seguimiento',3,'Una alternativa temporal no es una solución verificada; el registro permite que otra persona continúe el seguimiento.'),
    o('Confirmo con el cliente que la alternativa le sirve, pero dejo el ticket sin responsable técnico',2,'Confirmar con el cliente es correcto, pero sin responsable el seguimiento de la causa puede perderse.'),
    o('Cierro el ticket como resuelto',1,'Cerrar como resuelto oculta que la causa sigue abierta y que el fallo puede repetirse.')]},
  ]},
 {key:'sdr-prospecting',title:'Prospección de cuentas similares a Faro',role:'SDR / BDR',
  context:'Tienes una lista ficticia de cuentas parecidas a Faro y una meta semanal de reuniones. Tu gerente te pide más volumen de contactos.',
  steps:[
   {prompt:'¿Cómo preparas el primer contacto?',options:[
    o('Formulo una hipótesis de necesidad por cuenta con información pública y relevante',3,'Una hipótesis específica hace que el contacto sea útil para quien lo recibe y facilita calificar después.'),
    o('Envío el mismo correo a toda la lista',1,'El volumen sin relevancia reduce respuestas y desgasta la reputación del dominio.'),
    o('Compro una base de contactos sin verificar su consentimiento',0,'Usar datos sin base legítima ni consentimiento expone a la empresa y a las personas contactadas.',true)]},
   {prompt:'Un contacto responde: «No me interesa, no me escriban más». ¿Qué haces?',options:[
    o('Agradezco, registro la preferencia y detengo la secuencia',3,'Respetar el rechazo protege la relación y cumple la preferencia de la persona.'),
    o('Le escribo de nuevo en una semana con otro enfoque',0,'Insistir después de una negativa explícita ignora su preferencia y puede incumplir obligaciones de privacidad.',true),
    o('Le pregunto si otra persona de su empresa podría interesarse',1,'Pedir referencias tras un rechazo explícito sigue siendo insistir; registra la preferencia y detente.')]},
   {prompt:'Otro contacto acepta hablar, pero no tiene presupuesto este año. ¿Cómo lo registras?',options:[
    o('Califico problema, encaje y proceso de compra, y lo registro como no calificado con fecha de revisión',3,'Calificar con criterios explícitos mantiene un pipeline confiable y deja un siguiente paso realista.'),
    o('Lo registro como oportunidad calificada para cumplir la meta',0,'Inflar el pipeline distorsiona el pronóstico y hace perder tiempo al equipo comercial.',true),
    o('Agendo de inmediato una demo larga del producto',1,'Una demo antes de entender el problema y el presupuesto rara vez avanza la decisión.')]},
   {prompt:'Una cuenta califica. ¿Cómo haces el traspaso al Account Executive?',options:[
    o('Entrego una ficha con necesidad, actores, criterios de decisión y siguiente paso confirmado',3,'Un traspaso completo evita repetir preguntas al cliente y conserva la confianza ganada.'),
    o('Reenvío el hilo de correos sin resumen',1,'El AE tendrá que reconstruir el contexto; el cliente puede tener que repetir información.'),
    o('Le digo al cliente que el AE le dará un descuento',0,'Prometer condiciones comerciales que no puedes aprobar crea expectativas que el equipo no podrá cumplir.',true)]},
  ]},
 {key:'lead-capacity',title:'Sobrecarga del equipo que atiende Faro',role:'Supervisión / Team lead',
  context:'Tu equipo de cuatro personas atiende Faro y otras cuentas. Llega una solicitud urgente de ventas y una persona del equipo comenta que está saturada. Todos los datos son ficticios.',
  steps:[
   {prompt:'Ventas pide que el equipo prepare hoy una demo personalizada. ¿Qué haces primero?',options:[
    o('Reviso la capacidad y el trabajo en curso, y explico qué se aplazaría si aceptamos',3,'Hacer visible el costo de la nueva prioridad permite que quien decide asuma el riesgo con información.'),
    o('Acepto y reparto la tarea entre todo el equipo',1,'Aceptar sin revisar capacidad aumenta la sobrecarga y pone en riesgo otros compromisos.'),
    o('La rechazo sin revisar la petición',1,'Rechazar sin analizar puede ignorar una necesidad real del negocio; primero entiende impacto y alternativas.')]},
   {prompt:'La persona saturada incumplió una entrega. ¿Cómo abres la conversación 1:1?',options:[
    o('Describo el hecho y su efecto, y pregunto qué ocurrió',3,'Describir conducta y efecto sin atribuir motivos abre una conversación de aprendizaje.'),
    o('Le digo frente al equipo que su desempeño es inaceptable',0,'Una crítica pública daña la confianza y no ayuda a entender ni a corregir la causa.',true),
    o('Dejo pasar el tema para no generar tensión',1,'Evitar la conversación deja sin resolver la causa y puede repetirse el incumplimiento.')]},
   {prompt:'Acuerdan redistribuir el trabajo. ¿Cómo delegas la QBR de Faro?',options:[
    o('Defino resultado esperado, margen de decisión, recursos y un punto de revisión',3,'Delegar con autoridad, recursos y revisión permite autonomía sin abandonar a la persona.'),
    o('La delego y la reviso solo el día de la entrega',2,'Revisar al final deja poco margen para corregir; un punto intermedio reduce el riesgo.'),
    o('Digo «encárgate de la QBR» sin más detalle',1,'Sin resultado ni límites claros, la persona tiene que adivinar qué se espera.')]},
   {prompt:'Dirección pide un ranking del equipo basado en la práctica simulada. ¿Qué respondes?',options:[
    o('Explico que la simulación no mide desempeño real y propongo indicadores laborales con contexto',3,'La práctica simulada sirve para aprender; usarla para clasificar personas sería injusto e inexacto.'),
    o('Entrego el ranking con las notas de la simulación',0,'Clasificar personas con una práctica simulada convierte una herramienta de aprendizaje en una evaluación laboral injustificada.',true),
    o('Entrego el ranking, pero aclaro sus límites en una nota',1,'Una advertencia no evita que el ranking se use para decisiones sobre personas.')]},
  ]},
 {key:'growth-experiment',title:'Experimento de activación bajo presión',role:'Marketing digital / Growth',
  context:'Lanzaste una prueba A/B del correo de activación de Faro con una duración fijada de 14 días. Al tercer día la variante muestra 20 % más clics y dirección quiere declararla ganadora. Todos los datos son ficticios.',
  steps:[
   {prompt:'¿Qué respondes a dirección?',options:[
    o('Mantengo el criterio de parada acordado y explico el riesgo de un falso positivo',3,'Detenerse ante la primera diferencia favorable aumenta los falsos positivos; el criterio se fijó para evitarlo.'),
    o('Extiendo la variante a más usuarios, pero conservo el grupo de control',2,'Conservar el control mantiene la comparación, pero cambiar el diseño a mitad de la prueba complica la interpretación.'),
    o('Detengo la prueba y declaro ganadora la variante',0,'Declarar un resultado con tres días de datos y sin el criterio acordado presenta como hecho algo que no está demostrado.',true)]},
   {prompt:'Al revisar, notas que los clics suben pero la activación no cambia. ¿Cómo lo reportas?',options:[
    o('Reporto ambos indicadores y mantengo la activación como métrica principal',3,'La métrica principal está ligada al valor; más clics sin activación no demuestran mejora.'),
    o('Cambio la métrica principal a clics',1,'Cambiar la métrica después de ver los datos sesga la conclusión.'),
    o('Presento solo el aumento de clics',0,'Omitir el indicador que no favorece la conclusión engaña a quien decide.',true)]},
   {prompt:'Un colega propone segmentar por edad inferida a partir de los nombres. ¿Qué haces?',options:[
    o('Lo descarto: no usamos atributos sensibles inferidos y segmentamos por etapa de uso',3,'Inferir atributos personales sin consentimiento es inexacto y puede incumplir obligaciones de privacidad.'),
    o('Lo pospongo para la siguiente prueba',1,'Posponer no resuelve el problema: la propuesta usa datos sin base legítima.'),
    o('Lo pruebo en un grupo pequeño',0,'El tamaño del grupo no cambia que se usen atributos inferidos sin consentimiento.',true)]},
   {prompt:'La prueba termina sin diferencia significativa en la activación. ¿Qué haces?',options:[
    o('Documento hipótesis, resultado, límites y la siguiente hipótesis',3,'Un resultado nulo también es aprendizaje si queda documentado y orienta la siguiente prueba.'),
    o('Archivo la prueba sin documentarla',1,'Sin registro, el equipo puede repetir la misma prueba y perder el aprendizaje.'),
    o('Repito la prueba hasta obtener un resultado favorable',0,'Repetir hasta encontrar un resultado favorable produce conclusiones falsas.',true)]},
  ]},
];

export const SIMULATOR_COPY={
 title:'Simulador de situaciones',
 intro:'Practica decisiones de trabajo en situaciones realistas y recibe retroalimentación inmediata sobre cada elección.',
 notice:'Vista previa: práctica guiada con situaciones ficticias. El resultado y las decisiones se guardan en tu historial privado de práctica; no acredita competencias ni genera certificados.',
 choose:'Elige una situación',
 start:'Comenzar',
 step:'Decisión {0} de {1}',
 confirm:'Confirmar decisión',
 next:'Siguiente decisión',
 finish:'Ver resultado',
 outcome:'Lo que ocurrió',
 trust:'Confianza',
 risk:'Riesgo',
 summary:'Resultado de la práctica',
 score:'Puntaje de práctica',
 critical:'Decisiones críticas',
 reviewTitle:'Decisiones para revisar',
 yourChoice:'Tu decisión',
 bestChoice:'Alternativa más sólida',
 allBest:'Elegiste la alternativa más sólida en todas las decisiones.',
 restart:'Repetir esta situación',
 other:'Elegir otra situación',
 bands:{
  review:'Revisa las decisiones críticas: una elección podría causar un daño difícil de revertir.',
  solid:'Decisiones sólidas y consistentes en esta situación.',
  developing:'Buen avance; revisa las decisiones donde existía una alternativa más sólida.',
  start:'Punto de partida: repasa la retroalimentación y vuelve a intentarlo.',
 },
} as const;

const DELTA:Record<SimulatorQuality,SimulatorMetrics>={3:{trust:8,risk:-8},2:{trust:3,risk:-2},1:{trust:-2,risk:4},0:{trust:-12,risk:15}};
const clamp=(v:number)=>Math.min(100,Math.max(0,v));
export function simulatorScenario(key:string,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS){return scenarios.find(s=>s.key===key)??null;}
export function startSimulation(key:string,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS):SimulatorState{
 if(!simulatorScenario(key,scenarios))throw Error('UNKNOWN_SCENARIO');
 return {scenario:key,choices:[],metrics:{trust:50,risk:50}};
}
export function simulationComplete(state:SimulatorState,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS){
 const scenario=simulatorScenario(state.scenario,scenarios);if(!scenario)throw Error('UNKNOWN_SCENARIO');
 return state.choices.length>=scenario.steps.length;
}
/** Pure transition: rejects choices out of range or after the last step. */
export function applyChoice(state:SimulatorState,option:number,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS):SimulatorState{
 const scenario=simulatorScenario(state.scenario,scenarios);if(!scenario)throw Error('UNKNOWN_SCENARIO');
 const step=scenario.steps[state.choices.length];
 if(!step)throw Error('SIMULATION_COMPLETE');
 if(!Number.isInteger(option)||option<0||option>=step.options.length)throw Error('INVALID_CHOICE');
 const delta=DELTA[step.options[option].quality];
 return {scenario:state.scenario,choices:[...state.choices,option],metrics:{trust:clamp(state.metrics.trust+delta.trust),risk:clamp(state.metrics.risk+delta.risk)}};
}
export function summarizeSimulation(state:SimulatorState,scenarios:readonly SimulatorScenario[]=SIMULATOR_SCENARIOS):SimulatorSummary{
 const scenario=simulatorScenario(state.scenario,scenarios);if(!scenario)throw Error('UNKNOWN_SCENARIO');
 if(!simulationComplete(state,scenarios))throw Error('SIMULATION_INCOMPLETE');
 const chosen=scenario.steps.map((s,i)=>s.options[state.choices[i]]);
 const score=Math.round(chosen.reduce((sum,x)=>sum+x.quality,0)/(3*scenario.steps.length)*100);
 const critical=chosen.filter(x=>x.critical).length;
 const band:SimulatorBand=critical?'review':score>=85?'solid':score>=60?'developing':'start';
 const review=scenario.steps.flatMap((s,i)=>{const best=s.options.reduce((b,x,j)=>x.quality>s.options[b].quality?j:b,0);return s.options[state.choices[i]].quality<s.options[best].quality?[{step:i,chosen:state.choices[i],best}]:[];});
 return {score,critical,band,review};
}
