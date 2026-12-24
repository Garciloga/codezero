'use client';
import LocalizedClient from "./localization/client";
import {useRef} from 'react';
import type {HiringQueueItem,HireConfirmation} from '../../lib/talent/integration/policy';
import { Button, Checkbox, DatePicker, Select, TextArea } from "../ui";

export default function HiringHandoff({org,queue,projects,busy,onConfirm}:{
 org:string;queue:HiringQueueItem[];projects:{id:string;client_id:string;vacancy_id:string|null;version:number;state:{status:string}}[];
 busy:boolean;onConfirm:(command:HireConfirmation)=>Promise<unknown>;
}) {
 const pending=useRef<{fingerprint:string;command:HireConfirmation}|null>(null);
 return <LocalizedClient><section aria-labelledby="talent-hiring-handoff"><h2 id="talent-hiring-handoff">De oferta aceptada a contratación</h2>
  <p>Confirma el inicio efectivo y vincula el contrato empresarial aceptado. Esta confirmación no genera una factura ni un cobro.</p>
  {!queue.length&&<p className="gds-empty-inline">No hay ofertas aceptadas pendientes de mostrar.</p>}
  {queue.map(item=><article key={item.eventId}><h3>{item.candidate} · {item.vacancy}</h3>
   {item.placementId?<><p>Contratación confirmada.</p><a href={`/talent/desarrollo?organization_id=${org}&placement_id=${item.placementId}`}>Preparar incorporación y Academia</a>
    {!item.memberReady&&<p>Antes de invitar al onboarding, gestiona la membresía empresarial con las herramientas de la empresa.</p>}</>:
    <form onSubmit={async e=>{
     e.preventDefault();const f=new FormData(e.currentTarget),project=projects.find(p=>p.id===String(f.get('project')));
     if(!project)return;
     const intent={eventId:item.eventId,projectId:project.id,projectVersion:project.version,startDate:String(f.get('start')),evidence:String(f.get('evidence'))};
     const fingerprint=JSON.stringify(intent);
     const command=pending.current?.fingerprint===fingerprint?pending.current.command:{...intent,requestId:crypto.randomUUID()};
     pending.current={fingerprint,command};
     if(await onConfirm(command))pending.current=null;
    }}><fieldset disabled={busy}><legend>Confirmación humana de contratación</legend>
     <Select label="Contrato empresarial aceptado" name="project" defaultValue="" mark="required" options={[{ id: "", label: "Seleccionar" }, ...projects.filter(p=>p.client_id===item.clientId&&p.vacancy_id===item.vacancyId&&p.state.status==='accepted').map((p) => ({ id: String(p.id), label: String(`Contrato ${p.id.slice(0,8)} · versión ${p.version}`) }))]} />
     <DatePicker label="Fecha de inicio efectivo" name="start" defaultValue={item.startDate??''} mark="required" />
     <TextArea label="Evidencia del inicio confirmado" name="evidence" maxLength={1000} minLength={5} isRequired />
     <Checkbox isRequired>Confirmo que la persona inició efectivamente y que el contrato seleccionado corresponde a esta vacante.</Checkbox>
     <Button variant="secondary" type="submit">Confirmar contratación</Button>
    </fieldset></form>}
  </article>)}
 </section></LocalizedClient>;
}
