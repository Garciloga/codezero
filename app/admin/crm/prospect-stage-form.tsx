'use client';

import {useState} from 'react';
import {
 CRM_STAGES,CRM_MAIN_FLOW,CRM_ALTERNATE_STAGES,CRM_STAGE_LABELS,
 CRM_LOST_REASONS,CRM_LOST_LABELS,crmCanMove,type CrmStage
} from '../../../lib/crm';
import { Button, DatePicker, Select, TextField } from "../../ui";

type Company={id:string;name:string};

export default function ProspectStageForm({
 accountId,currentStage,organizations
}:{accountId:string;currentStage:CrmStage;organizations:Company[]}){
 const [destination,setDestination]=useState<CrmStage|''>('');
 const special=destination==='nurture'||destination==='on_hold';
 const lost=destination==='lost';
 const won=destination==='won';
 const allowed=destination!==''&&crmCanMove(currentStage,destination);
 const group=(title:string,stages:readonly CrmStage[])=><optgroup label={title}>
  {stages.filter(stage=>stage!==currentStage).map(stage=>
   <option key={stage} value={stage} disabled={!crmCanMove(currentStage,stage)}>
    {CRM_STAGE_LABELS[stage]}{!crmCanMove(currentStage,stage)?' (requiere avanzar en el flujo)':''}
   </option>
  )}
 </optgroup>;

 return <form action="/api/admin/crm" method="post" className="crm-form">
  <h3>Ciclo de vida del prospecto</h3>
  <input type="hidden" name="action" value="move"/>
  <input type="hidden" name="account_id" value={accountId}/>
  <p className="crm-muted">Etapa actual: <strong>{CRM_STAGE_LABELS[currentStage]}</strong>. Selecciona el siguiente estado sin perder el historial.</p>
  <label>Cambiar etapa
   <select name="stage" required value={destination} onChange={event=>setDestination(event.target.value as CrmStage|'')}>
    <option value="">Seleccionar estado</option>
    {group('Proceso comercial',CRM_MAIN_FLOW)}
    {group('Seguimiento y cierre',CRM_ALTERNATE_STAGES)}
   </select>
  </label>
  {special&&<p className="crm-muted" role="status">Esta etapa mantiene el prospecto abierto. Define qué harás y cuándo lo retomarás.</p>}
  {lost&&<Select label="Motivo de pérdida" name="lost_reason" mark="required" placeholder="Seleccionar motivo" defaultValue="" options={[{ id: "", label: "Seleccionar motivo", disabled: true }, ...CRM_LOST_REASONS.map(reason=>({ id: reason, label: CRM_LOST_LABELS[reason] }))]} />}
  {won&&<Select label="Compañía cliente al cerrar" mark="optional" name="organization_id" defaultValue="" options={[{ id: "", label: "Sin vincular" }, ...organizations.map(org=>({ id: org.id, label: org.name }))]} />}
  {!lost&&!won&&<><TextField key={special?'next-required':'next-optional'} label="Próxima acción" mark={special?'required':'optional'} name="next_step" maxLength={300} isRequired={special} placeholder="Ej.: retomar llamada, enviar información" />
  <DatePicker label="Fecha de seguimiento" mark={special?'required':'optional'} name="next_step_at" /></>}
  <TextField label="Nota de cambio (opcional)" name="note" maxLength={2000} placeholder="Contexto de la decisión" />
  {destination==='won'&&!allowed&&<p className="crm-muted" role="status">La venta solo puede cerrarse desde Propuesta enviada o Negociación.</p>}
  <Button variant="secondary" type="submit" disabled={!allowed}>Actualizar etapa</Button>
 </form>;
}
