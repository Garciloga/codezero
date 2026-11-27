'use client';
import {useState} from 'react';
import { Select, TextArea } from "../../../ui";
export default function CaseStatusSelector({options}:{options:{value:string;label:string}[]}){
 const [status,setStatus]=useState(options[0]?.value??'');
 return <>
  <label>Próxima etapa<select name="status" required value={status} onChange={e=>setStatus(e.target.value)}>
   {options.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}
  </select></label>
  {status==='completed'&&<section style={{display:'grid',gap:10,padding:14,border:'1px solid var(--border,#a6b8ad)',borderRadius:12}}>
   <h4>Cierre empresarial del encargo</h4>
   <p>El cierre no convierte prospectos en contratados ni registra cobros. Garciloga debe acreditar el resultado y cerrar ofertas pendientes antes de concluir.</p>
   <Select label="Resultado" name="closureKind" mark="required" options={[{ id: "filled", label: "Todas las plazas cubiertas" }, { id: "partially_filled", label: "Cobertura parcial" }, { id: "unfilled", label: "Sin contratación" }, { id: "evaluations_delivered", label: "Evaluaciones autorizadas y entregadas" }]} />
   <TextArea label="Acta privada de cierre" name="closureNote" maxLength={2400} minLength={12} placeholder="Documenta el resultado, las plazas cubiertas, la entrega al cliente y los pendientes comerciales." isRequired rows={4} />
  </section>}
 </>;
}
