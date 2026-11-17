/**
 * Migración del escenario público actual (lib/prisma-public-expanded.ts, motor v1) al formato v2.
 * El archivo original NO se modifica: la portada sigue usándolo. Esta versión es un adaptador
 * generado a partir de esos datos más los cierres y epílogos (que v1 no tenía).
 *
 * Reglas de la migración:
 *  - trust/capacity/risk → confianza/capacidad/riesgo; los indicadores nuevos parten en 50.
 *  - `later` (efectos diferidos anclados a un nodo) → `deferred.atNode`.
 *  - `minimumMetrics` → `requires.min`.
 *  - Cada decisión consume 3 de `tiempo`: así ninguna opción v1 queda sin costo.
 *  - El único nodo terminal de v1 se vuelve nodo `final` con 6 cierres según los indicadores.
 *  - Ids de opción: `<nodo>-<opción>` (en v1 se repiten entre nodos).
 */
import type {Metrics, Scenario as LegacyScenario} from '../../detroid/engine.ts';
import {PUBLIC_CHOICE_COMPETENCY_IMPACTS, PUBLIC_EXPANDED_SCENARIO} from '../../prisma-public-expanded.ts';
import type {CompetencyKey} from '../../competency-matrix.ts';
import type {Close, Delta, IndicatorKey, Scenario, ScenarioNode} from '../types.ts';
import {CS_WORLD, INVESTIGATE_COST, t} from './shared.ts';

const KEY: Record<string, IndicatorKey> = {trust: 'confianza', capacity: 'capacidad', risk: 'riesgo'};
const COMPETENCY: Record<string, CompetencyKey> = {'Análisis': 'diagnosis', 'Criterio': 'prioritization', 'Colaboración': 'collaboration', 'Aprendizaje': 'documentation'};
const mapDelta = (m: Metrics): Delta => Object.fromEntries(Object.entries(m).map(([k, v]) => [KEY[k] ?? fail(k), v]));
function fail(k: string): never { throw new Error(`LEGACY_METRIC_UNKNOWN:${k}`); }

const LEGACY_CLOSES: readonly Close[] = [
  {id: 'referencia', outcome: 'referencia', title: t('El cliente te recomienda', 'The client recommends you'), summary: t('Renuevan y aceptan ser referencia.', 'They renew and agree to be a reference.'),
    epilogue3m: t('El cliente comparte el caso con otra área.', 'The client shares the case with another area.'), epilogue1y: t('Llegan dos referencias nuevas.', 'Two new referrals arrive.')},
  {id: 'renovacion', outcome: 'renovacion', title: t('Renovación', 'Renewal'), summary: t('El cliente renueva.', 'The client renews.'),
    epilogue3m: t('El equipo mantiene el ritmo acordado.', 'The team keeps the agreed pace.'), epilogue1y: t('Renovación sin fricción.', 'Frictionless renewal.')},
  {id: 'renovacion_parcial', outcome: 'renovacionParcial', title: t('Renovación con dudas', 'Renewal with doubts'), summary: t('Renuevan con menos alcance.', 'They renew with reduced scope.'),
    epilogue3m: t('Piden revisar el valor cada mes.', 'They ask for a monthly value review.'), epilogue1y: t('La cuenta se mantiene sin crecer.', 'The account holds without growth.')},
  {id: 'escalamiento', outcome: 'escalamiento', title: t('Escalamiento', 'Escalation'), summary: t('El cliente escala el caso a dirección.', 'The client escalates to leadership.'),
    epilogue3m: t('Dirección toma la cuenta.', 'Leadership takes the account.'), epilogue1y: t('La relación se recupera a medias.', 'The relationship partly recovers.')},
  {id: 'pausa', outcome: 'pausa', title: t('En observación', 'On probation'), summary: t('Firman un periodo corto mientras evalúan.', 'They sign a short term while they evaluate.'),
    epilogue3m: t('Vuelves a negociar con menos margen.', 'You renegotiate with less room.'), epilogue1y: t('La cuenta deja de ser estratégica.', 'The account stops being strategic.')},
  {id: 'churn', outcome: 'churn', title: t('El cliente se va', 'The client leaves'), summary: t('No renuevan.', 'They do not renew.'),
    epilogue3m: t('Inicia la migración a otro proveedor.', 'Migration to another vendor begins.'), epilogue1y: t('El caso se usa para mejorar el proceso.', 'The case is used to improve the process.')},
];

export function migrateLegacyScenario(legacy: LegacyScenario, impacts: Record<string, Record<string, number>>): Scenario {
  const initial = {confianza: 50, capacidad: 50, riesgo: 50, tiempo: 70, relacionInterna: 50, margen: 50, reputacion: 50};
  for (const [k, v] of Object.entries(legacy.initial)) initial[KEY[k] ?? fail(k)] = v;
  const nodes: ScenarioNode[] = legacy.nodes.map(n => n.terminal
    ? {id: n.id, kind: 'final', title: {es: n.title}, body: {es: n.title}, options: [], closes: [
      {when: {min: {confianza: 75}, max: {riesgo: 25}}, close: 'referencia'},
      {when: {min: {confianza: 60}, max: {riesgo: 40}}, close: 'renovacion'},
      {when: {min: {riesgo: 55}}, close: 'escalamiento'},
      {when: {min: {confianza: 50}}, close: 'renovacion_parcial'},
      {when: {min: {confianza: 38}}, close: 'pausa'},
      {close: 'churn'},
    ]}
    : {id: n.id, kind: 'decision', title: {es: n.title}, body: {es: n.title}, options: n.choices.map(c => {
      const comp = Object.keys(impacts[`${n.id}:${c.id}`] ?? {}).map(k => COMPETENCY[k]).filter(Boolean);
      return {id: `${n.id}-${c.id}`, label: {es: c.label}, next: c.next,
        effects: {...mapDelta(c.delta), tiempo: -3},
        ...(c.minimumMetrics ? {requires: {min: mapDelta(c.minimumMetrics)}} : {}),
        deferred: (c.later ?? []).map(l => ({atNode: l.at, effects: mapDelta(l.delta), text: t('Se activa una consecuencia de esta decisión.', 'A consequence of this decision kicks in.')})),
        competencies: comp.length ? [...new Set(comp)] : ['diagnosis']};
    })});
  return {id: `${legacy.id}-v2`, version: 1, position: 'Customer Success Specialist',
    title: t('Caso público: el cliente urgente', 'Public case: the urgent client'),
    brief: t('El escenario público de Prisma, migrado al motor v2.', 'The public Prisma scenario, migrated to engine v2.'),
    start: legacy.start, initial, world: CS_WORLD, investigateCost: INVESTIGATE_COST, nodes, closes: LEGACY_CLOSES};
}

export const LEGACY_PUBLIC_V2: Scenario = migrateLegacyScenario(PUBLIC_EXPANDED_SCENARIO, PUBLIC_CHOICE_COMPETENCY_IMPACTS);
