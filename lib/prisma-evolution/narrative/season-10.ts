/**
 * Season 10 · "Presupuesto del año siguiente" — month 10 of the catalog.
 * Settles m10-expansion-budget, m10-vendor-contract and m10-crisis-cost: every
 * past commitment that costs money now competes for the same limited budget.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_UNFUNDED: FutureHook = {id:'m12-unfunded-commitment', month:12, summary:T('Un compromiso sin presupuesto llega a su fecha en el caso integrador.','An unfunded commitment reaches its date in the capstone.')};

export const SEASON_10_ID = 'pe-s10-presupuesto';
const afterCrisis = [{when:{hook:'m10-expansion-budget'}, next:'expansion-bill'},{when:{hook:'m10-vendor-contract'}, next:'vendor-bill'}];
const afterExpansion = [{when:{hook:'m10-vendor-contract'}, next:'vendor-bill'}];

export const S10_C1: AuthoredChapter = {
  key:'pe-s10-c1', seasonId:SEASON_10_ID, order:1, contentVersion:1, status:'published',
  title:T('Lo que ya está comprometido','What is already committed'),
  competencies:['finanzas para no financieros','inventario de compromisos','honestidad presupuestaria'],
  initial:{trust:55, capacity:55, budget:80, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'margin_eroded'}, delta:{budget:-8}},
    {when:{flag:'margin_floor'}, delta:{budget:6}},
    {when:{flag:'lumen_lost'}, delta:{budget:-10}},
  ],
  start:'inventory',
  nodes:[
    {id:'inventory', kind:'decision', unknowns:['costos reales de compromisos verbales'],
      title:T('Finanzas pide listar todo lo que el año próximo ya debe pagarse antes de pedir algo nuevo.'),
      choices:[
        {id:'list-everything', label:T('Incluir también compromisos verbales y acuerdos informales'), next:'clean-slate',
          nextWhen:[{when:{hook:'m10-crisis-cost'}, next:'crisis-bill'},{when:{hook:'m10-expansion-budget'}, next:'expansion-bill'},{when:{hook:'m10-vendor-contract'}, next:'vendor-bill'}], delta:{evidence:10, capacity:-3}, domains:['finance','ethics']},
        {id:'list-formal', label:T('Listar sólo lo que está firmado'), next:'clean-slate',
          nextWhen:[{when:{hook:'m10-crisis-cost'}, next:'crisis-bill'},{when:{hook:'m10-expansion-budget'}, next:'expansion-bill'},{when:{hook:'m10-vendor-contract'}, next:'vendor-bill'}], delta:{}, domains:['finance'],
          carry:{hooks:[HOOK_UNFUNDED], lesson:T('Lo que no se presupuesta no desaparece: llega igual, sin fondos.')}},
      ]},
    {id:'crisis-bill', kind:'event', when:{hook:'m10-crisis-cost'},
      title:T('Las compensaciones de la crisis del mes 9 consumen 15 % del presupuesto antes de empezar.'),
      choices:[
        {id:'absorb-crisis', label:T('Absorberlas y recortar una iniciativa nueva'), next:'clean-slate', nextWhen:afterCrisis, delta:{budget:-15}, domains:['finance'], carry:{resolveHooks:['m10-crisis-cost']}},
        {id:'spread-crisis', label:T('Repartir el pago en dos años'), next:'clean-slate', nextWhen:afterCrisis, delta:{budget:-8, risk:4}, domains:['finance'], carry:{resolveHooks:['m10-crisis-cost']}},
      ]},
    {id:'expansion-bill', kind:'event', when:{hook:'m10-expansion-budget'},
      title:T('La expansión de Lumen exige dos personas más en soporte para mantener la calidad prometida.'),
      choices:[
        {id:'fund-expansion', label:T('Financiar las dos personas'), next:'clean-slate', nextWhen:afterExpansion, delta:{budget:-14, capacity:10}, domains:['finance','operations'], carry:{resolveHooks:['m10-expansion-budget']}},
        {id:'stretch-team', label:T('Cubrirla con el equipo actual'), next:'clean-slate', nextWhen:afterExpansion, delta:{team:-10}, domains:['operations'], carry:{resolveHooks:['m10-expansion-budget'], flags:['team_stretched']}},
      ]},
    {id:'vendor-bill', kind:'event', when:{hook:'m10-vendor-contract'},
      title:T('Renovar el contrato con Vela Systems cuesta 20 % más. Sustituirlo exige tres meses de migración.'),
      choices:[
        {id:'renew-with-terms', label:T('Renovar con niveles de servicio y penalizaciones por caídas'), next:'clean-slate', delta:{budget:-10, risk:-4}, domains:['commercial','finance'], carry:{resolveHooks:['m10-vendor-contract']}},
        {id:'replace-vendor', label:T('Sustituirlo y aceptar la migración'), next:'clean-slate', delta:{budget:-6, capacity:-8}, domains:['operations','finance'], carry:{resolveHooks:['m10-vendor-contract'], flags:['vendor_exited']}},
      ]},
    {id:'clean-slate', kind:'decision', title:T('Con lo comprometido descontado, queda el presupuesto disponible.'),
      choices:[
        {id:'reserve', label:T('Guardar 10 % como reserva para imprevistos'), next:'close', delta:{risk:-6}, domains:['finance'], carry:{flags:['budget_reserve']}},
        {id:'spend-all', label:T('Asignarlo todo a iniciativas'), next:'close', delta:{risk:6}, domains:['finance']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿cuánto de tu presupuesto lo decidiste este mes y cuánto lo decidieron tus meses anteriores?')},
  ],
};

export const S10_C2: AuthoredChapter = {
  key:'pe-s10-c2', seasonId:SEASON_10_ID, order:2, contentVersion:1, status:'published',
  title:T('Defender una iniciativa','Making the case'),
  competencies:['caso de negocio','argumentación con evidencia','renuncia explícita'],
  initial:{trust:55, capacity:55, budget:70, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[{when:{flag:'budget_reserve'}, delta:{risk:-4}}],
  start:'case',
  startByRole:{admin:'allocate'},
  nodes:[
    {id:'case', kind:'decision', when:{roles:['employee','team_leader']},
      title:T('Tienes cinco minutos ante el comité para pedir fondos para una mejora de tu área.'),
      choices:[
        {id:'evidence-case', label:T('Problema, costo actual, propuesta, costo y cómo medirás el retorno'), next:'committee', delta:{evidence:8}, domains:['finance','leadership']},
        {id:'passion-case', label:T('Explicar con convicción por qué es importante'), next:'committee', delta:{trust:2}, domains:['leadership']},
      ]},
    {id:'allocate', kind:'decision', when:{roles:['admin']},
      title:T('Llegan seis propuestas y hay fondos para dos. Una es de la persona que más resultados ha dado este año.'),
      choices:[
        {id:'rubric', label:T('Evaluar todas con el mismo criterio publicado de antemano'), next:'committee', delta:{evidence:8, trust:4}, domains:['finance','ethics']},
        {id:'reward-star', label:T('Asegurar fondos a quien más ha dado'), next:'committee', delta:{team:-4}, domains:['leadership']},
      ]},
    {id:'committee', kind:'event', title:T('El comité aprueba la mitad de lo pedido.'),
      choices:[
        {id:'rescope', label:T('Reducir el alcance a lo que más retorno da con la mitad'), next:'close', delta:{evidence:4}, domains:['finance','operations']},
        {id:'all-or-nothing', label:T('Rechazar la mitad: sin el total no funciona'), next:'close', delta:{budget:5}, domains:['finance']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿a qué renunciaste explícitamente para financiar lo que elegiste?')},
  ],
};

export const S10_C3: AuthoredChapter = {
  key:'pe-s10-c3', seasonId:SEASON_10_ID, order:3, contentVersion:1, status:'published',
  title:T('Comunicar el presupuesto','Communicating the budget'),
  competencies:['comunicación de malas noticias','alineación'],
  initial:{trust:55, capacity:55, budget:70, risk:20, evidence:15, team:55, margin:50, quality:60},
  initialWhen:[{when:{flag:'team_stretched'}, delta:{team:-6}}],
  start:'tell-team',
  nodes:[
    {id:'tell-team', kind:'decision', title:T('Debes explicar al equipo qué no se financiará el año próximo.'),
      choices:[
        {id:'explain-tradeoffs', label:T('Explicar qué se priorizó, qué no y por qué, con números'), next:'close', delta:{team:4, trust:3}, domains:['leadership']},
        {id:'only-good-news', label:T('Contar sólo lo que sí se aprobó'), next:'close', delta:{team:-2}, domains:['leadership'], carry:{lesson:T('El equipo se entera igual de lo que no se aprobó, pero sin las razones.')}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 10: el presupuesto refleja tus decisiones del año. ¿Lo reconoces?')},
  ],
};

export const SEASON_10: readonly AuthoredChapter[] = Object.freeze([S10_C1, S10_C2, S10_C3]);
