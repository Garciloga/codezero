'use client';
import LocalizedClient from "./localization/client";
import {useState} from 'react';
import { Button } from "../ui";
export default function AchievementShareActions({url,linkedin,copyLabel,copiedLabel}:{url:string;linkedin:string;copyLabel:string;copiedLabel:string}){
 const [copied,setCopied]=useState(false);
 return <LocalizedClient><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
  <Button variant="secondary" onClick={async()=>{
   try{await navigator.clipboard.writeText(url);setCopied(true);}catch{setCopied(false);}
  }}>{copied?copiedLabel:copyLabel}</Button>
  <a className="btn" href={linkedin} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LinkedIn ↗</a>
 </div></LocalizedClient>;
}
