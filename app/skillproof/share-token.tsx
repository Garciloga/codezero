'use client';
import {useEffect,useState} from 'react';
import { Button } from "../ui";
/** Shows a just-created share link once, from the URL fragment, then removes it from the address bar. */
export default function ShareToken({title,hint,copy,path='/verificar/'}:{title:string;hint:string;copy:string;path?:string}){
 const [url,setUrl]=useState<string|null>(null);
 useEffect(()=>{const m=/^#share=([A-Za-z0-9_-]{43})$/.exec(window.location.hash);if(!m)return;
  setUrl(window.location.origin+path+m[1]);history.replaceState(null,'',window.location.pathname+window.location.search);},[path]);
 if(!url)return null;
 return <section role="status" style={{border:'1px solid #3ddc97',borderRadius:16,padding:16,display:'grid',gap:8}}>
  <b>{title}</b><code style={{overflowWrap:'anywhere'}}>{url}</code><small>{hint}</small>
  <Button variant="secondary" style={{justifySelf:'start',minHeight:44}} onClick={()=>navigator.clipboard?.writeText(url)}>{copy}</Button>
 </section>;
}
