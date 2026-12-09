"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import LineIcon from "../components/line-icon";

export type HrShortcut={href:string;label:string;detail:string;icon:string};
type Locale="es"|"en"|"pt"|"fr";
const copy={
 es:{title:"Accesos rápidos",edit:"Personalizar",done:"Listo",all:"Todos mis accesos",hint:"Marca hasta 4 favoritos. Se sincronizan con tu cuenta en todos tus dispositivos.",empty:"Selecciona tus favoritos.",limit:"Máximo 4 favoritos."},
 en:{title:"Quick access",edit:"Customize",done:"Done",all:"All my shortcuts",hint:"Choose up to 4 favorites. They sync with your account across your devices.",empty:"Choose your favorites.",limit:"Up to 4 favorites."},
 pt:{title:"Acessos rápidos",edit:"Personalizar",done:"Pronto",all:"Todos os acessos",hint:"Marque até 4 favoritos. Eles são sincronizados com sua conta em todos os dispositivos.",empty:"Selecione seus favoritos.",limit:"Até 4 favoritos."},
 fr:{title:"Accès rapides",edit:"Personnaliser",done:"Terminé",all:"Tous mes accès",hint:"Choisissez 4 favoris maximum. Ils sont synchronisés avec votre compte sur tous vos appareils.",empty:"Choisissez vos favoris.",limit:"4 favoris maximum."},
};
export default function MobileHrFavorites({items,storageKey,locale,scope}:{items:HrShortcut[];storageKey:string;locale:Locale;scope:string}){
 const t=copy[locale];
 const [saved,setSaved]=useState<string[]|null>(null);
 const [editing,setEditing]=useState(false);
 useEffect(()=>{
  try{
   const value=JSON.parse(localStorage.getItem(storageKey)??"null");
   setSaved(Array.isArray(value)?value.filter((v:unknown):v is string=>typeof v==="string").slice(0,4):null);
  }catch{setSaved(null);}
  // Server copy wins so favorites follow the account between devices; local copy is only a fast cache.
  let alive=true;
  fetch('/api/me/mobile-favorites?scope='+encodeURIComponent(scope),{cache:'no-store'})
   .then(r=>r.ok?r.json():null)
   .then((v:{hrefs?:unknown}|null)=>{
    if(!alive||!v||!Array.isArray(v.hrefs))return;
    const next=v.hrefs.filter((x:unknown):x is string=>typeof x==='string').slice(0,4);
    setSaved(next);
    try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
   }).catch(()=>{});
  return()=>{alive=false;};
 },[storageKey,scope]);
 const allowed=new Set(items.map(i=>i.href));
 const selected=[...new Set(saved??items.slice(0,4).map(i=>i.href))].filter(href=>allowed.has(href)).slice(0,4);
 const pinned=selected.flatMap(href=>items.filter(i=>i.href===href));
 function toggle(href:string){
  if(!allowed.has(href))return;
  const next=selected.includes(href)?selected.filter(x=>x!==href):selected.length<4?[...selected,href]:selected;
  setSaved(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  fetch('/api/me/mobile-favorites',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({scope,hrefs:next})}).catch(()=>{});
 }
 function tile(item:HrShortcut){
  return <Link key={item.href} prefetch={false} href={item.href}><span><LineIcon kind={item.icon}/></span><strong>{item.label}</strong><small>{item.detail}</small></Link>;
 }
 return <section className="inicio-hr-mobile inicio-hr-shortcuts" aria-label={t.title}>
  <div className="inicio-hr-section-head"><h2>{t.title}</h2><button type="button" className="inicio-hr-edit" aria-expanded={editing} onClick={()=>setEditing(!editing)}><LineIcon kind="settings" size={16}/>{editing?t.done:t.edit}</button></div>
  {editing&&<div className="inicio-hr-favorite-editor"><p>{t.hint}</p><p role="status">{selected.length}/4 · {t.limit}</p>{items.map(item=><label key={item.href}><input type="checkbox" checked={selected.includes(item.href)} disabled={!selected.includes(item.href)&&selected.length>=4} onChange={()=>toggle(item.href)}/><span>{item.label}</span></label>)}</div>}
  {pinned.length?<div className="inicio-hr-grid">{pinned.map(tile)}</div>:<p className="inicio-hr-empty">{t.empty}</p>}
  <details className="inicio-hr-all"><summary>{t.all} <LineIcon kind="modules" size={16}/></summary><div className="inicio-hr-grid">{items.map(tile)}</div></details>
 </section>;
}
