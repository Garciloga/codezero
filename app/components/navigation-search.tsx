"use client";

import Link from "next/link";
import LineIcon from "./line-icon";
import {createPortal} from "react-dom";
import {useRouter} from "next/navigation";
import {useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent} from "react";
import {useLanguage} from "./localization/provider";

type Group = {title:string;items:string[][]};
type Destination = {label:string;href:string;category:string};

const WORDS = {
  es:{open:"Buscar",title:"Buscar en Garciloga",hint:"Cursos, competencias, Prisma, equipos...",empty:"No hay opciones disponibles con ese nombre.",shortcuts:"Módulos y accesos permitidos · Ctrl o ⌘ + K",close:"Cerrar",results:"Resultados autorizados"},
  en:{open:"Search",title:"Find your space",hint:"Search menu destinations",empty:"No matching destinations.",shortcuts:"You can also press Ctrl or ⌘ + K",close:"Close",results:"Navigation results"},
  pt:{open:"Buscar",title:"Encontre seu espaço",hint:"Busque seções do menu",empty:"Nenhum destino encontrado.",shortcuts:"Você também pode usar Ctrl ou ⌘ + K",close:"Fechar",results:"Resultados de navegação"},
  fr:{open:"Rechercher",title:"Trouvez votre espace",hint:"Rechercher dans le menu",empty:"Aucun résultat.",shortcuts:"Vous pouvez aussi utiliser Ctrl ou ⌘ + K",close:"Fermer",results:"Résultats de navigation"},
} as const;

function normalize(value:string){
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase();
}

export default function NavigationSearch({groups}:{groups:Group[]}){
  const {locale}=useLanguage();
  const words=WORDS[locale as keyof typeof WORDS]??WORDS.es;
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState(0);
  const deferredQuery=useDeferredValue(query);
  const trigger=useRef<HTMLButtonElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const modal=useRef<HTMLElement>(null);
  const router=useRouter();
  const destinations=useMemo(()=>groups.flatMap(g=>g.items
    .filter(item=>item.length>=2)
    .map(([label,href]):Destination=>({label,href,category:g.title}))),[groups]);
  const results=useMemo(()=>{
    const search=normalize(deferredQuery.trim());
    return destinations.filter(item=>!search||normalize(item.label+" "+item.category).includes(search)).slice(0,10);
  },[destinations,deferredQuery]);
  const active=Math.min(selected,Math.max(0,results.length-1));
  const close=(restoreFocus=true)=>{
    setOpen(false);
    setQuery("");
    setSelected(0);
    if(restoreFocus)requestAnimationFrame(()=>trigger.current?.focus());
  };
  useEffect(()=>{
    const onShortcut=(event:globalThis.KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.key.toLowerCase()==="k"){
        // The phone header and the desktop bar each mount a search; only the visible one answers.
        if(!open&&!trigger.current?.getClientRects().length)return;
        event.preventDefault();
        if(open){
          setOpen(false);
          setQuery("");
          setSelected(0);
          requestAnimationFrame(()=>trigger.current?.focus());
        }else{
          setOpen(true);
        }
      }
    };
    window.addEventListener("keydown",onShortcut);
    return ()=>window.removeEventListener("keydown",onShortcut);
  },[open]);
  useEffect(()=>{
    if(!open)return;
    input.current?.focus();
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{document.body.style.overflow=previous;};
  },[open]);
  const onDialogKey=(event:KeyboardEvent<HTMLElement>)=>{
    if(event.key==="Escape"){event.preventDefault();close();return;}
    if(event.key==="Tab"){
      const controls=Array.from(modal.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),a[href]")??[]);
      if(!controls.length)return;
      if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls[controls.length-1].focus();}
      else if(!event.shiftKey&&document.activeElement===controls[controls.length-1]){event.preventDefault();controls[0].focus();}
    }
  };
  const onInputKey=(event:KeyboardEvent<HTMLInputElement>)=>{
    if(event.key==="ArrowDown"){event.preventDefault();setSelected(index=>Math.min(index+1,results.length-1));}
    if(event.key==="ArrowUp"){event.preventDefault();setSelected(index=>Math.max(0,index-1));}
    if(event.key==="Enter"&&results[active]){event.preventDefault();router.push(results[active].href);close(false);}
  };
  return <>
    <button ref={trigger} className="gx-search-trigger" type="button" onClick={()=>setOpen(true)}
      aria-label={words.open} aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="Control+K Meta+K">
      <span className="gx-search-icon" aria-hidden="true"><LineIcon kind="search"/></span>
      <span>{words.open}</span><kbd aria-hidden="true">⌘ K</kbd>
    </button>
    {open&&createPortal(<div className="gx-search-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)close();}}>
      <section ref={modal} className="gx-search-modal" role="dialog" aria-modal="true" aria-labelledby="gx-search-heading" onKeyDown={onDialogKey}>
        <header><div><h2 id="gx-search-heading">{words.title}</h2><p>{words.shortcuts}</p></div>
          <button type="button" className="gx-search-close" onClick={()=>close()} aria-label={words.close}><LineIcon kind="close"/></button>
        </header>
        <input ref={input} type="search" autoComplete="off" spellCheck={false} value={query}
          onChange={event=>{setQuery(event.target.value);setSelected(0);}}
          onKeyDown={onInputKey} placeholder={words.hint} aria-label={words.hint} aria-controls="gx-search-results"/>
        <nav id="gx-search-results" aria-label={words.results}>
          {results.length?results.map((item,index)=><Link prefetch={false} href={item.href}
            className={index===active?"gx-search-result gx-search-active":"gx-search-result"}
            key={item.category+"|"+item.href+"|"+item.label}
            onMouseEnter={()=>setSelected(index)} onClick={()=>close(false)}>
            <span><strong>{item.label}</strong><small>{item.category}</small></span><span aria-hidden="true"><LineIcon kind="external" size={16}/></span>
          </Link>):<p className="gx-search-empty" role="status">{words.empty}</p>}
        </nav>
      </section>
    </div>, document.body)}
  </>;
}
