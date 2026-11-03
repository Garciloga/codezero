import {text,uuid,invalid} from "./domain.ts";
export type CalendarInterview={id:string; scheduled_at:string; duration_minutes:number; status:string};
export interface CalendarAdapter {render(interviews:CalendarInterview[]):string;}
const escape=(s:string)=>s.replaceAll("\\","\\\\").replaceAll("\n","\\n").replaceAll(";","\\;").replaceAll(",","\\,").replaceAll("\r","");
const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
/** Offline adapter: importing the ICS never exposes candidate names or private notes. */
export class ICalendarAdapter implements CalendarAdapter {
  render(interviews:CalendarInterview[]):string {
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Garciloga//Interview OS//ES","CALSCALE:GREGORIAN"];
    for(const i of interviews) {
      uuid(i.id);text(i.status,30);
      const start=new Date(i.scheduled_at);
      if(!Number.isFinite(start.getTime()) || !Number.isInteger(i.duration_minutes) || i.duration_minutes<1 || i.duration_minutes>480) invalid();
      lines.push("BEGIN:VEVENT", "UID:"+i.id+"@talent.garciloga","DTSTAMP:"+stamp(start),
        "DTSTART:"+stamp(start),"DTEND:"+stamp(new Date(start.getTime()+i.duration_minutes*60000)),
        "SUMMARY:"+escape("Entrevista profesional"),"STATUS:"+(i.status==="cancelled"?"CANCELLED":"CONFIRMED"),"END:VEVENT");
    }
    return [...lines,"END:VCALENDAR",""].join("\r\n");
  }
}
