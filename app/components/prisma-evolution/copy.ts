/** Fixed UI copy for the seasons screens. Story content comes translated from the server. */
export type SeasonLocale='es-MX'|'en';
const es={
 start:'Comienza la temporada',startNote:'El puesto elegido define la perspectiva de la historia; no cambia tus permisos ni tu puesto real.',
 perspective:'Perspectiva',experience:'Experiencia',consent:'Autorizo comparar este intento con otros intentos míos.',begin:'Iniciar',
 roles:{employee:'Empleado',team_leader:'Team Leader',admin:'Administrador'} as Record<string,string>,
 bands:{new:'Nuevo en el puesto',practiced:'Con experiencia',senior:'Experiencia amplia'} as Record<string,string>,
 yearTitle:'Tu año: mes 1 frente a mes 12',yearLabel:'Revisión del año',semesterTitle:'Tu semestre: meses 1–3 frente a 4–6',semesterLabel:'Revisión semestral',
 reflection:'Reflexión',reflectionLabel:'Reflexión del capítulo',lessons:'Aprendizajes',recommendation:'Recomendación:',mayReturn:'Esto puede volver:',month:'mes',
 chapterOf:(a:number,b:number)=>`Capítulo ${a} de ${b}`,newAttempt:'Nuevo intento',options:'Opciones',
 why:'¿Por qué eliges esto? (mínimo 10 caracteres)',confidence:(n:number)=>`Confianza: ${n} %`,decide:'Decidir',
 exploreTitle:'Explorar desde otro puesto',exploreNote:'Rejuega un capítulo terminado con tu mismo historial y otra perspectiva. No se guarda ni cambia tu intento.',
 chapter:'Capítulo',explore:'Explorar',asRole:(r:string)=>`Como ${r}`,exploreOptions:'Opciones en exploración',onlyThisRole:' · solo visible para este puesto',
 originalRoute:'Tu ruta original',exploredRoute:'Tu ruta en exploración',vsYours:'frente a tu ruta',
 hiddenOptions:(n:number)=>`Este puesto tenía ${n} opción(es) que tú no veías.`,exploreAgain:'Explorar de nuevo',exploreReason:'Exploración desde otra perspectiva.',
 metrics:{trust:'Confianza',capacity:'Capacidad',budget:'Presupuesto',risk:'Riesgo',evidence:'Evidencia',team:'Equipo',margin:'Margen',quality:'Calidad'} as Record<string,string>,
};
const en:typeof es={
 start:'Start the season',startNote:'The role you pick sets the story\'s perspective; it does not change your permissions or your real role.',
 perspective:'Perspective',experience:'Experience',consent:'I allow this attempt to be compared with my other attempts.',begin:'Start',
 roles:{employee:'Employee',team_leader:'Team Leader',admin:'Administrator'},
 bands:{new:'New in the role',practiced:'Experienced',senior:'Highly experienced'},
 yearTitle:'Your year: month 1 vs month 12',yearLabel:'Year review',semesterTitle:'Your half-year: months 1–3 vs 4–6',semesterLabel:'Half-year review',
 reflection:'Reflection',reflectionLabel:'Chapter reflection',lessons:'Lessons',recommendation:'Recommendation:',mayReturn:'This may come back:',month:'month',
 chapterOf:(a,b)=>`Chapter ${a} of ${b}`,newAttempt:'New attempt',options:'Options',
 why:'Why do you choose this? (at least 10 characters)',confidence:n=>`Confidence: ${n}%`,decide:'Decide',
 exploreTitle:'Explore from another role',exploreNote:'Replay a finished chapter with the same history and another perspective. Nothing is saved and your attempt does not change.',
 chapter:'Chapter',explore:'Explore',asRole:r=>`As ${r}`,exploreOptions:'Exploration options',onlyThisRole:' · only visible to this role',
 originalRoute:'Your original path',exploredRoute:'Your explored path',vsYours:'compared with your path',
 hiddenOptions:n=>`This role had ${n} option(s) you could not see.`,exploreAgain:'Explore again',exploreReason:'Exploring from another perspective.',
 metrics:{trust:'Trust',capacity:'Capacity',budget:'Budget',risk:'Risk',evidence:'Evidence',team:'Team',margin:'Margin',quality:'Quality'},
};
export function seasonCopy(locale:SeasonLocale){return locale==='en'?en:es;}
