export type CriticalJourney={readonly id:string;readonly title:string;readonly modules:readonly string[];readonly required:readonly string[]};
export const CRITICAL_JOURNEYS:readonly CriticalJourney[];
export function buildCriticalReport(options?:{
  modules?:readonly {id:string}[];
  browser?:{kind?:string;runnerSha?:string;targetSha?:string;targetDeploymentId?:string;teardown?:string;checks?:readonly {id:string;status:string}[]}|null;
  expectedTargetSha?:string|null;
  expectedDeploymentId?:string|null;
}):{
 schemaVersion:number;kind:string;criticalJourneys:number;catalogued:number;notCovered:number;
 blocked:number;browserEvidenceAttested:boolean;productionAuthorized:false;certified:false;
 rows:readonly (CriticalJourney&{status:string;reason:string;missingModules:readonly string[];
 partialBrowserSignals:readonly {id:string;status:string}[];certified:false})[];
};
