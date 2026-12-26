import type {ToolLab} from './tool-labs';
import type {CompetencyKey} from './competency-matrix';
import type {CareerPositionKey} from './career-guidance';

/** Lote 5 · formación por puesto. Each skill is a short concept plus a drill graded on the server (Lote 4 engine). Practice, never official evidence. */
export const ROLE_SKILLS_VERSION='role-skills-v1';
export type SkillWeight='high'|'medium';
export type RoleSkill={lab:ToolLab;block:'communication'|'operations'|'revenue'|'responsibility';concept:string;competencies:CompetencyKey[];positions:Partial<Record<CareerPositionKey,SkillWeight>>};

const ALL_CUSTOMER:CareerPositionKey[]=['tech_support_l1','tech_support_l2','tech_support_l3','customer_support','onboarding','customer_success','account_manager','key_account_manager','sdr_bdr','account_executive','pre_sales'];
const w=(high:CareerPositionKey[],medium:CareerPositionKey[]=[])=>Object.fromEntries([...medium.map(k=>[k,'medium']),...high.map(k=>[k,'high'])]) as Partial<Record<CareerPositionKey,SkillWeight>>;

export const ROLE_SKILLS:RoleSkill[]=[
 {block:'communication',competencies:['communication','deescalation'],positions:w([...ALL_CUSTOMER,'manager_team_lead'],['project_manager','executive_assistant','administrative_assistant','developer']),
  concept:'Una buena respuesta confirma lo que entendiste, separa lo que sabes de lo que falta y compromete solo lo que controlas, con fecha y responsable.',
  lab:{key:'skill-customer-communication',tool:'Comunicación con el cliente',title:'Responder a un cliente molesto',
  intro:'Mensaje ficticio de Faro: «Es la tercera vez que falla la exportación y mañana presento al director». Elige cómo responder.',
  columns:[{label:'Elemento',kind:'text'},{label:'Dato disponible',kind:'text'}],
  rows:[['Incidentes previos','Dos en el mes, ambos resueltos'],['Causa actual','En diagnóstico'],['Solución temporal','Exportar por partes funciona']],
  tasks:[
   {kind:'choice',prompt:'¿Con qué abres la respuesta?',options:['Reconozco el impacto en su presentación y confirmo lo que entendí','Explico que el error no es frecuente'],answer:0,explanation:'Reconocer el impacto y confirmar el problema baja la tensión; minimizar el error la sube.'},
   {kind:'choice',prompt:'¿Qué compromiso puedes hacer hoy?',options:['Que mañana estará resuelto','La solución temporal ahora y una actualización con hora concreta'],answer:1,explanation:'La causa sigue en diagnóstico: solo puedes comprometer lo que controlas.'},
   {kind:'number',prompt:'¿Cuántas veces ha fallado la exportación este mes, contando la actual?',answer:3,tolerance:0,explanation:'Dos incidentes previos más el actual: 3. Citar el dato correcto muestra que revisaste el historial.'},
  ]}},
 {block:'communication',competencies:['diagnosis','communication'],positions:w(['customer_success','onboarding','account_executive','pre_sales','sdr_bdr','key_account_manager'],['account_manager','tech_support_l2','project_manager']),
  concept:'Discovery es entender la situación, el impacto y el criterio de éxito del cliente antes de proponer. Las preguntas abiertas dan contexto; las cerradas confirman.',
  lab:{key:'skill-discovery',tool:'Discovery',title:'Primera llamada de discovery',
  intro:'Notas ficticias de una llamada con el sponsor de Faro. Decide qué falta antes de proponer una solución.',
  columns:[{label:'Tema',kind:'text'},{label:'Lo que sabemos',kind:'text'}],
  rows:[['Situación','El reporte semanal tarda cinco días'],['Impacto','Sin cuantificar'],['Criterio de éxito','«Que sea más rápido»'],['Decisor','Por confirmar']],
  tasks:[
   {kind:'choice',prompt:'¿Qué pregunta te da más información sobre el impacto?',options:['¿Qué decisiones se retrasan mientras esperan el reporte?','¿Les gustaría un reporte más rápido?'],answer:0,explanation:'Una pregunta abierta sobre consecuencias revela el impacto; una cerrada solo obtiene un «sí».'},
   {kind:'number',prompt:'¿Cuántos temas de la tabla siguen sin un dato verificable?',answer:3,tolerance:0,explanation:'Impacto, criterio de éxito y decisor: 3. Solo la situación está descrita con un dato.'},
   {kind:'choice',prompt:'¿Cómo conviertes «que sea más rápido» en un criterio de éxito?',options:['Acordar una cifra y una fecha: reporte en dos días antes de fin de trimestre','Prometer que será mucho más rápido'],answer:0,explanation:'Un criterio de éxito es medible y tiene plazo; sin eso no se puede comprobar el valor.'},
  ]}},
 {block:'communication',competencies:['documentation','communication'],positions:w(['project_manager','executive_assistant','administrative_assistant','tech_support_l3','manager_team_lead'],[...ALL_CUSTOMER,'developer']),
  concept:'Un mensaje de trabajo pone primero la conclusión o la petición, luego el contexto mínimo y al final el siguiente paso con responsable y fecha.',
  lab:{key:'skill-professional-writing',tool:'Escritura profesional',title:'Correo de actualización',
  intro:'Borrador ficticio para el equipo de Faro sobre un retraso en la entrega del tablero. Mejora su estructura.',
  columns:[{label:'Párrafo del borrador',kind:'text'},{label:'Contenido',kind:'text'}],
  rows:[['1','Historia del proyecto desde el inicio'],['2','Problemas con la fuente de datos'],['3','La entrega se mueve al viernes 14'],['4','Necesitamos que aprueben el acceso a la fuente']],
  tasks:[
   {kind:'choice',prompt:'¿Qué debe ir primero?',options:['La nueva fecha y la aprobación que necesitas','La historia del proyecto'],answer:0,explanation:'Quien lee con prisa necesita la conclusión y la petición al inicio.'},
   {kind:'number',prompt:'¿Qué número de párrafo contiene la petición al lector?',answer:4,tolerance:0,explanation:'El párrafo 4 pide aprobar el acceso; enterrado al final, es fácil que nadie lo atienda.'},
   {kind:'choice',prompt:'¿Qué le falta a la petición?',options:['Un responsable y una fecha límite para aprobar','Más detalle sobre la historia del proyecto'],answer:0,explanation:'Sin responsable ni plazo, la petición no tiene dueño y el retraso puede repetirse.'},
  ]}},
 {block:'communication',competencies:['communication','collaboration'],positions:w(['customer_support','tech_support_l1','key_account_manager','executive_assistant'],[...ALL_CUSTOMER,'project_manager','manager_team_lead']),
  concept:'En equipos multilingües, la claridad vale más que el estilo: frases cortas, términos del glosario, fechas con zona horaria y una confirmación de lo acordado.',
  lab:{key:'skill-working-languages',tool:'Idiomas de trabajo',title:'Coordinar con un equipo en otro idioma',
  intro:'Reunión ficticia entre Faro en Ciudad de México y su equipo de soporte en Lisboa. Evita malentendidos.',
  columns:[{label:'Situación',kind:'text'},{label:'Detalle',kind:'text'}],
  rows:[['Hora acordada','«A las 9»'],['Diferencia horaria','Lisboa va 6 horas adelante'],['Término usado','«Corte» (cierre de datos)']],
  tasks:[
   {kind:'number',prompt:'Si la reunión es a las 9:00 en Ciudad de México, ¿a qué hora es en Lisboa?',answer:15,tolerance:0,explanation:'9 + 6 = 15:00 en Lisboa. Escribe siempre la hora con su zona para evitar el error.'},
   {kind:'choice',prompt:'¿Cómo evitas que «corte» se entienda como otra cosa?',options:['Uso el término del glosario y lo defino una vez en el mensaje','Uso una expresión coloquial más natural'],answer:0,explanation:'Las expresiones locales se traducen mal; un término definido se entiende igual en todos los idiomas.'},
   {kind:'choice',prompt:'¿Cómo cierras la reunión?',options:['Envío un resumen escrito con acuerdos, responsables y fechas con zona horaria','Confío en que todos entendieron'],answer:0,explanation:'Un resumen escrito permite que cada persona confirme en su idioma lo que se acordó.'},
  ]}},
 {block:'operations',competencies:['technical','communication','planning'],positions:w(['tech_support_l1','tech_support_l2','tech_support_l3','customer_support','developer'],['customer_success','onboarding','key_account_manager','manager_team_lead','project_manager']),
  concept:'En un incidente, primero se contiene y se comunica; la causa raíz viene después. Cada actualización dice qué pasa, a quién afecta, qué se hace y cuándo llega la siguiente.',
  lab:{key:'skill-incident-management',tool:'Manejo de incidentes',title:'Primera hora de un incidente',
  intro:'Incidente ficticio: el panel de Faro no carga para varias cuentas. Ordena la respuesta.',
  columns:[{label:'Minuto',kind:'number'},{label:'Evento',kind:'text'}],
  rows:[[0,'Primera alerta de error'],[10,'Cinco cuentas reportan el problema'],[25,'Se identifica un despliegue reciente'],[40,'Se revierte el despliegue']],
  tasks:[
   {kind:'choice',prompt:'En el minuto 10, ¿qué haces primero?',options:['Declarar el incidente, nombrar un responsable y avisar a las cuentas afectadas','Buscar la causa raíz antes de avisar'],answer:0,explanation:'Avisar pronto con lo que se sabe evita que cada cliente lo descubra por su cuenta.'},
   {kind:'number',prompt:'¿Cuántos minutos pasaron entre la primera alerta y la mitigación?',answer:40,tolerance:0,explanation:'De 0 a 40: 40 minutos. Ese tiempo se registra para el informe posterior.'},
   {kind:'choice',prompt:'¿Qué incluye el informe posterior?',options:['Línea de tiempo, causa, impacto y acciones con responsable para que no se repita','Quién cometió el error'],answer:0,explanation:'Un informe sin culpables se centra en el sistema y en acciones verificables.'},
  ]}},
 {block:'revenue',competencies:['data','communication','planning'],positions:w(['customer_success','account_manager','key_account_manager'],['onboarding','account_executive','manager_team_lead']),
  concept:'Una revisión trimestral (QBR) conecta el uso con los objetivos del cliente, muestra resultados con datos y acuerda prioridades para el siguiente trimestre.',
  lab:{key:'skill-qbr',tool:'QBR',title:'Preparar una revisión trimestral',
  intro:'Datos ficticios del trimestre de Faro. Prepara el mensaje central de la revisión.',
  columns:[{label:'Indicador',kind:'text'},{label:'Objetivo',kind:'number'},{label:'Resultado',kind:'number'}],
  rows:[['Usuarios activos',80,92],['Días para el reporte semanal',2,3],['Tickets críticos',0,1]],
  tasks:[
   {kind:'number',prompt:'¿Cuántos indicadores alcanzaron su objetivo?',answer:1,tolerance:0,explanation:'Solo usuarios activos (92 frente a 80). El reporte tarda 3 días frente a 2 y hubo un ticket crítico.'},
   {kind:'choice',prompt:'¿Cómo presentas el reporte que no llegó a la meta?',options:['Con el dato, la causa y el plan para el siguiente trimestre','Lo omito para que la revisión sea positiva'],answer:0,explanation:'Ocultar un resultado debilita la confianza; presentarlo con un plan la fortalece.'},
   {kind:'choice',prompt:'¿Con qué cierras la QBR?',options:['Dos o tres prioridades acordadas con responsable de cada lado','Una lista de todas las funciones nuevas del producto'],answer:0,explanation:'La QBR termina en acuerdos; una lista de funciones no conecta con los objetivos del cliente.'},
  ]}},
 {block:'revenue',competencies:['data','planning','negotiation'],positions:w(['account_executive','key_account_manager','account_manager'],['sdr_bdr','pre_sales','manager_team_lead','customer_success']),
  concept:'Un pronóstico separa lo comprometido (alta confianza y evidencia del cliente) del mejor escenario. Cada categoría depende de evidencia, no del optimismo.',
  lab:{key:'skill-forecast-categories',tool:'Forecast',title:'Clasificar el pronóstico',
  intro:'Oportunidades ficticias de fin de trimestre. Asígnalas a la categoría que justifica su evidencia.',
  columns:[{label:'Oportunidad',kind:'name'},{label:'Monto (MXN)',kind:'number'},{label:'Evidencia',kind:'text'}],
  rows:[['Norte Logística',100000,'Contrato en revisión legal del cliente'],['Rumbo Retail',80000,'Interés verbal del usuario, sin decisor'],['Cima Educación',60000,'Orden de compra firmada pendiente de alta']],
  tasks:[
   {kind:'choice',prompt:'¿Qué oportunidad no debería estar en «comprometido»?',options:['Norte Logística','Rumbo Retail','Cima Educación'],answer:1,explanation:'Sin decisor ni paso del cliente, Rumbo Retail es como mucho «mejor escenario».'},
   {kind:'number',prompt:'¿Cuál es el monto comprometido si incluyes solo Norte Logística y Cima Educación?',answer:160000,tolerance:0,explanation:'100 000 + 60 000 = 160 000. Ambas tienen un paso formal del cliente.'},
   {kind:'choice',prompt:'El director pide subir el pronóstico para cumplir la meta. ¿Qué haces?',options:['Mantengo las categorías y presento qué evidencia haría falta para mover cada oportunidad','Muevo Rumbo Retail a comprometido'],answer:0,explanation:'El pronóstico sirve para decidir; inflarlo traslada el problema al cierre del trimestre.'},
  ]}},
 {block:'revenue',competencies:['negotiation','diagnosis','data'],positions:w(['account_manager','key_account_manager','customer_success'],['account_executive','pre_sales','onboarding']),
  concept:'Upsell amplía lo que el cliente ya usa; cross-sell agrega un producto distinto. Ambos parten de un problema confirmado y de valor demostrado, no de una meta de venta.',
  lab:{key:'skill-expansion',tool:'Upsell y cross-sell',title:'Detectar una expansión responsable',
  intro:'Uso ficticio de la cuenta Faro. Decide qué propuesta tiene fundamento.',
  columns:[{label:'Señal',kind:'text'},{label:'Valor',kind:'number'}],
  rows:[['Licencias contratadas',50],['Licencias activas',49],['Solicitudes de acceso pendientes',12],['Consultas sobre facturación',4]],
  tasks:[
   {kind:'number',prompt:'¿Qué porcentaje de las licencias está en uso?',answer:98,tolerance:0.1,explanation:'49 / 50 = 98 %. Uso casi completo más solicitudes pendientes sugiere una necesidad real.'},
   {kind:'choice',prompt:'¿Qué propuesta tiene más fundamento?',options:['Upsell: más licencias para las 12 personas que esperan acceso','Cross-sell: el módulo de facturación porque hay 4 consultas'],answer:0,explanation:'Las 12 solicitudes son demanda confirmada; 4 consultas no prueban una necesidad de compra.'},
   {kind:'choice',prompt:'¿Cómo presentas la propuesta?',options:['Con el dato de uso, dos opciones y la decisión en manos del cliente','Como una oferta que vence mañana para cerrar rápido'],answer:0,explanation:'La presión artificial puede cerrar una venta y perder la renovación.'},
  ]}},
 {block:'revenue',competencies:['data','planning','deescalation'],positions:w(['customer_success','account_manager','key_account_manager'],['onboarding','customer_support','manager_team_lead']),
  concept:'La retención se gana antes de la renovación: se vigilan señales de riesgo, se actúa sobre la causa y se documenta un plan con fechas, no solo un descuento.',
  lab:{key:'skill-retention',tool:'Retención',title:'Cuenta en riesgo antes de renovar',
  intro:'Señales ficticias de Faro a 60 días de la renovación. Decide el plan.',
  columns:[{label:'Señal',kind:'text'},{label:'Hace 3 meses',kind:'number'},{label:'Hoy',kind:'number'}],
  rows:[['Usuarios activos semanales',45,30],['Tickets abiertos',2,7],['Reuniones con el sponsor',3,0]],
  tasks:[
   {kind:'number',prompt:'¿En qué porcentaje bajaron los usuarios activos semanales?',answer:33.3,tolerance:0.1,explanation:'(45 − 30) / 45 = 33.3 %. Una caída así a 60 días de renovar es una señal fuerte.'},
   {kind:'choice',prompt:'¿Cuál es el primer paso?',options:['Hablar con el sponsor para entender la causa de la caída','Ofrecer un descuento en la renovación'],answer:0,explanation:'Un descuento no resuelve la causa; sin sponsor activo, ni siquiera sabes cuál es.'},
   {kind:'choice',prompt:'¿Qué debe incluir el plan de rescate?',options:['Causa, acciones con responsable de cada lado, fechas y una señal que confirme la mejora','Una promesa de mejor servicio'],answer:0,explanation:'Un plan verificable permite saber antes de la renovación si está funcionando.'},
  ]}},
 {block:'responsibility',competencies:['technical','documentation','planning'],positions:w(['developer','tech_support_l2','tech_support_l3','project_manager','executive_assistant'],[...ALL_CUSTOMER,'administrative_assistant','manager_team_lead']),
  concept:'La IA acelera borradores y análisis, pero la responsabilidad sigue siendo tuya: no compartas datos sensibles sin autorización, verifica cada dato y di cuándo usaste IA si importa.',
  lab:{key:'skill-applied-ai',tool:'IA aplicada',title:'Usar IA en el trabajo con criterio',
  intro:'Un asistente de IA redactó un resumen ficticio para Faro. Revísalo antes de enviarlo.',
  columns:[{label:'Afirmación del resumen',kind:'text'},{label:'¿Se puede verificar?',kind:'text'}],
  rows:[['El reporte bajó de 5 a 2 días','Sí, en el tablero'],['El 95 % de los usuarios está satisfecho','No hay encuesta'],['La causa fue la nueva integración','Sin confirmar']],
  tasks:[
   {kind:'number',prompt:'¿Cuántas afirmaciones puedes enviar tal como están?',answer:1,tolerance:0,explanation:'Solo la primera tiene fuente. Las otras dos deben quitarse o marcarse como hipótesis.'},
   {kind:'choice',prompt:'¿Qué puedes pegar en un asistente de IA externo sin autorización?',options:['Un texto sin datos personales ni confidenciales del cliente','La lista de usuarios de Faro con sus correos'],answer:0,explanation:'Los datos personales y confidenciales solo se usan en herramientas aprobadas para ello.'},
   {kind:'choice',prompt:'El cliente pregunta de dónde sale el 95 %. ¿Qué respondes?',options:['Que no hay medición que lo respalde y lo retiro del resumen','Que es una estimación del equipo'],answer:0,explanation:'Inventar el origen de un dato convierte un error de la IA en un engaño tuyo.'},
  ]}},
 {block:'responsibility',competencies:['planning','documentation'],positions:w(['project_manager','administrative_assistant','executive_assistant'],['tech_support_l3','developer','account_manager','key_account_manager','manager_team_lead','customer_success']),
  concept:'GRC (gobierno, riesgo y cumplimiento) pide que cada riesgo tenga dueño, probabilidad, impacto y un control verificable, y que las excepciones queden aprobadas y registradas.',
  lab:{key:'skill-grc-basics',tool:'GRC',title:'Priorizar riesgos con una matriz',
  intro:'Registro ficticio de riesgos del proyecto Faro con probabilidad e impacto del 1 al 5.',
  columns:[{label:'Riesgo',kind:'text'},{label:'Probabilidad',kind:'number'},{label:'Impacto',kind:'number'}],
  rows:[['Acceso compartido con contraseña común',4,5],['Proveedor sin contrato firmado',2,4],['Reporte sin respaldo',3,2]],
  tasks:[
   {kind:'number',prompt:'¿Cuál es la puntuación (probabilidad × impacto) del riesgo más alto?',answer:20,tolerance:0,explanation:'Acceso compartido: 4 × 5 = 20, frente a 8 y 6.'},
   {kind:'choice',prompt:'¿Qué control atiende el riesgo más alto?',options:['Cuentas individuales con permisos mínimos y revisión periódica de accesos','Cambiar la contraseña común cada año'],answer:0,explanation:'Cuentas individuales permiten saber quién hizo qué y retirar accesos sin afectar a todos.'},
   {kind:'choice',prompt:'El cliente pide una excepción temporal al control. ¿Qué haces?',options:['La documento con responsable, motivo, fecha de vencimiento y aprobación','La acepto de palabra para no frenar el proyecto'],answer:0,explanation:'Una excepción sin registro ni vencimiento se vuelve permanente sin que nadie lo decida.'},
  ]}},
];
export const ROLE_SKILL_BLOCKS={communication:'Comunicación',operations:'Operación',revenue:'Ingresos y cartera',responsibility:'IA y cumplimiento'} as const;
export const ROLE_SKILLS_COPY={
 title:'Formación por puesto',
 intro:'Once habilidades transversales con práctica calificada en el servidor. Tu puesto define cuáles son prioritarias.',
 notice:'Datos ficticios. Es práctica para medir tu avance; no es una evaluación, una competencia validada ni un diploma.',
 position:'Puesto',
 noPosition:'Aún no tienes puesto de aprendizaje. Elige uno en Formación por rol para ver tus prioridades; mientras tanto se muestran todas las habilidades.',
 choosePosition:'Elegir puesto',
 map:'Tu mapa por puesto',
 mapSummary:'{0} de {1} habilidades prioritarias dominadas',
 priority:'Prioritaria',
 recommended:'Recomendada',
 optional:'Opcional para tu puesto',
 concept:'Idea clave',
 competencies:'Competencias',
} as const;

/** 5.1 · position map: high first, then medium, then the rest. */
export function skillsForPosition(position:string|null){
 const rank=(s:RoleSkill)=>{const v=position?s.positions[position as CareerPositionKey]:undefined;return v==='high'?0:v==='medium'?1:2;};
 return ROLE_SKILLS.map(skill=>({skill,weight:(position?skill.positions[position as CareerPositionKey]:undefined)??null})).sort((a,b)=>rank(a.skill)-rank(b.skill));
}
export const prioritySkillKeys=(position:string|null)=>position?ROLE_SKILLS.filter(s=>s.positions[position as CareerPositionKey]==='high').map(s=>s.lab.key):[];
