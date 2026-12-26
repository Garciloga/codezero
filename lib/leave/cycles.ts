import {isoDate} from "../hr/employee-contracts.ts";
export type CycleBasis="CALENDAR"|"CONTRACT";
export type CycleSetting={
 basis:CycleBasis;startMonth:number;durationMonths:1|2|3|4|6|12;
};
export type LeaveCycle={start:string;end:string;visibleFrom:string;visibleTo:string};
const PERIODS=[1,2,3,4,6,12] as const;
const monthNumber=(d:string)=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
const fromMonth=(index:number,day:number)=>{
 const y=Math.floor(index/12),m=index%12;
 const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 return new Date(Date.UTC(y,m,Math.min(day,last))).toISOString().slice(0,10);
};
const previousDay=(d:string)=>new Date(Date.parse(d+"T00:00:00Z")-86_400_000).toISOString().slice(0,10);
const cycleError=()=>{throw Error("INVALID_LEAVE_CYCLE");};
export function validateCycleSetting(input:unknown):CycleSetting{
 if(!input||typeof input!=="object"||Array.isArray(input))return cycleError();
 const v=input as Record<string,unknown>;
 if(v.basis!=="CALENDAR"&&v.basis!=="CONTRACT")return cycleError();
 if(!Number.isInteger(v.startMonth)||Number(v.startMonth)<1||Number(v.startMonth)>12)return cycleError();
 if(!PERIODS.includes(v.durationMonths as 1))return cycleError();
 return {basis:v.basis,startMonth:Number(v.startMonth),durationMonths:v.durationMonths as CycleSetting["durationMonths"]};
}
/** The origin month is fixed. Contract cycles use the original hire-day anchor
 * (e.g. Jan 31 -> Feb 28 -> Mar 31, without accumulated February drift). */
export function cycleForDate(date:string,hireDate:string,setting:CycleSetting,
  effectiveFrom:string=hireDate,contractEnd:string|null=null):LeaveCycle|null{
 if(!isoDate(date)||!isoDate(hireDate)||!isoDate(effectiveFrom)||
    (contractEnd!==null&&!isoDate(contractEnd)))throw Error("INVALID_LEAVE_CYCLE_DATE");
 const c=validateCycleSetting(setting);
 if(date<hireDate)return null;
 if(contractEnd&&date>contractEnd)return null;
 const current=monthNumber(date);
 const origin=c.basis==="CONTRACT"?monthNumber(hireDate):2000*12+(c.startMonth-1);
 const anchorDay=c.basis==="CONTRACT"?Number(hireDate.slice(8)):1;
 let i=Math.floor((current-origin)/c.durationMonths);
 let start=fromMonth(origin+i*c.durationMonths,anchorDay);
 if(start>date){i--;start=fromMonth(origin+i*c.durationMonths,anchorDay);}
 const next=fromMonth(origin+(i+1)*c.durationMonths,anchorDay);
 const end=previousDay(next);
 const visibleFrom=[start,hireDate,effectiveFrom].sort().at(-1)!;
 const visibleTo=contractEnd&&contractEnd<end?contractEnd:end;
 if(visibleFrom>visibleTo)return null;
 return {start,end,visibleFrom,visibleTo};
}
/** Returns a bounded set of cycles, newest first; never creates a cycle before hire. */
export function cyclesThrough(
 date:string,hireDate:string,setting:CycleSetting,effectiveFrom:string=hireDate,
 contractEnd:string|null=null,limit=24
):LeaveCycle[]{
 if(!Number.isInteger(limit)||limit<1||limit>60)throw Error("INVALID_CYCLE_LIMIT");
 let cursor=date;
 const cycles:LeaveCycle[]=[];
 for(let attempt=0;attempt<limit+3&&cycles.length<limit;attempt++){
   const cycle=cycleForDate(cursor,hireDate,setting,effectiveFrom,contractEnd);
   if(!cycle)break;
   cycles.push(cycle);
   const prior=previousDay(cycle.start);
   if(prior<hireDate||prior<effectiveFrom)break;
   cursor=prior;
 }
 return cycles;
}
/** Preview of proportional fixed allowance, not a grant. Actual credits remain
 * in the immutable leave ledger and are never inserted by this function. */
export function proratedFixedUnits(
 units:number,cycle:Pick<LeaveCycle,"start"|"end"|"visibleFrom"|"visibleTo">,
 method:"DAYS"|"MONTHS"="DAYS"
):number{
 if(!Number.isFinite(units)||units<0||units>100000||cycle.visibleTo<cycle.visibleFrom)
  throw Error("INVALID_PRORATION");
 const startDay=Date.parse(cycle.start+"T00:00:00Z")/86_400_000;
 const endDay=Date.parse(cycle.end+"T00:00:00Z")/86_400_000;
 const fromDay=Date.parse(cycle.visibleFrom+"T00:00:00Z")/86_400_000;
 const toDay=Date.parse(cycle.visibleTo+"T00:00:00Z")/86_400_000;
 if(![startDay,endDay,fromDay,toDay].every(Number.isFinite)||fromDay<startDay||toDay>endDay)throw Error("INVALID_PRORATION");
 let fraction=0;
 if(method==="DAYS")fraction=(toDay-fromDay+1)/(endDay-startDay+1);
 else {
   let inMonth=0,allMonths=0;
   for(let m=monthNumber(cycle.start);m<=monthNumber(cycle.end);m++){
     const first=Date.parse(fromMonth(m,1)+"T00:00:00Z")/86_400_000;
     const last=Date.parse(previousDay(fromMonth(m+1,1))+"T00:00:00Z")/86_400_000;
     const full=Math.max(0,Math.min(last,endDay)-Math.max(first,startDay)+1);
     const active=Math.max(0,Math.min(last,toDay)-Math.max(first,fromDay)+1);
     allMonths+=full/(last-first+1);
     inMonth+=active/(last-first+1);
   }
   fraction=allMonths>0?inMonth/allMonths:0;
 }
 return Math.round(units*fraction*10000)/10000;
}
export type AccrualSchedule="ALL_AT_ONCE"|"DAILY"|"MONTHLY_FIRST_DAY"|"MONTHLY_LAST_DAY"|
 "MONTHLY_15TH"|"TWICE_A_MONTH"|"MENSIVERSARY";
/** Preview dates only: posting grants must remain an explicitly authorized,
 * idempotent ledger operation. */
export function scheduledAccrualDates(
 from:string,through:string,hireDate:string,schedule:AccrualSchedule,limit=400
):string[]{
 if(!isoDate(from)||!isoDate(through)||!isoDate(hireDate)||through<from||
   !Number.isInteger(limit)||limit<1||limit>1500)throw Error("INVALID_ACCRUAL_DATES");
 if(schedule==="ALL_AT_ONCE")return [from].filter(d=>d>=hireDate);
 const dates:string[]=[];
 if(schedule==="DAILY"){
  for(let d=Date.parse(from+"T00:00:00Z");d<=Date.parse(through+"T00:00:00Z")&&dates.length<limit;d+=86_400_000){
   const iso=new Date(d).toISOString().slice(0,10);
   if(iso>=hireDate)dates.push(iso);
  }
  return dates;
 }
 for(let month=monthNumber(from);month<=monthNumber(through)&&dates.length<limit;month++){
  const possibilities: string[]=[];
  if(schedule==="MONTHLY_FIRST_DAY"||schedule==="TWICE_A_MONTH")possibilities.push(fromMonth(month,1));
  if(schedule==="MONTHLY_15TH"||schedule==="TWICE_A_MONTH")possibilities.push(fromMonth(month,15));
  if(schedule==="MONTHLY_LAST_DAY")possibilities.push(previousDay(fromMonth(month+1,1)));
  if(schedule==="MENSIVERSARY")possibilities.push(fromMonth(month,Number(hireDate.slice(8))));
  for(const date of possibilities)if(date>=from&&date<=through&&date>=hireDate&&dates.length<limit)dates.push(date);
 }
 return dates.sort();
}
