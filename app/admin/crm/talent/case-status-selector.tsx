'use client';
import {useState} from 'react';
export default function CaseStatusSelector({options}:{options:{value:string;label:string}[]}){
 const [status,setStatus]=useState(options[0]?.value??'');
 return <>
  <label>Próxima etapa<select name="status" required value={status} onChange={e=>setStatus(e.target.value)}>
   {options.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}
  </select></label>
  {status==='completed'&&<section style={{display:'grid',gap:10,padding:14,border:'1px solid var(--border,#a6b8ad)',borderRadius:12}}>
   <h4>Cierre empresarial del encargo</h4>
   <p>El cierre no convierte prospectos en contratados ni registra cobros. Garciloga debe acreditar el resultado y cerrar ofertas pendientes antes de concluir.</p>
   <label>Resultado<select name="closureKind" required>
    <option value="filled">Todas las plazas cubiertas</option>
    <option value="partially_filled">Cobertura parcial</option>
    <option value="unfilled">Sin contratación</option>
    <option value="evaluations_delivered">Evaluaciones autorizadas y entregadas</option>
   </select></label>
   <label>Acta privada de cierre<textarea name="closureNote" required minLength={12} maxLength={2400} rows={4}
    placeholder="Documenta el resultado, las plazas cubiertas, la entrega al cliente y los pendientes comerciales."/></label>
  </section>}
 </>;
}
