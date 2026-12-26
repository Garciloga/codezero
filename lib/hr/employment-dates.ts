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

/** Último día realmente cubierto por contrato entre el inicio del mes y el corte.
 * Permite consultar un mes de baja o de recontratación sin simular días posteriores. */
export function lastCoveredDayInMonth(
 month:string,through:string,windows:EmploymentWindow[]
):string|null{
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!isoDate(through)||
    through.slice(0,7)<month)return null;
 const beginning=month+"-01";
 const endOfMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0))
   .toISOString().slice(0,10);
 const ceiling=through<endOfMonth?through:endOfMonth;
 if(ceiling<beginning)return null;
 let last:string|null=null;
 for(const w of windows){
   if(!isoDate(w.start)||(w.end!==null&&(!isoDate(w.end)||w.end<w.start)))continue;
   const first=w.start>beginning?w.start:beginning;
   const end=w.end&&w.end<ceiling?w.end:ceiling;
   if(first<=end&&(!last||end>last))last=end;
 }
 return last;
}

/** Inicio de antigüedad del tramo continuo que cubre el día consultado.
 * Contratos consecutivos preservan antigüedad; una separación la reinicia.
 * No crea devengos ni modifica libros históricos. */
export function continuousEmploymentStart(day:string,windows:EmploymentWindow[]):string|null{
 if(!isoDate(day))return null;
 let anchor:string|null=null;
 let end:string|null=null;
 for(const w of sorted(windows)){
   if(!isoDate(w.start)||(w.end!==null&&(!isoDate(w.end)||w.end<w.start)))continue;
   if(anchor===null||(end!==null&&w.start>nextDay(end))){
     anchor=w.start;
     end=w.end;
   }else if(end!==null&&(w.end===null||w.end>end)){
     end=w.end;
   }
   if(anchor<=day&&(end===null||day<=end))return anchor;
 }
 return null;
}
