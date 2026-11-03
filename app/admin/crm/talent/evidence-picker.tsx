'use client';
import {useState} from 'react';
type Option={source:'talent05'|'talent06'|'talent_interview';kind:'assessment'|'roleplay'|'interview';
 sourceId:string;applicationId:string;label:string};
export default function NativeEvidencePicker({requestId,linkId}:{requestId:string;linkId:string}){
 const [options,setOptions]=useState<Option[]>([]),[selected,setSelected]=useState(''),[kind,setKind]=useState('interview');
 const [busy,setBusy]=useState(false),[note,setNote]=useState('');
 const picked=options.find(x=>x.sourceId===selected);
 async function discover(){
  if(busy)return;setBusy(true);setNote('');
  try{
   const r=await fetch('/api/admin/crm/talent/evidence/options?requestId='+encodeURIComponent(requestId)+
    '&linkId='+encodeURIComponent(linkId),{cache:'no-store'});
   const data=await r.json();
   if(!r.ok)throw Error('TALENT_UNAVAILABLE');
   setOptions(data.options??[]);setNote(data.note??'');
  }catch{setNote('No se pudieron consultar los expedientes nativos. Puedes guardar una observación manual.');}
  finally{setBusy(false);}
 }
 return <section style={{display:'grid',gap:8}}>
  <p>Vincula una entrevista o evaluación existente sin copiar identificadores técnicos. Solo aparecen las evidencias humanas y autorizadas de esta misma persona, empresa y puesto.</p>
  <button type="button" className="btn secondary" onClick={()=>void discover()} disabled={busy}>
   {busy?'Buscando…':'Buscar entrevistas, Talent05 y roleplays existentes'}
  </button>
  {note&&<p role="status"><small>{note}</small></p>}
  <label>Fuente de la evidencia<select value={selected} onChange={e=>setSelected(e.target.value)}>
   <option value="">Observación manual registrada por Garciloga</option>
   {options.map(o=><option key={o.sourceId} value={o.sourceId}>{o.label}</option>)}
  </select></label>
  {!picked&&<label>Etapa manual<select value={kind} onChange={e=>setKind(e.target.value)}>
   <option value="interview">Entrevista</option><option value="assessment">Evaluación</option><option value="roleplay">Roleplay</option>
  </select></label>}
  <input type="hidden" name="kind" value={picked?.kind??kind}/>
  <input type="hidden" name="source" value={picked?.source??'manual'}/>
  <input type="hidden" name="applicationId" value={picked?.applicationId??''}/>
  <input type="hidden" name="sourceId" value={picked?.sourceId??''}/>
  {picked&&<p><small>Se validará de nuevo el expediente nativo, el origen y el consentimiento al guardar. La síntesis no será pública automáticamente.</small></p>}
 </section>;
}
