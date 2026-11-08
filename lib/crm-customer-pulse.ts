/** Privacy-thresholded, genuine customer-submitted CSAT/NPS pulse.
 * No individual responses, identities or ratings are available to owner dashboards. */
export type CustomerPulseSnapshot ={
 period_start:string; responses:number; minimum_responses:number;threshold_met:boolean;
 csat_average:number|null;nps_score:number|null;
};
export type CustomerPulseResult={
 status:'unavailable'|'insufficient'|'reportable';
 responses:number|null;csatAverage:number|null;npsScore:number|null;
 reason:string;partial:true;
};
export function evaluateCustomerPulse(s:CustomerPulseSnapshot|null|undefined):CustomerPulseResult{
 const empty=(status:'unavailable'|'insufficient',responses:number|null,reason:string):CustomerPulseResult=>({
  status,responses,csatAverage:null,npsScore:null,reason,partial:true,
 });
 if(!s||!Number.isInteger(s.responses)||s.responses<0||!Number.isInteger(s.minimum_responses)||
    s.minimum_responses<3||typeof s.threshold_met!=='boolean')
  return empty('unavailable',null,'No hay una muestra verificable de satisfacción para esta cuenta.');
 if(!s.threshold_met||s.responses<s.minimum_responses)
  return empty('insufficient',s.responses,'Muestra insuficiente; no se publican puntuaciones individuales ni promedios.');
 if(typeof s.csat_average!=='number'||!Number.isFinite(s.csat_average)||
    s.csat_average<1||s.csat_average>5||
    typeof s.nps_score!=='number'||!Number.isFinite(s.nps_score)||
    s.nps_score< -100||s.nps_score>100)
  return empty('unavailable',s.responses,'Los indicadores agregados no pasaron la validación.');
 return {
  status:'reportable',responses:s.responses,
  csatAverage:s.csat_average,npsScore:s.nps_score,
  reason:'Promedios agregados de respuestas voluntarias autenticadas. No representan a quienes no respondieron.',
  partial:true,
 };
}
