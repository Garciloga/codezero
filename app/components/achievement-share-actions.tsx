'use client';
import {useState} from 'react';
export default function AchievementShareActions({url,linkedin,copyText}:{url:string;linkedin:string;copyText:string}){
 const [copied,setCopied]=useState(false);
 return <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
  <button type="button" className="btn secondary" onClick={async()=>{
   try{await navigator.clipboard.writeText(url);setCopied(true);}catch{setCopied(false);}
  }}>{copied?copyText:(copyText==='Copied!'?'Copy verified link':copyText==='Copiado!'?'Copiar enlace verificable':copyText==='Copiado!'?'Copiar enlace':copyText==='Copiado!'?'Copiar enlace':'Copiar enlace')}</button>
  <a className="btn" href={linkedin} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LinkedIn ↗</a>
 </div>;
}
