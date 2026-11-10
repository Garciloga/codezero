'use client';
import {useRef,useState} from 'react';

type InlineImage={content_id:string;filename:string;preview_url:string|null};
export default function HarkatEmailEditor({initial,inlineImages}:{initial:string;inlineImages:InlineImage[]}){
 const [body,setBody]=useState(initial);
 const ref=useRef<HTMLTextAreaElement>(null);
 const insert=(value:string)=>{
  const el=ref.current;
  if(!el){setBody(current=>current+'\n'+value);return;}
  const start=el.selectionStart,end=el.selectionEnd;
  const next=body.slice(0,start)+value+body.slice(end);
  setBody(next);
  requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start+value.length,start+value.length);});
 };
 const previewLines=body.split('\n');
 return <div className="grid">
  <label htmlFor="harkat-message-body"><strong>Contenido del correo</strong></label>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}} role="toolbar" aria-label="Formato del correo">
   <button type="button" className="btn secondary" onClick={()=>insert('**texto en negritas**')}>Negritas</button>
   <button type="button" className="btn secondary" onClick={()=>insert('_texto en cursiva_')}>Cursivas</button>
   <button type="button" className="btn secondary" onClick={()=>insert('- Punto de lista')}>Lista</button>
   <button type="button" className="btn secondary" onClick={()=>insert('[texto del enlace](https://ejemplo.com)')}>Enlace</button>
   {inlineImages.map(im=><button key={im.content_id} type="button" className="btn secondary" onClick={()=>insert('\n[[imagen:'+im.content_id+']]\n')}>Insertar {im.filename}</button>)}
  </div>
  <textarea ref={ref} id="harkat-message-body" name="body" value={body} onChange={e=>setBody(e.target.value)}
   rows={11} required minLength={10} maxLength={12000}
   placeholder="Hola,\n\nQuería compartirte algunas novedades..." style={{fontFamily:'inherit',lineHeight:1.55}}/>
  <p className="crm-muted">Escribe como en un correo normal. Usa los controles de formato y, cuando subas una imagen, pulsa «Insertar» para colocarla donde corresponda. Las imágenes se incrustarán dentro del correo.</p>
  <details className="crm-card">
   <summary>Vista previa del cuerpo</summary>
   <div style={{background:'var(--crm-glass)',color:'var(--crm-ink)',padding:18,borderRadius:12,marginTop:12,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>
    {previewLines.map((line,i)=>{
     const found=line.trim().match(/^\[\[imagen:([a-z0-9-]{1,64})\]\]$/);
     const image=found?inlineImages.find(im=>im.content_id===found[1]):null;
     if(image)return <p key={i}>{image.preview_url?
      // Signed private previews are short lived and can only be generated server-side for the owner.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image.preview_url} alt={image.filename} style={{maxWidth:'100%',maxHeight:260,objectFit:'contain'}}/>:
      <span>Imagen incrustada: {image.filename}</span>}</p>;
     return <p key={i} style={{margin:'0 0 .5em',minHeight:'1em'}}>{line||' '}</p>;
    })}
   </div>
  </details>
 </div>;
}
