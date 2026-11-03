/**
 * Prisma · role-specific longitudinal decision trees (authoring candidate, OFF).
 *
 * One distinct six-chapter arc for every canonical CareerPositionKey. Episodes
 * have profession-specific dilemmas, operational metric and actions; a decision
 * can plant debt that changes available choices two chapters later.
 *
 * These are fictional training simulations, not employment performance or
 * competency evidence. They are NOT routed to a public API until editorial,
 * security, auth/RLS and E2E release gates pass.
 */
import {POSITION_WEIGHTS, type CareerPositionKey} from '../career-guidance.ts';
import type {AuthoredChapter, AuthoredChoice, AuthoredNode, Domain, FutureHook} from './narrative/types.ts';
import type {ReplayedChapter} from './narrative/season-runtime.ts';
import {projectCausalGraph} from './causal-graph.ts';
import {DIFFICULTY_LEVELS,LONG_SHADOW_MONTHS,positionProfile,type DifficultyLevel} from './position-profiles.ts';

export const POSITION_TREE_VERSION = 1;
export const POSITION_TREE_STAGES = 6;
export const POSITION_TREE_MIN_AGGREGATE = 5;
const T = (s: string) => ({'es-MX': s} as const);

type RoleBrief = {
  name: string; metric: string; goal: string; pressure: string;
  domain: Domain; actions: readonly [string,string,string];
  dilemmas: readonly [string,string,string,string,string,string];
};

/** Editorially distinct settings, not a token-swapped common scenario. */
const BRIEFS: Record<CareerPositionKey, RoleBrief> = {
  developer: {name:'Desarrollo de software',metric:'reliability',goal:'integridad de las entregas',pressure:'fecha de lanzamiento',domain:'operations',
    actions:['reproducir el fallo y escribir una prueba','publicar un parche sin prueba de regresión','negociar el alcance con producto'],
    dilemmas:['un error intermitente en pagos','deuda técnica en autenticación','una dependencia vulnerable','una migración irreversible','una caída bajo tráfico pico','la recuperación de una arquitectura heredada']},
  tech_support_l1:{name:'Soporte técnico L1',metric:'resolution',goal:'resolución segura en primer contacto',pressure:'cola de incidentes',domain:'customer',
    actions:['comprobar identidad y documentar síntomas','cerrar el ticket con una respuesta rápida','escalar con contexto útil a L2'],
    dilemmas:['un acceso que falla en hora pico','un cliente con varias incidencias','el reclamo por un cierre incorrecto','un patrón de tickets repetidos','un incidente con riesgo de privacidad','un traspaso entre turnos críticos']},
  tech_support_l2:{name:'Soporte técnico L2',metric:'diagnostic',goal:'precisión del diagnóstico',pressure:'acumulación de escalaciones',domain:'operations',
    actions:['comparar logs y aislar la causa','aplicar un workaround sin validar','coordinar con L3 y soporte al cliente'],
    dilemmas:['una caída parcial no reproducible','un workaround que afecta otro flujo','un bug asociado a permisos','una regresión tras el release','un incidente intermitente multicliente','una corrección con riesgo de indisponibilidad']},
  tech_support_l3:{name:'Soporte técnico L3',metric:'stability',goal:'estabilidad del servicio',pressure:'incidente de alta severidad',domain:'operations',
    actions:['aislar causa y preparar rollback','reiniciar componentes sin análisis','negociar mitigación con ingeniería'],
    dilemmas:['un bloqueo en base de datos','una degradación en colas distribuidas','un cambio de esquema concurrente','un incidente de integridad de datos','una recurrencia causada por deuda técnica','una ventana de recuperación con riesgo contractual']},
  customer_support:{name:'Atención al cliente',metric:'service',goal:'claridad y resolución del cliente',pressure:'alto volumen de contactos',domain:'customer',
    actions:['confirmar el problema y dejar evidencia','prometer una solución inmediata sin verificar','coordinar una respuesta con operaciones'],
    dilemmas:['un pedido duplicado','un cliente con promesa incumplida','un reclamo que resurge tras semanas','una campaña que dispara contactos','una queja pública por trato inconsistente','una recuperación de confianza de largo plazo']},
  onboarding:{name:'Implementación y onboarding',metric:'adoption',goal:'adopción inicial sostenible',pressure:'fecha de arranque comercial',domain:'operations',
    actions:['validar requisitos y mapa de responsables','declarar el arranque completo sin adopción','renegociar hitos con el cliente'],
    dilemmas:['una instalación sin responsables','un hito aceptado sin evidencia','un cliente que no utiliza la función central','una integración prometida fuera de alcance','un cambio de patrocinador del proyecto','una adopción bloqueada por decisiones iniciales']},
  customer_success:{name:'Customer Success',metric:'retention',goal:'valor y retención sostenible',pressure:'renovación próxima',domain:'customer',
    actions:['contrastar adopción con valor del cliente','asegurar una renovación sin validar resultados','alinear un plan de valor con las áreas'],
    dilemmas:['una cuenta con uso decreciente','una señal de riesgo en el patrocinador','una renovación basada en promesas pasadas','una expansión que sobrecarga soporte','una amenaza de churn con datos incompletos','una negociación de valor tras un año difícil']},
  account_manager:{name:'Account Management',metric:'margin',goal:'margen y relación de la cuenta',pressure:'objetivo trimestral',domain:'commercial',
    actions:['revisar márgenes y compromisos','dar un descuento sin calcular el impacto','negociar con finanzas y cliente'],
    dilemmas:['un descuento solicitado fuera de política','una renovación sin margen','una promesa comercial heredada','una disputa por facturación','un competidor agresivo en licitación','una expansión con conflicto de servicio']},
  key_account_manager:{name:'Key Account Management',metric:'portfolio',goal:'salud de cuentas estratégicas',pressure:'riesgo de contrato marco',domain:'commercial',
    actions:['mapear intereses de cada ejecutivo','conceder condiciones globales sin validación','acordar gobernanza interdepartamental'],
    dilemmas:['un comité de compras dividido','una concesión que afecta otras cuentas','un patrocinador ejecutivo que se retira','un contrato multirregional difícil','una crisis simultánea en dos cuentas clave','una renegociación de condiciones de largo plazo']},
  sdr_bdr:{name:'Desarrollo comercial SDR/BDR',metric:'pipeline',goal:'calidad de oportunidades',pressure:'cuota de reuniones',domain:'commercial',
    actions:['calificar señales y registrar objeciones','agendar prospectos sin calificación','alinear criterios con ventas'],
    dilemmas:['un prospecto sin problema claro','una campaña con reuniones poco útiles','un handoff que ventas rechaza','un segmento saturado','un rechazo masivo tras cambiar el mensaje','una oportunidad estratégica con conflicto de calificación']},
  account_executive:{name:'Ejecutivo de ventas',metric:'forecast',goal:'calidad del pronóstico de cierre',pressure:'cierre de trimestre',domain:'commercial',
    actions:['validar autoridad, proceso y fecha de compra','prometer condiciones para cerrar ya','coordinar solución y términos con preventa'],
    dilemmas:['una oportunidad sin decisor confirmado','una excepción de precio no autorizada','un cierre arrastrado al trimestre siguiente','una licitación que cambia criterios','un acuerdo con cláusulas de riesgo','un comité que confronta promesas anteriores']},
  pre_sales:{name:'Ingeniería de preventa',metric:'feasibility',goal:'viabilidad técnica comprometida',pressure:'demo para licitación',domain:'operations',
    actions:['probar el caso límite antes de prometer','declarar compatible una integración no comprobada','acordar alcance con producto y ventas'],
    dilemmas:['una integración con API de terceros','una demo preparada con datos irreales','una incompatibilidad descubierta tarde','un requisito de seguridad contractual','un piloto que falla con volumen real','una arquitectura propuesta con supuestos antiguos']},
  project_manager:{name:'Dirección de proyectos',metric:'delivery',goal:'cumplimiento con alcance controlado',pressure:'fecha contractual',domain:'leadership',
    actions:['actualizar dependencias y camino crítico','recortar pruebas para sostener fecha','renegociar entregables con patrocinadores'],
    dilemmas:['un recurso compartido sobreasignado','una dependencia de proveedor incumplida','un cambio de alcance sin presupuesto','una entrega con riesgos no comunicados','dos hitos estratégicos que compiten','un programa retrasado por decisiones antiguas']},
  administrative_assistant:{name:'Asistencia administrativa',metric:'accuracy',goal:'precisión documental y operativa',pressure:'cierre administrativo',domain:'operations',
    actions:['reconciliar documentos y autorizaciones','registrar un gasto sin soporte suficiente','coordinar la corrección con responsables'],
    dilemmas:['una factura duplicada','una solicitud urgente sin autorización','un archivo confidencial mal clasificado','un cierre mensual con discrepancias','una auditoría de proveedores','una conciliación afectada por varios errores históricos']},
  executive_assistant:{name:'Asistencia ejecutiva',metric:'coordination',goal:'confiabilidad de la agenda y compromisos',pressure:'reunión crítica del consejo',domain:'leadership',
    actions:['validar prioridades y confidencialidad','confirmar compromisos sin disponibilidad','negociar cambios con las partes'],
    dilemmas:['una agenda con compromisos cruzados','una comunicación sensible sin visto bueno','un seguimiento ejecutivo omitido','una reunión con información incompleta','un conflicto de confidencialidad','una crisis de prioridades heredada']},
  manager_team_lead:{name:'Liderazgo de equipos',metric:'team_health',goal:'salud y capacidad del equipo',pressure:'metas con plantilla limitada',domain:'leadership',
    actions:['escuchar y medir carga antes de reasignar','imponer horas extra sin plan','negociar objetivos y recursos con dirección'],
    dilemmas:['un equipo con carga desequilibrada','un colaborador clave cercano al desgaste','un error de un miembro del equipo','una tensión entre calidad y productividad','una reestructuración sin tiempo de transición','una crisis de confianza con compromisos anteriores']},
};

const STAGE_NAMES = ['Diagnóstico','Tensiones','Dependencias','Consecuencias','Crisis combinada','Integración y recuperación'] as const;
function debt(position: CareerPositionKey, stage: number) { return position + '_debt_' + stage; }
function hook(position: CareerPositionKey, stage: number): FutureHook {
  return {id: position + '_audit_' + stage, month: Math.min(12,stage+2),
    summary:T('Una decisión anterior de ' + BRIEFS[position].name + ' vuelve a requerir explicaciones.')};
}
/** Month-1 shortcut planted as one flag with four hooks in months 3/6/9/12. */
export function longShadowFlag(position: CareerPositionKey) { return position + '_long_shadow'; }
export function longShadowHooks(position: CareerPositionKey): FutureHook[] {
  const p = positionProfile(position);
  return LONG_SHADOW_MONTHS.map((month,i)=>({id:position+'_shadow_m'+month,month,
    summary:T('Consecuencia de «' + p.longShadow.origin + '»: ' + p.longShadow.echoes[i] + '.')}));
}
/** Relationship keys per cast member: lead / peer / counterpart of the position. */
export type CastSlot = 'lead'|'peer'|'counterpart';
export function relationKey(position: CareerPositionKey, slot: CastSlot) { return position + '_' + slot; }
/** Which relationship each authored choice moves (+ trust earned, − trust spent). */
const RELATION_EFFECTS: Readonly<Record<string, Partial<Record<CastSlot, number>>>> = {
  'brief:verify':{lead:1}, 'brief:accelerate':{peer:-1}, 'brief:coordinate':{peer:1},
  'review:verify-scope':{peer:1}, 'pressure:disclose':{counterpart:1}, 'pressure:silence':{counterpart:-2},
  'coordination:capacity':{peer:1}, 'coordination:unowned':{lead:-1},
  'checkpoint:trade':{lead:-1}, 'recovery:repair':{counterpart:1}, 'legacy-recovery:rectify':{lead:1,counterpart:1},
};
function withRelations(position: CareerPositionKey, nodes: AuthoredNode[]): AuthoredNode[] {
  return nodes.map(n=>({...n,choices:n.choices.map(c=>{
    const fx=RELATION_EFFECTS[n.id+':'+c.id]; if(!fx)return c;
    const relations=Object.fromEntries(Object.entries(fx).map(([slot,v])=>[relationKey(position,slot as CastSlot),v]));
    return {...c,carry:{...(c.carry??{}),relations}};
  })}));
}
function chapter(position: CareerPositionKey, stage: number): AuthoredChapter {
  const b = BRIEFS[position], topic = b.dilemmas[stage-1], p = positionProfile(position);
  const [lead, peer, counterpart] = p.cast, kpi = p.kpis[(stage-1)%3];
  const previous = stage >= 3 ? stage-2 : 0, old = previous ? debt(position,previous) : '';
  const oldHook = previous ? hook(position,previous).id : '';
  const nextHook = stage <= 4 ? [hook(position,stage)] : [];
  const actions: AuthoredChoice[] = [
    {id:'verify',label:T(b.actions[0]),next:'review',delta:{quality:7,risk:-4,capacity:-7,[b.metric]:6},domains:[b.domain,'ethics']},
    {id:'accelerate',label:T(b.actions[1]),next:'pressure',delta:{quality:-5,risk:9,capacity:7,[b.metric]:-3},
      carry:{flags:[debt(position,stage),...(stage===1?[longShadowFlag(position)]:[])],
        hooks:[...nextHook,...(stage===1?longShadowHooks(position):[])],
        lesson:T('Una solución rápida sin evidencia crea obligaciones futuras.')},domains:[b.domain,'finance']},
  ];
  if(stage>=2)actions.push({id:'coordinate',label:T(b.actions[2]),next:'coordination',
    delta:{capacity:-4,trust:5,quality:3,[b.metric]:3},domains:[b.domain,'leadership']});
  const checkpoint: AuthoredChoice[] = [
    {id:'sustain',label:T('Sostener ' + b.goal + ' y registrar los límites'),next:'close',
      delta:{quality:5,capacity:-4,trust:4,[b.metric]:4},domains:[b.domain]},
    {id:'trade',label:T('Priorizar la ' + b.pressure + ' y asumir un riesgo explícito'),next:'close',
      delta:{risk:7,capacity:6,trust:-3,[b.metric]:-2},domains:['finance',b.domain],
      carry:{flags:[debt(position,stage)],hooks:nextHook}},
  ];
  if(previous)checkpoint.push({id:'revisit',when:{all:[{flag:old},{hook:oldHook}]},
    label:T('Reabrir la decisión tomada hace dos etapas y corregir su consecuencia'),
    next:'recovery',delta:{evidence:7,capacity:-8,risk:-7},domains:['ethics',b.domain]});
  if(stage===6)checkpoint.push({id:'legacy-revisit',when:{any:[{flag:debt(position,1)},{flag:debt(position,2)}]},
    label:T('Resolver un compromiso temprano que todavía afecta el cierre anual'),next:'legacy-recovery',
    delta:{risk:-4,evidence:5,capacity:-8},domains:['ethics',b.domain]});
  // Level 4+: accumulated relationships open or close options (priority conflicts between people).
  if(stage>=4)checkpoint.push({id:'ally-support',when:{relationAtLeast:{who:relationKey(position,'lead'),value:2}},
    label:T('Pedir a ' + lead.name + ' que respalde la decisión con la confianza ganada'),next:'close',
    delta:{trust:4,risk:-3,capacity:2},domains:['leadership',b.domain]});
  if(stage>=4)checkpoint.push({id:'mend-relationship',when:{relationBelow:{who:relationKey(position,'counterpart'),value:0}},
    label:T('Reparar primero la relación con ' + counterpart.name + ', dañada por decisiones previas'),next:'close',
    delta:{trust:5,capacity:-6,evidence:2},carry:{relations:{[relationKey(position,'counterpart')]:2}},domains:['ethics',b.domain]});
  if(stage>=5)checkpoint.push({id:'cross-functional',label:T('Escalar el conflicto entre áreas con un plan verificable'),
    next:'crossfire',delta:{trust:3,capacity:-5,evidence:5},minimumMetrics:{evidence:17},
    domains:['leadership','operations']});
  const nodes: AuthoredNode[] = [
    {id:'brief',kind:'decision',title:T('Etapa ' + stage + ' (' + DIFFICULTY_LEVELS[stage as DifficultyLevel].name + ') en ' + p.company + ': ' + topic + '. '
      + lead.name + ' (' + lead.role + ') pide una decisión; la presión: ' + b.pressure + '.'),
      unknowns:['impacto sobre otros compromisos','costo de retrasar la decisión'],choices:actions},
    {id:'review',kind:'decision',title:T('La revisión de ' + kpi + ' revela un dato contrario al objetivo de ' + b.goal + '. ' + peer.name + ' (' + peer.role + ') lo cuestiona.'),
      choices:[
        {id:'verify-scope',label:T('Validar con una segunda fuente y preservar trazabilidad'),next:'checkpoint',
          delta:{evidence:9,capacity:-5,risk:-3},domains:['ethics',b.domain]},
        {id:'limit-work',label:T('Acotar el trabajo y dejar documentada la deuda restante'),next:'checkpoint',
          delta:{quality:2,capacity:3,evidence:3},domains:['operations',b.domain]},
      ]},
    {id:'pressure',kind:'decision',title:T('La decisión acelerada deja una dependencia sin resolver con ' + p.dependsOn[0] + '. ' + counterpart.name + ' (' + counterpart.role + ') pide pruebas.'),
      choices:[
        {id:'disclose',label:T('Explicar la incertidumbre y ofrecer reparación'),next:'checkpoint',
          delta:{trust:3,evidence:5,capacity:-5},domains:['ethics',b.domain]},
        {id:'silence',label:T('Continuar sin corregir el registro anterior'),next:'checkpoint',
          delta:{risk:8,trust:-6,capacity:3},domains:[b.domain],
          carry:{flags:[debt(position,stage)],hooks:nextHook}},
      ]},
    {id:'coordination',kind:'decision',title:T('El equipo acepta colaborar, pero exige acordar responsables y recursos.'),
      choices:[
        {id:'capacity',label:T('Negociar capacidad y responsable verificable'),next:'checkpoint',
          delta:{capacity:4,trust:5,evidence:4},domains:['leadership',b.domain]},
        {id:'unowned',label:T('Mantener el plan sin asignar un responsable'),next:'checkpoint',
          delta:{risk:5,capacity:4,trust:-3},domains:['operations',b.domain]},
      ]},
    {id:'checkpoint',kind:'decision',title:T(stage>=2 ? 'Antes del cierre surge un dilema ético: ' + p.ethical + '. Choca con ' + b.goal + '.'
      : 'Antes del cierre, otra prioridad entra en conflicto con ' + b.goal + '.'),
      choices:checkpoint},
    {id:'recovery',kind:'recovery',title:T('El compromiso antiguo reabre el caso actual. Debes demostrar cómo repararlo.'),
      choices:[
        {id:'repair',label:T('Reconocer el antecedente, corregirlo y pactar seguimiento'),next:'close',
          delta:{risk:-10,trust:7,evidence:5,capacity:-5},
          carry:{clearFlags:[old],resolveHooks:[oldHook]},domains:['ethics',b.domain]},
        {id:'partial',label:T('Acordar una contención temporal con revisión pendiente'),next:'close',
          delta:{risk:-3,capacity:-2,evidence:2},domains:['operations',b.domain]},
      ]},
    {id:'crossfire',kind:'decision',title:T('La solución toca presupuesto, personas y compromisos heredados.'),
      choices:[
        {id:'prioritize',label:T('Fijar prioridades, evidencia y un límite explícito de riesgo'),next:'close',
          delta:{quality:5,risk:-3,capacity:-6},domains:['leadership','finance']},
        {id:'split',label:T('Dividir esfuerzos y revisar resultados antes de ampliar alcance'),next:'close',
          delta:{capacity:-3,evidence:6,trust:2},domains:['operations','leadership']},
      ]},
    {id:'legacy-recovery',kind:'recovery',title:T('Un compromiso del principio de la trayectoria sigue causando efectos.'),
      choices:[
        {id:'rectify',label:T('Corregir la causa y verificar los impactos acumulados'),next:'close',
          delta:{quality:6,risk:-12,trust:7,capacity:-8},
          carry:{clearFlags:[debt(position,1),debt(position,2)],
            resolveHooks:[hook(position,1).id,hook(position,2).id]},domains:['ethics',b.domain]},
        {id:'monitor',label:T('Documentar una contención con revisión obligatoria'),next:'close',
          delta:{evidence:5,risk:-2,capacity:-3},domains:['operations',b.domain]},
      ]},
    {id:'close',kind:'close',terminal:true,title:T('Cierre de caso: documentar hipótesis, decisión y consecuencias.'),choices:[]},
  ];
  // Reachability validation requires optional branches to be omitted from early arcs.
  const used = nodes.filter(n => n.id!=='coordination'||stage>=2).filter(n=>n.id!=='crossfire'||stage>=5).filter(n=>n.id!=='recovery'||!!previous).filter(n=>n.id!=='legacy-recovery'||stage===6);
  return {key:'position-'+position+'-s'+stage,seasonId:'position-'+position,order:stage,contentVersion:POSITION_TREE_VERSION,
    status:'draft',title:T(STAGE_NAMES[stage-1] + ' · ' + topic),
    competencies:[b.goal,...p.rubric],
    initial:{quality:50,capacity:65,risk:20,trust:50,evidence:10,[b.metric]:50},
    initialWhen: previous ? [
      {when:{flag:old},delta:{risk:10,capacity:-8,[b.metric]:-5}},
      ...(stage>=5 ? [{when:{flag:debt(position,1)},delta:{risk:6,trust:-5}}] : []),
    ] : [],
    start:'brief',nodes:withRelations(position,used)};
}

export const POSITION_TREE_KEYS: readonly CareerPositionKey[] = Object.freeze(Object.keys(POSITION_WEIGHTS) as CareerPositionKey[]);

/** Editorial candidate only; a caller must never bypass chapter status and entitlement. */
export function positionArc(position: CareerPositionKey): readonly AuthoredChapter[] {
  if(!Object.prototype.hasOwnProperty.call(BRIEFS,position))throw new Error('UNKNOWN_POSITION');
  return Object.freeze(Array.from({length:POSITION_TREE_STAGES},(_,i)=>chapter(position,i+1)));
}
export function positionTreeManifest() {
  return POSITION_TREE_KEYS.map(position=>({
    position, name:BRIEFS[position].name, stages:POSITION_TREE_STAGES,
    metric:BRIEFS[position].metric, titles:[...BRIEFS[position].dilemmas],status:'draft' as const,
    company:positionProfile(position).company, kpis:[...positionProfile(position).kpis],
    rubric:[...positionProfile(position).rubric],
    levels:Array.from({length:POSITION_TREE_STAGES},(_,i)=>DIFFICULTY_LEVELS[(i+1) as DifficultyLevel].name),
  }));
}

/**
 * Deterministic lineage of the month-1 long shadow. Only reports echoes when a
 * recorded event in this history actually planted the flag (no correlation),
 * and only months already reached (no spoilers of future content).
 */
export function traceLongShadow(position: CareerPositionKey, played: readonly ReplayedChapter[], currentMonth: number) {
  const flag=longShadowFlag(position);
  const originIndex=played.findIndex(r=>!r.worldBefore.flags.includes(flag)&&r.worldAfter.flags.includes(flag));
  if(originIndex<0)return {planted:false as const, echoes:[] as const};
  const origin=played[originIndex], cause=origin.state.events.find(e=>e.choice==='accelerate');
  const last=played.at(-1)!.worldAfter;
  const resolved=new Set(LONG_SHADOW_MONTHS.map(m=>position+'_shadow_m'+m).filter(id=>!last.hooks.some(h=>h.id===id)));
  return {planted:true as const, origin:{chapter:origin.chapter.key, choice:cause?.choice??null, sequence:cause?.sequence??null},
    echoes:LONG_SHADOW_MONTHS.filter(m=>m<=currentMonth).map(month=>({month,hook:position+'_shadow_m'+month,
      pending:!resolved.has(position+'_shadow_m'+month)}))};
}

/** Private, server-authorised individual simulation projection, not competence certification. */
export function personalPositionProgress(position: CareerPositionKey, played: readonly ReplayedChapter[]) {
  const arc=positionArc(position);
  if(played.length>arc.length || played.some((p,i)=>p.chapter.key!==arc[i].key))throw new Error('INVALID_POSITION_HISTORY');
  const finished=played.filter(p=>p.state.finished).length;
  const decisions=played.reduce((sum,p)=>sum+p.state.events.length,0);
  const recovered=played.reduce((sum,p)=>sum+p.state.events.filter(e=>e.node==='recovery'&&e.choice==='repair').length,0);
  const graph=projectCausalGraph(played);
  return {position, totalStages:arc.length, stagesFinished:finished,
    completionPercent:Math.round(finished/arc.length*100),
    weightedExposurePercent:Math.round(played.reduce((n,p,i)=>n+(p.state.finished?i+1:0),0)/21*100),
    decisions, recovered, historicalLinks:graph.edges.filter(e=>e.kind==='carry'&&e.crossChapter).length,
    unresolvedCount:played.at(-1)?.worldAfter.flags.filter(f=>f.startsWith(position+'_debt_')).length??0,
    basis:'fictional_simulation' as const, notJobPerformance:true, notCompetencyEvidence:true};
}
export type ScopedPositionProgress = ReturnType<typeof personalPositionProgress> & {organizationId:string};
/** For manager/admin: caller MUST first authorize organization and membership scope.
 * Small groups are not returned; no choice text, raw user events, ranks or ids.
 */
export function aggregatePositionProgress(organizationId: string, scoped: readonly ScopedPositionProgress[]) {
  if(!organizationId || scoped.length>10000 || scoped.some(row=>row.organizationId!==organizationId))throw new Error('INVALID_ANALYTICS_SCOPE');
  return POSITION_TREE_KEYS.flatMap(position=>{
    const group=scoped.filter(row=>row.position===position);
    if(group.length<POSITION_TREE_MIN_AGGREGATE)return [];
    const average=(fn:(x:ScopedPositionProgress)=>number)=>Math.round(group.reduce((n,x)=>n+fn(x),0)/group.length);
    return [{position,participants:group.length,averageCompletion:average(x=>x.completionPercent),
      stagesCompleted:group.reduce((n,x)=>n+x.stagesFinished,0),possibleStages:group.length*POSITION_TREE_STAGES,
      averageDecisionCount:average(x=>x.decisions),basis:'fictional_simulation' as const,
      comparisonIsNotRanking:true,notJobPerformance:true}];
  });
}
