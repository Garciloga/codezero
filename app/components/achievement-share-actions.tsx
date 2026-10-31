'use client';
import {useState} from 'react';
export default function AchievementShareActions({url,linkedin,copyLabel,copiedLabel}:{url:string;linkedin:string;copyLabel:string;copiedLabel:string}){
 const [copied,setCopied]=useState(false);
 return <div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
  <button type="button" className="btn secondary" onClick={async()=>{
   try{await navigator.clipboard.writeText(url);setCopied(true);}catch{setCopied(false);}
  }}>{copied?copiedLabel:copyLabel}</button>
  <a className="btn" href={linkedin} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LinkedIn ↗</a>
 </div>;
}
