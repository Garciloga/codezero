import type {Scenario} from './types.ts';
import {CS_RENOVACION} from './scenarios/cs-renovacion-en-riesgo.ts';
import {CS_ONBOARDING} from './scenarios/cs-onboarding-descarrilado.ts';
import {CS_INCIDENTE} from './scenarios/cs-incidente-critico.ts';
import {LEGACY_PUBLIC_V2} from './scenarios/legacy-public-expanded.ts';
import {AM_EXPANSION} from './scenarios/am-expansion-bajo-presion.ts';
import {SOP_COLA} from './scenarios/sop-cola-critica.ts';
import {ONB_CAPACITACION} from './scenarios/onb-capacitacion-saltada.ts';
import {TEC_ERROR} from './scenarios/tec-error-irreproducible.ts';
import {KAM_MULTIAREA} from './scenarios/kam-cuenta-multiarea.ts';
import {PS_PROMESA} from './scenarios/ps-funcion-prometida.ts';
import {PM_ALCANCE} from './scenarios/pm-alcance-creciente.ts';
import {LEAD_CONFLICTO} from './scenarios/lead-conflicto-equipo.ts';

/** Registro de escenarios v2. Para agregar uno: crea su archivo de datos en scenarios/ y súmalo aquí. */
export const SCENARIOS_V2: readonly Scenario[] = [CS_ONBOARDING, CS_RENOVACION, CS_INCIDENTE, ONB_CAPACITACION, AM_EXPANSION, KAM_MULTIAREA,
  SOP_COLA, TEC_ERROR, PS_PROMESA, PM_ALCANCE, LEAD_CONFLICTO, LEGACY_PUBLIC_V2];
/** Escenarios que aparecen en el simulador (el caso público migrado solo existe por compatibilidad). */
export const LISTED_SCENARIOS: readonly Scenario[] = SCENARIOS_V2.filter(s => s !== LEGACY_PUBLIC_V2);
export const scenarioById = (id: string) => SCENARIOS_V2.find(s => s.id === id) ?? null;
