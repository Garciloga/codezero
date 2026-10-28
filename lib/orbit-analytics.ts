export const ANALYTICS_SECTIONS=[['overview','Centro de análisis'],['heatmap','Mapa de calor'],['trends','Progreso y tendencias'],['competencies','Competencias'],['participation','Participación y riesgos'],['mobility','Movilidad profesional'],['reports','Informes']] as const;
export type AnalyticsSection=typeof ANALYTICS_SECTIONS[number][0];
export function analyticsSection(value:string):AnalyticsSection|null{return ANALYTICS_SECTIONS.some(([key])=>key===value)?value as AnalyticsSection:null;}
export function analyticsPeriod(value:unknown){return value==='30'||value==='90'?value:'all';}
export function finitePercent(value:unknown):number|null{return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;}
/** Presentation-only sanitization: missing, invalid or negative observations
 * are gaps, not zero. Do not alter authorized source rows or time ranges. */
export function chartObservations<T extends {label:string;value:number|null}>(points:readonly T[]){
 return points.map(point=>({
  ...point,
  value:typeof point.value==='number'&&Number.isFinite(point.value)&&point.value>=0?point.value:null
 }));
}
/** SVG path preserves missing observations as gaps, rather than connecting across them. */
export function chartPath(values:(number|null)[],max:number){
 const scale=Number.isFinite(max)&&max>0?max:1;let result='',previous=false;
 values.forEach((value,i)=>{if(value===null||!Number.isFinite(value)||value<0){previous=false;return;}
  const x=32+(values.length<2?0:i*576/(values.length-1)),y=180-Math.min(1,value/scale)*144;
  result+=(previous?' L ':' M ')+x.toFixed(1)+' '+y.toFixed(1);previous=true;
 });return result.trim();
}
