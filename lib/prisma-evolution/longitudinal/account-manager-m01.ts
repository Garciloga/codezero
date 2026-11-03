/**
 * Prisma · longitudinal pilot · Account Manager · month 1 (3 chapters).
 * Hand-authored (not template-generated). Editorial status: draft → needs human review.
 *
 * Setting: distribuidor de software industrial; the account is Metalúrgica Norte.
 * Cast: Elena Prado (compras, cliente), Héctor Bravo (controller), Rita Solís (directora comercial).
 * The month-1 discount decision plants hooks that resurface in months 3, 6, 9 and 12.
 * All organisations and people are fictional; metrics describe the case, not the participant.
 */
import type {AuthoredChapter,FutureHook} from '../narrative/types.ts';

const T = (es: string) => ({'es-MX': es});
export const AM_LONGITUDINAL_SEASON = 'position-account_manager-year';

/** Deferred consequences of conceding margin without verification. Months > 1 are NOT authored yet. */
export const AM_HOOKS: Readonly<Record<'renewal'|'contagion'|'budget'|'contract', FutureHook>> = Object.freeze({
  renewal:   {id:'am-m3-renewal-base',     month:3,  summary:T('La renovación de Metalúrgica Norte parte del precio con descuento como nueva base.')},
  contagion: {id:'am-m6-peer-discount',    month:6,  summary:T('Otro cliente del mismo grupo industrial pide las mismas condiciones que Metalúrgica Norte.')},
  budget:    {id:'am-m9-service-budget',   month:9,  summary:T('Finanzas recorta horas de servicio de la cuenta para compensar el margen perdido.')},
  contract:  {id:'am-m12-contract-review', month:12, summary:T('La revisión anual del contrato confronta lo prometido con el margen real.')},
});
const ALL_HOOKS = Object.values(AM_HOOKS);

export const AM_M01_C1: AuthoredChapter = {
  key:'am-y-m01-c1', seasonId:AM_LONGITUDINAL_SEASON, order:1, contentVersion:1, status:'draft',
  title:T('Mes 1 · La petición de Elena'),
  competencies:['análisis de margen antes de conceder','negociación de valor','respeto de la política comercial'],
  initial:{margin:50, trust:50, risk:20, evidence:10, quota:40},
  start:'ask',
  nodes:[
    {id:'ask', kind:'decision', unknowns:['margen real de la cuenta','si Elena tiene otra oferta por escrito'],
      title:T('Elena Prado, de compras de Metalúrgica Norte, te escribe el martes: renovarán las 120 licencias antes del viernes si reciben un 18 % de descuento. Rita Solís te recuerda que esa renovación cierra tu cuota del trimestre.'),
      choices:[
        {id:'check-margin', label:T('Pedir a Héctor Bravo el margen actual de la cuenta antes de responder'), next:'margin-data',
          delta:{evidence:8, quota:-2}, domains:['finance','commercial'], carry:{relations:{hector:1}}},
        {id:'grant-now', label:T('Aceptar el 18 % por correo para asegurar la firma esta semana'), next:'granted',
          delta:{quota:15, margin:-14, risk:12}, domains:['commercial'],
          carry:{flags:['am_discount_unverified'], hooks:ALL_HOOKS, relations:{elena:1},
            lesson:T('Un descuento sin cálculo de margen se convierte en la base de las negociaciones futuras.')}},
        {id:'ask-alternatives', label:T('Preguntar a Elena qué otra oferta está comparando y qué necesita resolver'), next:'value-offer',
          delta:{evidence:5, trust:3}, domains:['commercial','customer'], carry:{relations:{elena:1}}},
      ]},
    {id:'margin-data', kind:'event', unknowns:['si el costo de soporte bajará el próximo año'],
      title:T('Héctor responde en una hora: el margen bruto de la cuenta es del 21 %. Con 18 % de descuento quedaría en 3 %, por debajo del mínimo de política (12 %).'),
      choices:[
        {id:'propose-nine', label:T('Ofrecer 9 % ligado a un compromiso de dos años'), next:'close',
          delta:{margin:-4, quota:8, trust:2, evidence:4}, domains:['commercial','finance'], carry:{flags:['am_margin_respected']}},
        {id:'ask-rita', label:T('Llevar el caso a Rita con el número de Héctor y pedir una excepción formal'), next:'rita',
          delta:{evidence:3, quota:-1}, domains:['leadership','finance']},
      ]},
    {id:'rita', kind:'decision',
      title:T('Rita revisa el cálculo. «Necesito esa firma, pero no voy a firmar una excepción a ciegas. ¿Qué propones?»'),
      choices:[
        {id:'documented-exception', label:T('Proponer 14 % por un año con excepción aprobada y revisión en la renovación'), next:'close',
          delta:{margin:-8, quota:11, risk:4, evidence:5}, domains:['finance','leadership'],
          carry:{flags:['am_exception_documented'], hooks:[AM_HOOKS.renewal], relations:{rita:1}}},
        {id:'hold-policy', label:T('Sostener la política y buscar valor no monetario: capacitación y soporte prioritario'), next:'close',
          delta:{margin:-1, quota:4, trust:2}, domains:['commercial','customer'],
          carry:{flags:['am_margin_respected'], relations:{rita:-1}}},
      ]},
    {id:'granted', kind:'decision',
      title:T('Elena confirma la firma. Al día siguiente, Héctor detecta en el sistema un descuento fuera de política sin aprobación y te pregunta por qué.'),
      choices:[
        {id:'disclose', label:T('Reconocer que no verificaste el margen y pedir ayuda para limitar el impacto'), next:'close',
          delta:{trust:3, risk:-4, evidence:4}, domains:['ethics','finance'],
          carry:{flags:['am_discount_disclosed'], relations:{hector:1}}},
        {id:'deflect', label:T('Argumentar que fue una condición del cliente y que no había alternativa'), next:'close',
          delta:{risk:6, trust:-4}, domains:['commercial'],
          carry:{flags:['am_discount_hidden'], relations:{hector:-2}}},
      ]},
    {id:'value-offer', kind:'event',
      title:T('Elena admite que la otra oferta no incluye integración con su ERP de planta. Su problema real es el tiempo de implementación, no el precio.'),
      choices:[
        {id:'bundle-integration', label:T('Ofrecer 6 % más un paquete de integración con costo verificado por Héctor'), next:'close',
          delta:{margin:-3, quota:10, trust:5, evidence:3}, domains:['commercial','operations'],
          carry:{flags:['am_value_based_deal'], relations:{elena:1, hector:1}}},
        {id:'price-anyway', label:T('Agradecer la información, pero conceder igualmente el 18 % para no arriesgar'), next:'close',
          delta:{quota:15, margin:-14, risk:10}, domains:['commercial'],
          carry:{flags:['am_discount_unverified'], hooks:ALL_HOOKS}},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre del caso: registra qué sabías, qué decidiste y qué compromiso asumiste.'), choices:[]},
  ],
};

export const AM_M01_C2: AuthoredChapter = {
  key:'am-y-m01-c2', seasonId:AM_LONGITUDINAL_SEASON, order:2, contentVersion:1, status:'draft',
  title:T('Mes 1 · El cierre con finanzas'),
  competencies:['transparencia con finanzas','corrección de errores comerciales','gestión de pronóstico'],
  initial:{margin:50, trust:50, risk:20, evidence:10, quota:50},
  initialWhen:[
    {when:{flag:'am_discount_unverified'}, delta:{margin:-12, risk:10}},
    {when:{flag:'am_discount_hidden'}, delta:{trust:-8, risk:6}},
    {when:{flag:'am_value_based_deal'}, delta:{trust:6, margin:4}},
  ],
  start:'forecast',
  nodes:[
    {id:'forecast', kind:'decision', unknowns:['cómo leerá dirección la caída de margen'],
      title:T('Último día del mes. Héctor prepara el reporte de margen por cuenta para dirección y te pide confirmar las cifras de Metalúrgica Norte.'),
      choices:[
        {id:'confirm-real', label:T('Confirmar las cifras reales, con nota explicativa'), next:'review',
          nextWhen:[{when:{flag:'am_discount_hidden'}, next:'hidden-surface'}],
          delta:{evidence:6, trust:2}, domains:['finance','ethics']},
        {id:'shift-cost', label:T('Pedir que el costo de integración se registre en otra cuenta para mejorar el margen'), next:'pushback',
          delta:{margin:5, risk:9, trust:-3}, domains:['finance'],
          carry:{flags:['am_cost_shifted'], relations:{hector:-1}}},
      ]},
    {id:'hidden-surface', kind:'event', when:{flag:'am_discount_hidden'},
      title:T('Héctor ya encontró el correo donde aceptaste el 18 % antes de que Elena lo pidiera formalmente. Lo menciona sin rodeos.'),
      choices:[
        {id:'own-it', label:T('Reconocer la decisión, corregir el registro y proponer cómo recuperar margen'), next:'recovery',
          delta:{trust:2, risk:-3, evidence:4}, domains:['ethics']},
        {id:'minimize', label:T('Restarle importancia: «el cliente ya firmó, no cambia nada»'), next:'review',
          delta:{risk:8, trust:-6}, domains:['commercial'], carry:{relations:{hector:-1}}},
      ]},
    {id:'recovery', kind:'recovery', when:{flag:'am_discount_hidden'},
      title:T('Rita y Héctor aceptan revisar el caso contigo. Recuperar parte del margen exige volver a hablar con Elena.'),
      choices:[
        {id:'renegotiate-scope', label:T('Mantener el precio, pero acotar el soporte premium que no estaba incluido'), next:'review',
          delta:{margin:6, trust:-1, risk:-6, evidence:4}, domains:['commercial','finance'],
          carry:{clearFlags:['am_discount_hidden'], flags:['am_discount_disclosed'], relations:{hector:2},
            lesson:T('Corregir a tiempo un registro incómodo reduce el daño y recupera la confianza interna.')}},
        {id:'plan-renewal', label:T('Documentar el caso y preparar desde ya la negociación de la renovación'), next:'review',
          delta:{risk:-4, evidence:6}, domains:['finance','leadership'],
          carry:{clearFlags:['am_discount_hidden'], flags:['am_discount_disclosed','am_renewal_plan']}},
      ]},
    {id:'pushback', kind:'event',
      title:T('Héctor se niega: mover costos entre cuentas distorsiona el reporte y viola la política contable.'),
      choices:[
        {id:'withdraw', label:T('Retirar la petición y presentar las cifras reales'), next:'review',
          delta:{risk:-6, trust:2, margin:-5}, domains:['ethics','finance'], carry:{clearFlags:['am_cost_shifted']}},
        {id:'insist', label:T('Insistir pidiendo a Rita que interceda'), next:'review',
          delta:{risk:6, trust:-5}, domains:['commercial'], carry:{relations:{rita:-1, hector:-1}}},
      ]},
    {id:'review', kind:'decision',
      title:T('Rita revisa el mes contigo: cuota cumplida o no, quiere entender qué harás distinto con la siguiente cuenta.'),
      choices:[
        {id:'margin-checklist', label:T('Proponer una verificación de margen obligatoria antes de cualquier descuento'), next:'close',
          delta:{evidence:5, risk:-3}, domains:['leadership','finance'], carry:{flags:['am_margin_checklist']}},
        {id:'quota-first', label:T('Defender que la cuota justifica decisiones rápidas al cierre'), next:'close',
          delta:{quota:3, risk:4}, domains:['commercial']},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre del mes: el reporte de margen sale a dirección.'), choices:[]},
  ],
};

export const AM_M01_C3: AuthoredChapter = {
  key:'am-y-m01-c3', seasonId:AM_LONGITUDINAL_SEASON, order:3, contentVersion:1, status:'draft',
  title:T('Mes 1 · La primera revisión de cuenta'),
  competencies:['planificación de cuenta','gestión de compromisos con el cliente','coordinación con servicio'],
  initial:{margin:50, trust:50, risk:20, evidence:10, service:50},
  initialWhen:[
    {when:{flag:'am_discount_unverified'}, delta:{margin:-10, service:-6}},
    {when:{flag:'am_margin_checklist'}, delta:{risk:-5, evidence:4}},
    {when:{relationBelow:{who:'hector', value:0}}, delta:{trust:-6}},
  ],
  start:'qbr',
  nodes:[
    {id:'qbr', kind:'decision', unknowns:['si el equipo de servicio tiene horas disponibles'],
      title:T('Elena pide una revisión trimestral adelantada: quiere el plan de implementación del ERP de planta y un responsable de servicio con nombre.'),
      choices:[
        {id:'check-service', label:T('Confirmar con servicio la capacidad real antes de presentar fechas'), next:'capacity',
          delta:{evidence:6, service:3}, domains:['operations','customer']},
        {id:'promise-dates', label:T('Presentar fechas agresivas para reforzar la relación tras la renovación'), next:'promise',
          delta:{trust:4, risk:8, service:-6}, domains:['customer'],
          carry:{flags:['am_service_overpromised'], relations:{elena:1}}},
      ]},
    {id:'capacity', kind:'event',
      title:T('Servicio solo puede asignar a una persona a medio tiempo hasta el mes 3. El plan ideal necesita el doble.'),
      choices:[
        {id:'phase-plan', label:T('Proponer a Elena un plan por fases con hitos verificables'), next:'commitments',
          delta:{trust:3, service:4, evidence:3}, domains:['operations','customer'], carry:{flags:['am_phased_plan']}},
        {id:'buy-capacity', label:T('Pedir a Rita contratar capacidad externa con cargo a la cuenta'), next:'commitments',
          nextWhen:[{when:{flag:'am_discount_unverified'}, next:'budget-clash'}],
          delta:{service:6, margin:-4}, domains:['finance','operations']},
      ]},
    {id:'budget-clash', kind:'event', when:{flag:'am_discount_unverified'},
      title:T('Héctor rechaza el gasto: con el descuento concedido, la cuenta ya no cubre capacidad externa. Tu decisión de la semana 1 limita la de hoy.'),
      choices:[
        {id:'phase-instead', label:T('Volver al plan por fases y explicar a Elena el porqué'), next:'commitments',
          delta:{trust:-2, service:3, evidence:4}, domains:['customer','finance'], carry:{flags:['am_phased_plan']}},
        {id:'absorb', label:T('Absorber el costo con el presupuesto comercial del trimestre'), next:'commitments',
          delta:{margin:-6, risk:5}, domains:['finance'], carry:{flags:['am_budget_absorbed']}},
      ]},
    {id:'promise', kind:'decision',
      title:T('Servicio ve las fechas que presentaste y te advierte que no son alcanzables con el equipo actual.'),
      choices:[
        {id:'correct-early', label:T('Escribir a Elena hoy para ajustar las fechas antes de que se comprometa internamente'), next:'commitments',
          delta:{trust:-2, risk:-6, service:4}, domains:['ethics','customer'],
          carry:{clearFlags:['am_service_overpromised'], flags:['am_phased_plan'], lesson:T('Corregir una promesa en días cuesta menos que incumplirla en meses.')}},
        {id:'wait', label:T('Esperar a ver si el equipo logra acelerar'), next:'commitments',
          delta:{risk:6}, domains:['customer']},
      ]},
    {id:'commitments', kind:'decision',
      title:T('Antes de cerrar la revisión, Elena pregunta qué condiciones tendrá la renovación del próximo año.'),
      choices:[
        {id:'transparent-terms', label:T('Explicar que el precio se revisará contra el valor entregado y el costo real'), next:'close',
          delta:{trust:2, evidence:4, risk:-3}, domains:['commercial','ethics'], carry:{flags:['am_terms_transparent']}},
        {id:'keep-price', label:T('Asegurar que mantendrás el mismo precio para no tensar la relación'), next:'close',
          delta:{trust:3, margin:-5, risk:5}, domains:['commercial'],
          carry:{flags:['am_price_locked'], hooks:[AM_HOOKS.renewal, AM_HOOKS.contract]}},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre del mes 1: los compromisos con Metalúrgica Norte quedan registrados para la renovación.'), choices:[]},
  ],
};

export const AM_MONTH_01: readonly AuthoredChapter[] = Object.freeze([AM_M01_C1, AM_M01_C2, AM_M01_C3]);
