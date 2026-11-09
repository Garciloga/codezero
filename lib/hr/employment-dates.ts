import {isoDate} from "./employee-contracts.ts";
export type EmploymentWindow={start:string;end:string|null};
const sorted=(windows:EmploymentWindow[])=>windows.slice().sort((a,b)=>a.start.localeCompare(b.start));
function nextDay(date:string):string{
  const d=new Date(date+"T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate()+1);
  return d.toISOString().slice(0,10);
}
export function firstEmploymentDate(windows:EmploymentWindow[]):string|null{
  const valid=windows.filter(w=>isoDate(w.start)&&(!w.end||isoDate(w.end)));
  return sorted(valid)[0]?.start??null;
}
export function dateCovered(day:string,windows:EmploymentWindow[]):boolean{
  return isoDate(day)&&windows.some(w=>isoDate(w.start)&&day>=w.start&&(!w.end||day<=w.end));
}
/** Only returns true if no days of the requested leave/timecard period fall outside employment.
 * Supports contiguous contracts, disallows gaps including one uncontracted day. */
export function rangeCovered(start:string,end:string,windows:EmploymentWindow[]):boolean{
  if(!isoDate(start)||!isoDate(end)||start>end)return false;
  let coveredTo:string|null=null;
  for(const w of sorted(windows)){
    if(!isoDate(w.start)||(w.end!==null&&(!isoDate(w.end)||w.end<w.start)))continue;
    if(coveredTo===null){
      if(w.start>start || (w.end!==null&&w.end<start))continue;
    }else if(w.start>nextDay(coveredTo))return false;
    if(w.end===null)return true;
    if(w.end>=end)return true;
    if(coveredTo===null||w.end>coveredTo)coveredTo=w.end;
  }
  return false;
}
