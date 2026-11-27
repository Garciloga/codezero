'use client';

import {useState} from 'react';
import {
 CRM_STAGES,CRM_MAIN_FLOW,CRM_ALTERNATE_STAGES,CRM_STAGE_LABELS,
 CRM_LOST_REASONS,CRM_LOST_LABELS,crmCanMove,type CrmStage
} from '../../../lib/crm';
import { Button, TextField } from "../../ui";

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
  {lost&&<label>Motivo de pérdida
   <select name="lost_reason" required defaultValue="">
    <option value="">Seleccionar motivo</option>
    {CRM_LOST_REASONS.map(reason=><option key={reason} value={reason}>{CRM_LOST_LABELS[reason]}</option>)}
   </select>
  </label>}
  {won&&<label>Compañía cliente al cerrar (opcional)
   <select name="organization_id" defaultValue="">
    <option value="">Sin vincular</option>
    {organizations.map(org=><option key={org.id} value={org.id} translate="no">{org.name}</option>)}
   </select>
  </label>}
  {!lost&&!won&&<><label>Próxima acción{special?' (obligatoria)':''}
   <input name="next_step" maxLength={300} required={special} placeholder="Ej.: retomar llamada, enviar información"/>
  </label>
  <label>Fecha de seguimiento{special?' (obligatoria)':''}
   <input name="next_step_at" type="date" required={special}/>
  </label></>}
  <TextField label="Nota de cambio (opcional)" name="note" maxLength={2000} placeholder="Contexto de la decisión" />
  {destination==='won'&&!allowed&&<p className="crm-muted" role="status">La venta solo puede cerrarse desde Propuesta enviada o Negociación.</p>}
  <Button variant="secondary" type="submit" disabled={!allowed}>Actualizar etapa</Button>
 </form>;
}
