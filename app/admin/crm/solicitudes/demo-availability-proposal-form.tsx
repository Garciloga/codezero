'use client';
import {useState} from 'react';

type Check='idle'|'checking'|'available'|'busy'|'outside_policy'|'unavailable'|'not_configured';
type Result={status?:Check;checkedAt?:string|null;durationMinutes?:number};

/** A calendar check is an ephemeral free/busy snapshot; it never books a slot. */
export default function DemoAvailabilityProposalForm({
 intakeId,calendarConnected,
}:{intakeId:string;calendarConnected:boolean}){
 const [timeLocal,setTimeLocal]=useState('');
 const [status,setStatus]=useState<Check>('idle');
 const [checkedAt,setCheckedAt]=useState<string|null>(null);
 const allowed=!calendarConnected||(status==='available'&&!!checkedAt);
 async function check(){
  if(!calendarConnected||!timeLocal)return;
  setStatus('checking');setCheckedAt(null);
  try{
   const data=new FormData();data.set('id',intakeId);data.set('timeLocal',timeLocal);
   const response=await fetch('/api/admin/crm/leads/demo/availability',{
    method:'POST',body:data,credentials:'same-origin',cache:'no-store',
   });
   const json=await response.json() as Result;
   if(response.ok&&json.status==='available'&&json.checkedAt){
    setStatus('available');setCheckedAt(json.checkedAt);
   }else if(json.status==='busy'||json.status==='outside_policy'||json.status==='not_configured'){
    setStatus(json.status);
   }else setStatus('unavailable');
  }catch{setStatus('unavailable');}
 }
 const statusMessage:Record<Check,string>={
  idle:'Selecciona una opción. La comprobación no reserva horarios.',
  checking:'Consultando disponibilidad del calendario…',
  available:'No hay eventos ocupados en esta consulta. No es una reserva; se volverá a comprobar al guardar.',
  busy:'El calendario informa que este horario está ocupado. Elige otro.',
  outside_policy:'Selecciona un día hábil de 09:00 a 18:00 CDMX, con 45 minutos y 15 de margen.',
  unavailable:'No se pudo verificar la agenda. No guardaremos este horario como disponible.',
  not_configured:'El calendario no está conectado. No se puede verificar disponibilidad.',
 };
 return <form method="post" action="/api/admin/crm/leads/demo">
  <input type="hidden" name="id" value={intakeId}/>
  <label>Horario tentativo · CDMX (UTC−06:00)
   <input type="datetime-local" name="timeLocal" value={timeLocal}
    onChange={event=>{setTimeLocal(event.target.value);setStatus('idle');setCheckedAt(null);}} required/>
  </label>
  {calendarConnected
   ?<>
    <button type="button" disabled={status==='checking'||!timeLocal} onClick={check}>
     {status==='checking'?'Consultando…':'Consultar Google Calendar (solo lectura)'}
    </button>
    <p role="status" aria-live="polite">{statusMessage[status]}</p>
   </>
   :<p className="muted">Calendario aún no conectado: esta será una propuesta manual sin disponibilidad verificada.</p>}
  <button type="submit" name="action" value="prepare" disabled={!timeLocal||!allowed}>
   Preparar propuesta sin reservar ni enviar
  </button>
 </form>;
}
