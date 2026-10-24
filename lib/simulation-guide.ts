import type {CompetencyKey} from './competency-matrix';
/** Editorial practice topics, not evidence mappings or level calculations. Existing matrix keys only. */
export const SIMULATION_GUIDES:Record<string,{objective:string;competencies:CompetencyKey[]}>={
 'support-export':{objective:'Diagnosticar el incidente sin exponer credenciales y verificar la recuperación con seguimiento.',competencies:['diagnosis','technical','documentation']},
 'sdr-prospecting':{objective:'Preparar contactos relevantes, respetar preferencias y documentar un traspaso calificado.',competencies:['communication','diagnosis','documentation']},
 'lead-capacity':{objective:'Priorizar la capacidad, conversar con respeto y delegar con criterios verificables.',competencies:['prioritization','collaboration','planning']},
 'growth-experiment':{objective:'Interpretar un experimento sin sesgos y comunicar sus límites con datos legítimos.',competencies:['data','diagnosis','communication']},
};
