/** Get the Monday of the specified instant in Garciloga's CDMX calendar. */
export function mexicoWeekStart(at:Date):string {
  if(!Number.isFinite(at.getTime()))throw Error("INVALID_WEEK_INSTANT");
  const parts=new Intl.DateTimeFormat("en-US",{
    timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"
  }).formatToParts(at);
  const values=Object.fromEntries(parts.filter(p=>
    ["year","month","day"].includes(p.type)
  ).map(p=>[p.type,p.value]));
  const y=Number(values.year),m=Number(values.month),d=Number(values.day);
  if(!Number.isInteger(y)||!Number.isInteger(m)||!Number.isInteger(d))
    throw Error("INVALID_CDMX_DATE");
  const utc=new Date(Date.UTC(y,m-1,d));
  const daysSinceMonday=(utc.getUTCDay()+6)%7;
  utc.setUTCDate(utc.getUTCDate()-daysSinceMonday);
  return utc.toISOString().slice(0,10);
}
