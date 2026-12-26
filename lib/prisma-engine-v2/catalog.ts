import {SITUATIONS_BY_INDUSTRY} from './industry-situations.ts';
import type {Archetype, ArchetypeKey, Difficulty, DifficultyKey, Industry, IndicatorKey} from './types.ts';

/** Arquetipos de cliente: cambian pesos de efectos, tiempo disponible y textos. */
export const ARCHETYPES: Readonly<Record<ArchetypeKey, Archetype>> = {
  analitico: {key: 'analitico', label: {es: 'Analítico', en: 'Analytical'},
    description: {es: 'Pide datos y castiga las promesas sin sustento.', en: 'Wants data and punishes unsupported promises.'},
    weights: {confianza: 1.2, reputacion: 0.9}, timeFactor: 1.2},
  politico: {key: 'politico', label: {es: 'Político', en: 'Political'},
    description: {es: 'Cuida su posición interna; la reputación pesa más que el detalle.', en: 'Protects their internal position; reputation outweighs detail.'},
    weights: {reputacion: 1.3, relacionInterna: 1.2}, timeFactor: 1},
  apurado: {key: 'apurado', label: {es: 'Apurado', en: 'Rushed'},
    description: {es: 'Quiere respuestas hoy; el tiempo se consume más rápido.', en: 'Wants answers today; time runs out faster.'},
    weights: {tiempo: 1.4, riesgo: 1.1}, timeFactor: 0.7},
  hostil: {key: 'hostil', label: {es: 'Hostil', en: 'Hostile'},
    description: {es: 'Llega molesto: los errores cuestan el doble en confianza.', en: 'Arrives upset: mistakes cost double in trust.'},
    weights: {confianza: 1.5, riesgo: 1.2}, timeFactor: 0.9},
};

export const INDUSTRIES: readonly Industry[] = [
  {key: 'saas', label: {es: 'Software B2B', en: 'B2B software'}, client: {es: 'una empresa de software', en: 'a software company'}, weights: {capacidad: 1.1}, situations: SITUATIONS_BY_INDUSTRY.saas},
  {key: 'salud', label: {es: 'Salud', en: 'Healthcare'}, client: {es: 'una red de clínicas', en: 'a clinic network'}, weights: {riesgo: 1.3, reputacion: 1.2}, situations: SITUATIONS_BY_INDUSTRY.salud},
  {key: 'retail', label: {es: 'Comercio minorista', en: 'Retail'}, client: {es: 'una cadena de tiendas', en: 'a retail chain'}, weights: {margen: 1.3, tiempo: 1.1}, situations: SITUATIONS_BY_INDUSTRY.retail},
  {key: 'logistica', label: {es: 'Logística', en: 'Logistics'}, client: {es: 'un operador logístico', en: 'a logistics operator'}, weights: {capacidad: 1.2, tiempo: 1.2}, situations: SITUATIONS_BY_INDUSTRY.logistica},
];

export const DIFFICULTIES: Readonly<Record<DifficultyKey, Difficulty>> = {
  junior: {key: 'junior', label: {es: 'Junior', en: 'Junior'},
    visible: ['confianza','capacidad','riesgo','tiempo','relacionInterna','margen','reputacion'], timeFactor: 1.5, effectScale: 0.8},
  senior: {key: 'senior', label: {es: 'Senior', en: 'Senior'},
    visible: ['confianza','capacidad','riesgo','tiempo','margen'], timeFactor: 1, effectScale: 1},
  manager: {key: 'manager', label: {es: 'Manager', en: 'Manager'},
    visible: ['confianza','margen','reputacion'], timeFactor: 0.7, effectScale: 1.3},
};

export const INDICATOR_LABELS: Readonly<Record<IndicatorKey, {es: string; en: string}>> = {
  confianza: {es: 'Confianza', en: 'Trust'},
  capacidad: {es: 'Capacidad', en: 'Capacity'},
  riesgo: {es: 'Riesgo', en: 'Risk'},
  tiempo: {es: 'Tiempo', en: 'Time'},
  relacionInterna: {es: 'Relación interna', en: 'Internal relations'},
  margen: {es: 'Margen', en: 'Margin'},
  reputacion: {es: 'Reputación', en: 'Reputation'},
};
