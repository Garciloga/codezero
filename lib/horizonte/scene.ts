/** Horizonte (móvil): decisiones puras de la escena. Nunca calcula ni inventa horas trabajadas. */
export type SceneMode='dia'|'pausa'|'noche';
export type ClockPhase='off'|'work'|'break'|'done';
export type HorizonteLocale='es'|'en'|'pt'|'fr';

const isNight=(hour:number)=>hour<6||hour>=19;

/** El reloj manda; sin jornada abierta, el paisaje sigue la hora del teléfono. */
export function sceneMode(phase:ClockPhase|null,hour:number|null):SceneMode{
 if(phase==='break')return 'pausa';
 if(phase==='done')return 'noche';
 if(phase==='work')return 'dia';
 return hour!==null&&isNight(hour)?'noche':'dia';
}

/** Avance del turno asignado (0–1). Sin turno válido devuelve null. */
export function shiftProgress(shift:{startUtc:string;endUtc:string}|null|undefined,now:number):number|null{
 if(!shift)return null;
 const start=Date.parse(shift.startUtc),end=Date.parse(shift.endUtc);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;
 return Math.min(1,Math.max(0,(now-start)/(end-start)));
}

/** Grados del sol: de -75 (amanece) a 75 (se pone). La luna queda fija en 24. */
export function sunAngle(mode:SceneMode,progress:number|null,hour:number|null):number{
 if(mode==='noche')return 24;
 const part=progress??(hour===null?.35:Math.min(1,Math.max(0,(hour-6)/13)));
 return Math.round(part*150-75);
}

export function clockHm(totalSeconds:number):string{
 const s=Math.max(0,Math.floor(totalSeconds));
 return Math.floor(s/3600)+':'+String(Math.floor(s%3600/60)).padStart(2,'0');
}
export function clockHms(totalSeconds:number):string{
 const s=Math.max(0,Math.floor(totalSeconds));
 return clockHm(s)+':'+String(s%60).padStart(2,'0');
}

/** Pausas: minutos y segundos hasta la primera hora. */
export function clockShort(totalSeconds:number):string{
 const s=Math.max(0,Math.floor(totalSeconds));
 return s>=3600?clockHms(s):Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}

export type DayEvent={type:string;at:string};
export type DaySegment={kind:'work'|'break'|'left';from:number;to:number};
/** Tramos reales a partir de las marcas aceptadas; «left» es lo que resta del turno asignado. */
export function daySegments(events:DayEvent[],shiftEnd:string|null|undefined,now:number):DaySegment[]{
 const marks=events.map(e=>({type:e.type,at:Date.parse(e.at)})).filter(e=>Number.isFinite(e.at)&&e.at<=now).sort((a,b)=>a.at-b.at);
 const out:DaySegment[]=[];
 let open:{kind:'work'|'break';from:number}|null=null;
 const close=(to:number)=>{if(open&&to>open.from)out.push({kind:open.kind,from:open.from,to});};
 for(const mark of marks){
  const kind=mark.type==='BREAK_START'?'break':mark.type==='CLOCK_IN'||mark.type==='BREAK_END'?'work':null;
  close(mark.at);open=kind?{kind,from:mark.at}:null;
 }
 close(now);
 const end=shiftEnd?Date.parse(shiftEnd):NaN;
 if(open&&Number.isFinite(end)&&end>now)out.push({kind:'left',from:now,to:end});
 return out;
}

const COPY={
 es:{morning:'Buen día',afternoon:'Buenas tardes',night:'Buenas noches',pause:'Respira',done:'Hasta mañana',day:'Mi día',
  off:'Fuera de turno',work:'Trabajando',rest:'En descanso',meal:'En comida',ended:'Jornada terminada',loading:'Consultando tu jornada…',
  payable:'Tiempo pagable de hoy, aprox.',stretch:'Tramo actual',next:'Tu turno',today:'Hoy',shiftEnds:'Tu turno termina a las',
  clockIn:'Registrar entrada',clockOut:'Registrar salida',eat:'Iniciar comida',pauseCta:'Descansar',resume:'Reanudar jornada',
  marks:'Tus marcas de hoy',noMarks:'Sin marcas en esta jornada.',week:'Tu semana',weekNote:'Días anteriores de esta semana, sin contar hoy.',of:'de',extra:'Tiempo extra calculado',
  in:'Entrada',pauseStart:'Inicio de pausa',pauseEnd:'Jornada reanudada',out:'Salida',
  bar:'Trabajo, pausas y lo que falta del turno',barWork:'Trabajo',barBreak:'Pausa',barLeft:'Falta',
  history:'Mi asistencia',records:'Historial',overtime:'Horas extra',team:'Mi equipo',guide:'Guía de asistencia',links:'Más de tu jornada',camera:'Escanea el QR de tu sucursal con la cámara al registrar entrada o salida.',noBreaks:'Aún no hay descansos configurados para esta jornada.'},
 en:{morning:'Good morning',afternoon:'Good afternoon',night:'Good evening',pause:'Take a breath',done:'See you tomorrow',day:'My day',
  off:'Off shift',work:'Working',rest:'On a break',meal:'At lunch',ended:'Workday finished',loading:'Checking your workday…',
  payable:'Payable time today, approx.',stretch:'Current stretch',next:'Your shift',today:'Today',shiftEnds:'Your shift ends at',
  clockIn:'Clock in',clockOut:'Clock out',eat:'Start lunch',pauseCta:'Take a break',resume:'Resume work',
  marks:'Today’s records',noMarks:'No records for this workday.',week:'Your week',weekNote:'Previous days this week, not counting today.',of:'of',extra:'Calculated overtime',
  in:'Clock in',pauseStart:'Break started',pauseEnd:'Work resumed',out:'Clock out',
  bar:'Work, breaks and what is left of the shift',barWork:'Work',barBreak:'Break',barLeft:'Left',
  history:'My attendance',records:'History',overtime:'Overtime',team:'My team',guide:'Attendance guide',links:'More about your workday',camera:'Scan your branch QR code with the camera when you clock in or out.',noBreaks:'No breaks are set up for this workday yet.'},
 pt:{morning:'Bom dia',afternoon:'Boa tarde',night:'Boa noite',pause:'Respire',done:'Até amanhã',day:'Meu dia',
  off:'Fora do turno',work:'Trabalhando',rest:'Em descanso',meal:'Em almoço',ended:'Jornada encerrada',loading:'Consultando sua jornada…',
  payable:'Tempo remunerável de hoje, aprox.',stretch:'Trecho atual',next:'Seu turno',today:'Hoje',shiftEnds:'Seu turno termina às',
  clockIn:'Registrar entrada',clockOut:'Registrar saída',eat:'Iniciar almoço',pauseCta:'Fazer pausa',resume:'Retomar jornada',
  marks:'Seus registros de hoje',noMarks:'Sem registros nesta jornada.',week:'Sua semana',weekNote:'Dias anteriores desta semana, sem contar hoje.',of:'de',extra:'Hora extra calculada',
  in:'Entrada',pauseStart:'Início da pausa',pauseEnd:'Jornada retomada',out:'Saída',
  bar:'Trabalho, pausas e o que falta do turno',barWork:'Trabalho',barBreak:'Pausa',barLeft:'Falta',
  history:'Minha presença',records:'Histórico',overtime:'Horas extras',team:'Minha equipe',guide:'Guia de presença',links:'Mais da sua jornada',camera:'Escaneie o QR da sua unidade com a câmera ao registrar entrada ou saída.',noBreaks:'Ainda não há pausas configuradas para esta jornada.'},
 fr:{morning:'Bonjour',afternoon:'Bon après-midi',night:'Bonsoir',pause:'Respirez',done:'À demain',day:'Ma journée',
  off:'Hors service',work:'Au travail',rest:'En pause',meal:'En pause repas',ended:'Journée terminée',loading:'Consultation de votre journée…',
  payable:'Temps payable du jour, env.',stretch:'Séquence en cours',next:'Votre service',today:'Aujourd’hui',shiftEnds:'Votre service se termine à',
  clockIn:'Pointer l’arrivée',clockOut:'Pointer la sortie',eat:'Commencer le repas',pauseCta:'Prendre une pause',resume:'Reprendre le travail',
  marks:'Vos pointages du jour',noMarks:'Aucun pointage pour cette journée.',week:'Votre semaine',weekNote:'Jours précédents de cette semaine, hors aujourd’hui.',of:'sur',extra:'Heures supplémentaires calculées',
  in:'Arrivée',pauseStart:'Début de pause',pauseEnd:'Reprise du travail',out:'Sortie',
  bar:'Travail, pauses et reste du service',barWork:'Travail',barBreak:'Pause',barLeft:'Reste',
  history:'Ma présence',records:'Historique',overtime:'Heures supplémentaires',team:'Mon équipe',guide:'Guide de présence',links:'En savoir plus sur votre journée',camera:'Scannez le QR de votre site avec la caméra à l’arrivée et à la sortie.',noBreaks:'Aucune pause n’est encore configurée pour cette journée.'},
} as const;
export type HorizonteCopy=Record<keyof typeof COPY['es'],string>;
export function horizonteCopy(locale:string):HorizonteCopy{return COPY[locale as HorizonteLocale]??COPY.es;}
export function greetingFor(copy:HorizonteCopy,phase:ClockPhase|null,hour:number|null):string{
 if(phase==='break')return copy.pause;
 if(phase==='done')return copy.done;
 if(hour===null)return copy.morning;
 return isNight(hour)?copy.night:hour>=12?copy.afternoon:copy.morning;
}
