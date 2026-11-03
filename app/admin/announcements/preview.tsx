'use client';
import {useState} from 'react';
export default function AnnouncementPreview(){
 const [preview,setPreview]=useState<{title:string;body:string}|null>(null);
 return <><button type="button" className="btn secondary" onClick={event=>{const form=event.currentTarget.form;if(form){const data=new FormData(form);setPreview({title:String(data.get('title')??''),body:String(data.get('body')??'')});}}}>Previsualizar texto</button>{preview&&<section className="card" aria-label="Vista previa"><h3>{preview.title}</h3><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{preview.body}</p></section>}</>;
}
