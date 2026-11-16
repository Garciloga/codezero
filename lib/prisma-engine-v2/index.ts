import type {Scenario} from './types.ts';
import {CS_RENOVACION} from './scenarios/cs-renovacion-en-riesgo.ts';
import {CS_ONBOARDING} from './scenarios/cs-onboarding-descarrilado.ts';
import {CS_INCIDENTE} from './scenarios/cs-incidente-critico.ts';
import {LEGACY_PUBLIC_V2} from './scenarios/legacy-public-expanded.ts';

export * from './types.ts';
export * from './engine.ts';
export * from './analysis.ts';
export * from './catalog.ts';
export {scenarioErrors, assertValidScenario, optionCosts, optionBalance} from './validate.ts';

/** Registro de escenarios v2. Para agregar uno: crea su archivo de datos en scenarios/ y súmalo aquí. */
export const SCENARIOS_V2: readonly Scenario[] = [CS_ONBOARDING, CS_RENOVACION, CS_INCIDENTE, LEGACY_PUBLIC_V2];
export const scenarioById = (id: string) => SCENARIOS_V2.find(s => s.id === id) ?? null;
