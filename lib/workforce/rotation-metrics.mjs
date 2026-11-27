/** Organization-wide rotation: departures / average opening and closing headcount.
 * Only complete, authorized lifecycle events from the same tenant and [start,end) period.
 * Internal transfers are not departures. Never infer headcount from license usage.
 * Branch-level turnover requires separately reconciled inbound/outbound movements.
 * A reconciliation failure means unavailable, not zero. No database or billing writes.
 */
export function summarizeWorkforceRotation(input){
 const unavailable=reason=>({status:'UNAVAILABLE',reason});
 const validCount=n=>Number.isSafeInteger(n)&&n>=0;
 if(!input||typeof input.organizationId!=='string'||!input.organizationId||!validCount(input.openingHeadcount)||!validCount(input.closingHeadcount)||!Array.isArray(input.events)||input.complete!==true)return unavailable('INCOMPLETE_INPUT');
 const start=Date.parse(input.startUtc),end=Date.parse(input.endUtc);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return unavailable('INVALID_PERIOD');
 const events=new Set(),counts={hires:0,rehires:0,departures:0,transfers:0};
 for(const event of input.events){
  if(!event||event.organizationId!==input.organizationId||typeof event.id!=='string'||!event.id||typeof event.employeeId!=='string'||!event.employeeId||events.has(event.id))return unavailable('INVALID_EVENT');
  const t=Date.parse(event.effectiveAtUtc);
  if(!Number.isFinite(t)||t<start||t>=end)return unavailable('EVENT_OUTSIDE_PERIOD');
  if(event.type==='HIRE')counts.hires++;
  else if(event.type==='REHIRE')counts.rehires++;
  else if(event.type==='DEPARTURE')counts.departures++;
  else if(event.type==='TRANSFER')counts.transfers++;
  else return unavailable('UNKNOWN_EVENT_TYPE');
  events.add(event.id);
 }
 const expectedClosing=input.openingHeadcount+counts.hires+counts.rehires-counts.departures;
 if(expectedClosing!==input.closingHeadcount)return unavailable('HEADCOUNT_NOT_RECONCILED');
 const averageHeadcount=input.openingHeadcount/2+input.closingHeadcount/2;
 return {status:'AVAILABLE',period:{startUtc:new Date(start).toISOString(),endUtc:new Date(end).toISOString()},openingHeadcount:input.openingHeadcount,closingHeadcount:input.closingHeadcount,averageHeadcount,...counts,rotationPercent:averageHeadcount===0?null:100*counts.departures/averageHeadcount};
}
