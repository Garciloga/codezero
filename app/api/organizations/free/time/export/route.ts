import {freeTimeContextForCurrentUser,freeWorkedMinutes} from '../../../../../../lib/free-time-server';
import {isUuid} from '../../../../../../lib/workspace-sandbox';

export const dynamic='force-dynamic';
const escapeCsv=(raw:unknown)=>{
 let value=String(raw??'');
 // Prevent spreadsheet formula execution when clients open a CSV in Excel.
 if(/^[\s]*[=+\-@\t\r]/.test(value))value="'"+value;
 return '"'+value.replaceAll('"','""').replaceAll('\r',' ').replaceAll('\n',' ')+'"';
};
export async function GET(req:Request){
 const url=new URL(req.url);
 const org=url.searchParams.get('organization_id');
 if(!isUuid(org))return new Response(null,{status:400});
 const data=await freeTimeContextForCurrentUser(org);
 if(!data?.isOwner)return new Response(null,{status:403});
 const names=new Map(data.members.map(m=>[m.user_id,m.display_name]));
 const rows=[
 ['Empleado','Entrada UTC','Salida UTC','Descanso minutos','Horas netas minutos','Nota'],
 ...data.teamSessions.map(s=>[
  names.get(s.user_id)??'Integrante histórico',s.clock_in_at,s.clock_out_at??'En curso',
  String(Math.floor(s.break_seconds/60)),String(freeWorkedMinutes(s)),s.work_note??''
 ])
 ];
 const csv='\uFEFF'+rows.map(row=>row.map(escapeCsv).join(',')).join('\r\n')+'\r\n';
 return new Response(csv,{status:200,headers:{
  'Content-Type':'text/csv; charset=utf-8',
  'Content-Disposition':'attachment; filename="garciloga-free-asistencia-30-dias.csv"',
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
 }});
}
