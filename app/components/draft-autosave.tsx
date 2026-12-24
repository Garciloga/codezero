'use client';
import LocalizedClient from "./localization/client";
import {useLanguage} from "./localization/provider";
import {useEffect,useRef,useState} from 'react';
import { Button } from "../ui";
/**
 * Device-only recovery for learner-written answers. No HTTP requests, no files,
 * no credentials, and no cross-account sharing. The user explicitly restores.
 * Do not use for employer/client personal data. TTL 24h.
 */
type Snapshot={value:string;at:number};
const TTL=24*60*60*1000;
export default function DraftAutosave({userId,draftId,field='draft',submitted=false}:{
 userId:string;draftId:string;field?:'draft'|'answer';submitted?:boolean
}){
  const {t: translated} = useLanguage();
 const element=useRef<HTMLSpanElement>(null);
 const [available,setAvailable]=useState(false);
 const [status,setStatus]=useState('Borrador local activo');
 const key='garciloga:draft:v1:'+userId+':'+draftId+':'+field;
 useEffect(()=>{
   const form=element.current?.closest('form');
   const textarea=form?.querySelector<HTMLTextAreaElement>('textarea[name="'+field+'"]');
   if(!textarea)return;
   let timer:ReturnType<typeof setTimeout>|undefined;
   const read=():Snapshot|null=>{
     try{
       const raw=localStorage.getItem(key);
       if(!raw)return null;
       const parsed=JSON.parse(raw) as Snapshot;
       if(typeof parsed.value!=='string'||typeof parsed.at!=='number'||Date.now()-parsed.at>TTL||parsed.at>Date.now()+60000){
         localStorage.removeItem(key);return null;
       }
       return parsed;
     }catch{return null;}
   };
   const old=read();
   if(submitted){try{localStorage.removeItem(key);}catch{};setAvailable(false);}
   else setAvailable(Boolean(old?.value&&!textarea.value));
   const save=()=>{
     const value=textarea.value;
     try{
       if(value.trim()){
         localStorage.setItem(key,JSON.stringify({value:value.slice(0,24000),at:Date.now()}));
         setStatus('Borrador guardado solo en este dispositivo');
       }else{
         localStorage.removeItem(key);
         setStatus('Sin borrador local');
       }
     }catch{setStatus('No se pudo guardar en este dispositivo');}
   };
   const onInput=()=>{
     if(timer)clearTimeout(timer);
     timer=setTimeout(save,600);
   };
   textarea.addEventListener('input',onInput);
   const flush=()=>{if(timer){clearTimeout(timer);timer=undefined;}save();};
   form?.addEventListener('submit',flush);
   window.addEventListener('pagehide',flush);
   return ()=>{if(timer)clearTimeout(timer);textarea.removeEventListener('input',onInput);form?.removeEventListener('submit',flush);window.removeEventListener('pagehide',flush);};
 },[key,field,submitted]);
 const recover=()=>{
   const textarea=element.current?.closest('form')?.querySelector<HTMLTextAreaElement>('textarea[name="'+field+'"]');
   if(!textarea)return;
   try{
     const parsed=JSON.parse(localStorage.getItem(key)??'null') as Snapshot|null;
     if(!parsed||typeof parsed.value!=='string'||Date.now()-parsed.at>TTL)return;
     if(textarea.value.trim()&&!window.confirm(translated('¿Reemplazar el texto actual por el borrador guardado?')))return;
     const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')?.set;
     setter?.call(textarea,parsed.value);
     textarea.dispatchEvent(new Event('input',{bubbles:true}));
     setAvailable(false);setStatus('Borrador recuperado en este formulario');textarea.focus();
   }catch{setStatus('No se pudo recuperar el borrador');}
 };
 const discard=()=>{try{localStorage.removeItem(key);}catch{}setAvailable(false);setStatus('Borrador local descartado');};
 return <LocalizedClient><span ref={element} className="ox21-draft-recovery" data-draft-scope="local">
  <small role="status">{status}. No se sincroniza con la nube. Expira tras 24 horas; evita datos confidenciales en equipos compartidos.</small>
  {available&&<span className="ox21-draft-actions"><Button variant="secondary" onClick={recover}>Recuperar borrador</Button><Button variant="secondary" onClick={discard}>Descartar</Button></span>}
 </span></LocalizedClient>;
}
