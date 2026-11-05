import {dateInZone,type Portion,type LeaveUnit} from "./engine";

export type PartialShift = {
  id:string;startUtc:string;endUtc:string;expectedBreakMinutes:number;
};
export type PartialLeaveInterval = {
  shiftId:string;startUtc:string;endUtc:string;
  minutes:number;scheduledMinutes:number;netUnits:number;
};

/**
 * First guarded implementation: one contiguous scheduled shift, no unlocated meal breaks.
 * UTC arithmetic preserves real elapsed minutes during DST transitions.
 * Hourly offsets are from the assigned shift start, not from a guessed local clock.
 */
export function planPartialLeave(input:{
  shift:PartialShift;
  date:string;
  timezone:string;
  portion:Portion;
  unit:LeaveUnit;
  requestedHours:number|null;
  startOffsetMinutes:number|null;
}):PartialLeaveInterval {
  const {shift,date,timezone,portion,unit,requestedHours,startOffsetMinutes}=input;
  const start=Date.parse(shift.startUtc),end=Date.parse(shift.endUtc);
  const duration=(end-start)/60000;
  if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isInteger(duration)||duration<2||duration>1440)
    throw new Error("PARTIAL_SHIFT_DURATION_INVALID");
  if(shift.expectedBreakMinutes!==0)throw new Error("PARTIAL_SHIFT_BREAK_POSITION_REQUIRED");
  if(dateInZone(shift.startUtc,timezone)!==date)throw new Error("PARTIAL_SHIFT_DATE_MISMATCH");
  let from:number,to:number;
  if(portion==="HALF_DAY_AM"||portion==="HALF_DAY_PM"){
    if(requestedHours!==null)throw new Error("HALF_DAY_WITH_HOURLY_AMOUNT");
    if(duration%2!==0)throw new Error("PARTIAL_SHIFT_MUST_HAVE_EVEN_MINUTES");
    const half=duration/2;
    from=portion==="HALF_DAY_AM"?0:half;
    to=from+half;
  }else if(portion==="HOURLY"){
    if(requestedHours===null||!Number.isFinite(requestedHours)||requestedHours<=0)
      throw new Error("HOURLY_DURATION_REQUIRED");
    const minutes=requestedHours*60;
    if(!Number.isInteger(minutes)||!Number.isInteger(startOffsetMinutes)||
      startOffsetMinutes===null||startOffsetMinutes<0||minutes<1||startOffsetMinutes+minutes>duration)
      throw new Error("HOURLY_INTERVAL_OUTSIDE_SHIFT");
    from=startOffsetMinutes;to=from+minutes;
    if(minutes>=duration)throw new Error("LEAVE_FULL_SHIFT_REQUIRES_FULL_DAY");
    if(from!==0&&to!==duration)
      throw new Error("LEAVE_INTERIOR_INTERVAL_NOT_YET_SUPPORTED");
  }else throw new Error("PARTIAL_PORTION_REQUIRED");
  const minutes=to-from;
  const netUnits=Math.round((unit==="HOURS"?minutes/60:minutes/duration)*10000)/10000;
  return {
    shiftId:shift.id,
    startUtc:new Date(start+from*60000).toISOString(),
    endUtc:new Date(start+to*60000).toISOString(),
    minutes,scheduledMinutes:duration,netUnits
  };
}
