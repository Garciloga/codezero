import type {HomeFilters} from './home-insights.ts';
export function dashboardAvailability(errors:readonly string[]){
 const has=(names:string[])=>names.some(name=>errors.includes(name));
 return {progress:!has(['assignments','results','members']),evidence:!has(['history','profiles','members']),goals:!has(['plans','history','profiles','members']),teams:!has(['teams','members'])};
}
export function dashboardRetryHref(view:string,filters:HomeFilters){
 const q=new URLSearchParams({vista:['alumno','manager','empresa'].includes(view)?view:'alumno'});
 for(const [key,value] of [['equipo',filters.team],['periodo',filters.period],['programa',filters.program],['competencia',filters.competency]] as const)if(value)q.set(key,value);
 return '/inicio?'+q.toString();
}
