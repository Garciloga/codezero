'use client';
import {useEffect,useState} from 'react';
import {useLanguage} from './localization/provider';
import {simulationExperienceCopy} from '../../lib/localization/simulation-experience';
import {simulationRequest,sendSimulation,type SimulationRequest,type SimulationReceipt} from '../../lib/simulation-save';
import LocalizedContent from './localization/client';
export default function SimulationReceiptPanel({run,scenario,choices,requests}:{run:string|null;scenario:string;choices:number[];requests:Map<string,SimulationRequest>}){
 const {locale}=useLanguage(),words=simulationExperienceCopy[locale]??simulationExperienceCopy.es;
 const [status,setStatus]=useState<'saving'|'saved'|'error'>('saving'),[receipt,setReceipt]=useState<SimulationReceipt|null>(null),[retry,setRetry]=useState(0);
 const serialized=JSON.stringify(choices);
 useEffect(()=>{
  if(!run){setStatus('error');return;}let active=true;setStatus('saving');
  const request=simulationRequest(requests,{scenario,choices:JSON.parse(serialized),request_id:run},sendSimulation);
  request.promise.then(data=>{if(active){setReceipt(data);setStatus('saved');}}).catch(()=>{if(active)setStatus('error');});
  return ()=>{active=false;};
 },[run,scenario,serialized,requests,retry]);
 const original=run?requests.get(run):null,changed=original&&JSON.stringify(original.payload.choices)!==serialized;
 return <LocalizedContent><aside className="gx-simulation-receipt" aria-live="polite"><p>{status==='saving'?words.saving:status==='error'?words.saveError:changed||receipt?.replayed?words.replayed:words.saved}</p>
  {status==='saved'&&receipt&&<p><span>Registro del servidor</span>: {receipt.correct}/{receipt.total} <span>decisiones con la mejor alternativa</span>. </p>}
  {status==='saved'&&<form method="get" action="/simulator#simulation-history"><button className="gx-secondary" type="submit">Consultar historial actualizado</button></form>}
  {status==='error'&&run&&<button type="button" className="gx-secondary" onClick={()=>{const prior=requests.get(run);if(prior){simulationRequest(requests,prior.payload,sendSimulation,true).promise.catch(()=>{});}setRetry(n=>n+1);}}>Reintentar guardado</button>}
  {!run&&<p>El dispositivo no pudo crear un identificador seguro. Reinicia el caso para guardar un intento.</p>}
 </aside></LocalizedContent>;
}
