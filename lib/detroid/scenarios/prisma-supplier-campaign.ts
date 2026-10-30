import type {CampaignDefinition} from '../causal-campaign.ts';

/** F1 first functional deliverable: three linked chapters across nine months.
 * Chapter 1 supplier decision -> chapter 3 ultimatum event + changed options.
 * Alternative routes: diversifying (event never occurs) or negotiating an exit
 * clause in chapter 2 (recovery: reversible price hike is cancelled).
 * Fictional case; metrics describe the company, not the learner. */
export const PRISMA_SUPPLIER_CAMPAIGN: CampaignDefinition = {
  id: 'prisma-supplier-dependency', version: 1,
  initial: {'resources.cash': 100, 'resources.capacity': 60, 'risks.supply': 30, 'relationships.supplier': 50, 'relationships.team': 60},
  flags: ['exclusive_contract', 'exit_clause', 'burnout', 'dependency_crisis'],
  accumulators: ['fatigue'],
  chapters: [
    {id: 'ch1-foundation', title: 'Capítulo 1 · Abastecimiento', month: 1, start: 'c1-supplier', nodes: [
      {id: 'c1-supplier', title: 'Un proveedor ofrece 30% de descuento a cambio de exclusividad por dos años.',
        dilemma: {tradeoffs: ['Liquidez inmediata frente a dependencia futura', 'Simplicidad operativa frente a resiliencia']},
        choices: [
          {id: 'exclusive', label: 'Firmar la exclusividad y liberar caja', next: 'c1-team',
            effects: [
              {id: 'discount', kind: 'immediate', delta: {'resources.cash': 30, 'risks.supply': 10}, set: {exclusive_contract: true}},
              {id: 'price_hike', kind: 'cross', atChapter: 'ch3-shock', when: {flag: 'exclusive_contract'}, cancelledBy: 'exit_clause', delta: {'resources.cash': -40, 'risks.supply': 15}},
            ]},
          {id: 'diversify', label: 'Mantener tres proveedores con mayor costo', next: 'c1-team',
            effects: [{id: 'diversified', kind: 'immediate', delta: {'resources.cash': -10, 'risks.supply': -10}}]},
        ]},
      {id: 'c1-team', title: 'El lanzamiento se adelanta; el equipo ya está al límite.', choices: [
        {id: 'crunch', label: 'Pedir horas extra durante seis semanas', next: 'c2-renewal',
          effects: [{id: 'fatigue1', kind: 'cumulative', accumulator: 'fatigue', amount: 1, threshold: 2, delta: {'relationships.team': -20}, set: {burnout: true}},
            {id: 'output', kind: 'immediate', delta: {'resources.capacity': 10}}]},
        {id: 'hire', label: 'Contratar apoyo temporal', next: 'c2-renewal', effects: [{id: 'temp_hire', kind: 'immediate', delta: {'resources.cash': -15, 'relationships.team': 5}}]},
      ]},
    ]},
    {id: 'ch2-renewal', title: 'Capítulo 2 · Renovación', month: 4, start: 'c2-renewal', nodes: [
      {id: 'c2-renewal', title: 'Revisión trimestral de contratos de abastecimiento.',
        context: [{when: {flag: 'exclusive_contract'}, text: 'El proveedor exclusivo propone renovar anticipadamente con nuevas condiciones.'},
          {when: {not: {flag: 'exclusive_contract'}}, text: 'Tus tres proveedores compiten por un mayor volumen.'}],
        dilemma: {tradeoffs: ['Relación con el proveedor frente a flexibilidad contractual', 'Costo hoy frente a riesgo en seis meses']},
        choices: [
          {id: 'negotiate_exit', label: 'Negociar una cláusula de salida aunque tense la relación', next: 'c2-team', requires: {flag: 'exclusive_contract'},
            difficulty: {base: 45, modifiers: [{when: {metric: 'relationships.supplier', lte: 40}, delta: 20, note: 'relación deteriorada'}]},
            effects: [{id: 'exit_negotiated', kind: 'immediate', delta: {'resources.cash': -10, 'relationships.supplier': -15}, set: {exit_clause: true}}]},
          {id: 'accept_renewal', label: 'Aceptar la renovación y cuidar la relación', next: 'c2-team', requires: {flag: 'exclusive_contract'},
            effects: [{id: 'goodwill', kind: 'immediate', delta: {'relationships.supplier': 15}}]},
          {id: 'expand_suppliers', label: 'Repartir volumen entre los proveedores', next: 'c2-team', requires: {not: {flag: 'exclusive_contract'}},
            effects: [{id: 'volume_split', kind: 'immediate', delta: {'resources.cash': -5, 'relationships.supplier': 5}}]},
        ]},
      {id: 'c2-team', title: 'Un cliente clave pide una entrega extraordinaria.', choices: [
        {id: 'crunch', label: 'Otra ronda de horas extra', next: 'c3-shock',
          effects: [{id: 'fatigue2', kind: 'cumulative', accumulator: 'fatigue', amount: 1, threshold: 2, delta: {'relationships.team': -20}, set: {burnout: true}},
            {id: 'client_won', kind: 'conditional', when: {metric: 'resources.capacity', gte: 70}, delta: {'resources.cash': 15}}]},
        {id: 'negotiate_date', label: 'Negociar la fecha con el cliente', next: 'c3-shock', effects: [{id: 'date_moved', kind: 'immediate', delta: {'resources.cash': -5}}]},
      ]},
    ]},
    {id: 'ch3-shock', title: 'Capítulo 3 · Choque de suministro', month: 9, start: 'c3-shock', nodes: [
      {id: 'c3-shock', title: 'Escasez global de componentes.',
        onEnter: [{id: 'supplier_ultimatum', title: 'El proveedor exclusivo impone un ultimátum de precio y volumen',
          when: {all: [{flag: 'exclusive_contract'}, {not: {flag: 'exit_clause'}}]},
          effects: [{id: 'ultimatum', kind: 'immediate', delta: {'risks.supply': 15}, set: {dependency_crisis: true}}]}],
        context: [{when: {flag: 'dependency_crisis'}, text: 'Tu único proveedor exige aceptar sus condiciones en 72 horas.'},
          {when: {not: {flag: 'dependency_crisis'}}, text: 'Tienes alternativas de abastecimiento, aunque más caras.'}],
        dilemma: {tradeoffs: ['Continuidad operativa frente a autonomía', 'Proteger margen frente a proteger al equipo']},
        choices: [
          {id: 'accept_terms', label: 'Aceptar el ultimátum para no detener la operación', next: 'c3-close', requires: {flag: 'dependency_crisis'},
            effects: [{id: 'terms_accepted', kind: 'immediate', delta: {'resources.cash': -20}}]},
          {id: 'emergency_switch', label: 'Romper con el proveedor y migrar de emergencia', next: 'c3-close', requires: {flag: 'dependency_crisis'},
            difficulty: {base: 70, modifiers: [{when: {flag: 'burnout'}, delta: 15, note: 'equipo agotado'}]},
            effects: [{id: 'supplier_broken', kind: 'immediate', irreversible: true, delta: {'relationships.supplier': -40, 'risks.supply': -15, 'resources.cash': -25}}]},
          {id: 'steady_sourcing', label: 'Reasignar volumen entre proveedores alternos', next: 'c3-close', requires: {not: {flag: 'dependency_crisis'}},
            effects: [{id: 'steady', kind: 'immediate', delta: {'resources.cash': -10, 'risks.supply': -5}}]},
          {id: 'invest_quality', label: 'Invertir en calidad y comunicar retrasos', next: 'c3-close',
            difficulty: {base: 30, modifiers: [{when: {flag: 'dependency_crisis'}, delta: 25, note: 'sin poder de negociación'}]},
            effects: [{id: 'quality', kind: 'immediate', delta: {'resources.cash': -15, 'relationships.team': 5}}]},
        ]},
      {id: 'c3-close', title: 'Cierre del ejercicio y lecciones aprendidas.', terminal: true, choices: []},
    ]},
  ],
};
