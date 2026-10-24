'use client';

import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useLanguage} from './localization/provider';
import type {SupportContact} from '../../lib/support-contact.mjs';

import {supportLauncherCopy as copy} from '../../lib/localization/support-launcher-copy';

/** One launcher outside the animated shell. Never creates tickets on opening. */
export default function SupportLauncher({contact, authenticated}:{contact:SupportContact; authenticated:boolean}) {
  const {locale}=useLanguage();
  const words=copy[locale]??copy.es;
  const path=usePathname();
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [host,setHost]=useState<Element|null>(null);
  const [open,setOpen]=useState(false);
  const [obstructed,setObstructed]=useState(false);
  const [dockHeight,setDockHeight]=useState(0);

  useEffect(()=>{
    let frame=0;
    let dock:Element|null=null;
    const size=new ResizeObserver(()=>schedule());
    const update=()=>{
      const nextDock=document.querySelector('.garciloga-mobile-tabs');
      if(nextDock!==dock){if(dock)size.unobserve(dock);dock=nextDock;if(dock)size.observe(dock);}
      const height=dock?.getBoundingClientRect().height??0;
      setDockHeight(height);
      const editing=document.activeElement instanceof HTMLElement && !dialog.current?.contains(document.activeElement)
        && document.activeElement.matches('input,textarea,select,[contenteditable="true"]');
      const otherModal=Array.from(document.querySelectorAll('dialog[open],[aria-modal="true"]'+(matchMedia('(max-width:900px)').matches?',.vivo-mobile-navigation[open]':'')))
        .some(node=>node!==dialog.current && node.getClientRects().length>0);
      setObstructed(Boolean(editing||otherModal));
    };
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(update);}
    const fullscreen=()=>{dialog.current?.close();setOpen(false);setHost(document.fullscreenElement??document.body);schedule();};
    setHost(document.fullscreenElement??document.body);
    // Observe structure/visibility, not text or keystrokes; no network or polling.
    const observer=new MutationObserver(schedule);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','aria-modal','hidden','class']});
    document.addEventListener('focusin',schedule);
    document.addEventListener('focusout',schedule);
    document.addEventListener('fullscreenchange',fullscreen);
    window.addEventListener('resize',schedule);
    window.visualViewport?.addEventListener('resize',schedule);
    schedule();
    return ()=>{observer.disconnect();size.disconnect();cancelAnimationFrame(frame);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);document.removeEventListener('fullscreenchange',fullscreen);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);};
  },[]);

  useEffect(()=>{dialog.current?.close();setOpen(false);},[path]);
  const close=()=>{dialog.current?.close();setOpen(false);trigger.current?.focus({preventScroll:true});};
  if(!host)return null;
  return createPortal(<div className="gx-support" style={{'--support-dock-height':`${dockHeight}px`} as React.CSSProperties}>
    <button ref={trigger} type="button" className="gx-support-trigger" aria-label={words.title} title={words.title}
      aria-haspopup="dialog" aria-expanded={open} aria-controls="garciloga-support-panel" hidden={obstructed}
      onClick={()=>{dialog.current?.showModal();setOpen(true);}}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 13v-1a8 8 0 0 1 16 0v1M4 12H3v6h4v-6H4Zm16 0h1v6h-4v-6h3Zm0 6v1a2 2 0 0 1-2 2h-5"/></svg>
    </button>
    <dialog ref={dialog} id="garciloga-support-panel" className="gx-support-panel" aria-labelledby="garciloga-support-title"
      onClose={()=>setOpen(false)} onClick={event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}}}>
      <header><h2 id="garciloga-support-title">{words.title}</h2><button type="button" className="gx-support-close" autoFocus aria-label={words.close} onClick={close}>×</button></header>
      <nav aria-label={words.title}>
        <Link prefetch={false} href={authenticated?'/help/tickets':'/login?next=%2Fhelp%2Ftickets'} onClick={close}>{words.ticket}</Link>
        {authenticated?<Link prefetch={false} href="/help/tickets" onClick={close}>{words.history}</Link>:<p>{words.login}</p>}
        {contact.whatsappHref?<a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" onClick={close}>{words.whatsapp}</a>:<p>{words.whatsapp}<small>{words.missing}</small></p>}
        {contact.emailHref?<a href={contact.emailHref} onClick={close}>{words.email}<small translate="no">{contact.email}</small></a>:<p>{words.email}<small>{words.missing}</small></p>}
      </nav>
    </dialog>
  </div>,host);
}
