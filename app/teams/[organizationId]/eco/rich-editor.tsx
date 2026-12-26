'use client';
import LocalizedClient from "../../../components/localization/client";
import {useRef,useState} from 'react';
import RichBody from './rich-body';
import { Button } from "../../../ui";

const TOOLS:[string,string,string][]=[['Título','## ',''],['Negrita','**','**'],['Cursiva','_','_'],['Viñeta','- ',''],['Paso numerado','1. ',''],['Nota','> ',''],['Enlace','[','](https://)']];
/** Editor visual ligero: barra de formato y vista previa con el mismo render seguro que verá el equipo. */
export default function RichEditor({name,defaultValue,label,org,assets}:{name:string;defaultValue?:string;label:string;org:string;assets:{id:string;name:string;mime:string}[]}){
 const ref=useRef<HTMLTextAreaElement>(null);const [value,setValue]=useState(defaultValue??'');const [preview,setPreview]=useState(false);
 const wrap=(a:string,b:string)=>{const t=ref.current;if(!t)return;const s=t.selectionStart,e=t.selectionEnd,sel=value.slice(s,e);
  const lineStart=!b&&a.endsWith(' ');const before=value.slice(0,s),pre=lineStart&&before&&!before.endsWith('\n')?'\n':'';
  const next=before+pre+a+sel+b+value.slice(e);setValue(next);requestAnimationFrame(()=>{t.focus();const pos=s+pre.length+a.length+sel.length;t.setSelectionRange(pos,pos);});};
 return <LocalizedClient><div className="eco-editor">
  <span className="eco-editor-label" id={name+'-label'}>{label}</span>
  <div className="eco-row" role="toolbar" aria-label="Formato">
   {TOOLS.map(([l,a,b])=><Button variant="secondary" key={l} onClick={()=>wrap(a,b)} disabled={preview}>{l}</Button>)}
   {assets.filter(x=>x.mime.startsWith('image/')).length>0&&<select aria-label="Insertar imagen" defaultValue="" disabled={preview} onChange={e=>{if(e.target.value){wrap(`\n![${assets.find(x=>x.id===e.target.value)?.name??''}](asset:${e.target.value})\n`,'');e.target.value='';}}}>
    <option value="">Insertar imagen…</option>{assets.filter(x=>x.mime.startsWith('image/')).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}
   <Button aria-pressed={preview} onClick={()=>setPreview(!preview)}>{preview?'Editar':'Vista previa'}</Button>
  </div>
  <textarea ref={ref} name={name} rows={12} maxLength={60000} value={value} onChange={e=>setValue(e.target.value)} aria-labelledby={name+'-label'} hidden={preview}/>
  {preview&&<div className="card eco-preview" aria-live="polite"><RichBody text={value} org={org}/></div>}
 </div></LocalizedClient>;
}
