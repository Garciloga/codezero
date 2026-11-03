/**
 * Prisma · longitudinal pilot · Account Manager · month 2 (3 chapters) and month 3 chapter 1.
 * Hand-authored. Editorial status: draft → needs human review.
 * Month 3 · c1 is where the month-1 hook `am-m3-renewal-base` is actually consumed.
 */
import type {AuthoredChapter} from '../narrative/types.ts';
import {AM_HOOKS,AM_LONGITUDINAL_SEASON} from './account-manager-m01.ts';

const T = (es: string) => ({'es-MX': es});

export const AM_M02_C1: AuthoredChapter = {
  key:'am-y-m02-c1', seasonId:AM_LONGITUDINAL_SEASON, order:4, contentVersion:1, status:'draft',
  title:T('Mes 2 · La primera queja de implementación'),
  competencies:['gestión de expectativas','coordinación con servicio','comunicación de retrasos'],
  initial:{trust:50, risk:20, evidence:10, service:50, margin:50},
  initialWhen:[
    {when:{flag:'am_service_overpromised'}, delta:{trust:-10, risk:10}},
    {when:{flag:'am_phased_plan'}, delta:{trust:4, service:4}},
    {when:{flag:'am_budget_absorbed'}, delta:{margin:-6}},
  ],
  start:'complaint',
  nodes:[
    {id:'complaint', kind:'decision', unknowns:['si el retraso es de servicio o de datos del cliente'],
      title:T('Elena escribe molesta: la integración con el ERP de planta lleva dos semanas de atraso y su director de operaciones pregunta por qué renovaron.'),
      choices:[
        {id:'diagnose', label:T('Pedir a servicio el registro de tareas para separar causas propias y del cliente'), next:'causes',
          delta:{evidence:7, trust:-1}, domains:['operations','customer']},
        {id:'apologize-credit', label:T('Disculparse y ofrecer un crédito en la próxima factura'), next:'credit',
          delta:{trust:4, margin:-6, risk:5}, domains:['customer','finance'], carry:{flags:['am_service_credit']}},
      ]},
    {id:'causes', kind:'event',
      title:T('El registro muestra dos causas: el equipo de Elena entregó tarde los datos maestros y servicio subestimó la migración de órdenes.'),
      choices:[
        {id:'shared-plan', label:T('Presentar a Elena ambas causas con un plan conjunto y responsables de cada lado'), next:'close',
          delta:{trust:5, service:5, evidence:3}, domains:['customer','operations'], carry:{flags:['am_shared_accountability'], relations:{elena:1}}},
        {id:'blame-client', label:T('Responder que el retraso se debe a los datos del cliente'), next:'close',
          delta:{trust:-6, risk:6}, domains:['customer'], carry:{relations:{elena:-2}}},
      ]},
    {id:'credit', kind:'decision',
      title:T('Héctor pregunta con qué autorización ofreciste el crédito; la cuenta ya tiene margen reducido.'),
      choices:[
        {id:'request-approval', label:T('Solicitar aprobación formal con el registro de causas'), next:'close',
          delta:{evidence:4, risk:-3}, domains:['finance','ethics'], carry:{relations:{hector:1}}},
        {id:'already-promised', label:T('Explicar que ya lo prometiste y que retirarlo dañaría la relación'), next:'close',
          delta:{risk:5, trust:-2}, domains:['commercial'], carry:{relations:{hector:-1}}},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre: la causa del retraso y los compromisos quedan documentados.'), choices:[]},
  ],
};

export const AM_M02_C2: AuthoredChapter = {
  key:'am-y-m02-c2', seasonId:AM_LONGITUDINAL_SEASON, order:5, contentVersion:1, status:'draft',
  title:T('Mes 2 · El pronóstico del trimestre'),
  competencies:['pronóstico con evidencia','gestión de cartera','negociación interna'],
  initial:{quota:45, risk:20, evidence:10, trust:50},
  initialWhen:[
    {when:{flag:'am_margin_checklist'}, delta:{evidence:6}},
    {when:{relationBelow:{who:'rita', value:0}}, delta:{trust:-5}},
  ],
  start:'pipeline',
  nodes:[
    {id:'pipeline', kind:'decision', unknowns:['probabilidad real de dos oportunidades nuevas'],
      title:T('Rita pide tu pronóstico del trimestre. Tienes Metalúrgica Norte cerrada y dos oportunidades nuevas: Aceros del Valle (probable) y Fundición Rioja (sin decisor confirmado).'),
      choices:[
        {id:'evidence-forecast', label:T('Pronosticar solo Aceros del Valle y explicar qué falta para Fundición Rioja'), next:'rita-push',
          delta:{evidence:6, quota:-3}, domains:['commercial','leadership']},
        {id:'optimistic', label:T('Incluir ambas oportunidades para cumplir la meta del equipo'), next:'slip',
          delta:{quota:10, risk:8}, domains:['commercial'], carry:{flags:['am_forecast_inflated']}},
      ]},
    {id:'rita-push', kind:'decision',
      title:T('Rita insiste: «Necesito Rioja en el número. ¿Qué te haría falta para confirmarla este mes?»'),
      choices:[
        {id:'plan-decisor', label:T('Acordar una reunión con el director financiero de Rioja antes de comprometer la cifra'), next:'close',
          delta:{evidence:4, trust:3}, domains:['commercial','leadership'], carry:{relations:{rita:1}, flags:['am_decisor_plan']}},
        {id:'discount-rioja', label:T('Proponer cerrar Rioja con el mismo 18 % que Metalúrgica Norte'), next:'close',
          delta:{quota:8, risk:9}, domains:['commercial','finance'], carry:{flags:['am_discount_pattern']}},
      ]},
    {id:'slip', kind:'event',
      title:T('A mitad de mes, Fundición Rioja aplaza su decisión al siguiente trimestre. El pronóstico del equipo queda descubierto.'),
      choices:[
        {id:'correct-forecast', label:T('Corregir el pronóstico de inmediato y avisar a Rita con la causa'), next:'close',
          delta:{risk:-5, trust:2, quota:-8}, domains:['ethics','leadership'],
          carry:{clearFlags:['am_forecast_inflated'], lesson:T('Corregir un pronóstico pronto protege la credibilidad de todo el equipo.')}},
        {id:'hide-slip', label:T('Mantener la cifra esperando recuperar en las últimas semanas'), next:'close',
          delta:{risk:8, trust:-3}, domains:['commercial'], carry:{relations:{rita:-1}}},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre: el pronóstico enviado queda registrado con sus supuestos.'), choices:[]},
  ],
};

export const AM_M02_C3: AuthoredChapter = {
  key:'am-y-m02-c3', seasonId:AM_LONGITUDINAL_SEASON, order:6, contentVersion:1, status:'draft',
  title:T('Mes 2 · La cláusula de precio'),
  competencies:['coordinación con legal','claridad contractual','prevención de compromisos implícitos'],
  initial:{risk:20, evidence:10, trust:50, margin:50},
  initialWhen:[
    {when:{flag:'am_price_locked'}, delta:{risk:10, margin:-5}},
    {when:{flag:'am_terms_transparent'}, delta:{risk:-5}},
  ],
  start:'legal',
  nodes:[
    {id:'legal', kind:'decision', unknowns:['si Elena interpretó tus palabras como un compromiso'],
      title:T('Legal revisa el contrato de Metalúrgica Norte y pregunta si la renovación del próximo año mantiene el precio actual. El texto es ambiguo.'),
      choices:[
        {id:'clarify-clause', label:T('Proponer una adenda que ligue el precio de renovación a valor y costo reales'), next:'elena-reaction',
          delta:{evidence:6, risk:-4}, domains:['commercial','ethics'], carry:{flags:['am_clause_clarified']}},
        {id:'leave-ambiguous', label:T('Dejar el texto como está para no reabrir la negociación'), next:'close',
          delta:{risk:7}, domains:['commercial'], carry:{flags:['am_clause_ambiguous']}},
      ]},
    {id:'elena-reaction', kind:'event',
      title:T('Elena recibe la adenda con recelo: «¿Esto significa que el año que viene subirán el precio?»'),
      choices:[
        {id:'explain-criteria', label:T('Explicar los criterios y mostrar el plan de valor acordado'), next:'close',
          nextWhen:[{when:{flag:'am_price_locked'}, next:'promise-conflict'}],
          delta:{trust:3, evidence:3}, domains:['customer','commercial']},
        {id:'withdraw-addendum', label:T('Retirar la adenda para no incomodarla'), next:'close',
          delta:{trust:2, risk:6}, domains:['customer'], carry:{clearFlags:['am_clause_clarified'], flags:['am_clause_ambiguous']}},
      ]},
    {id:'promise-conflict', kind:'recovery', when:{flag:'am_price_locked'},
      title:T('Elena recuerda que en la revisión del mes 1 le aseguraste mantener el precio. La adenda contradice tu palabra.'),
      choices:[
        {id:'acknowledge', label:T('Reconocer que esa promesa no debió hacerse sin aprobación y proponer un tope de aumento'), next:'close',
          delta:{trust:1, risk:-6, evidence:4}, domains:['ethics','commercial'],
          carry:{clearFlags:['am_price_locked'], lesson:T('Reconocer una promesa indebida a tiempo cuesta menos que sostenerla en la renovación.')}},
        {id:'honor-promise', label:T('Mantener la promesa y asumir el impacto en margen'), next:'close',
          delta:{trust:4, margin:-8}, domains:['customer','finance']},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre del mes 2: el contrato queda listo para la renovación.'), choices:[]},
  ],
};

export const AM_M03_C1: AuthoredChapter = {
  key:'am-y-m03-c1', seasonId:AM_LONGITUDINAL_SEASON, order:7, contentVersion:1, status:'draft',
  title:T('Mes 3 · La conversación de renovación'),
  competencies:['negociación de renovación','recuperación de margen','uso del historial de la cuenta'],
  initial:{margin:50, trust:50, risk:20, evidence:10},
  initialWhen:[
    {when:{hook:'am-m3-renewal-base'}, delta:{margin:-12, risk:8}},
    {when:{flag:'am_clause_clarified'}, delta:{evidence:6, risk:-4}},
    {when:{flag:'am_shared_accountability'}, delta:{trust:5}},
  ],
  start:'opening',
  nodes:[
    {id:'opening', kind:'decision', unknowns:['presupuesto de Elena para el próximo año'],
      title:T('Elena abre la renovación anticipada: quiere ampliar a 40 licencias más para una segunda planta.'),
      choices:[
        {id:'prepare-history', label:T('Preparar la propuesta con el historial de precio, costos y valor entregado'), next:'proposal',
          nextWhen:[{when:{hook:'am-m3-renewal-base'}, next:'inherited-price'}],
          delta:{evidence:7}, domains:['commercial','finance']},
        {id:'quick-quote', label:T('Enviar una cotización rápida con el mismo precio unitario actual'), next:'proposal',
          delta:{risk:4}, domains:['commercial'],
          carry:{flags:['am_renewal_quick_quote']}},
      ]},
    {id:'inherited-price', kind:'event', when:{hook:'am-m3-renewal-base'},
      title:T('Héctor te recuerda la consecuencia del mes 1: el precio con 18 % de descuento es ahora la base que Elena espera para las 40 licencias nuevas. A ese precio, la ampliación pierde dinero.'),
      choices:[
        {id:'tiered-price', label:T('Proponer un precio distinto para las licencias nuevas, explicando el costo real'), next:'proposal',
          delta:{margin:8, trust:-2, evidence:4}, domains:['commercial','finance'],
          carry:{resolveHooks:['am-m3-renewal-base'], flags:['am_renewal_repriced'], relations:{hector:1},
            lesson:T('Un descuento antiguo se recupera separando lo concedido de lo nuevo, con datos.')}},
        {id:'extend-discount', label:T('Extender el descuento a las 40 licencias nuevas para cerrar la ampliación'), next:'proposal',
          delta:{margin:-10, risk:8}, domains:['commercial'],
          carry:{resolveHooks:['am-m3-renewal-base'], flags:['am_discount_pattern']}},
      ]},
    {id:'proposal', kind:'decision',
      title:T('Elena revisa la propuesta con su director de operaciones. Pide una respuesta definitiva esta semana.'),
      choices:[
        {id:'value-terms', label:T('Cerrar con condiciones ligadas a hitos de adopción en la segunda planta'), next:'close',
          delta:{trust:4, evidence:3}, domains:['commercial','customer'], carry:{flags:['am_expansion_value_based']}},
        {id:'close-fast', label:T('Cerrar con las condiciones tal como están para asegurar el trimestre'), next:'close',
          delta:{risk:3}, domains:['commercial']},
      ]},
    {id:'close', kind:'close', terminal:true, title:T('Cierre: la renovación y la ampliación quedan registradas con sus condiciones.'), choices:[]},
  ],
};

export const AM_MONTH_02: readonly AuthoredChapter[] = Object.freeze([AM_M02_C1, AM_M02_C2, AM_M02_C3]);
export const AM_MONTH_03_PARTIAL: readonly AuthoredChapter[] = Object.freeze([AM_M03_C1]);
export {AM_HOOKS};

import {AM_MONTH_01} from './account-manager-m01.ts';
/** Playable order of the authored longitudinal arc so far (months 1–2 and month 3 · c1). */
export const AM_LONGITUDINAL_ARC: readonly AuthoredChapter[] = Object.freeze([...AM_MONTH_01, ...AM_MONTH_02, ...AM_MONTH_03_PARTIAL]);
