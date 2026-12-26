'use client';
import LocalizedClient from "../../../components/localization/client";
import {useEffect,useState} from 'react';
import { Button, Select } from "../../../ui";

const LANG:Record<string,string>={es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'};
/**
 * Language Pro · escuchar el texto con la voz del propio dispositivo (Web Speech API, sin servicios externos ni costo).
 * No evalúa pronunciación: grabar o calificar la voz requiere micrófono (bloqueado por la política de permisos)
 * y un servicio comprobado, que sigue pendiente.
 */
export default function ListenPanel({text,language}:{text:string;language:string}){
 const [ok,setOk]=useState<boolean|null>(null);const [speaking,setSpeaking]=useState(false);const [rate,setRate]=useState(1);
 const lang=LANG[language]??'en-US';
 useEffect(()=>{setOk(typeof window!=='undefined'&&'speechSynthesis' in window);return()=>{try{speechSynthesis.cancel();}catch{}};},[]);
 const plain=text.replace(/[#>*_\[\]()]/g,' ').replace(/https:\/\/\S+/g,'').replace(/\s+/g,' ').trim().slice(0,4000);
 const play=()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(plain);u.lang=lang;u.rate=rate;
  const v=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(lang.slice(0,2)));if(v)u.voice=v;
  u.onend=u.onerror=()=>setSpeaking(false);setSpeaking(true);speechSynthesis.speak(u);};
 if(ok===null)return null;
 if(!ok)return <LocalizedClient><p className="muted">Tu navegador no ofrece lectura en voz alta para este idioma.</p></LocalizedClient>;
 return <LocalizedClient><div className="eco-row" aria-label="Escuchar">
  {speaking?<Button variant="secondary" onClick={()=>{speechSynthesis.cancel();setSpeaking(false);}}>Detener</Button>
   :<Button variant="secondary" onClick={play}>Escuchar en voz alta</Button>}
  <Select label="Velocidad" value={String(rate)} onChange={e=>setRate(Number(e))} options={[{ id: String(0.8), label: "Lenta" }, { id: String(1), label: "Normal" }, { id: String(1.15), label: "Rápida" }]} />
 </div></LocalizedClient>;
}
